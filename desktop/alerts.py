"""Extract recognized public posting IDs and link labels from local alert emails."""
import base64
from email import policy
from email.parser import BytesParser
from html.parser import HTMLParser
import re
from urllib.parse import parse_qs, urlsplit


def canonical(url):
    """Do not follow redirectors, open links or preserve mail tracking parameters."""
    try:
        parsed = urlsplit(url)
        if parsed.scheme != 'https' or parsed.username or parsed.password or parsed.port:
            return None
        host = parsed.hostname or ''
        if host in ('linkedin.com', 'www.linkedin.com'):
            match = re.fullmatch(r'/(?:comm/)?jobs/view/(?:[^/]*-)?(\d{5,16})/?', parsed.path)
            if match:
                return "LinkedIn", "https://www.linkedin.com/jobs/view/" + match[1]
        if host in ('indeed.com', 'www.indeed.com', 'smartapply.indeed.com') and parsed.path in (
                '/viewjob', '/rc/clk', '/pagead/clk', '/clk'):
            args = parse_qs(parsed.query, max_num_fields=100)
            key = (args.get('jk') or args.get('vjk') or [''])[0]
            if re.fullmatch('[a-zA-Z0-9_-]{6,40}', key):
                return "Indeed", "https://www.indeed.com/viewjob?jk=" + key
        if host.endswith('.joinhandshake.com'):
            match = re.fullmatch(r'/(?:stu/)?(?:jobs|postings)/(\d{4,16})/?', parsed.path)
            if match:
                return "Handshake", "https://app.joinhandshake.com/stu/postings/" + match[1]
    except ValueError:
        return None
    return None


class Links(HTMLParser):
    def __init__(self, rows):
        super().__init__()
        self.rows = rows
        self.link = None
        self.words = []

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.link = canonical(dict(attrs).get("href") or "")
            self.words = []

    def handle_data(self, data):
        if self.link:
            self.words.append(data)

    def handle_endtag(self, tag):
        if tag == 'a' and self.link:
            label = ' '.join(' '.join(self.words).split())
            if 3 <= len(label) <= 180 and not label.startswith('http') and not re.fullmatch(
                    r'view(.{0,8})?job|apply( now)?|view|see more|查看职位|申请', label, re.I):
                self.rows.setdefault(self.link, label)
            self.link = None


def read(content):
    if not isinstance(content, str) or len(content) > 3_000_000:
        raise ValueError("Large email")
    message = BytesParser(policy=policy.default).parsebytes(base64.b64decode(content, validate=True))
    rows = {}
    for part in message.walk():
        if part.is_attachment() or part.get_content_type() != "text/html":
            continue
        parser = Links(rows)
        parser.feed(part.get_content())
        parser.close()
    return [{"title": label, "listing_url": url, "company": source,
             "description": label, "source": source + " · Alert"}
            for (source, url), label in list(rows.items())[:100]]
