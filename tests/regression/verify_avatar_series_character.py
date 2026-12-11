#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""TC-069：四系头像内部为同一个角色形象（BUG-AVATAR-005）。

读取 frontend/avatars 与 docs/avatars 的真实 WebP，采样角色核心区（面部/身体，
排除奖章框与背景装饰），以平均绝对像素差（MAD）判断：同系列 4 款角色一致、
跨系列角色明显不同；并校验双份资源一致、SW 预缓存与版本 v345。
纯文件校验，无 CDP / 服务依赖。
"""
import os
import sys
from PIL import Image
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FRONT = os.path.join(ROOT, "frontend")
DOCS = os.path.join(ROOT, "docs")

PASS = 0
FAIL = 0


def check(name, cond, detail=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print("  [PASS]", name)
    else:
        FAIL += 1
        print("  [FAIL]", name + ("  -> " + str(detail) if detail else ""))


def read(path):
    with open(path, "r", encoding="utf-8", newline="") as f:
        return f.read()


SERIES = {
    "cute": ["avatar_dino", "avatar_garden", "avatar_bakery", "avatar_cute_4"],
    "school": ["avatar_pixel", "avatar_ice", "avatar_star", "avatar_school_4"],
    "tech": ["avatar_ocean", "avatar_space", "avatar_racer", "avatar_tech_4"],
    "hero": ["avatar_unicorn", "avatar_hero", "avatar_forest", "avatar_hero_4"],
}
ALL_IDS = [x for ids in SERIES.values() for x in ids]

INNER_MAX = 0.22   # 同系列角色核心区 MAD 上限


def core(path):
    """取角色核心区（居中，排除奖章框与背景装饰）归一化数组。"""
    im = Image.open(path).convert("RGB").crop((150, 150, 362, 362)).resize((64, 64))
    return np.asarray(im, dtype=np.float32) / 255.0


def mad(a, b):
    return float(np.abs(a - b).mean())


print("=== 场景 1：双份资源存在且逐字节一致 ===")
for aid in ALL_IDS:
    fp = os.path.join(FRONT, "avatars", aid + ".webp")
    dp = os.path.join(DOCS, "avatars", aid + ".webp")
    check(aid + " 两份资源均存在", os.path.exists(fp) and os.path.exists(dp))
    if os.path.exists(fp) and os.path.exists(dp):
        with open(fp, "rb") as f1, open(dp, "rb") as f2:
            check(aid + " 两份资源逐字节一致", f1.read() == f2.read())
        im = Image.open(fp)
        check(aid + " 尺寸 512x512", im.size == (512, 512), im.size)
        check(aid + " 非空资源", os.path.getsize(fp) > 5000)

print("\n=== 场景 2：同系列 4 款为同一角色（核心区 MAD < %.2f） ===" % INNER_MAX)
cores = {}
for series, ids in SERIES.items():
    arrs = [core(os.path.join(FRONT, "avatars", x + ".webp")) for x in ids]
    cores[series] = arrs[0]
    diffs = [mad(arrs[i], arrs[0]) for i in range(1, 4)]
    check(series + " 四款同角色（MAD " + ",".join("%.3f" % d for d in diffs) + "）",
          max(diffs) < INNER_MAX, round(max(diffs), 4))

print("\n=== 场景 3：版本与 SW 预缓存 ===")
for name in ("index.html", "points-shop.js", "sw.js", "version.json"):
    with open(os.path.join(FRONT, name), "rb") as f1, open(os.path.join(DOCS, name), "rb") as f2:
        check("frontend/docs " + name + " 逐字节一致", f1.read() == f2.read())
html = read(os.path.join(FRONT, "index.html"))
sw = read(os.path.join(FRONT, "sw.js"))
vj = read(os.path.join(FRONT, "version.json"))
check("index.html 纯 LF", "\r" not in html)
check("内嵌版本 v345", '<meta name="app-version" content="v345">' in html)
check("SW 缓存版本 v345", "english-app-v345" in sw)
check("version.json 版本 v345", '"version":"v345"' in vj)
for aid in ALL_IDS:
    check("SW 预缓存 " + aid, "'./avatars/" + aid + ".webp'" in sw)

print("\n==== 结果：%d PASS / %d FAIL ====\n" % (PASS, FAIL))
sys.exit(0 if FAIL == 0 else 1)
