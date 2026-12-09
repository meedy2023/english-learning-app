# -*- coding: utf-8 -*-
"""全量校验 publish/ 与 docs/(排除 audio) 是否逐字节一致、无遗漏无多余。"""
import os
import hashlib
from pathlib import Path

# 脚本位于 <仓库根>/tests/regression/，向上两级即仓库根目录
ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / 'docs'
PUB = ROOT / 'publish'


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for chunk in iter(lambda: f.read(65536), b''):
            h.update(chunk)
    return h.hexdigest()


def collect(root, skip_audio=False):
    out = {}
    for dirpath, dirnames, filenames in os.walk(root):
        rel_dir = os.path.relpath(dirpath, root)
        if skip_audio and (rel_dir == 'audio' or rel_dir.startswith('audio' + os.sep)):
            dirnames[:] = []
            continue
        for fn in filenames:
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root).replace('\\', '/')
            out[rel] = full
    return out

docs = collect(DOCS, skip_audio=True)
pub = collect(PUB)

missing = sorted(set(docs) - set(pub))     # docs 有但 publish 没有 -> 遗漏
extra = sorted(set(pub) - set(docs))       # publish 有但 docs 没有 -> 多余/残留
diff = []
for rel in sorted(set(docs) & set(pub)):
    if sha(docs[rel]) != sha(pub[rel]):
        diff.append(rel)

print('docs(不含audio) 文件数:', len(docs))
print('publish 文件数       :', len(pub))
print('遗漏(missing)        :', len(missing), missing[:10])
print('多余(extra)          :', len(extra), extra[:10])
print('内容不一致(diff)     :', len(diff), diff[:10])
if not missing and not extra and not diff:
    print('\n[PASS] publish/ 与 docs/(排除 audio) 完全一致：无遗漏、无多余、逐字节相同。')
else:
    print('\n[FAIL] 同步结果存在差异，请检查。')
