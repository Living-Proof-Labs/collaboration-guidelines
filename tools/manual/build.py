# SPDX-License-Identifier: Apache-2.0
"""Render allowlisted repository Markdown and actual Task information."""
import hashlib
from importlib import metadata
import json
import os
from pathlib import Path
import posixpath
import re
import shutil
import subprocess
import sys
from urllib.parse import urlsplit, urlunsplit

import yaml

import brand
from delivery import edition

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'artifacts/manual'
REPO = 'https://github.com/Living-Proof-Labs/collaboration-guidelines'
BASELINE = 'v7.10.9'
BASELINE_SHA = 'c5fa9d9794d0ebd289f51b247fe7872de0db9c27'


def run(*args):
    return subprocess.check_output(args, cwd=ROOT, text=True).strip()


def build():
    commit = os.environ.get('SOURCE_COMMIT') or run('git', 'rev-parse', 'HEAD')
    if not re.fullmatch(r'[0-9a-f]{40}', commit):
        raise ValueError('Expected an exact source commit')
    dirty_value = os.environ.get('SOURCE_DIRTY')
    if dirty_value is not None and dirty_value not in ('true', 'false'):
        raise ValueError('SOURCE_DIRTY must be true or false')
    dirty = dirty_value == 'true' if dirty_value is not None else bool(run('git', 'status', '--porcelain'))
    version = os.environ.get('MANUAL_VERSION') or None
    kind = edition(version)
    if version and dirty:
        raise ValueError('Versioned manuals require the exact clean checkout')
    source_ref = f'v{version}' if kind == 'release' else commit
    docs_label = (f'Docs: {source_ref}' if kind == 'release' else
                  f'Docs: preview {version}' if kind == 'preview' else 'Docs: development')
    repo_label = f'Source · {source_ref}' if kind == 'release' else 'Source · development'
    context = (
        f'Guidance release **{source_ref}**. See the [published release]({REPO}/releases/tag/{source_ref}).'
        if kind == 'release' else
        f'Documentation preview **{version}**. This is not a release.'
        if kind == 'preview' else
        'This is development documentation, not a release.')
    source = OUT / 'source'
    if source.exists():
        shutil.rmtree(source)
    source.mkdir(parents=True)
    (source / 'assets').mkdir()
    stylesheet, brand_record = brand.stylesheet()
    (source / 'assets/brand.css').write_bytes(stylesheet)
    paths = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md']
    paths += [str(p.relative_to(ROOT)) for p in sorted((ROOT / 'docs').rglob('*.md'))]
    # Bot GitHub Apps is organization-specific and is not copied. The manual
    # nav points at the pinned guide:
    # https://github.com/Living-Proof-Labs/.github/blob/89573d88fc82ad79e2696e7cdd642444cdb99699/docs/GITHUB-APPS.md
    paths += [f'{provider}/{name}' for provider in ('.github', '.gitlab', '.codex', '.cursor', '.gemini')
              for name in ('DEVELOPMENT.md', 'SETTINGS.md',
                           'GENERATED-DOCS.md')
              if (ROOT / provider / name).is_file()]
    paths += ['templates/generated-docs/README.md']
    mapping = {p: p.replace('README.md', 'index.md') for p in paths}
    mapping['templates/generated-docs/README.md'] = 'examples/generated-docs.md'
    # Keep the published LICENSE.html URL and its #license-scope anchor.
    mapping['LICENSE'] = 'LICENSE.md'
    for p in paths:
        if p.startswith('.'):
            mapping[p] = 'providers/' + p[1:]
    record = {'source_commit': commit, 'source_dirty': dirty, 'source_ref': source_ref,
              'version': version, 'edition': kind, 'docs_label': docs_label, 'repo_label': repo_label,
              'run_id': os.environ.get('GITHUB_RUN_ID') or None,
              'run_attempt': os.environ.get('GITHUB_RUN_ATTEMPT') or None,
              'guidelines_baseline': BASELINE,
              'guidelines_baseline_commit': BASELINE_SHA, 'docs_brand': brand_record,
              'generator': f'zensical=={metadata.version("zensical")}',
              'workflow_run': (REPO + '/actions/runs/' + os.environ['GITHUB_RUN_ID']
                               if os.environ.get('GITHUB_RUN_ID') else None), 'sources': {}}
    record['sources'][brand.WORKFLOW] = hashlib.sha256(
        (ROOT / brand.WORKFLOW).read_bytes()).hexdigest()
    source_link = REPO + '/tree/' + source_ref
    for path, destination in mapping.items():
        if path == 'LICENSE':
            continue
        text = (ROOT / path).read_text()
        record['sources'][path] = hashlib.sha256(text.encode()).hexdigest()

        def rewrite(match):
            target = match[1]
            url = urlsplit(target)
            if url.scheme or url.netloc or not url.path or url.path.startswith('/'):
                return match[0]
            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(path), url.path))
            if resolved in mapping:
                relative = posixpath.relpath(mapping[resolved], posixpath.dirname(destination) or '.')
                return '](' + urlunsplit(('', '', relative, url.query, url.fragment)) + ')'
            return '](' + REPO + '/blob/' + source_ref + '/' + resolved + (('#' + url.fragment) if url.fragment else '') + ')'

        text = re.sub(r'\]\(([^)\s]+)\)', rewrite, text)
        target = source / destination
        target.parent.mkdir(parents=True, exist_ok=True)
        version_path = posixpath.relpath('version.md', posixpath.dirname(destination) or '.')
        license_path = posixpath.relpath('LICENSE.md', posixpath.dirname(destination) or '.')
        text += (f'\n\n---\n\n[Documentation home](https://docs.livingprooflabs.com/) · '
                 f'[{docs_label}]({source_link} "{commit}") · '
                 f'[Version and source]({version_path}) · [Help / report an issue]({REPO}/issues) · '
                 f'[License]({license_path})\n')
        target.write_text(text)
    license_text = (ROOT / 'LICENSE').read_text()
    record['sources']['LICENSE'] = hashlib.sha256(license_text.encode()).hexdigest()
    (source / 'LICENSE.md').write_text(
        f'# License\n\n<a id="license-scope"></a>\n\n```text\n{license_text.rstrip()}\n```\n')
    task_data = json.loads(run('task', '--list', '--json'))
    tasks = ['# Contributor tasks', '', 'Generated from this repository’s real Taskfile.',
             'Host tasks require the prerequisites stated in their guide. Container tasks',
             'are host entry points; do not call their Docker wrappers inside the container.', '']
    for task in task_data['tasks']:
        tasks += [f"## {task['name']}", '', '```text', run('task', '--summary', task['name']), '```', '']
    (source / 'tasks.md').write_text('\n'.join(tasks))
    record['sources']['Taskfile.yml'] = hashlib.sha256((ROOT / 'Taskfile.yml').read_bytes()).hexdigest()
    (source / 'build.json').write_text(json.dumps(record, indent=2) + '\n')
    (source / 'version.md').write_text(
        f'# Version and source\n\n{context} '
        f'The exact source commit is `{commit}`. '
        'Historical rendered manuals are not maintained; use the matching '
        f'[published source tag]({REPO}/tags) for an adopted release.\n\n'
        f'[{docs_label}]({source_link} "{commit}"); dirty checkout: **{str(dirty).lower()}**. '
        'A dirty preview has changes beyond that commit; source hashes below identify its inputs.\n\n'
        f'Recipe baseline: [{BASELINE}]({REPO}/tree/{BASELINE}), resolved to `{BASELINE_SHA}`. '
        'This is a released guidance dependency, not the version of this guidelines manual. '
        f'[Published guidelines releases]({REPO}/releases) are separate.\n\n'
        f"Docs brand: [{brand_record['version']}](https://github.com/{brand.REPOSITORY}/releases/tag/{brand_record['version']}), "
        'with the resolved commit and stylesheet SHA-256 recorded below.\n\n'
        '```json\n' + json.dumps(record, indent=2) + '\n```\n\n[Build record](build.json)\n')
    config = yaml.safe_load((ROOT / 'tools/manual/mkdocs.yml').read_text())
    config.update(docs_dir='source', site_dir='html', repo_url=source_link,
                  repo_name=repo_label)
    (OUT / 'mkdocs.yml').write_text(yaml.safe_dump(config, sort_keys=False))
    subprocess.run([sys.executable, '-m', 'zensical', 'build', '--clean', '-f', str(OUT / 'mkdocs.yml')],
                   cwd=ROOT, check=True)


if __name__ == '__main__':
    build()
