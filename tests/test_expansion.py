"""Offline checks for external inputs and the opt-in boundary."""
import io
import json
import os
from pathlib import Path
import sys
import tempfile
from unittest import TestCase
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'desktop'))
import configure
import discovery
import engine


class Discovery(TestCase):
    def test_thread_and_links(self):
        def post(body, parent=123456):
            return {'objectID': '99111', 'parent_id': parent, 'comment_text': body}
        story = {'title': 'Ask HN: Who is hiring? (December)', 'objectID': '123456'}
        manual = post('Company | Analyst | CA <a href="https://example.org/careers?utm_source=x">jobs</a>')
        ats = post('Other | Dev <a href="https://jobs.lever.co/sample/xyz">more</a>')
        get = Mock(side_effect=[{'hits': [dict(story, title='Ask HN: Who wants to be hired?'), story]},
                                {'hits': [ats, manual, ats, post('<a href="https://jobs.lever.co/skip">x</a>', 1)]}])
        items = discovery.discover(['analyst'], get)['leads']
        self.assertEqual([i['board'] for i in items], ['', 'lever:sample'])
        self.assertEqual(items[0]['url'], 'https://example.org/careers')
        self.assertEqual(get.call_count, 2)
        self.assertTrue(all(c.args[0].startswith(discovery.HN) for c in get.call_args_list))

    def test_known_urls(self):
        for domain, key in discovery.HOSTS.items():
            self.assertEqual(discovery.career('https://' + domain + '/Sample-1/jobs/123')[0], key + ':Sample-1')
        for url in ('https://jobs.lever.co/../secret', 'http://jobs.lever.co/sample',
                    'https://localhost/jobs', 'https://127.0.0.1:4000/jobs', 'https://[::1]/jobs',
                    'https://jobs.lever.co/a%2Fb', 'https://user@careers.fake.org/',
                    'javascript:alert(0)', 'https://www.linkedin.com/jobs/view/123456', None):
            self.assertIsNone(discovery.career(url), url)

    def test_missing_hiring_post(self):
        with self.assertRaises(ValueError):
            discovery.discover([], lambda url: {'hits': []})

    def test_filtered_remote(self):
        job = dict(title='Engineer', description='<p>Role</p>', companyName='Example',
                   applicationLink='https://himalayas.app/apply?q=1&k=2', expiryDate=4000000000,
                   guid='https://himalayas.app/companies/acme/jobs/engineer')
        get = Mock(return_value={'jobs': [job, dict(job, expiryDate=10), dict(job, guid='https://evil.org/jobs'),
                                         dict(job, applicationLink='javascript:void(0)')]})
        rows = discovery.remote('C++ & remote', get)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['apply_url'], job['applicationLink'])
        self.assertIn('C%2B%2B%20%26%20remote', get.call_args.args[0])

    def test_platform_validation(self):
        urls = ['https://www.linkedin.com/jobs/view/123456?tracking=2',
                'https://www.indeed.com/viewjob?jk=abcdef', 'https://app.joinhandshake.com/jobs/123456',
                'https://jobs.ashbyhq.com/brand/abc', 'https://fake.org', 'file:///etc/passwd']
        results = json.dumps({'leads': [{'url': url, 'title': 'Analyst', 'company': 'Firm'} for url in urls*2]})
        with patch.object(engine, 'review', return_value=results) as mock:
            for site in discovery.PLATFORMS:
                rows = discovery.scout('Analyst', 'Remote', site)
                self.assertEqual(len(rows), 1)
                self.assertNotIn('tracking', rows[0]['url'])
                self.assertEqual(rows[0]['source'], site)
                self.assertIn('web_schema', mock.call_args.kwargs)
            with self.assertRaises(ValueError):
                discovery.scout('', '', 'Invalid')
            self.assertEqual(mock.call_count, 4)


class Setup(TestCase):
    def test_ready_is_idempotent(self):
        with patch.object(engine, 'connection', return_value={'state': 'ready'}), \
                patch.object(configure, 'install') as install, patch.object(configure.subprocess, 'Popen') as login:
            self.assertEqual(configure.setup()['state'], 'ready')
            install.assert_not_called()
            login.assert_not_called()

    def test_missing_then_sign_in_once(self):
        with patch.object(engine, 'connection', side_effect=[{'state': s} for s in ('missing', 'login', 'login')]), \
                patch.object(configure, '_login', None), patch.object(engine, 'codex_path', return_value='codex'), \
                patch.object(configure, 'install') as install, patch.object(configure.subprocess, 'Popen') as login:
            login.return_value.poll.return_value = None
            for _ in range(2):
                self.assertEqual(configure.setup()['state'], 'authorizing')
            install.assert_called_once()
            login.assert_called_once()
            self.assertEqual(login.call_args.args[0], ['codex', 'login'])

    def test_tampered_payload_never_extracted(self):
        if os.name != 'nt':
            self.skipTest('Windows installer')
        with tempfile.TemporaryDirectory() as root, patch.dict(os.environ, {'LOCALAPPDATA': root}), \
                patch.object(configure, 'build_opener') as opener, patch.object(configure.tarfile, 'open') as unpack:
            opener.return_value.open.return_value = io.BytesIO(b'not the pinned package')
            with self.assertRaises(ValueError):
                configure.install()
            unpack.assert_not_called()
            self.assertFalse(configure.folder().exists())
