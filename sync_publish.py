# -*- coding: utf-8 -*-
"""生成 WorkBuddy 站点专用发布目录 publish/（不含 audio/）。

背景：
    docs/ 是 GitHub Pages 发布目录，含 45407 个 mp3（约 717MB），必须保留完整音频。
    WorkBuddy 站点发布工具对整个目录打包，audio/ 会使包超过上传上限（723MB）。
    但 index.html 中 AUDIO_ORIGIN 已配置：WorkBuddy 域名下音频自动走
    https://meedy2023.github.io/english-learning-app/audio/ 线上语料，
    因此 WorkBuddy 发布包根本不需要 audio/。

用法：
    python sync_publish.py
    # 然后把 workbuddy_sites_deploy 的 directory 指向 publish/ 即可，
    # 无需再搬移 docs/audio。

行为：
    1. 把 docs/ 下除 audio/ 外的所有文件/子目录同步到 publish/（字节级复制，保持 LF 换行）。
    2. 清除 publish/ 中 docs/ 已不存在的过期文件，避免残留。
    3. 打印文件数与总体积，便于确认发布包大小。
"""
import os
import shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(ROOT, "docs")
PUBLISH = os.path.join(ROOT, "publish")
EXCLUDE_DIRS = {"audio"}          # 不进入发布包的目录
SKIP_TOP = {".DS_Store", "Thumbs.db"}


def list_source_files():
    """返回 docs/ 下（排除 audio/）所有文件的相对路径集合。"""
    out = set()
    for dirpath, dirnames, filenames in os.walk(DOCS):
        # 原地过滤要排除的目录，os.walk 就不会再往下遍历
        dirnames[:] = [d for d in dirnames
                       if d not in EXCLUDE_DIRS and not d.startswith(".")]
        for name in filenames:
            if name in SKIP_TOP:
                continue
            rel = os.path.relpath(os.path.join(dirpath, name), DOCS)
            out.add(rel)
    return out


def prune_publish(keep):
    """删除 publish/ 中不在 keep 集合里的文件，并清理空目录。"""
    removed = 0
    for dirpath, dirnames, filenames in os.walk(PUBLISH, topdown=False):
        for name in filenames:
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, PUBLISH)
            if rel not in keep:
                os.remove(full)
                removed += 1
        for name in dirnames:
            full = os.path.join(dirpath, name)
            try:
                os.rmdir(full)   # 仅当空目录时成功
            except OSError:
                pass
    return removed


def main():
    if not os.path.isdir(DOCS):
        raise SystemExit(f"[ERROR] 找不到 docs/ 目录：{DOCS}")

    os.makedirs(PUBLISH, exist_ok=True)
    files = list_source_files()

    # 先同步文件
    copied = 0
    for rel in sorted(files):
        src = os.path.join(DOCS, rel)
        dst = os.path.join(PUBLISH, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        # copy2 保留字节内容与时间戳；若内容相同则跳过写入，加快重复运行
        if not (os.path.exists(dst)
                and os.path.getsize(dst) == os.path.getsize(src)
                and _same_bytes(src, dst)):
            shutil.copy2(src, dst)
            copied += 1

    # 再清理过期文件
    removed = prune_publish(files)

    total = sum(os.path.getsize(os.path.join(PUBLISH, f)) for f in files)
    print(f"[OK] 同步完成：{len(files)} 个文件，已更新 {copied} 个，清理 {removed} 个过期文件")
    print(f"[OK] 发布目录：{PUBLISH}")
    print(f"[OK] 发布包体积：{total / 1024 / 1024:.1f} MB（已排除 docs/audio）")
    print("[TIP] 发布时把 workbuddy_sites_deploy 的 directory 指向 publish/，无需再搬移音频。")


def _same_bytes(a, b):
    with open(a, "rb") as fa, open(b, "rb") as fb:
        while True:
            ca = fa.read(65536)
            cb = fb.read(65536)
            if ca != cb:
                return False
            if not ca:
                return True


if __name__ == "__main__":
    main()
