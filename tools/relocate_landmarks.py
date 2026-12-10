# -*- coding: utf-8 -*-
"""一次性：把地标坐标挪到各自大门接入节点旁，避免建筑压路。"""
import re

p = r"e:\CodexProjects\silicon-campus\static\js\whuMapData.js"
s = open(p, encoding="utf-8").read()
P = """old_lib 114.36265 30.54092
old_dorm 114.36220 30.53995
kunpeng 114.36070 30.53900
field_912 114.36001 30.53699
admin_bldg 114.35993 30.53589
jiao5 114.35955 30.53844
new_lib 114.35799 30.54173
wanlin 114.35631 30.54105
guiyuan 114.35566 30.53728
meiyuan 114.36486 30.53825
fengyuan 114.36822 30.53535
hubin 114.36400 30.54544
gx_jiao1 114.36110 30.54389
hydro_lab 114.35799 30.54530
bahe_gym 114.35987 30.54582
gx_canteen 114.36214 30.54540
luojia_gate 114.36021 30.53245
info_lib 114.36162 30.52994
star_lake 114.35974 30.52859
liesmars 114.35812 30.52975
guoruan_dorm 114.36291 30.52743
med_main 114.35009 30.55158
med_lib 114.34873 30.55177
xingyuan 114.34789 30.55284"""
n = 0
for line in P.splitlines():
    k, lo, la = line.split()
    pat = r"(\{ id: '" + k + r"',.*?lon: )[\d.]+(, lat: )[\d.]+"
    s, c = re.subn(pat, lambda m: m.group(1) + lo + m.group(2) + la, s, count=1)
    n += c
s = re.sub(r"(id: 'hubin'.*?w: )68", r"\g<1>56", s, count=1)
s = s.replace("enclaveRel: [0.50, 0.25], func: 'teaching'", "enclaveRel: [0.50, 0.22], func: 'teaching'")
s = s.replace("enclaveRel: [0.50, 0.50], func: 'library'", "enclaveRel: [0.50, 0.46], func: 'library'")
s = s.replace("enclaveRel: [0.32, 0.78], func: 'dorm'", "enclaveRel: [0.22, 0.80], func: 'dorm'")
s = s.replace("enclaveRel: [0.70, 0.76], func: 'canteen'", "enclaveRel: [0.80, 0.80], func: 'canteen'")
open(p, "w", encoding="utf-8").write(s)
print("replaced", n)
