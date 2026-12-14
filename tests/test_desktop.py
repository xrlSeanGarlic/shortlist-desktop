"""Offline integration tests for public boards, local storage and optional CLI."""
import json
from http.client import HTTPConnection
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'desktop'))
import app
import engine


class BoardTest(unittest.TestCase):
    def test_greenhouse_and_filter(self):
        data = {'jobs': [
            {'title': 'Research Analyst', 'location': {'name': 'Seattle, WA'},
             'absolute_url': 'https://example.org/one',
             'content': '&lt;p&gt;SQL&lt;/p&gt;<script>ignored</script>'},
            {'title': 'Designer', 'absolute_url': 'https://example.org/2', 'content': 'UX'}]}
        get = Mock(return_value=data)
        rows = engine.search('greenhouse:lab', ['analyst'], ['Boston', 'Seattle'], get)
        self.assertEqual([r['description'] for r in rows], ['SQL'])
        self.assertEqual(engine.search('greenhouse:lab', ['analyst'], ['Austin'], get), [])

    def test_ashby(self):
        item = dict(title='Remote role', jobUrl='https://example.org/post', descriptionPlain='Python', isRemote=True)
        get = Mock(return_value={'jobs': [item, dict(item, isListed=False)]})
        self.assertEqual(len(engine.search('ashby:test', [], ['remote'], get)), 1)

    def test_lever_pagination(self):
        first = dict(text='Developer', hostedUrl='https://example.org/2', descriptionPlain='JS')
        last = dict(text='Analyst', hostedUrl='https://example.org/3', lists=[{'content': '<li>SQL</li>'}])
        get = Mock(side_effect=[[first] * 100, [last]])
        result = engine.search('lever:test', ['analyst'], [], get)
        self.assertEqual(result[0]['description'], 'SQL')
        self.assertIn('skip=100', get.call_args.args[0])

    def test_invalid_board_and_keywords(self):
        get = Mock()
        for b in ('https://example.org', 'lever:x/a', 'ashby:../', 'greenhouse:', 'other:test'):
            with self.assertRaises(ValueError):
                engine.search(b, [], [], get)
        with self.assertRaises(ValueError):
            engine.search('lever:abc', ['job'] * 41, [], get)
        get.assert_not_called()

    def test_network_error_is_not_zero_matches(self):
        with self.assertRaises(TimeoutError):
            engine.search('lever:example', [], [], Mock(side_effect=TimeoutError()))


class DeskTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.server = app.App(Path(tmp.name))
        self.addCleanup(self.server.server_close)
        self.worker = threading.Thread(target=self.server.serve_forever, args=(0.02,), daemon=True)
        self.worker.start()
        self.addCleanup(self.server.shutdown)

    def post(self, endpoint, data=None, **headers):
        conn = HTTPConnection(self.server.host, timeout=5)
        self.addCleanup(conn.close)
        h = {'Origin': self.server.origin, 'Content-Type': 'application/json', 'X-Shortlist': self.server.token}
        conn.request('POST', endpoint, json.dumps(data or {}), h | headers)
        response = conn.getresponse()
        return response.status, json.loads(response.read())

    def test_other_origins_and_tokens(self):
        self.assertEqual(self.post('/load', Origin='https://example.org')[0], 403)
        self.assertEqual(self.post('/load', **{'X-Shortlist': 'no'})[0], 403)
        self.assertEqual(self.post('/load', Host='example.org')[0], 403)
        self.assertEqual(self.post('/other')[0], 404)

    def test_restart_and_conflicting_edits(self):
        data = {'rev': 0, 'data': {'real': [{'title': '职位 #1', 'status': 'saved'}]}}
        self.assertEqual(self.post('/save', data), (200, {'rev': 1}))
        self.assertEqual(self.post('/save', data)[0], 409)
        self.assertEqual(app.Store(self.server.store.file).read()['data'], data['data'])

    def test_inbox_does_not_invoke_model(self):
        with patch.object(engine, 'review') as model, patch.object(engine, 'search', return_value=[]):
            self.post('/load')
            self.post('/board', {'board': 'lever:test', 'titles': [], 'locations': []})
            model.assert_not_called()
            model.return_value = 'Review'
            self.assertEqual(self.post('/review', {'prompt': 'example'}), (200, {'answer': 'Review'}))
            model.assert_called_once_with('example')

    def test_codex_request_is_bounded_and_piped(self):
        with patch.object(engine, 'codex_path', return_value='codex'), patch.object(subprocess, 'run') as run:
            run.return_value.stdout = b'Approved'
            self.assertEqual(engine.review('fictional text'), 'Approved')
            args = run.call_args
            self.assertIn('read-only', args.args[0])
            self.assertNotIn('fictional text', args.args[0])
            self.assertEqual(args.kwargs['input'], b'fictional text')
            self.assertFalse(args.kwargs.get('shell', False))
            self.assertGreater(args.kwargs['timeout'], 0)
            self.assertFalse(Path(args.kwargs['cwd']).exists())

    def test_missing_cli(self):
        with patch.object(engine, 'codex_path', return_value=None):
            with self.assertRaises(FileNotFoundError):
                engine.review('example')
