"""Shortlist local desktop server. Only the application window has the launch token."""
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import sqlite3
import subprocess
import sys
import threading
import time
import webbrowser

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'desktop'))
import engine
import resumes
import alerts
import discovery
import configure


class Store:
    def __init__(self, file):
        self.file = file
        self.file.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.file)) as db:
            db.execute('CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY, rev INTEGER, data TEXT)')
            db.execute("INSERT OR IGNORE INTO workspace VALUES(1,0,'null')")
            db.commit()

    def read(self):
        with closing(sqlite3.connect(self.file)) as db:
            rev, data = db.execute('SELECT rev,data FROM workspace WHERE id=1').fetchone()
            return {'rev': rev, 'data': json.loads(data)}

    def save(self, rev, data):
        if not isinstance(data, dict) or not isinstance(data.get('real'), list):
            raise ValueError('Expected workspace')
        with closing(sqlite3.connect(self.file)) as db:
            with db:
                changed = db.execute('UPDATE workspace SET data=?,rev=rev+1 WHERE id=1 AND rev=?',
                                     (json.dumps(data, ensure_ascii=False), rev)).rowcount
                if not changed:
                    raise FileExistsError('Concurrent edit')
        return {'rev': rev + 1}


class App(ThreadingHTTPServer):
    def __init__(self, folder):
        self.store = Store(folder / 'shortlist.sqlite3')
        self.token = secrets.token_urlsafe(32)
        self.alive = time.monotonic()
        self.review_lock = threading.Lock()
        self.html = (ROOT / 'web' / 'Shortlist.html').read_bytes()
        super().__init__(('127.0.0.1', 0), Handler)
        self.host = '127.0.0.1:' + str(self.server_port)
        self.origin = 'http://' + self.host
        self.url = self.origin + '/' + self.token
        self.timeout = 1


class Handler(BaseHTTPRequestHandler):
    timeout = 20

    def log_message(self, *args):
        pass  # never log the launch URL or private payload

    def reply(self, data, status=200):
        html = isinstance(data, bytes)
        raw = data if html else json.dumps(data, ensure_ascii=False).encode('utf8')
        self.send_response(status)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Type', ('text/html' if html else 'application/json') + '; charset=utf-8')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.headers.get('Host') != self.server.host or self.path != '/' + self.server.token:
            return self.reply({}, 404)
        self.reply(self.server.html)

    def do_POST(self):
        app = self.server
        if (self.headers.get('Host') != app.host or self.headers.get('Origin') != app.origin
                or self.headers.get('X-Shortlist') != app.token
                or self.headers.get_content_type() != 'application/json'):
            return self.reply({}, 403)
        app.alive = time.monotonic()
        try:
            size = int(self.headers.get('Content-Length', -1))
            if not 0 <= size <= (64_000_000 if self.path == '/save' else 8_500_000 if self.path in ('/extract', '/alerts') else 400_000):
                return self.reply({}, 413)
            data = json.loads(self.rfile.read(size))
            if self.path == '/load':
                self.reply({**app.store.read(), 'codex': bool(engine.codex_path())})
            elif self.path == '/save':
                self.reply(app.store.save(data['rev'], data['data']))
            elif self.path == '/ping':
                self.reply({})
            elif self.path == '/board':
                self.reply(engine.search(data['board'], data['titles'], data['locations']))
            elif self.path == '/discovery':
                self.reply(discovery.discover(data['roles']))
            elif self.path == '/remote':
                self.reply(discovery.remote(data['role']))
            elif self.path == '/configure':
                self.reply(configure.setup())
            elif self.path == '/alerts':
                self.reply(alerts.read(data["content"]))
            elif self.path == '/extract':
                self.reply({"text": resumes.extract(data["kind"], data["content"])})
            elif self.path == '/word':
                self.reply({"content": resumes.to_word(data["text"])})
            elif self.path == '/connection':
                self.reply(engine.connection())
            elif self.path in ('/review', '/scout'):
                if not app.review_lock.acquire(blocking=False):
                    return self.reply({}, 429)
                try:
                    if self.path == '/scout':
                        return self.reply(discovery.scout(data['role'], data['place'], data['platform']))
                    answer = engine.review(data['prompt'], True) if data.get('batch') else engine.review(data['prompt'])
                    self.reply({'answer': answer})
                except FileNotFoundError:
                    self.reply({}, 404)
                except subprocess.TimeoutExpired:
                    self.reply({}, 504)
                except subprocess.CalledProcessError:
                    self.reply({}, 503)
                finally:
                    app.review_lock.release()
            else:
                self.reply({}, 404)
        except FileExistsError:
            self.reply({}, 409)
        except (ValueError, TypeError, KeyError):
            self.reply({}, 400)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            self.reply({}, 502)


def launch(url):
    if os.name == 'nt':
        for env, suffix in [('ProgramFiles(x86)', 'Microsoft/Edge/Application/msedge.exe'),
                            ('ProgramFiles', 'Microsoft/Edge/Application/msedge.exe'),
                            ('ProgramFiles', 'Google/Chrome/Application/chrome.exe')]:
            if os.getenv(env):
                exe = Path(os.environ[env]) / suffix
                if exe.is_file():
                    subprocess.Popen([str(exe), '--app=' + url])
                    return
    webbrowser.open(url)


if __name__ == '__main__':
    directory = Path(os.getenv('LOCALAPPDATA') or Path.home() / '.local' / 'share') / 'ShortlistDesktop'
    with App(directory) as server:
        launch(server.url)
        # Exit after the UI stops sending heartbeats.
        while time.monotonic() - server.alive < 300:
            server.handle_request()
