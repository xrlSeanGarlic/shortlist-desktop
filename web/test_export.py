import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from export_jobs import export


class ExportTest(unittest.TestCase):
    def check_schema(self, column, value, status):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "private #1.sqlite3"
            job = dict(company="Company", title="Analyst", description="Write SQL",
                       listing_url="https://example.test/job", private_note="Do not export")
            with closing(sqlite3.connect(path)) as db:
                db.execute(f"CREATE TABLE jobs(id TEXT, first_seen TEXT, payload TEXT, {column})")
                for i, data in enumerate([job, dict(job, status="closed"), dict(job, description="")]):
                    db.execute("INSERT INTO jobs VALUES (?, ?, ?, ?)", (i, "2026", json.dumps(data), value))
                db.commit()
            before = path.read_bytes()
            result = export(path)
            self.assertEqual(len(result), 1)
            self.assertNotIn("private_note", result[0])
            self.assertEqual(result[0]["status"], status)
            self.assertEqual(before, path.read_bytes())

    def test_codex(self):
        self.check_schema("applied", 1, "applied")

    def test_claude(self):
        self.check_schema("state", "dropped", "hidden")
