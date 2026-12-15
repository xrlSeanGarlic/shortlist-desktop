"""Explicit, per-user setup. No shell scripts, PATH changes or credential handling."""
import base64
import hashlib
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile
import threading
import time
from urllib.request import build_opener

import engine

VERSION = '0.177.4'
URL = f'https://registry.npmjs.org/@openai/codex/-/codex-{VERSION}-win32-x64.tgz'
DIGEST = 'DYswDG//5F6E1/a5g16ymZV5lx5/zdhiY0tIMGqj2mYOD2/LO3/ymubqjP/HFdMfYv3Lx30mYrz8Fx/YscL+dg=='
BINARY = Path('package/vendor/x86_64-pc-windows-msvc/bin/codex.exe')
_lock = threading.Lock()
_login = None


def folder():
    return Path(os.environ['LOCALAPPDATA']) / 'ShortlistDesktop' / 'tools' / VERSION


def install():
    if os.name != 'nt' or not os.getenv('LOCALAPPDATA'):
        raise OSError('Requires Windows x64')
    root = folder()
    root.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=root.parent) as tmp:
        archive = Path(tmp) / 'codex.tgz'
        digest = hashlib.sha512()
        deadline = time.monotonic() + 240
        with build_opener(engine.NoRedirect).open(URL, timeout=30) as src, archive.open('wb') as dest:
            while chunk := src.read(1024 * 1024):
                if dest.tell() + len(chunk) > 260_000_000 or time.monotonic() > deadline:
                    raise ValueError('Download exceeded limits')
                digest.update(chunk)
                dest.write(chunk)
        if digest.digest() != base64.b64decode(DIGEST):
            raise ValueError('Unexpected Codex distribution')
        stage = Path(tmp) / 'verified'
        with tarfile.open(archive, 'r:gz') as package:
            package.extractall(stage, filter='data')
        if not (stage / BINARY).is_file():
            raise ValueError('Incomplete package')
        stage.rename(root)


def setup():
    global _login
    if not _lock.acquire(blocking=False):
        return {'state': 'busy'}
    try:
        status = engine.connection()
        if status['state'] in ('missing', 'upgrade'):
            try:
                install()
            except (OSError, ValueError, tarfile.TarError):
                return {'state': 'download'}
            status = engine.connection()
        if status['state'] != 'login':
            return status
        if _login is None or _login.poll() is not None:
            _login = subprocess.Popen([engine.codex_path(), 'login'], cwd=tempfile.gettempdir(),
                                      stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                      stderr=subprocess.DEVNULL,
                                      creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        return {'state': 'authorizing'}
    finally:
        _lock.release()
