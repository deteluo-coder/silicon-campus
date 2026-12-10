# -*- coding: utf-8 -*-
"""
项目级美术资源烘焙（在 cartographic-sprite-atlas 技能脚本产出的 whu_relief.png / silk_grain.png 之外补充）：
- silk_weave_alpha.png：可叠加在任意底色上的透明熟绢经纬织纹（UI 卷宗卡、侧栏用）
用法：python tools/bake_ui_textures.py
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "static" / "assets"
OUT.mkdir(parents=True, exist_ok=True)


def silk_weave_alpha(size=160):
    rng = np.random.default_rng(7)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    # 经纬丝线：横向较密、纵向较疏，并带轻微粗细起伏
    weft = (np.sin(y * math.pi / 1.5) * 0.5 + 0.5) ** 6
    warp = (np.sin(x * math.pi / 2.0) * 0.5 + 0.5) ** 8
    slub = np.sin(x / 9.0 + np.sin(y / 23.0) * 2.0) * 0.5 + 0.5  # 丝节
    speck = rng.random((size, size)) ** 18  # 矿物颗粒
    a = weft * 10 + warp * 7 + slub * 4 + speck * 40
    a = np.clip(a, 0, 60).astype(np.uint8)
    rgb = np.zeros((size, size, 3), dtype=np.uint8)
    rgb[..., 0], rgb[..., 1], rgb[..., 2] = 60, 46, 26  # 暖褐丝影
    Image.fromarray(np.dstack([rgb, a])).save(OUT / "silk_weave_alpha.png", optimize=True)


if __name__ == "__main__":
    silk_weave_alpha()
    print("[OK] silk_weave_alpha.png ->", OUT)
