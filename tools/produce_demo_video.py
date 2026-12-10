# -*- coding: utf-8 -*-
"""
《珞珈舆图 · 硅基微城》全自动 1080P 实机演示录屏 + 播音配音讲解视频合成流水线
同时产出 9 张 1920x1080 无损高清实机 PNG 截图（直接用于 10 页参赛 PPT 与 GitHub README）。
"""

import asyncio
import base64
import json
import math
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

import edge_tts
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import websocket

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "submission"
SHOT_DIR = ROOT / "docs" / "screenshots"
TMP_DIR = OUT_DIR / "tmp_video"
EDGE_EXE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
PY3 = Path(sys.executable)

FONT_SERIF_BOLD = r"C:\Windows\Fonts\NotoSerifSC-VF.ttf"
FONT_SANS_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_SANS_REG = r"C:\Windows\Fonts\msyh.ttc"

VOICE = "zh-CN-YunxiNeural"
VOICE_RATE = "+6%"

INTRO_DUR = 4.2
OUTRO_DUR = 4.6

# 6 大实机演示章节（分句配音，精准对应操作）
SCENES = [
    {
        "id": "s1_overview",
        "tag": "壹 · 博物级舆图初见",
        "lines": [
            "当一项校园新规即将落地，或是一条深夜钓鱼谣言在校园墙悄然发酵，我们能否在冲突爆发前，先在数字空间预演一遍？",
            "这就是《珞珈舆图·硅基微城》，专为武汉大学一校五区打造的群体动力学推演沙盒。",
            "我们摒弃千篇一律的赛博模板，以千里江山重彩青绿为灵感，用深黛青大漆、鎏金装裱与立体晕渲，还原依山傍湖的真实武大。",
        ],
    },
    {
        "id": "s2_legend_campus",
        "tag": "贰 · 先绘后贴与五区分块",
        "lines": [
            "系统坚持先绘后贴的制图管线：离线超采样精绘老图书馆八角重檐、老斋舍百步梯、万林折面石、九一二田径场与凌波门栈桥，并与右上角图注图例匣百分百同源。",
            "面对一校五区跨距难题，主图按真实经纬度还原四大学部，支持一键平滑变焦。",
            "同时以专业分幅飞地子舆图，精致呈现三十五公里外的东西湖国家网络安全基地，竹简图书馆、时尚圆堡土楼与晴雨连廊跃然眼前。",
        ],
    },
    {
        "id": "s3_roads_500",
        "tag": "叁 · 四级路网与五百人同屏",
        "lines": [
            "为杜绝小人穿楼越湖乱窜，我们构建了城市主干道、林荫大道斑马线、石阶步道、八一路过街地下通道与空中连廊四级真实路网。",
            "依托全源最短路预计算与靠右分道算法，最高五百名师生与四辆武大小白车严格沿路有序通行，同屏流畅运行。",
        ],
    },
    {
        "id": "s4_multimodel_rumor",
        "tag": "肆 · 多模型协同与谣言推演",
        "lines": [
            "算法上采用十八位领航代表加数百名潮汐学生的双层混合架构：默认本地动力学引擎零 Token 消耗，同时原生对接武汉大学大模型服务平台四路异质模型。",
            "现在我们投放网安舆情剧本：深夜校园墙疯传选课数据泄露，并附境外钓鱼短链。",
            "在空间网格与无标度线上网络耦合演化下，本部迅速出现恐慌波动，而三十五公里外的网安基地率先识破骗局，五区校园墙热议实时涌现。",
        ],
    },
    {
        "id": "s5_intervention_chat",
        "tag": "伍 · 治理干预与大脑透视",
        "lines": [
            "紧接着，我们在反事实干预台一键发布智慧校园部与网安学院的联合域名溯源通告。",
            "五大学部同步泛起朱砂辟谣涟漪，右侧趋势图在干预拐点后迅速反转，理性辟谣曲线直线拉升，有效再生数显著收敛。",
            "点击任意代表名章，还能透视网安核查官陈墨白的内心独白与记忆轨迹，甚至直接展开一对一深度访谈。",
        ],
    },
    {
        "id": "s6_report_sumi",
        "tag": "陆 · 复盘报告与双卷致谢",
        "lines": [
            "推演结束后，平台一键汇编包含极化度、观点熵、五区对比与多模型计量的结构化复盘报告，并支持一键导出归档。",
            "重彩古绢卷与松烟碑拓卷随心切换。让每一项校园好政策，在落地前先在硅基珞珈跑一遍。感谢评审老师观看！",
        ],
    },
]


def run_cmd(cmd, check=True):
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if check and res.returncode != 0:
        raise RuntimeError(f"Command failed: {' '.join(map(str, cmd))}\n{res.stderr.decode('utf-8', 'ignore')[-1200:]}")
    return res


def probe_duration(path: Path) -> float:
    res = run_cmd([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", str(path)
    ])
    return float(res.stdout.decode().strip())


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


