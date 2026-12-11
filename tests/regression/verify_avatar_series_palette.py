#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""TC-068：五系头像内部色系统一（BUG-AVATAR-004）。

读取 frontend/avatars 与 docs/avatars 的真实 WebP，采样每张图左上角背景色，
按 HSV 色相判断同系列 4 款是否落在同一色系区间，并校验双份资源一致与 v351。
纯文件校验，无 CDP / 服务依赖。
"""
import colorsys
import os
import sys
from PIL import Image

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
    "cute": (["avatar_dino", "avatar_garden", "avatar_bakery", "avatar_cute_4"], (190, 210)),
    "school": (["avatar_pixel", "avatar_ice", "avatar_star", "avatar_school_4"], (160, 215)),
    "tech": (["avatar_ocean", "avatar_space", "avatar_racer", "avatar_tech_4"], (210, 260)),
    "hero": (["avatar_unicorn", "avatar_hero", "avatar_forest", "avatar_hero_4"], (345, 360, 0, 15)),
    "girl": (["avatar_girl_1", "avatar_girl_2", "avatar_girl_3", "avatar_girl_4"], (330, 355)),
}


def hue_of(path):
    im = Image.open(path).convert("RGB")
    pts = [im.getpixel((x, y)) for x in range(8, 40) for y in range(8, 40)]
    r = sum(p[0] for p in pts) / len(pts) / 255.0
    g = sum(p[1] for p in pts) / len(pts) / 255.0
    b = sum(p[2] for p in pts) / len(pts) / 255.0
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    return h * 360.0, s, v


def in_range(h, ranges):
    if len(ranges) == 2:
        return ranges[0] <= h <= ranges[1]
    return ranges[0] <= h <= ranges[1] or ranges[2] <= h <= ranges[3]


print("\n=== 场景 1：五系内部色系统一 ===")
for series, (ids, ranges) in SERIES.items():
    hues = []
    for aid in ids:
        fp = os.path.join(FRONT, "avatars", aid + ".webp")
        dp = os.path.join(DOCS, "avatars", aid + ".webp")
        check(series + " " + aid + " 资源存在", os.path.exists(fp) and os.path.exists(dp))
        if not (os.path.exists(fp) and os.path.exists(dp)):
            continue
        with open(fp, "rb") as f1, open(dp, "rb") as f2:
            check(series + " " + aid + " 双份资源一致", f1.read() == f2.read())
        h, s, v = hue_of(fp)
        hues.append(h)
        check(series + " " + aid + " 色相在区间内 " + str(ranges), in_range(h, ranges), round(h, 1))
    if len(hues) == 4:
        # 色相跨度（环形）小于 45 度视为同色系
        diffs = []
        for i in range(4):
            for j in range(i + 1, 4):
                d = abs(hues[i] - hues[j]) % 360
                diffs.append(min(d, 360 - d))
        check(series + " 四款最大色相差 < 45°", max(diffs) < 45, round(max(diffs), 1))

print("\n=== 场景 2：版本与双份一致 ===")
for name in ("index.html", "points-shop.js", "sw.js", "version.json"):
    fp = os.path.join(FRONT, name)
    dp = os.path.join(DOCS, name)
    with open(fp, "rb") as f1, open(dp, "rb") as f2:
        check("frontend/docs " + name + " 逐字节一致", f1.read() == f2.read())
html = read(os.path.join(FRONT, "index.html"))
sw = read(os.path.join(FRONT, "sw.js"))
vj = read(os.path.join(FRONT, "version.json"))
check("index.html 纯 LF", "\r" not in html)
check("内嵌版本 v351", '<meta name="app-version" content="v351">' in html)
check("SW 缓存版本 v351", "english-app-v351" in sw)
check("version.json 版本 v351", '"version":"v351"' in vj)
for aid in sum([ids for ids, _ in SERIES.values()], []):
    check("SW 预缓存 " + aid, "'./avatars/" + aid + ".webp'" in sw)

print("\n==== 结果：%d PASS / %d FAIL ====\n" % (PASS, FAIL))
sys.exit(0 if FAIL == 0 else 1)
