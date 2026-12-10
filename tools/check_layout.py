# -*- coding: utf-8 -*-
"""校验地标建筑与路网的空间关系：建筑不压路、接入节点就近、不落水。"""
import re, math, sys
from pathlib import Path

ROOT = Path(r"e:\CodexProjects\silicon-campus\static\js")
md = (ROOT / "whuMapData.js").read_text(encoding="utf-8")
rn = (ROOT / "roadNetwork.js").read_text(encoding="utf-8")

LON0, LON1, LAT0, LAT1, W, H = 114.3440, 114.3725, 30.5255, 30.5595, 2200, 1760
def w(lon, lat):
    return ((lon - LON0) / (LON1 - LON0) * W, (LAT1 - lat) / (LAT1 - LAT0) * H)

lms = {}
for m in re.finditer(r"\{ id: '(\w+)', division: '(\w+)'.*?lon: ([\d.]+), lat: ([\d.]+).*?w: (\d+), h: (\d+)", md):
    lid, div, lon, lat, ww, hh = m.groups()
    x, y = w(float(lon), float(lat))
    lms[lid] = (x, y, int(ww), int(hh), div)

nodes = {}
for m in re.finditer(r"(\w+): \{ lon: ([\d.]+), lat: ([\d.]+), div", rn):
    nid, lon, lat = m.groups()
    nodes[nid] = w(float(lon), float(lat))
edges = re.findall(r"\['(\w+)', '(\w+)', '(\w+)'\]", rn.split("RAW_EDGES = [")[1].split("];")[0])
entry = dict(re.findall(r"^\s+(\w+): '(\w+)',$", rn.split("LANDMARK_ENTRY")[1].split("};")[0], re.M))
lake_txt = rn.split("EAST_LAKE_LL = [")[1].split("];")[0]
lake = [w(float(a), float(b)) for a, b in re.findall(r"\[([\d.]+), ([\d.]+)\]", lake_txt)]
HALF = {"urban_arterial": 10, "campus_avenue": 5, "scenic_walk": 3.3, "tunnel": 3.5, "skybridge": 4.5}

def seg_rect_dist(ax, ay, bx, by, rx0, ry0, rx1, ry1):
    # 采样近似
    best = 1e9
    for k in range(41):
        t = k / 40
        px, py = ax + (bx - ax) * t, ay + (by - ay) * t
        dx = max(rx0 - px, 0, px - rx1)
        dy = max(ry0 - py, 0, py - ry1)
        best = min(best, math.hypot(dx, dy))
    return best

def in_poly(x, y, poly):
    ins = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            ins = not ins
        j = i
    return ins

bad = 0
for lid, (x, y, ww, hh, div) in lms.items():
    rx0, ry0, rx1, ry1 = x - ww * 0.46, y - hh * 0.42, x + ww * 0.46, y + hh * 0.42
    en = entry.get(lid)
    issues = []
    for a, b, g in edges:
        if a not in nodes or b not in nodes:
            continue
        d = seg_rect_dist(*nodes[a], *nodes[b], rx0, ry0, rx1, ry1)
        if d < HALF[g] + 1.5:
            # 允许从接入节点出发、且是本建筑接入的那一小段（建筑门前）
            if en in (a, b):
                ex, ey = nodes[en]
                if seg_rect_dist(ex, ey, ex, ey, rx0, ry0, rx1, ry1) < HALF[g] + 1.5:
                    issues.append(f"entry node {en} inside bldg")
                continue
            issues.append(f"overlap {a}-{b}({g}) d={d:.1f}")
    if en in nodes:
        ex, ey = nodes[en]
        dd = seg_rect_dist(ex, ey, ex, ey, rx0, ry0, rx1, ry1)
        if dd > 45:
            issues.append(f"entry {en} far {dd:.0f}")
    if lid != "lingbo_gate" and in_poly(x, y, lake):
        issues.append("in lake")
    # 建筑间重叠
    for o, (x2, y2, w2, h2, d2) in lms.items():
        if o <= lid:
            continue
        if abs(x - x2) < (ww + w2) * 0.46 and abs(y - y2) < (hh + h2) * 0.42:
            issues.append(f"bldg overlap {o}")
    if issues:
        bad += 1
        print(f"{lid:14s} ({x:6.0f},{y:6.0f}) " + "; ".join(sorted(set(issues))))
for nid, (x, y) in nodes.items():
    if in_poly(x, y, lake):
        print("NODE IN LAKE", nid); bad += 1
print("problems:", bad)

