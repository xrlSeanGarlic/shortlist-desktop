"""Probe each public company feed, printing only source IDs and counts."""
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "desktop"))
import engine


def probe(pair):
    board, _ = pair
    time.sleep(0.6)
    try:
        count = len(engine.search(board, [], []))
        return f"FEED {board} {count}"
    except Exception as exc:
        return f"FEED {board} {type(exc).__name__} {getattr(exc, 'code', '')}"


if __name__ == "__main__":
    sources = json.loads((ROOT / "desktop/companies.json").read_text(encoding="utf-8"))
    with ThreadPoolExecutor(max_workers=4) as workers:
        for result in workers.map(probe, sources):
            print(result, flush=True)
