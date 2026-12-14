"""Opt-in live diagnostic. Only print adapter names and counts, never job data."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
import engine

ok = 0
for source in ["greenhouse:anthropic", "lever:erg", "ashby:cohere"]:
    try:
        jobs = engine.search(source, [], [])
        print(source, len(jobs), "usable postings (capped at 101)")
        ok += bool(jobs)
    except Exception as exc:
        print(source, type(exc).__name__, getattr(exc, "code", ""))
if ok < 3:
    raise SystemExit("At least one public feed was empty or unavailable")
