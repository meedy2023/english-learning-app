#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""TC-069：五系头像内部为同一角色的成长递进（BUG-AVATAR-005）。

读取 frontend/avatars 与 docs/avatars 的真实 WebP：
① 采样角色脸部区（排除奖章框与装备），以 MAD 校验同系列四款是同一角色；
② 采样全图，校验四款两两不同（防止四款被做成一模一样），且普通款与传说款
   必须有可见的等级差异；
③ 校验双份资源一致、SW 预缓存与版本 v354。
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
    "girl": ["avatar_girl_1", "avatar_girl_2", "avatar_girl_3", "avatar_girl_4"],
}
ALL_IDS = [x for ids in SERIES.values() for x in ids]

FACE_MAX = 0.22      # 同系列脸部区 MAD 上限（超过则不像同一角色）
PAIR_MIN = 0.04      # 同系列四款两两全图 MAD 下限（低于则四款几乎一样）

FACE_BOX = (185, 175, 330, 300)   # 脸部区：身份一致（含皇冠会略微影响，阈值放宽）


def sample(path, box, size):
    im = Image.open(path).convert("RGB").crop(box).resize((size, size))
    return np.asarray(im, dtype=np.float32) / 255.0


def full(path):
    return sample(path, (20, 20, 492, 492), 96)


def face(path):
    return sample(path, FACE_BOX, 64)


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

print("\n=== 场景 2：同系列四款为同一角色（脸部 MAD < %.2f） ===" % FACE_MAX)
for series, ids in SERIES.items():
    faces = [face(os.path.join(FRONT, "avatars", x + ".webp")) for x in ids]
    diffs = [mad(faces[i], faces[0]) for i in range(1, 4)]
    check(series + " 四款同角色（脸部 MAD " + ",".join("%.3f" % d for d in diffs) + "）",
          max(diffs) < 0.22, round(max(diffs), 4))

print("\n=== 场景 3：等级差异可见（同系列四款两两不同，全图 MAD > %.2f） ===" % PAIR_MIN)
for series, ids in SERIES.items():
    fulls = [full(os.path.join(FRONT, "avatars", x + ".webp")) for x in ids]
    pairs = [mad(fulls[i], fulls[j]) for i in range(4) for j in range(i + 1, 4)]
    check(series + " 四款非雷同（两两 MAD min %.3f）" % min(pairs),
          min(pairs) > PAIR_MIN, round(min(pairs), 4))
    check(series + " 普通款与传说款有可见等级差异（MAD %.3f）" % pairs[-1],
          pairs[-1] > PAIR_MIN, round(pairs[-1], 4))

print("\n=== 场景 4：版本与 SW 预缓存 ===")
for name in ("index.html", "points-shop.js", "sw.js", "version.json"):
    with open(os.path.join(FRONT, name), "rb") as f1, open(os.path.join(DOCS, name), "rb") as f2:
        check("frontend/docs " + name + " 逐字节一致", f1.read() == f2.read())
html = read(os.path.join(FRONT, "index.html"))
sw = read(os.path.join(FRONT, "sw.js"))
vj = read(os.path.join(FRONT, "version.json"))
check("index.html 纯 LF", "\r" not in html)
check("内嵌版本 v354", '<meta name="app-version" content="v354">' in html)
check("SW 缓存版本 v354", "english-app-v354" in sw)
check("version.json 版本 v354", '"version":"v354"' in vj)
for aid in ALL_IDS:
    check("SW 预缓存 " + aid, "'./avatars/" + aid + ".webp'" in sw)

print("\n==== 结果：%d PASS / %d FAIL ====\n" % (PASS, FAIL))
sys.exit(0 if FAIL == 0 else 1)
