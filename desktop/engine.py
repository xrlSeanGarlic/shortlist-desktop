"""Public posting adapters adapted from Job Search Skill (MIT)."""
from html import unescape
from html.parser import HTMLParser
import json
import gzip
import io
import careers
import re
import subprocess
import tempfile
import os
from pathlib import Path
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def get_json(url, body=None):
    request = Request(url, data=None if body is None else json.dumps(body).encode(),
                      headers={'User-Agent': 'ShortlistDesktop/0.3', 'Accept': 'application/json',
                               'Accept-Encoding': 'gzip', 'Content-Type': 'application/json'})
    with build_opener(NoRedirect).open(request, timeout=15) as response:
        raw = response.read(20_000_001)
        if len(raw) > 20_000_000:
            raise ValueError('Response too large')
        if response.headers.get("Content-Encoding") == "gzip":
            raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read(20_000_001)
            if len(raw) > 20_000_000:
                raise ValueError("Response too large")
    return json.loads(raw)


class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.hidden += 1
        if tag in ('p', 'br', 'li', 'div', 'h1', 'h2', 'h3'):
            self.parts.append('\n')

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def plain(value):
    parser = Text()
    parser.feed(unescape(value or ''))
    parser.close()
    return '\n'.join(line.strip() for line in ''.join(parser.parts).splitlines() if line.strip())


def board_jobs(board, get, matches):
    if not re.fullmatch(r'(greenhouse|lever|ashby|smart|workday):[A-Za-z0-9_-]{1,70}', board):
        raise ValueError('Invalid board')
    provider, slug = board.split(':')
    if provider in ('smart', 'workday'):
        yield from careers.listings(provider, slug, get, plain, matches)
    elif provider == 'greenhouse':
        data = get(f'https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true')
        for x in data['jobs']:
            if not matches(x['title'], (x.get('location') or {}).get('name') or ''):
                continue
            yield (x['title'], x['absolute_url'], (x.get('location') or {}).get('name'),
                   plain(x.get('content')), '')
    elif provider == 'ashby':
        data = get(f'https://api.ashbyhq.com/posting-api/job-board/{slug}')
        for x in data['jobs']:
            if x.get('isListed') is not False:
                loc = (x.get('location') or '') + (' · Remote' if x.get('isRemote') else '')
                yield (x['title'], x['jobUrl'], loc, x.get('descriptionPlain') or
                       plain(x.get('descriptionHtml')), x.get('applyUrl'))
    else:
        for offset in range(0, 2000, 100):
            page = get(f'https://api.lever.co/v0/postings/{slug}?mode=json&limit=100&skip={offset}')
            for x in page:
                if not matches(x['text'], (x.get('categories') or {}).get('location') or ''):
                    continue
                desc = [x.get('descriptionPlain') or plain(x.get('description'))]
                for group in x.get('lists') or []:
                    desc.extend([group.get('text') or '', plain(group.get('content'))])
                desc.append(x.get('additionalPlain') or plain(x.get('additional')))
                yield (x['text'], x['hostedUrl'], (x.get('categories') or {}).get('location'),
                       '\n'.join(desc).strip(), x.get('applyUrl'))
            if len(page) < 100:
                break


def search(board, keywords, locations, get=get_json):
    for terms in (keywords, locations):
        if not isinstance(terms, list) or len(terms) > 40 or any(
                not isinstance(x, str) or len(x) > 160 for x in terms):
            raise ValueError('Invalid terms')
    result = []
    def matches(title, place):
        return (not keywords or any(x.casefold() in title.casefold() for x in keywords)) and (
            place is None or not locations or any(x.casefold() in place.casefold() for x in locations))

    for title, url, loc, desc, apply in board_jobs(board, get, matches):
        if not title or not url or not desc.strip() or not url.startswith('https://'):
            continue
        if not matches(title, loc or ''):
            continue
        result.append(dict(title=title, listing_url=url, location=loc or '',
                           description=desc[:60001], apply_url=apply or ''))
        if len(result) == 101:
            break
    return result


