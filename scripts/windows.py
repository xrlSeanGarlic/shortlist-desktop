"""Build an offline x64 release from a clean python.org Windows installation."""
import hashlib
import importlib.metadata
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
BASE = Path(sys.base_prefix)
ABI = f'python{sys.version_info.major}{sys.version_info.minor}'


def runtime(folder):
    folder.mkdir()
    for name in ('python.exe', 'pythonw.exe', ABI + '.dll', 'LICENSE.txt', 'vcruntime140.dll', 'vcruntime140_1.dll'):
        if (BASE / name).exists():
            shutil.copyfile(BASE / name, folder / name)
    dlls = ('_socket.pyd', '_ssl.pyd', '_hashlib.pyd', '_sqlite3.pyd', 'sqlite3.dll',
            'libcrypto-3.dll', 'libssl-3.dll', 'select.pyd', 'unicodedata.pyd',
            '_elementtree.pyd', 'pyexpat.pyd', '_uuid.pyd', '_ctypes.pyd', 'libffi-8.dll',
            '_decimal.pyd', '_queue.pyd', '_bz2.pyd', '_lzma.pyd', 'zlib1.dll')
    for name in dlls:
        path = BASE / 'DLLs' / name
        if path.exists():
            shutil.copyfile(path, folder / name)
    dep = importlib.metadata.distribution("pypdf")
    if dep.version != '7.4.0':
        raise RuntimeError('Install the pinned requirements before packaging')
    for entry in dep.files:
        if (entry.parts[0] == "pypdf" and entry.suffix == ".py") or (
                entry.parts[0].endswith(".dist-info") and ("licenses" in entry.parts or entry.name == "METADATA")):
            target = folder / entry
            target.parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(dep.locate_file(entry), target)
    if not list(folder.glob("pypdf-*.dist-info/licenses/*")):
        raise RuntimeError("Missing pypdf license")
    # Exclude installed packages, bytecode, user customizations and developer tools.
    lib = BASE / 'Lib'
    exclude = {'site-packages', '__pycache__', 'test', 'tests', 'idlelib', 'tkinter',
               'ensurepip', 'venv', 'turtledemo', 'unittest', 'lib2to3', 'pydoc_data'}
    with zipfile.ZipFile(folder / (ABI + '.zip'), 'w', zipfile.ZIP_DEFLATED) as bundle:
        for root, dirs, files in os.walk(lib):
            dirs[:] = sorted(d for d in dirs if d not in exclude and not d.startswith('.'))
            for name in sorted(files):
                if name.endswith('.py') and name not in ('usercustomize.py', 'sitecustomize.py'):
                    path = Path(root) / name
                    bundle.write(path, path.relative_to(lib))
    (folder / (ABI + '._pth')).write_text(ABI + '.zip\n.\n', encoding='ascii')


def main():
    if os.name != 'nt' or sys.maxsize < 2**32:
        raise SystemExit('Run on Windows x64 with python.org CPython.')
    DIST.mkdir(exist_ok=True)
    subprocess.run([sys.executable, str(ROOT / 'web/build.py')], check=True)
    with tempfile.TemporaryDirectory(dir=DIST) as staging:
        app = Path(staging) / 'Shortlist'
        app.mkdir()
        runtime(app / 'runtime')
        for name in ('LICENSE', 'README.md', 'NOTICE.md', 'desktop/app.py', 'desktop/engine.py', 'desktop/careers.py', 'desktop/resumes.py', 'desktop/alerts.py',
                     'desktop/discovery.py', 'desktop/configure.py',
                     'web/Shortlist.html'):
            dest = app / name
            dest.parent.mkdir(exist_ok=True)
            shutil.copyfile(ROOT / name, dest)
        compiler = Path(os.environ['WINDIR']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
        subprocess.run([str(compiler), '/nologo', '/target:winexe', '/optimize+',
                        '/reference:System.Windows.Forms.dll', '/out:Shortlist.exe',
                        str(ROOT / 'desktop/Launcher.cs')], cwd=app, check=True)
        subprocess.run([str(app / 'runtime/python.exe'), '-I', '-B',
                        str(ROOT / 'scripts/smoke.py'), str(app)], cwd=app, check=True)
        archive = Path(shutil.make_archive(str(DIST / 'Shortlist-Windows-x64'), 'zip', staging))
        sha = hashlib.sha256(archive.read_bytes()).hexdigest()
        (DIST / 'SHA256SUMS.txt').write_text(sha + '  ' + archive.name + '\n', encoding='ascii')
        print(archive.name, sha)


if __name__ == '__main__':
    main()
