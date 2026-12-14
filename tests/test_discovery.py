"""Synthetic records only. No authentication, network or local user files."""
import base64
import json
from io import BytesIO
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'desktop'))
import alerts
import engine
import resumes


class Discovery(unittest.TestCase):
    def test_catalog_identity(self):
        rows = json.loads((ROOT / 'desktop/companies.json').read_text(encoding='utf-8'))
        self.assertEqual(len(rows), len({x for x, _ in rows}))
        self.assertEqual(len(rows), len({x.casefold() for _, x in rows}))
        self.assertGreaterEqual(len(rows), 100)

    def test_smartrecruiters_filters_before_details(self):
        get = Mock(side_effect=[{'content': [{'id': '1', 'name': 'Designer'}, {
            'id': '2', 'name': 'Analyst', 'location': {'city': 'Boston'}}], 'totalFound': 2},
            {'jobAd': {'sections': {'description': {'text':'<p>SQL</p>'}}}}])
        rows = engine.search('smart:Lab', ['analyst'], ['boston'], get)
        self.assertEqual(get.call_count, 2)
        self.assertIn('https://jobs.smartrecruiters.com/Lab/2', rows[0]['listing_url'])
        self.assertEqual('SQL', rows[0]['description'])

    def test_employer_site(self):
        get = Mock(side_effect=[{'jobPostings': [{'title': 'Analyst', 'locationsText': 'CA',
               'externalPath': '/job/CA/Analyst_12'}]},
               {'jobPostingInfo': {'location': 'CA', 'jobDescription': 'Python'}}])
        rows = engine.search('workday:salesforce', ['analyst'], ['CA'], get)
        self.assertTrue(rows[0]['listing_url'].startswith('https://salesforce.wd12.myworkdayjobs.com/'))
        with self.assertRaises(ValueError):
            engine.search('workday:unlisted', [], [], get)
        self.assertEqual(get.call_count, 2)

    def test_alert_ids(self):
        self.assertEqual(alerts.canonical('https://www.linkedin.com/comm/jobs/view/43212345?tracking=1'),
                         alerts.canonical('https://www.linkedin.com/jobs/view/data-analyst-43212345/'))
        self.assertEqual(alerts.canonical('https://www.indeed.com/rc/clk?jk=abc1234&mailid=private'),
                         ('Indeed','https://www.indeed.com/viewjob?jk=abc1234'))
        self.assertEqual(alerts.canonical('https://school.joinhandshake.com/jobs/54321?foo=1')[0], 'Handshake')
        for bad in ['https://example.com/?url=abc','https://www.indeed.com.example.org/clk?jk=abc1234',
                    'https://u@www.linkedin.com/jobs/view/123456', 'http://www.indeed.com/viewjob?jk=abc1234']:
            self.assertIsNone(alerts.canonical(bad))

    def test_email_minimization(self):
        mail = b'Content-Type: text/html\r\nSubject: personal\r\n\r\nHello User<a href="https://app.joinhandshake.com/stu/postings/123456?a=private"><b>Data</b> Analyst</a>'
        rows = alerts.read(base64.b64encode(mail).decode())
        self.assertEqual(rows[0]['title'],'Data Analyst')
        self.assertNotIn('private',str(rows))
        self.assertNotIn('User',str(rows))

    def test_word(self):
        text = 'SQL & Python\nA < B\n' + chr(0x4e2d)
        self.assertEqual(resumes.extract('docx', resumes.to_word(text)), text)
        for ext, data in [('doc','AAAA'), ('docx','AAAA'), ('pdf','?!')]:
            with self.assertRaises(ValueError):
                resumes.extract(ext,data)

    def test_unsafe_xml_is_rejected(self):
        blob = BytesIO()
        with ZipFile(blob,'w') as file:
            file.writestr("word/document.xml",b'<!DOCTYPE doc><doc/>')
        with self.assertRaises(ValueError):
            resumes.docx_text(blob.getvalue())
