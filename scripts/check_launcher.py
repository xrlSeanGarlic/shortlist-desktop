"""Check actual executable startup on a disposable Windows CI runner."""
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile

if os.name != 'nt' or os.getenv('GITHUB_ACTIONS') != 'true':
    raise SystemExit('For disposable Windows CI only')
root = Path(sys.argv[1]).resolve()
profile = Path(tempfile.mkdtemp(prefix="Test profile "))
proc = subprocess.run([str(root / 'Shortlist.exe')], cwd=profile, timeout=20,
                      env={**os.environ, "LOCALAPPDATA": str(profile)}, check=True)
db = profile / "ShortlistDesktop" / "shortlist.sqlite3"
assert db.exists()
with sqlite3.connect(db.as_uri() + '?mode=ro', uri=True) as conn:
    assert conn.execute("select count(*) from workspace").fetchone()[0] == 1
print("Shortlist.exe created a fresh database from a separate working directory.")
