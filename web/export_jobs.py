"""Export a private, read-only job snapshot for Shortlist. No profiles or reviews."""
import argparse
from contextlib import closing
import json
from pathlib import Path
import sqlite3
from urllib.parse import urlsplit


def export(db, limit=100):
    if not 1 <= limit <= 2000:
        raise ValueError("Choose a limit from 1 to 2000")
    records = []
    with closing(sqlite3.connect(Path(db).resolve().as_uri() + "?mode=ro", uri=True)) as conn:
        columns = {row[1] for row in conn.execute("PRAGMA table_info(jobs)")}
        if "state" in columns:
            query = """SELECT payload, state FROM jobs
                       WHERE state IN ('new', 'applied', 'dropped')
                       ORDER BY first_seen DESC, id"""
        elif "applied" in columns:
            query = """SELECT payload, CASE WHEN applied THEN 'applied' ELSE 'new' END
                       FROM jobs ORDER BY first_seen DESC, id"""
        else:
            raise ValueError("Expected a Codex or Claude skill jobs.sqlite3")
        for payload, state in conn.execute(query):
            job = json.loads(payload)
            if job.get("status") == "closed":
                continue
            item = {key: (job.get(key) or "").strip() for key in
                    ("company", "title", "location", "listing_url", "apply_url", "description")}
            if not all(item[key] for key in ("company", "title", "description")):
                continue
            for field in ("listing_url", "apply_url"):
                u = urlsplit(item[field])
                if u.scheme != "https" or not u.hostname or u.username or u.password:
                    item[field] = ""
            if not (item["listing_url"] or item["apply_url"]):
                continue
            item["status"] = {"applied": "applied", "dropped": "hidden"}.get(state, "inbox")
            records.append(item)
            if len(records) >= limit:
                break
    return records


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("db", type=Path)
    parser.add_argument("--limit", type=int, default=100)
    args = parser.parse_args()
    rows = export(args.db, args.limit)
    if not rows:
        parser.error("No eligible jobs with a description and HTTPS link")
    data = json.dumps(rows, ensure_ascii=False).encode("utf-8")
    if len(data) > 20_000_000:
        parser.error("Snapshot exceeds 20 MB. Reduce --limit")
    out = Path(__file__).resolve().parents[1] / ".job-search" / "shortlist.json"
    out.parent.mkdir(exist_ok=True)
    out.write_bytes(data)
    print(f"Exported {len(rows)} jobs to .job-search/shortlist.json")
