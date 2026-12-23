"""Package only static routes and the public assets listed below, never the checkout."""
from pathlib import Path
import re
import shutil
import subprocess
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'dist'
ORIGIN = 'https://aiapirank.github.io/'
PUBLIC = {
    '.nojekyll',
    '2021aaad96b6125b7ea29a562e6c9d8b.txt',
    'BingSiteAuth.xml',
    'a',
    'app.js',
    'favicon.svg',
    'google1ece9a9345c817c0.html',
    'llms.txt',
    'og-image.png',
    'og-image.svg',
    'robots.txt',
    'sitemap.xml',
    'styles.css',
}

tracked = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0')
for name in tracked:
    if name != 'package.json' and re.search(r'\.(json|jsonl|bundle)(\.|$)', name, re.I):
        raise SystemExit(f'Unexpected snapshot in Git: {name}')

# A page not in the current sitemap could be an obsolete, checked-in preview.
routes = set()
for loc in ET.parse(ROOT / 'sitemap.xml').findall('{*}url/{*}loc'):
    url = loc.text or ''
    path = url.removeprefix(ORIGIN)
    if not url.startswith(ORIGIN) or not re.fullmatch(r'(?:[a-zA-Z0-9_-]+/)*', path):
        raise SystemExit('Unexpected sitemap URL')
    routes.add(path + 'index.html')
if 'index.html' not in routes:
    raise SystemExit('Missing homepage')

# Only this compatibility redirect may ship outside the sitemap.
redirect = 'vendor/spacexai/index.html'
if redirect in routes:
    raise SystemExit('Compatibility redirect must not appear in the sitemap')
routes.add(redirect)

OUTPUT.mkdir()  # Never mix artifacts from different builds.
for name in sorted(PUBLIC | routes):
    source = ROOT / name
    if source.resolve() != source or not source.is_file():
        raise SystemExit(f'Invalid public file: {name}')
    if re.search(rb'EXPORT_DATA_API_KEY|/api/exports/|"(?:requestedModelId|latencyHistory|lastTestResult|measurementWindow|establishedDate|paymentMethods)"\s*:', source.read_bytes()):
        raise SystemExit(f'Private export markers found: {name}')
    target = OUTPUT / name
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)
print(f'Packaged {len(routes)} routes and {len(PUBLIC)} public assets')