def codex_path():
    # Only select a CLI installed on PATH or in the per-user npm bin, never an executable in the extraction folder.
    paths = os.get_exec_path()
    if os.name == 'nt' and os.getenv('LOCALAPPDATA'):
        import configure
        paths.insert(0, str((configure.folder() / configure.BINARY).parent))
        paths.append(os.path.join(os.environ['LOCALAPPDATA'], 'Programs', 'OpenAI', 'Codex', 'bin'))
    if os.name == 'nt' and os.getenv('APPDATA'):
        paths.append(os.path.join(os.environ['APPDATA'], 'npm'))
    for entry in paths:
        path = Path(entry)
        if not path.is_absolute() or path.resolve() == Path.cwd().resolve():
            continue
        for name in (['codex.exe', 'codex.cmd'] if os.name == 'nt' else ['codex']):
            exe = path / name
            if exe.is_file() and os.access(exe, os.X_OK):
                return str(exe)
    return None


def connection():
    cli = codex_path()
    if not cli:
        return {"state": "missing"}
    with tempfile.TemporaryDirectory(prefix="Shortlist-") as tmp:
        def check(args):
            return subprocess.run([cli, *args], cwd=tmp, timeout=12, stdin=subprocess.DEVNULL,
                                  stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                  creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        try:
            version = check(["--version"]).stdout.decode("utf8", "replace")
            opts = check(["exec", "--help"]).stdout
            if not all(flag in opts for flag in (b"--ignore-user-config", b"--ephemeral", b"--output-schema")):
                return {"state": "upgrade"}
            login = check(["login", "status"])
            match = re.search(r"\d+\.\d+\.\d+", version)
            return {"state": "ready" if login.returncode == 0 else "login",
                    "version": match.group() if match else ""}
        except (OSError, subprocess.SubprocessError):
            return {"state": "error"}


def rating_schema():
    props = {
        'index': {'type': 'integer'}, 'score': {'type': 'integer'},
        'profile': {'type': 'integer'}, 'reason': {'type': 'string'},
        'quote': {'type': 'string'}, 'gap': {'type': 'string'},
        'authorization': {'type': 'string'},
    }
    row = {'type': 'object', 'properties': props, 'required': list(props),
           'additionalProperties': False}
    return {'type': 'object', 'properties': {'ratings': {'type': 'array', 'items': row}},
            'required': ['ratings'], 'additionalProperties': False}


def review(prompt, structured=False, *, web_schema=None):
    """One explicit CLI request. Prompts go over stdin, never into a shell."""
    cli = codex_path()
    if not cli:
        raise FileNotFoundError('Codex CLI')
    if not isinstance(prompt, str) or not 1 <= len(prompt) <= 80000:
        raise ValueError('Invalid input')
    flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
    with tempfile.TemporaryDirectory(prefix='Shortlist-') as tmp:
        args = [cli, 'exec', '--ephemeral', '--ignore-user-config', '--skip-git-repo-check',
                '--sandbox', 'read-only', '-c', 'web_search="live"' if web_schema else 'web_search="disabled"',
                '-c', 'features.shell_tool=false', '--output-last-message', 'answer.txt']
        if structured or web_schema:
            (Path(tmp) / 'schema.json').write_text(json.dumps(web_schema or rating_schema()), encoding='utf-8')
            args.extend(['--output-schema', 'schema.json'])
        run = subprocess.run([*args, '-'], cwd=tmp, input=prompt.encode('utf-8'),
                             stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                             timeout=210, check=True, creationflags=flags)
        output = Path(tmp) / 'answer.txt'
        out = (output.read_text(encoding='utf-8') if output.is_file() else
               run.stdout.decode('utf-8', errors='replace')).strip()
    if not out or len(out) > 32000:
        raise RuntimeError('Invalid result')
    return out
