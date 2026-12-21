#!/usr/bin/env python3
"""Preserve the verified site archive and append only normal Flatpak files."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import stat
import tarfile
import tempfile

def members(path):
    result = {}
    total = 0
    with tarfile.open(path, 'r:') as tar:
        for member in tar:
            name = member.name
            if name in result or not (member.isdir() or member.isfile()):
                raise ValueError(f'Unexpected tar member: {name}')
            digest = None
            if member.isfile():
                with tar.extractfile(member) as f:
                    digest = hashlib.file_digest(f, 'sha256').hexdigest()
                total += member.size
            result[name] = (member.type, member.mode, member.size, digest)
    return result, total

def assemble(source, flatpak_dir, output, budget, split=False):
    if source.resolve() == output.resolve():
        raise ValueError('Do not overwrite the original archive')
    for required in ('repo/config', 'repo/summary', 'repo/summary.sig', 'didaske.flatpakrepo', 'version.txt', 'version.txt.asc'):
        if not (flatpak_dir / required).is_file():
            raise ValueError(f'Missing {required}')
    original, site_size = members(source)
    if any(n.removeprefix('./').split('/')[0] == 'flatpak' for n in original):
        raise ValueError('Flatpak path already exists')
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, filename = tempfile.mkstemp(dir=output.parent)
    os.close(fd)
    temporary = Path(filename)
    try:
        shutil.copyfile(source, temporary)
        def walk(directory):
            yield directory
            for child in sorted(directory.iterdir()):
                mode = child.lstat().st_mode
                if stat.S_ISDIR(mode):
                    yield from walk(child)
                elif stat.S_ISREG(mode):
                    yield child
                else:
                    raise ValueError(f'Unsupported file: {child}')
        if flatpak_dir.is_symlink():
            raise ValueError('Symlink root')
        omitted_bytes = 0
        with tarfile.open(temporary, 'a', format=tarfile.GNU_FORMAT) as tar:
            for path in walk(flatpak_dir):
                rel = path.relative_to(flatpak_dir).as_posix()
                heavy = rel.startswith(('repo/objects/', 'repo/deltas/'))
                if heavy and path.is_file():
                    omitted_bytes += path.stat().st_size
                if split and heavy:
                    continue
                m = tarfile.TarInfo('./flatpak' + ('/' + rel if rel != '.' else ''))
                if path.is_dir():
                    m.type = tarfile.DIRTYPE
                    m.mode = 0o755
                    tar.addfile(m)
                else:
                    m.mode = 0o644
                    m.size = path.stat().st_size
                    with path.open('rb') as f:
                        tar.addfile(m, f)
        final, size = members(temporary)
        if any(final.get(n) != v for n, v in original.items()):
            raise ValueError('Original site archive changed')
        if size > budget:
            raise ValueError(f'Combined Pages budget exceeded: {size} > {budget}')
        os.replace(temporary, output)
        print(f'Combined Pages: {len(final)} members, {size} / {budget} served bytes')
        print(f'WWW: {site_size} bytes; legacy Flatpak: {size - site_size} bytes; '
              f'object/delta bytes reclaimed by split: {omitted_bytes}; split={split}')
    finally:
        temporary.unlink(missing_ok=True)

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path)
    p.add_argument('flatpak_dir', type=Path)
    p.add_argument('output', type=Path)
    p.add_argument('--budget', type=int, default=950_000_000)
    p.add_argument('--split', action='store_true', help='Retain signed redirect metadata, omit objects and deltas')
    a = p.parse_args()
    assemble(a.source, a.flatpak_dir, a.output, a.budget, split=a.split)