# ===================== 阶段 A：配音与字幕 =====================
async def synth_all_audio():
    audio_dir = TMP_DIR / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    silence_short = audio_dir / "sil_260ms.mp3"
    run_cmd([
        "ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono",
        "-t", "0.26", "-c:a", "libmp3lame", "-b:a", "128k", str(silence_short)
    ])
    silence_tail = audio_dir / "sil_450ms.mp3"
    run_cmd([
        "ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono",
        "-t", "0.45", "-c:a", "libmp3lame", "-b:a", "128k", str(silence_tail)
    ])

    meta = []
    for sc in SCENES:
        sid = sc["id"]
        parts = []
        sub_items = []
        cur = 0.0
        for idx, line in enumerate(sc["lines"]):
            mp3 = audio_dir / f"{sid}_{idx}.mp3"
            comm = edge_tts.Communicate(line, VOICE, rate=VOICE_RATE)
            await comm.save(str(mp3))
            dur = probe_duration(mp3)
            # 按标点把长句拆分成每条 <= 26 字的字幕片段，按字数比例分配时间
            chunks = split_subtitle(line, max_chars=26)
            total_chars = max(1, sum(len(c) for c in chunks))
            t0 = cur
            for ch in chunks:
                cd = dur * (len(ch) / total_chars)
                sub_items.append((t0, t0 + cd, ch))
                t0 += cd
            parts.append(mp3)
            cur += dur
            if idx < len(sc["lines"]) - 1:
                parts.append(silence_short)
                cur += 0.26
        parts.append(silence_tail)
        cur += 0.45

        concat_txt = audio_dir / f"{sid}_concat.txt"
        concat_txt.write_text("\n".join(f"file '{p.as_posix()}'" for p in parts), encoding="utf-8")
        sc_mp3 = audio_dir / f"{sid}.mp3"
        run_cmd([
            "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_txt),
            "-c:a", "libmp3lame", "-ar", "44100", "-ac", "2", "-b:a", "192k", str(sc_mp3)
        ])
        actual_dur = probe_duration(sc_mp3)
        meta.append({
            "id": sid,
            "tag": sc["tag"],
            "audio": sc_mp3,
            "duration": actual_dur,
            "subs": sub_items,
        })
        print(f"[TTS] {sid}: {actual_dur:.2f}s ({len(sub_items)} subs)")
    return meta


def split_subtitle(text: str, max_chars: int = 26):
    seps = "，。；：？！、"
    segs = []
    buf = ""
    for ch in text:
        buf += ch
        if ch in seps:
            segs.append(buf)
            buf = ""
    if buf:
        segs.append(buf)
    merged = []
    cur = ""
    for s in segs:
        if len(cur) + len(s) <= max_chars:
            cur += s
        else:
            if cur:
                merged.append(cur.rstrip("，、；"))
            cur = s
    if cur:
        merged.append(cur.rstrip("，、；"))
    return merged


