# -*- coding: utf-8 -*-
"""压缩主脚本：frontend/app.js -> frontend/app.min.js（并同步 docs/app.min.js）

背景：官方托管站点对 .js 不做 gzip（content-encoding 缺失），660KB 源码在弱网下要下 10s+；
压缩后约 390KB，弱网骨架等待时间缩短约 40%。

用法：
    python minify_app.py

产物头部带 `source-sha1=<app.js 的 sha1>`，回归测试 TC-081 会校验该值与 app.js 一致，
防止改了 app.js 忘记重新压缩。
"""
import hashlib
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "frontend", "app.js")
OUT = os.path.join(ROOT, "frontend", "app.min.js")
DOCS_OUT = os.path.join(ROOT, "docs", "app.min.js")


def main():
    with open(SRC, "rb") as f:
        src = f.read()
    sha1 = hashlib.sha1(src).hexdigest()
    cmd = "npx --yes terser \"%s\" -c passes=2 -m --comments false" % SRC
    try:
        res = subprocess.run(cmd, shell=True, capture_output=True)
    except FileNotFoundError:
        print("[ERROR] 找不到 npx，请先安装 Node.js", file=sys.stderr)
        sys.exit(1)
    if res.returncode != 0:
        sys.stderr.write(res.stderr.decode("utf-8", "ignore"))
        sys.exit(res.returncode)
    code = res.stdout.decode("utf-8")
    header = "/* app.min.js - auto-generated from frontend/app.js; source-sha1=%s; do not edit */\n" % sha1
    with open(OUT, "w", encoding="utf-8", newline="") as f:
        f.write(header + code)
    os.makedirs(os.path.dirname(DOCS_OUT), exist_ok=True)
    shutil.copyfile(OUT, DOCS_OUT)
    print("[OK] frontend/app.min.js  %d -> %d bytes  sha1=%s" % (len(src), os.path.getsize(OUT), sha1))


if __name__ == "__main__":
    main()
