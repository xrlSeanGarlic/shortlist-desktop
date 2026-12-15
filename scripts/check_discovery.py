"""Diagnostic live reads. Log only counts, never post contents or account information."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'desktop'))
import discovery
import engine

result = discovery.discover(['engineer'])
boards = [lead for lead in result['leads'] if lead['board']]
print('Hiring thread:', result['thread'], 'boards:', len(boards), 'career links:', len(result['leads'])-len(boards))
assert boards
for lead in boards[:8]:
    try:
        rows = engine.search(lead['board'], ['engineer'], [])
        if rows:
            print('Live board with matching jobs:', len(rows))
            break
    except Exception:
        continue
else:
    raise RuntimeError('No responsive boards with matching jobs')
jobs = discovery.remote('data analyst')
print('Himalayas returned:', len(jobs))
assert jobs