def generate_ambient_bgm(out_wav: Path, duration_sec: float):
    """生成极柔和无版权中国五声音阶（D大调五声）博物展馆氛围铺底音（-27dB 烘托不抢人声）。"""
    sr = 44100
    n = int(sr * duration_sec)
    t = np.linspace(0, duration_sec, n, dtype=np.float32)
    # 缓慢流动的五声和弦：D3(146.83), A3(220), D4(293.66), E4(329.63), F#4(369.99), A4(440)
    freqs = [146.83, 220.0, 293.66, 329.63, 369.99, 440.0]
    sig = np.zeros(n, dtype=np.float32)
    for k, f in enumerate(freqs):
        lfo = 0.55 + 0.45 * np.sin(2 * math.pi * (0.045 + k * 0.017) * t + k * 1.1)
        amp = [0.26, 0.22, 0.18, 0.12, 0.11, 0.09][k]
        sig += amp * lfo * np.sin(2 * math.pi * f * t)
    # 柔和古筝拨弦微泛音点缀（每 3.6 秒轻轻拨一声五声高音）
    pent = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66]
    step_s = 3.6
    for idx in range(int(duration_sec / step_s)):
        start_i = int((idx * step_s + 0.8) * sr)
        length = min(int(3.2 * sr), n - start_i)
        if length <= 0:
            break
        lt = np.linspace(0, length / sr, length, dtype=np.float32)
        env = np.exp(-lt * 1.9) * (1.0 - np.exp(-lt * 40.0))
        pf = pent[(idx * 2 + (idx // 3)) % len(pent)]
        sig[start_i:start_i + length] += 0.14 * env * (
            np.sin(2 * math.pi * pf * lt) + 0.25 * np.sin(4 * math.pi * pf * lt)
        )
    # 淡入淡出
    fade = int(sr * 2.5)
    sig[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
    sig[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
    sig = sig / (np.max(np.abs(sig)) + 1e-6) * 0.095  # 非常柔和的垫乐电平
    pcm = (np.clip(sig, -1, 1) * 32767).astype(np.int16)
    stereo = np.column_stack([pcm, pcm])
    import wave
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(stereo.tobytes())


# ===================== 阶段 B：片头片尾精绘 =====================
def _load_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def draw_title_card(out_png: Path, title: str, subtitle: str, badge: str, footer_lines: list[str], bg_shot: Path | None = None):
    W, H = 1920, 1080
    base = Image.new("RGB", (W, H), (18, 31, 29))
    if bg_shot and bg_shot.exists():
        im = Image.open(bg_shot).convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
        # 深黛青大漆暗罩，隐约透出舆图山水纹理
        dark = Image.new("RGB", (W, H), (16, 28, 26))
        base = Image.blend(im, dark, 0.80)

    draw = ImageDraw.Draw(base, "RGBA")
    # 宋锦微斜网格暗纹
    for d in range(-H, W + H, 36):
        draw.line([(d, 0), (d + H, H)], fill=(200, 162, 90, 14), width=1)
        draw.line([(d, H), (d + H, 0)], fill=(200, 162, 90, 14), width=1)

    # 双线泥金装裱外框 + 四角回纹
    gold = (200, 162, 90, 210)
    gold_b = (232, 204, 140, 240)
    draw.rectangle([54, 54, W - 54, H - 54], outline=gold, width=3)
    draw.rectangle([68, 68, W - 68, H - 68], outline=(200, 162, 90, 110), width=1)
    c = 32
    for (cx, cy, sx, sy) in [(54, 54, 1, 1), (W - 54, 54, -1, 1), (54, H - 54, 1, -1), (W - 54, H - 54, -1, -1)]:
        draw.line([(cx, cy + sy * c), (cx, cy), (cx + sx * c, cy)], fill=gold_b, width=5)

    # 朱砂印章标
    seal_x, seal_y, seal_w = W // 2 - 42, 215, 84
    draw.rectangle([seal_x, seal_y, seal_x + seal_w, seal_y + seal_w], fill=(182, 59, 46, 255), outline=gold_b, width=2)
    draw.rectangle([seal_x + 7, seal_y + 7, seal_x + seal_w - 7, seal_y + seal_w - 7], outline=(250, 243, 227, 150), width=1)
    f_seal = _load_font(FONT_SERIF_BOLD, 30)
    draw.text((W // 2, seal_y + seal_w // 2), "珞珈", fill=(250, 244, 228, 255), font=f_seal, anchor="mm")

    # 赛事标签
    f_badge = _load_font(FONT_SANS_BOLD, 24)
    bw = draw.textlength(badge, font=f_badge) + 46
    draw.rectangle([W // 2 - bw / 2, 336, W // 2 + bw / 2, 382], fill=(30, 52, 47, 230), outline=gold, width=1)
    draw.text((W // 2, 359), badge, fill=gold_b, font=f_badge, anchor="mm")

    # 主标题
    f_title = _load_font(FONT_SERIF_BOLD, 82)
    draw.text((W // 2 + 3, 473), title, fill=(6, 12, 11, 200), font=f_title, anchor="mm")
    draw.text((W // 2, 470), title, fill=(244, 228, 190, 255), font=f_title, anchor="mm")

    # 泥金横隔线
    draw.line([(W // 2 - 280, 545), (W // 2 + 280, 545)], fill=gold, width=2)
    draw.ellipse([W // 2 - 6, 539, W // 2 + 6, 551], fill=gold_b)

    # 副标题
    f_sub = _load_font(FONT_SANS_REG, 32)
    draw.text((W // 2, 606), subtitle, fill=(224, 232, 226, 245), font=f_sub, anchor="mm")

    # 底部说明
    f_foot = _load_font(FONT_SANS_REG, 24)
    fy = 735
    for line in footer_lines:
        draw.text((W // 2, fy), line, fill=(182, 200, 192, 235), font=f_foot, anchor="mm")
        fy += 44

    base.save(out_png, format="PNG")


# ===================== 阶段 C：CDP 自动实机演出 + 帧采集 =====================
class EdgeCDPController:
    def __init__(self, ws_url: str):
        self.ws = websocket.create_connection(ws_url, timeout=30)
        self.ws.settimeout(0.05)
        self._id = 0
        self._lock = threading.Lock()
        self._pending = {}
        self._running = True
        self.recording = False
        self.frame_dir: Path | None = None
        self.frames = []  # [(monotonic_ts, filepath)]
        self._rec_start = 0.0
        self._thread = threading.Thread(target=self._reader_loop, daemon=True)
        self._thread.start()

    def _reader_loop(self):
        while self._running:
            try:
                raw = self.ws.recv()
            except websocket.WebSocketTimeoutException:
                continue
            except Exception:
                break
            if not raw:
                continue
            msg = json.loads(raw)
            if "id" in msg:
                ev, box = self._pending.get(msg["id"], (None, None))
                if ev:
                    box["res"] = msg
                    ev.set()
            elif msg.get("method") == "Page.screencastFrame":
                params = msg["params"]
                sid = params["sessionId"]
                # 立刻 ACK 防止阻塞浏览器推帧
                self._send_async("Page.screencastFrameAck", {"sessionId": sid})
                if self.recording and self.frame_dir is not None:
                    ts = time.monotonic() - self._rec_start
                    idx = len(self.frames)
                    fp = self.frame_dir / f"f_{idx:05d}.jpg"
                    fp.write_bytes(base64.b64decode(params["data"]))
                    self.frames.append((ts, fp))

    def _send_async(self, method: str, params: dict | None = None):
        with self._lock:
            self._id += 1
            cid = self._id
            payload = {"id": cid, "method": method}
            if params:
                payload["params"] = params
            try:
                self.ws.send(json.dumps(payload))
            except Exception:
                pass

    def call(self, method: str, params: dict | None = None, timeout: float = 15.0):
        ev = threading.Event()
        box = {}
        with self._lock:
            self._id += 1
            cid = self._id
            self._pending[cid] = (ev, box)
            payload = {"id": cid, "method": method}
            if params:
                payload["params"] = params
            self.ws.send(json.dumps(payload))
        if not ev.wait(timeout):
            raise TimeoutError(f"CDP timeout on {method}")
        self._pending.pop(cid, None)
        res = box.get("res", {})
        if "error" in res:
            raise RuntimeError(f"CDP error on {method}: {res['error']}")
        return res.get("result", {})

    def eval_js(self, expr: str):
        r = self.call("Runtime.evaluate", {"expression": expr, "awaitPromise": True, "returnByValue": True})
        return r.get("result", {}).get("value")

    def screenshot_png(self, out_path: Path):
        r = self.call("Page.captureScreenshot", {"format": "png", "fromSurface": True})
        out_path.write_bytes(base64.b64decode(r["data"]))
        print(f"[SHOT] {out_path.name} ({out_path.stat().st_size // 1024} KB)")

    def start_scene_capture(self, frame_dir: Path):
        if frame_dir.exists():
            shutil.rmtree(frame_dir)
        frame_dir.mkdir(parents=True, exist_ok=True)
        self.frame_dir = frame_dir
        self.frames = []
        self._rec_start = time.monotonic()
        self.recording = True
        self.call("Page.startScreencast", {
            "format": "jpeg",
            "quality": 92,
            "maxWidth": 1920,
            "maxHeight": 1080,
            "everyNthFrame": 1,
        })

    def stop_scene_capture(self):
        self.recording = False
        try:
            self.call("Page.stopScreencast")
        except Exception:
            pass
        time.sleep(0.15)
        return list(self.frames)

    def close(self):
        self._running = False
        try:
            self.ws.close()
        except Exception:
            pass


def sleep_until(t0: float, target_sec: float):
    rem = target_sec - (time.monotonic() - t0)
    if rem > 0:
        time.sleep(rem)


def encode_scene_frames(frames: list, target_dur: float, tag_text: str, out_mp4: Path):
    """按真实帧时间戳将截图序列编码为与音频等长的 1920x1080 30fps 视频，并叠加右上精致章节签。"""
    if not frames:
        raise RuntimeError(f"No frames captured for {out_mp4.name}")
    # 用最后时间戳归一化至精确 target_dur，消除微小调度误差
    last_ts = max(frames[-1][0], 0.5)
    scale = target_dur / last_ts
    lines = []
    for i, (ts, fp) in enumerate(frames):
        next_ts = frames[i + 1][0] if i + 1 < len(frames) else last_ts + 0.04
        dur = max(0.015, (next_ts - ts) * scale)
        lines.append(f"file '{fp.as_posix()}'")
        lines.append(f"duration {dur:.4f}")
    lines.append(f"file '{frames[-1][1].as_posix()}'")

    lst = out_mp4.with_suffix(".concat.txt")
    lst.write_text("\n".join(lines), encoding="utf-8")

    # 绘制该章节精致的半透明右上角小书签角标 PNG 供 overlay（比 drawtext 更稳、不挑路径转义）
    badge_png = out_mp4.with_suffix(".badge.png")
    make_chapter_badge(badge_png, tag_text)

    run_cmd([
        "ffmpeg", "-y",
        "-f", "concat", "-safe", "0", "-i", str(lst),
        "-i", str(badge_png),
        "-filter_complex",
        "[0:v]scale=1920:1080:flags=lanczos,fps=30,format=yuv420p[bg];"
        "[bg][1:v]overlay=x=24:y=1016:enable='between(t,0.35," + f"{max(0.5, target_dur - 0.35):.2f}" + ")'[v]",
        "-map", "[v]",
        "-t", f"{target_dur:.3f}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
        str(out_mp4)
    ])
    print(f"[VID] {out_mp4.name}: {len(frames)} raw frames -> {probe_duration(out_mp4):.2f}s (target {target_dur:.2f}s)")


def make_chapter_badge(out_png: Path, text: str):
    f = _load_font(FONT_SANS_BOLD, 21)
    tmp = Image.new("RGBA", (10, 10))
    d0 = ImageDraw.Draw(tmp)
    tw = int(d0.textlength(text, font=f))
    W = tw + 46
    H = 40
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W - 1, H - 1], fill=(18, 30, 28, 224), outline=(200, 162, 90, 210), width=1)
    d.rectangle([0, 0, 5, H - 1], fill=(196, 67, 50, 255))
    d.text((18, H // 2), text, fill=(236, 208, 146, 255), font=f, anchor="lm")
    im.save(out_png, format="PNG")


def record_all_scenes(scene_meta: list):
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    vid_dir = TMP_DIR / "clips"
    vid_dir.mkdir(parents=True, exist_ok=True)

    http_port = free_port()
    cdp_port = free_port()
    env = os.environ.copy()
    env["PORT"] = str(http_port)

    srv = subprocess.Popen(
        [str(PY3), str(ROOT / "server.py")],
        cwd=str(ROOT),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    edge_profile = TMP_DIR / "edge_prof"
    if edge_profile.exists():
        shutil.rmtree(edge_profile, ignore_errors=True)
    edge_profile.mkdir(parents=True, exist_ok=True)

    edge = None
    cdp = None
    try:
        # 等待本地 HTTP 服务就绪
        url = f"http://127.0.0.1:{http_port}/"
        for _ in range(40):
            try:
                urllib.request.urlopen(url, timeout=1).read()
                break
            except Exception:
                time.sleep(0.2)

        edge = subprocess.Popen([
            str(EDGE_EXE),
            "--headless=new",
            f"--remote-debugging-port={cdp_port}",
            f"--user-data-dir={edge_profile}",
            "--window-size=1600,900",
            "--force-device-scale-factor=1.2",
            "--disable-gpu-sandbox",
            "--no-first-run",
            "--no-default-browser-check",
            "--mute-audio",
            url,
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        ws_url = None
        for _ in range(60):
            try:
                tabs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json", timeout=1).read())
                for tb in tabs:
                    if tb.get("type") == "page" and tb.get("webSocketDebuggerUrl"):
                        ws_url = tb["webSocketDebuggerUrl"]
                        break
                if ws_url:
                    break
            except Exception:
                time.sleep(0.25)
        if not ws_url:
            raise RuntimeError("Edge CDP websocket not ready")

        cdp = EdgeCDPController(ws_url)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Emulation.setDeviceMetricsOverride", {
            "width": 1600,
            "height": 900,
            "deviceScaleFactor": 1.2,
            "mobile": False,
        })
        cdp.call("Page.navigate", {"url": url})
        time.sleep(3.2)  # 等 whu_relief.png + silk_grain.png 加载与底版烘焙完成

        # 确认渲染器与主实例就绪
        ready = cdp.eval_js("Boolean(window.__LUOJIA_ATLAS__ && window.__LUOJIA_ATLAS__.renderer)")
        if not ready:
            raise RuntimeError("LuojiaAtlasApp not initialized")

        # 辅助 JS 触发鼠标移动（用于展示道路悬停高亮）
        def mouse_move(x, y):
            cdp.call("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y})

        clip_paths = []

        # ---------- Scene 1: 博物级舆图初见 ----------
        sc = scene_meta[0]
        dur = sc["duration"]
        cdp.screenshot_png(SHOT_DIR / "01_overview_xuan.png")
        cdp.start_scene_capture(TMP_DIR / "frames_s1")
        t0 = time.monotonic()
        sleep_until(t0, dur * 0.35)
        # 鼠标轻扫地图中央樱花大道与八一路区域，展示悬停路名提示
        for step in range(16):
            mouse_move(760 + step * 7, 520 + (step % 5) * 4)
            time.sleep(0.18)
        sleep_until(t0, dur * 0.78)
        mouse_move(10, 10)  # 移开鼠标保持画面干净
        sleep_until(t0, dur)
        f1 = cdp.stop_scene_capture()
        mp4_1 = vid_dir / "s1.mp4"
        encode_scene_frames(f1, dur, sc["tag"], mp4_1)
        clip_paths.append(mp4_1)

        # ---------- Scene 2: 先绘后贴图注图例 + 五区分块精绘 ----------
        sc = scene_meta[1]
        dur = sc["duration"]
        cdp.start_scene_capture(TMP_DIR / "frames_s2")
        t0 = time.monotonic()
        time.sleep(0.6)
        cdp.eval_js("document.getElementById('btnLegendExpand')?.click()")
        time.sleep(0.7)
        cdp.screenshot_png(SHOT_DIR / "02_legend_full.png")
        sleep_until(t0, dur * 0.30)
        # 收起图例匣，切到 壹·文理学部 特写
        cdp.eval_js("document.getElementById('btnLegendExpand')?.click(); document.getElementById('btnLegendCollapse')?.click();")
        time.sleep(0.35)
        cdp.eval_js("window.__LUOJIA_ATLAS__.switchDivisionView('wenli')")
        sleep_until(t0, dur * 0.56)
        cdp.screenshot_png(SHOT_DIR / "03_wenli_closeup.png")
        sleep_until(t0, dur * 0.65)
        # 切到 伍·网安基地（35km 东西湖分幅飞地）
        cdp.eval_js("window.__LUOJIA_ATLAS__.switchDivisionView('cyber_base')")
        sleep_until(t0, dur * 0.88)
        cdp.screenshot_png(SHOT_DIR / "04_cyber_base.png")
        sleep_until(t0, dur)
        f2 = cdp.stop_scene_capture()
        mp4_2 = vid_dir / "s2.mp4"
        encode_scene_frames(f2, dur, sc["tag"], mp4_2)
        clip_paths.append(mp4_2)

        # ---------- Scene 3: 四级真实路网、防乱窜 + 500 人 + 小白车 ----------
        sc = scene_meta[2]
        dur = sc["duration"]
        cdp.start_scene_capture(TMP_DIR / "frames_s3")
        t0 = time.monotonic()
        cdp.eval_js("window.__LUOJIA_ATLAS__.switchDivisionView('wenli')")
        time.sleep(1.5)
        # 放大看八一路、樱花大道斑马线与小白车
        cdp.eval_js("document.getElementById('btnZoomIn')?.click()")
        sleep_until(t0, dur * 0.42)
        # 切换至 500 人规模 + 2x 流速，展现 500 人沿真实路网分道奔流
        cdp.eval_js("document.querySelector('#popSwitch [data-pop=\"500\"]')?.click(); document.querySelector('#speedGroup [data-speed=\"2\"]')?.click();")
        sleep_until(t0, dur * 0.72)
        # 顺手稍微向南平移看一眼弘毅门牌坊、八一路过街地下通道和信息学部珞珈门
        cdp.eval_js("const c = window.__LUOJIA_ATLAS__.renderer.camera; c.tx = 1265; c.ty = 1235; c.tZoom = 1.65;")
        sleep_until(t0, dur)
        f3 = cdp.stop_scene_capture()
        mp4_3 = vid_dir / "s3.mp4"
        encode_scene_frames(f3, dur, sc["tag"], mp4_3)
        clip_paths.append(mp4_3)

        # ---------- Scene 4: 多模型协同架构 + 网安钓鱼谣言剧本实战投放 ----------
        sc = scene_meta[3]
        dur = sc["duration"]
        cdp.start_scene_capture(TMP_DIR / "frames_s4")
        t0 = time.monotonic()
        # 切回总览并展开「多模型路由」弹窗展示武大大模型平台 4 路槽位
        cdp.eval_js("window.__LUOJIA_ATLAS__.switchDivisionView('all'); document.getElementById('btnOpenSettings')?.click();")
        time.sleep(0.9)
        cdp.screenshot_png(SHOT_DIR / "05_multimodel_router.png")
        sleep_until(t0, dur * 0.30)
        # 关闭弹窗，选择 卷贰·网安舆情阻断，钤印投放！
        cdp.eval_js("document.getElementById('btnCloseSettings')?.click();")
        time.sleep(0.4)
        cdp.eval_js("document.querySelector('#scenarioGrid [data-sid=\"cyber_rumor\"]')?.click();")
        time.sleep(0.6)
        cdp.eval_js("document.getElementById('btnInjectEvent')?.click();")
        sleep_until(t0, dur * 0.68)
        # 切右栏到「五区校园墙」展示东西湖网安陈墨白与本部学生的激烈跨区发声
        cdp.eval_js("window.__LUOJIA_ATLAS__.switchTab('wall')")
        time.sleep(1.0)
        cdp.screenshot_png(SHOT_DIR / "06_rumor_wall.png")
        sleep_until(t0, dur)
        f4 = cdp.stop_scene_capture()
        mp4_4 = vid_dir / "s4.mp4"
        encode_scene_frames(f4, dur, sc["tag"], mp4_4)
        clip_paths.append(mp4_4)

        # ---------- Scene 5: 反事实治理干预拐点反转 + 代表大脑透视与实时私聊 ----------
        sc = scene_meta[4]
        dur = sc["duration"]
        cdp.start_scene_capture(TMP_DIR / "frames_s5")
        t0 = time.monotonic()
        # 切回「舆情数理卷」，先手动推进两步让干预前恐慌曲线更明显
        cdp.eval_js("window.__LUOJIA_ATLAS__.switchTab('analytics'); window.__LUOJIA_ATLAS__.abm.stepSimulation();")
        time.sleep(1.2)
        cdp.eval_js("window.__LUOJIA_ATLAS__.abm.stepSimulation();")
        time.sleep(0.8)
        # 点选左下拟案 1（智慧校园部联合网安学院域名溯源辟谣通告）并点击发布干预！
        cdp.eval_js("document.querySelector('#quickInterventionChips .slip-btn[data-idx=\"0\"]')?.click();")
        time.sleep(0.6)
        cdp.eval_js("document.getElementById('btnApplyIntervention')?.click();")
        time.sleep(1.6)
        cdp.eval_js("window.__LUOJIA_ATLAS__.abm.stepSimulation();")
        time.sleep(1.4)
        cdp.screenshot_png(SHOT_DIR / "07_intervention_reversal.png")
        sleep_until(t0, dur * 0.56)
        # 选中 国家网络安全学院 陈墨白 (idx=15) 透视大脑并发起现场私聊
        cdp.eval_js("window.__LUOJIA_ATLAS__.selectAndInspectLeader(15);")
        time.sleep(1.6)
        cdp.eval_js("""
          const inp = document.getElementById('directChatInput');
          if (inp) {
            inp.value = '同学，怎么帮大一新生一眼识别这种仿冒钓鱼链接？';
            document.getElementById('btnSendDirectChat')?.click();
          }
        """)
        sleep_until(t0, dur * 0.90)
        cdp.screenshot_png(SHOT_DIR / "08_leader_inspector.png")
        sleep_until(t0, dur)
        f5 = cdp.stop_scene_capture()
        mp4_5 = vid_dir / "s5.mp4"
        encode_scene_frames(f5, dur, sc["tag"], mp4_5)
        clip_paths.append(mp4_5)

        # ---------- Scene 6: 一键汇编推演报告 + 松烟碑拓双卷收尾 ----------
        sc = scene_meta[5]
        dur = sc["duration"]
        cdp.start_scene_capture(TMP_DIR / "frames_s6")
        t0 = time.monotonic()
        cdp.eval_js("window.__LUOJIA_ATLAS__.switchDivisionView('all'); document.getElementById('btnGenReport')?.click();")
        time.sleep(1.2)
        cdp.screenshot_png(SHOT_DIR / "09_report_modal.png")
        # 平滑滚动报告弹窗展示完整数据表
        for y in range(0, 560, 28):
            cdp.eval_js(f"const b = document.querySelector('#reportModal .sheet-body'); if (b) b.scrollTop = {y};")
            time.sleep(0.11)
        sleep_until(t0, dur * 0.52)
        # 关闭报告，切到「松烟碑拓卷」并展开精简图例匣展示双卷颜值
        cdp.eval_js("""
          document.getElementById('btnCloseReport')?.click();
          document.getElementById('btnPaperToggle')?.click();
          if (window.__LUOJIA_ATLAS__.legendCollapsed) document.getElementById('btnLegendCollapse')?.click();
          window.__LUOJIA_ATLAS__.switchTab('analytics');
        """)
        time.sleep(1.5)
        cdp.screenshot_png(SHOT_DIR / "10_sumi_overview.png")
        sleep_until(t0, dur * 0.80)
        # 优雅切回「重彩古绢卷」定格
        cdp.eval_js("document.getElementById('btnPaperToggle')?.click();")
        sleep_until(t0, dur)
        f6 = cdp.stop_scene_capture()
        mp4_6 = vid_dir / "s6.mp4"
        encode_scene_frames(f6, dur, sc["tag"], mp4_6)
        clip_paths.append(mp4_6)

        return clip_paths
    finally:
        if cdp:
            cdp.close()
        if edge:
            edge.terminate()
            try:
                edge.wait(timeout=4)
            except Exception:
                edge.kill()
        srv.terminate()
        try:
            srv.wait(timeout=4)
        except Exception:
            srv.kill()


# ===================== 阶段 D：字幕与全片合成 =====================
def fmt_ass_time(sec: float) -> str:
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    cs = int(round((sec - math.floor(sec)) * 100))
    if cs >= 100:
        cs = 99
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def build_ass_subtitles(scene_meta: list, out_ass: Path):
    header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 1

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Microsoft YaHei,36,&H00EAF2F6,&H000000FF,&H00121E1C,&HBB121E1C,1,0,0,0,100,100,1.2,0,3,10,0,2,120,120,24,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events = []
    cursor = INTRO_DUR
    for sc in scene_meta:
        for (t0, t1, txt) in sc["subs"]:
            s_t = fmt_ass_time(cursor + t0)
            e_t = fmt_ass_time(cursor + t1)
            safe = txt.replace("\n", " ")
            events.append(f"Dialogue: 0,{s_t},{e_t},Default,,0,0,0,,{safe}")
        cursor += sc["duration"]
    out_ass.write_text(header + "\n".join(events) + "\n", encoding="utf-8-sig")


def assemble_final_video(scene_meta: list, clip_paths: list):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    intro_png = TMP_DIR / "intro.png"
    outro_png = TMP_DIR / "outro.png"
    draw_title_card(
        intro_png,
        "珞珈舆图 · 硅基微城",
        "武汉大学一校五区多模型群体动力学推演沙盒",
        "2026 武汉大学数智马拉松参赛作品",
        [
            "WGS84 真实五区测绘  ·  500 人混合 HK-SEIR 动力学  ·  四路大模型协同",
            "武汉大学 · 国家网络安全学院",
        ],
        bg_shot=SHOT_DIR / "01_overview_xuan.png",
    )
    draw_title_card(
        outro_png,
        "让每一项校园好政策，先在硅基珞珈跑一遍",
        "开源代码仓库：github.com/deteluo-coder/silicon-campus",
        "在线零部署体验 · 0 Token 本地引擎",
        [
            "在线直达：https://deteluo-coder.github.io/silicon-campus/",
            "鸣谢：武汉大学数智马拉松赛事与武汉大学大模型服务平台",
        ],
        bg_shot=SHOT_DIR / "10_sumi_overview.png",
    )

    intro_mp4 = TMP_DIR / "intro.mp4"
    outro_mp4 = TMP_DIR / "outro.mp4"
    run_cmd([
        "ffmpeg", "-y", "-loop", "1", "-i", str(intro_png),
        "-t", f"{INTRO_DUR:.2f}",
        "-vf", f"scale=1920:1080,fade=t=in:st=0:d=0.6,fade=t=out:st={INTRO_DUR - 0.5:.2f}:d=0.5,fps=30,format=yuv420p",
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        str(intro_mp4),
    ])
    run_cmd([
        "ffmpeg", "-y", "-loop", "1", "-i", str(outro_png),
        "-t", f"{OUTRO_DUR:.2f}",
        "-vf", f"scale=1920:1080,fade=t=in:st=0:d=0.5,fade=t=out:st={OUTRO_DUR - 0.6:.2f}:d=0.6,fps=30,format=yuv420p",
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        str(outro_mp4),
    ])

    # 拼接纯视频轨
    all_vids = [intro_mp4, *clip_paths, outro_mp4]
    v_concat = TMP_DIR / "all_vids.txt"
    v_concat.write_text("\n".join(f"file '{p.as_posix()}'" for p in all_vids), encoding="utf-8")
    merged_vid = TMP_DIR / "merged_video.mp4"
    run_cmd([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(v_concat),
        "-c", "copy", str(merged_vid)
    ])

    # 拼接配音轨（片头静音 + 各幕音频 + 片尾静音）
    sil_intro = TMP_DIR / "sil_intro.mp3"
    sil_outro = TMP_DIR / "sil_outro.mp3"
    run_cmd(["ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", f"{INTRO_DUR:.2f}", "-c:a", "libmp3lame", "-b:a", "192k", str(sil_intro)])
    run_cmd(["ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", f"{OUTRO_DUR:.2f}", "-c:a", "libmp3lame", "-b:a", "192k", str(sil_outro)])
    all_auds = [sil_intro, *[sc["audio"] for sc in scene_meta], sil_outro]
    a_concat = TMP_DIR / "all_auds.txt"
    a_concat.write_text("\n".join(f"file '{p.as_posix()}'" for p in all_auds), encoding="utf-8")
    voice_mp3 = TMP_DIR / "voice_full.mp3"
    run_cmd([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(a_concat),
        "-c:a", "libmp3lame", "-ar", "44100", "-ac", "2", "-b:a", "192k", str(voice_mp3)
    ])

    total_dur = probe_duration(merged_vid)
    bgm_wav = TMP_DIR / "bgm_ambient.wav"
    generate_ambient_bgm(bgm_wav, total_dur + 1.0)

    ass_path = TMP_DIR / "subtitles.ass"
    build_ass_subtitles(scene_meta, ass_path)

    final_mp4 = OUT_DIR / "SiliconCampus_珞珈舆图_演示讲解.mp4"
    # ffmpeg ass filter 在 Windows 下需将路径转义为相对/正斜杠并转义盘符冒号
    ass_escaped = ass_path.as_posix().replace(":", r"\:")
    run_cmd([
        "ffmpeg", "-y",
        "-i", str(merged_vid),
        "-i", str(voice_mp3),
        "-i", str(bgm_wav),
        "-filter_complex",
        f"[0:v]ass='{ass_escaped}'[vout];"
        f"[1:a]volume=1.08[vo];"
        f"[2:a]volume=0.35[bg];"
        f"[vo][bg]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.95[aout]",
        "-map", "[vout]",
        "-map", "[aout]",
        "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k",
        "-movflags", "+faststart",
        "-shortest",
        str(final_mp4),
    ])

    size_mb = final_mp4.stat().st_size / (1024 * 1024)
    final_dur = probe_duration(final_mp4)
    print("=" * 64)
    print(f"[DONE] Final demo video: {final_mp4}")
    print(f"       Duration: {final_dur:.2f}s  |  Size: {size_mb:.2f} MB")
    print("=" * 64)


def main():
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    print("[STEP 1/3] Synthesizing Chinese voiceover via edge-tts...")
    scene_meta = asyncio.run(synth_all_audio())
    est_total = INTRO_DUR + sum(s["duration"] for s in scene_meta) + OUTRO_DUR
    print(f"[INFO] Estimated total video duration: {est_total:.2f}s")
    print("[STEP 2/3] Launching headless Edge CDP to capture 1920x1080 real demo & screenshots...")
    clips = record_all_scenes(scene_meta)
    print("[STEP 3/3] Compositing title cards, subtitles, voiceover & ambient score...")
    assemble_final_video(scene_meta, clips)


if __name__ == "__main__":
    main()
