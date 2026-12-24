"""Build a deterministic, offline DSH package from an explicit runtime allowlist."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
pkg = json.loads((root / 'package.json').read_text(encoding='utf8'))
name = 'dsh-gap-risk'
assert pkg['name'] == name
files = [
    'package.json', 'index.js', 'client.js', 'README.md', 'cordis.patch.yml', 'icon.svg',
    'locale/zh.json', 'locale/en.json',
    'lib/service.js', 'lib/calendar.js', 'lib/score.js', 'lib/kline.js',
    'models/history.json', 'models/weights.json', 'models/replay.json',
]
dist = root / 'dist'
target = dist / name
target.mkdir(parents=True, exist_ok=True)
zip_path = dist / f"{name}-{pkg['version']}.zip"
with ZipFile(zip_path, 'w') as z:
    for file in files:
        path = root / file
        assert path.is_file() and not path.is_symlink()
        data = path.read_bytes()
        if file == 'package.json':
            runtime = {k:v for k,v in pkg.items() if k!='scripts'}
            data = (json.dumps(runtime, ensure_ascii=False, indent=2)+'\n').encode()
        if file.endswith('.js'):
            subprocess.run(['node', '--check', str(path)],check=True)
        if file.endswith('.json'):
            json.loads(data)
        assert b'/Users/' not in data and b'KLINEAPI_KEY=' not in data
        entry = target / file
        entry.parent.mkdir(parents=True, exist_ok=True)
        entry.write_bytes(data)
        info = ZipInfo(name+'/'+file)
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        z.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
with ZipFile(zip_path) as z:
    assert not z.testzip()
    assert all(z.read(name+'/'+file) == (target / file).read_bytes() for file in files)
digest = sha256(zip_path.read_bytes()).hexdigest()
(dist / 'SHA256SUMS.txt').write_text(f'{digest}  {zip_path.name}\n', encoding='ascii')
print(zip_path, zip_path.stat().st_size, 'bytes', digest)
