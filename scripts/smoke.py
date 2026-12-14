"""Test the packaged Python, UI, network transport and SQLite without user data."""
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from http.client import HTTPConnection
import json
import ssl

root = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(root / 'desktop'))
import app
import base64
sys.path.insert(0, str(Path(__file__).resolve().parent))
from sample_pdf import example

assert Path(sys.executable).resolve().parent == root / 'runtime'
assert ssl.OPENSSL_VERSION
with TemporaryDirectory() as folder, app.App(Path(folder)) as server:
    def call(method, path, data=None, token=server.token):
        thread = Thread(target=server.handle_request, daemon=True)
        thread.start()
        conn = HTTPConnection(server.host, timeout=6)
        conn.request(method, path, json.dumps(data) if data else '{}',
                     {'Content-Type': 'application/json', 'Origin': server.origin, 'X-Shortlist': token})
        response = conn.getresponse()
        body = response.read()
        conn.close()
        thread.join(timeout=2)
        return response.status, body
    assert call('GET', '/')[0] == 404
    assert b'Shortlist' in call('GET', '/' + server.token)[1]
    assert call('POST', '/load', token='bad')[0] == 403
    assert call('POST', '/load')[0] == 200
    body = {'rev': 0, 'data': {'real': [{'title': 'Test'}]}}
    assert call('POST', '/save', body)[0] == 200
    assert call('POST', '/save', body)[0] == 409
    assert json.loads(call('POST', '/load')[1])['data'] == body['data']
    sample = base64.b64encode(example()).decode()
    assert b"Python SQL Analyst" in call('POST', '/extract', {'kind':'pdf', 'content':sample})[1]
    doc = json.loads(call('POST','/word',{'text':'Engineer & Analyst'})[1])
    assert b"Engineer & Analyst" in call('POST','/extract',{'kind':'docx', **doc})[1]
    print('Packaged PDF extraction and Word round trip passed.')
    print('Packaged runtime smoke test passed.')
