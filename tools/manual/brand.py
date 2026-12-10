# SPDX-License-Identifier: Apache-2.0
"""Record released docs theme provenance; rendering reads only staged bytes."""
import argparse
import hashlib
import os
from pathlib import Path
import re
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = '.github/workflows/manual-build.yml'
CACHE = ROOT / 'artifacts/manual-brand/brand.css'
REPOSITORY = 'Living-Proof-Labs/living-proof-labs.github.io'
STYLESHEET = 'brand/docs/brand.css'
TAG = r'v(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)'


def source(workflow=None):
    # One dependency pin for the hosted action, local builds and provenance.
    if workflow is None:
        workflow = (ROOT / WORKFLOW).read_text()
    pins = re.findall(
        rf'^ *uses: {re.escape(REPOSITORY)}@([a-f0-9]{{40}}) # ({TAG}) *$',
        workflow, re.MULTILINE,
    )
    if len(pins) != 1:
        raise ValueError('Expected exactly one full-SHA docs brand action pin with a stable tag')
    commit, version = pins[0]
    return {'repository': REPOSITORY, 'version': version, 'commit': commit, 'path': STYLESHEET}


def verify(data, expected):
    if not data or hashlib.sha256(data).hexdigest() != expected:
        raise ValueError('Docs brand checksum mismatch')
    return data


def staged_path():
    return Path(os.environ.get('MANUAL_BRAND_PATH', CACHE))


def staged_digest():
    data = staged_path().read_bytes()
    if not data:
        raise ValueError('Missing released docs brand stylesheet')
    return hashlib.sha256(data).hexdigest()


def stylesheet():
    data = staged_path().read_bytes()
    digest = os.environ.get('MANUAL_BRAND_SHA256')
    return verify(data, digest), dict(source(), sha256=digest)


def prepare():
    record = source()
    url = (f"https://raw.githubusercontent.com/{record['repository']}/"
           f"{record['commit']}/{record['path']}")
    with urlopen(url, timeout=30) as response:
        data = response.read()
    if not data:
        raise ValueError('Missing released docs brand stylesheet')
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_bytes(data)
    return hashlib.sha256(data).hexdigest()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--digest', action='store_true', help='hash staged bytes without fetching')
    args = parser.parse_args()
    print(staged_digest() if args.digest else prepare())
