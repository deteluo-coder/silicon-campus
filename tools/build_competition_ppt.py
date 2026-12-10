# -*- coding: utf-8 -*-
"""
《珞珈舆图 · 硅基微城 (SiliconCampus)》10 页参赛演示 PPT 生成器
采用与作品一脉相承的「千里江山 · 黛青大漆鎏金装裱」美学设计（16:9 宽屏）：
- 严格遵循数智马拉松 <= 10 页展示要求，覆盖场景痛点、空间破局、先绘后贴图注与路网、
  武大大模型平台四路多模型协同、核心运行效果实测、HK-SEIR 算法与架构、v1->v3 迭代历程、
  个人贡献与反思展望及致谢。
- 全部内嵌由实机录制产出的 1920x1080 无损高清运行截图（等比例装裱绝不拉伸变形）。
"""

from pathlib import Path
from PIL import Image, ImageDraw
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parent.parent
SHOT_DIR = ROOT / "docs" / "screenshots"
OUT_DIR = ROOT / "submission"
TMP_DIR = OUT_DIR / "tmp_ppt"

# 色彩规范（黛青大漆 × 宋锦泥金 × 孔雀琉璃 × 银朱朱砂）
C_BG = RGBColor(0x13, 0x20, 0x1E)
C_PANEL = RGBColor(0x1B, 0x2D, 0x29)
C_CARD = RGBColor(0x21, 0x35, 0x31)
C_CARD_DARK = RGBColor(0x15, 0x24, 0x21)
C_GOLD = RGBColor(0xC8, 0xA2, 0x5A)
C_GOLD_B = RGBColor(0xE8, 0xCC, 0x8C)
C_INK = RGBColor(0xF3, 0xEC, 0xD9)
C_SUB = RGBColor(0xBE, 0xCF, 0xC7)
C_MUTED = RGBColor(0x8A, 0xA2, 0x99)
C_JADE = RGBColor(0x33, 0xA8, 0x8D)
C_JADE_DK = RGBColor(0x1D, 0x5E, 0x4F)
C_RED = RGBColor(0xD6, 0x57, 0x45)
C_RED_DK = RGBColor(0xA6, 0x36, 0x28)
C_OCHRE = RGBColor(0xE2, 0xAF, 0x4E)
C_CYAN = RGBColor(0x73, 0xB6, 0xC6)
C_WHITE = RGBColor(0xFA, 0xF5, 0xE8)

FONT_SERIF = "STSong"
FONT_SANS = "Microsoft YaHei"
FONT_MONO = "Consolas"


def make_master_backgrounds():
    """用 Pillow 预渲染两张高精 1920x1080 宋锦暗纹泥金装裱母版底图（封面/封底用 + 内页用）。"""
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    W, H = 1920, 1080

    # 1. 内页母版底图：深黛青松烟漆渐变 + 极细宋锦暗纹 + 四角回纹泥金框
    inner = Image.new("RGB", (W, H), (19, 32, 30))
    px = inner.load()
    for y in range(H):
        t = y / H
        r = int(23 * (1 - t) + 15 * t)
        g = int(38 * (1 - t) + 25 * t)
        b = int(35 * (1 - t) + 23 * t)
        for x in range(W):
            px[x, y] = (r, g, b)
    d = ImageDraw.Draw(inner, "RGBA")
    for k in range(-H, W + H, 40):
        d.line([(k, 0), (k + H, H)], fill=(200, 162, 90, 10), width=1)
        d.line([(k, H), (k + H, 0)], fill=(200, 162, 90, 10), width=1)
    # 细双线外框 + 四角回纹
    d.rectangle([28, 28, W - 28, H - 28], outline=(200, 162, 90, 145), width=2)
    d.rectangle([38, 38, W - 38, H - 38], outline=(200, 162, 90, 62), width=1)
    c = 22
    for (cx, cy, sx, sy) in [(28, 28, 1, 1), (W - 28, 28, -1, 1), (28, H - 28, 1, -1), (W - 28, H - 28, -1, -1)]:
        d.line([(cx, cy + sy * c), (cx, cy), (cx + sx * c, cy)], fill=(232, 204, 140, 220), width=4)
    # 顶部细装饰分割线
    d.line([(60, 134), (W - 60, 134)], fill=(200, 162, 90, 88), width=2)
    inner_path = TMP_DIR / "bg_inner.png"
    inner.save(inner_path, format="PNG")

    # 2. 封面/封底底图：叠合全校总览重彩青绿舆图暗景
    cover_shot = SHOT_DIR / "01_overview_xuan.png"
    if cover_shot.exists():
        im = Image.open(cover_shot).convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
        dark = Image.new("RGB", (W, H), (15, 27, 25))
        cover = Image.blend(im, dark, 0.80)
    else:
        cover = inner.copy()
    dc = ImageDraw.Draw(cover, "RGBA")
    for k in range(-H, W + H, 36):
        dc.line([(k, 0), (k + H, H)], fill=(200, 162, 90, 14), width=1)
        dc.line([(k, H), (k + H, 0)], fill=(200, 162, 90, 14), width=1)
    dc.rectangle([42, 42, W - 42, H - 42], outline=(200, 162, 90, 190), width=3)
    dc.rectangle([54, 54, W - 54, H - 54], outline=(200, 162, 90, 95), width=1)
    cc = 28
    for (cx, cy, sx, sy) in [(42, 42, 1, 1), (W - 42, 42, -1, 1), (42, H - 42, 1, -1), (W - 42, H - 42, -1, -1)]:
        dc.line([(cx, cy + sy * cc), (cx, cy), (cx + sx * cc, cy)], fill=(232, 204, 140, 240), width=5)
    cover_path = TMP_DIR / "bg_cover.png"
    cover.save(cover_path, format="PNG")
    return cover_path, inner_path


def set_bg(slide, img_path: Path):
    slide.shapes.add_picture(str(img_path), Inches(0), Inches(0), width=Inches(13.333), height=Inches(7.5))


def add_rect(slide, x, y, w, h, fill=C_CARD, line=C_GOLD, line_w=0.8):
    sh = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    if fill is not None:
        sh.fill.solid()
        sh.fill.fore_color.rgb = fill
    else:
        sh.fill.background()
    if line is not None:
        sh.line.color.rgb = line
        sh.line.width = Pt(line_w)
    else:
        sh.line.fill.background()
    sh.shadow.inherit = False
    return sh


def add_text(slide, x, y, w, h, text, size=14, color=C_INK, bold=False, font=FONT_SANS,
             align=PP_ALIGN.LEFT, valign=MSO_ANCHOR.TOP, line_spacing=1.22):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    tf.vertical_anchor = valign
    for idx, line in enumerate(text.split("\n")):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = line_spacing
        r = p.add_run()
        r.text = line
        r.font.name = font
        r.font.size = Pt(size)
        r.font.bold = bold
        r.font.color.rgb = color
    return tb


def add_bullets(slide, x, y, w, h, items, size=12.5, color=C_INK, accent=C_GOLD_B, space_after=5):
    """items: list of (bold_prefix, body_text)"""
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    for idx, (head, body) in enumerate(items):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.space_after = Pt(space_after)
        p.line_spacing = 1.24
        r0 = p.add_run()
        r0.text = "▪ "
        r0.font.name = FONT_SANS
        r0.font.size = Pt(size)
        r0.font.bold = True
        r0.font.color.rgb = accent
        if head:
            r1 = p.add_run()
            r1.text = head
            r1.font.name = FONT_SANS
            r1.font.size = Pt(size)
            r1.font.bold = True
            r1.font.color.rgb = accent
        r2 = p.add_run()
        r2.text = body
        r2.font.name = FONT_SANS
        r2.font.size = Pt(size)
        r2.font.color.rgb = color
    return tb


def add_header(slide, num_str: str, title: str, subtitle: str, page_no: int):
    """统一内页黛青漆金页眉 + 页码角标"""
    # 朱砂编号印
    add_rect(slide, 0.44, 0.34, 0.46, 0.46, fill=C_RED_DK, line=C_GOLD_B, line_w=1.0)
    add_text(slide, 0.44, 0.34, 0.46, 0.46, num_str, size=13, color=C_WHITE, bold=True,
             font=FONT_MONO, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
    # 主标题与副标题
    add_text(slide, 1.02, 0.30, 9.6, 0.44, title, size=23, color=C_GOLD_B, bold=True, font=FONT_SERIF)
    add_text(slide, 1.02, 0.69, 9.8, 0.25, subtitle, size=10.5, color=C_MUTED)
    # 右上作品名 + 页码
    add_text(slide, 10.6, 0.36, 2.3, 0.28, "珞珈舆图 · 硅基微城", size=10.5, color=C_GOLD,
             bold=True, font=FONT_SERIF, align=PP_ALIGN.RIGHT)
    add_text(slide, 10.6, 0.62, 2.3, 0.24, f"P{page_no:02d} / 10", size=10, color=C_MUTED,
             font=FONT_MONO, align=PP_ALIGN.RIGHT)


def add_framed_image(slide, img_path: Path, x, y, w, h, caption: str = "", crop_box=None):
    """带泥金装裱框 + 保持原图宽高比无变形嵌入高清截图。"""
    cap_h = 0.28 if caption else 0.0
    box_h = h - cap_h
    add_rect(slide, x, y, w, h, fill=C_CARD_DARK, line=C_GOLD, line_w=1.1)

    if img_path.exists():
        use_path = img_path
        if crop_box is not None:
            im = Image.open(img_path)
            iw, ih = im.size
            cb = (int(crop_box[0] * iw), int(crop_box[1] * ih), int(crop_box[2] * iw), int(crop_box[3] * ih))
            cropped = im.crop(cb)
            use_path = TMP_DIR / f"crop_{img_path.stem}_{int(x*100)}_{int(y*100)}.png"
            cropped.save(use_path, format="PNG")
        with Image.open(use_path) as im:
            iw, ih = im.size
        pad = 0.05
        avail_w = w - pad * 2
        avail_h = box_h - pad * 2
        img_ratio = iw / ih
        box_ratio = avail_w / avail_h
        if img_ratio > box_ratio:
            dw = avail_w
            dh = avail_w / img_ratio
        else:
            dh = avail_h
            dw = avail_h * img_ratio
        px = x + pad + (avail_w - dw) / 2
        py = y + pad + (avail_h - dh) / 2
        slide.shapes.add_picture(str(use_path), Inches(px), Inches(py), width=Inches(dw), height=Inches(dh))
    else:
        add_text(slide, x, y, w, box_h, f"[待生成截图 {img_path.name}]", size=11, color=C_MUTED,
                 align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    if caption:
        add_rect(slide, x + 0.02, y + box_h, w - 0.04, cap_h - 0.02, fill=C_BG, line=None)
        add_text(slide, x + 0.08, y + box_h + 0.02, w - 0.16, cap_h - 0.04, caption,
                 size=9.5, color=C_GOLD_B, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)


def add_card(slide, x, y, w, h, title: str, accent=C_GOLD, fill=C_CARD):
    add_rect(slide, x, y, w, h, fill=fill, line=C_GOLD, line_w=0.8)
    add_rect(slide, x, y, 0.07, h, fill=accent, line=None)
    if title:
        add_text(slide, x + 0.16, y + 0.10, w - 0.24, 0.32, title, size=13.5, color=C_GOLD_B, bold=True, font=FONT_SERIF)
        add_rect(slide, x + 0.16, y + 0.43, w - 0.30, 0.015, fill=C_GOLD, line=None)


def build_ppt():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cover_bg, inner_bg = make_master_backgrounds()

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    # =========================================================================
    # P1 · 封面页
    # =========================================================================
    s1 = prs.slides.add_slide(blank)
    set_bg(s1, cover_bg)

    # 中央朱砂篆印
    add_rect(s1, 6.26, 1.15, 0.82, 0.82, fill=C_RED_DK, line=C_GOLD_B, line_w=1.8)
    add_rect(s1, 6.33, 1.22, 0.68, 0.68, fill=None, line=C_WHITE, line_w=0.7)
    add_text(s1, 6.26, 1.15, 0.82, 0.82, "珞珈", size=21, color=C_WHITE, bold=True,
             font=FONT_SERIF, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    # 赛事标签条
    add_rect(s1, 4.35, 2.22, 4.63, 0.40, fill=C_PANEL, line=C_GOLD, line_w=1.0)
    add_text(s1, 4.35, 2.22, 4.63, 0.40, "2026 武汉大学数智马拉松大赛 · 参赛作品",
             size=13, color=C_GOLD_B, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    # 主标题与副标题
    add_text(s1, 0.9, 2.84, 11.53, 1.05, "珞珈舆图 · 硅基微城", size=50, color=C_GOLD_B,
             bold=True, font=FONT_SERIF, align=PP_ALIGN.CENTER)
    add_text(s1, 1.2, 3.86, 10.93, 0.50,
             "SiliconCampus — 武汉大学一校五区多模型群体动力学推演沙盒",
             size=20, color=C_INK, bold=True, align=PP_ALIGN.CENTER)

    # 泥金分割线
    add_rect(s1, 4.4, 4.52, 4.53, 0.025, fill=C_GOLD, line=None)

    # 4 枚核心特征徽章
    tags = ["WGS84 一校五区测绘", "千里江山漆金重彩美工", "500人 HK-SEIR 动力学", "武大平台四路多模型协同"]
    for idx, tg in enumerate(tags):
        bx = 1.48 + idx * 2.66
        add_rect(s1, bx, 4.86, 2.46, 0.44, fill=C_CARD, line=C_GOLD, line_w=0.9)
        add_text(s1, bx, 4.86, 2.46, 0.44, tg, size=11.5, color=C_INK, bold=True,
                 align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    # 底部学院与链接信息
    add_text(s1, 1.2, 5.76, 10.93, 0.36,
             "申报单位：武汉大学 · 国家网络安全学院     |     零 Token 默认可玩 · 原生支持多模型实时路由",
             size=12.5, color=C_SUB, align=PP_ALIGN.CENTER)
    add_text(s1, 1.2, 6.20, 10.93, 0.34,
             "在线演示：https://deteluo-coder.github.io/silicon-campus/     ·     开源仓库：github.com/deteluo-coder/silicon-campus",
             size=11, color=C_GOLD, font=FONT_MONO, align=PP_ALIGN.CENTER)

    # =========================================================================
    # P2 · 使用场景与现实痛点
    # =========================================================================
    s2 = prs.slides.add_slide(blank)
    set_bg(s2, inner_bg)
    add_header(s2, "01", "使用场景与痛点：为什么武大需要一座数字预演沙盒？",
               "从“上线后挨骂、辟谣已传遍”的被动救火，跃迁至“落地前先在硅基珞珈跑一遍”的数智预演", 2)

    pains = [
        ("痛点一 · 新规缺乏落地前压力测试", C_RED,
         "图书馆占座新规、大模型论文日志规范、樱花季限流等跨区政策，往往因忽视五大学部作息差异与通勤距离，上线后才暴露执行反弹。"),
        ("痛点二 · 突发网安谣言难以量化阻断", C_OCHRE,
         "深夜校园墙疯传“选课数据泄露+钓鱼短链”等社工谣言时，缺乏跨校区传播热力、极化度与有效再生数 Rt 演化的预判手段。"),
        ("痛点三 · 传统 AI 工具止步于单人对话框", C_CYAN,
         "常规问答式大模型只能生成单篇建议，无法模拟数百名异质师生在真实空间潮汐与社交网络中的群体涌现与意见极化。"),
    ]
    for i, (pt, acc, desc) in enumerate(pains):
        cy = 1.24 + i * 1.92
        add_card(s2, 0.52, cy, 6.05, 1.72, pt, accent=acc)
        add_text(s2, 0.72, cy + 0.54, 5.68, 1.05, desc, size=12.5, color=C_INK, line_spacing=1.35)

    # 右侧：破局思路 + 4 套武大真实剧本
    add_card(s2, 6.86, 1.24, 5.95, 2.36, "破局方案：把大模型升维为活体校园社会实验室", accent=C_JADE, fill=C_PANEL)
    add_bullets(s2, 7.06, 1.78, 5.58, 1.72, [
        ("投放政策/传闻：", "一键向文理、工学、信息、医学及东西湖网安基地五区播发；"),
        ("观察潮汐演化：", "实时观测 150~500 名师生沿真实路网通行、跨区辩论与情绪分化；"),
        ("反事实干预验证：", "随时下发修订补丁或联合辟谣，用曲线拐点量化验证治理成效。"),
    ], size=12.2, space_after=6)

    add_card(s2, 6.86, 3.82, 5.95, 2.98, "内置四套武汉大学真实语境推演案卷", accent=C_GOLD)
    scenarios = [
        ("卷壹 · 跨区馆藏治理", "五馆联动「20分钟离座扫码释放 + 信用分」新规与饭点弹性微调"),
        ("卷贰 · 网安舆情阻断", "校园墙疯传「选课库泄露 + 境外钓鱼短链」，35km 外网安基地硬核溯源"),
        ("卷叁 · 数智学术规范", "课程论文开放大模型辅助，强制全量对话日志 vs 隐私脱敏声明卡"),
        ("卷肆 · 五区交通民生", "樱花季限流与跨学部校巴/网安基地班车调整的多方博弈平衡"),
    ]
    for idx, (st, sd) in enumerate(scenarios):
        sy = 4.34 + idx * 0.58
        add_rect(s2, 7.08, sy, 1.78, 0.44, fill=C_CARD_DARK, line=C_GOLD, line_w=0.7)
        add_text(s2, 7.08, sy, 1.78, 0.44, st, size=10.5, color=C_GOLD_B, bold=True,
                 align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        add_text(s2, 8.96, sy + 0.02, 3.72, 0.44, sd, size=10.8, color=C_SUB, valign=MSO_ANCHOR.MIDDLE)

    # =========================================================================
    # P3 · 作品定位与空间测绘破局（全幅大舆图）
    # =========================================================================
    s3 = prs.slides.add_slide(blank)
    set_bg(s3, inner_bg)
    add_header(s3, "02", "空间与美学破局：《千里江山》博物级一校五区真实舆图",
               "告别 AI 廉价赛博风与纯白简陋几何块，以 WGS84 测绘级精度与黛青漆金装裱重构数字武大", 3)

    add_framed_image(s3, SHOT_DIR / "01_overview_xuan.png", 0.50, 1.22, 8.85, 5.75,
                     "实机总览：深黛青松烟大漆外框 × 西北 315° 立体青绿晕渲古绢舆图 × 东西湖网安基地独立分幅")

    kpis = [
        ("一校五区", "WGS84 实景坐标 + 35km 飞地分幅", C_JADE,
         "完整映射文理、工学、信息、医学四学部与东西湖国家网安基地，支持五区分块平滑变焦与三级语义 LOD。"),
        ("315° 立体晕渲", "预烘焙山体光影 × 东湖三层水深", C_GOLD,
         "NumPy + Pillow 离线生成珞珈山/狮子山立体晕渲与熟绢肌理，辅以东湖三层水色、常绿阔叶林与校外城市街廓。"),
        ("500 人 60fps", "双层混合 ABM × 默认 0 Token", C_CYAN,
         "18 位领航代表与最高 482 名 TypedArray 学生协同运行；未填 API Key 时本地引擎零成本满血推演。"),
    ]
    for i, (big, sub, acc, txt) in enumerate(kpis):
        ky = 1.22 + i * 1.97
        add_rect(s3, 9.56, ky, 3.30, 1.81, fill=C_CARD, line=C_GOLD, line_w=0.9)
        add_rect(s3, 9.56, ky, 3.30, 0.06, fill=acc, line=None)
        add_text(s3, 9.72, ky + 0.14, 2.98, 0.42, big, size=21, color=C_GOLD_B, bold=True, font=FONT_SERIF)
        add_text(s3, 9.72, ky + 0.54, 2.98, 0.26, sub, size=10.5, color=acc, bold=True)
        add_text(s3, 9.72, ky + 0.84, 2.98, 0.90, txt, size=10.8, color=C_SUB, line_spacing=1.26)

    # =========================================================================
    # P4 · 核心功能全景：先绘后贴图注图例 + 四级真实路网 + 小白车
    # =========================================================================
    s4 = prs.slides.add_slide(blank)
    set_bg(s4, inner_bg)
    add_header(s4, "03", "核心功能精雕：先绘后贴图注图例 × 四级路网防乱窜",
               "16+ 类 4x 超采样手绘图元地图/图例同源复用，全源 Dijkstra 寻路与 4 辆武大小白车有序巡航", 4)

    # 上排三张实机放大特写（精准裁剪中央画布核心区域，展示惊人美工细节！）
    add_framed_image(s4, SHOT_DIR / "02_legend_full.png", 0.50, 1.22, 3.98, 3.62,
                     "先绘后贴：东北角《图注图例》全览与地图 100% 同源",
                     crop_box=(0.45, 0.13, 0.78, 0.88))
    add_framed_image(s4, SHOT_DIR / "03_wenli_closeup.png", 4.67, 1.22, 4.00, 3.62,
                     "文理学部特写：老图、老斋舍百步梯、樱花大道与斑马线",
                     crop_box=(0.20, 0.14, 0.73, 0.92))
    add_framed_image(s4, SHOT_DIR / "04_cyber_base.png", 8.86, 1.22, 3.97, 3.62,
                     "东西湖网安基地：竹简馆、圆堡土楼与晴雨空中连廊",
                     crop_box=(0.21, 0.14, 0.72, 0.92))

    # 下排三张功能详解卡片
    feats = [
        ("先绘后贴 · 16+ 类 4x 超采样精绘图元", C_GOLD, [
            ("古建地标：", "老图重檐八角鎏金宝顶、老斋舍四栋连体百步梯、国立武大六柱牌坊；"),
            ("现代场馆：", "万林折面巨石、九一二八道跑道、凌波门栈桥、竹简馆与双环土楼。"),
        ]),
        ("四级真实路网 · 严禁小人穿楼越湖乱窜", C_JADE, [
            ("五类截面：", "沥青主干道虚线、林荫大道斑马线、石阶横纹、八一路地下通道与空中连廊；"),
            ("靠右分道：", "全源 Dijkstra O(1) 查表，师生沿行进方向右侧人行道有序分道通行。"),
        ]),
        ("武大“小白车”环线 + 智能路名悬停", C_RED, [
            ("校巴节律：", "4 辆象牙白琉璃绿小白车沿跨学部大环线巡航并在 8 大站点微停；"),
            ("互动测绘：", "鼠标悬停任意道路或地标即鎏金高亮，弹出真实路名与建筑铭签。"),
        ]),
    ]
    for i, (ft, acc, blts) in enumerate(feats):
        fx = 0.50 + i * 4.18
        add_card(s4, fx, 5.04, 3.98, 1.98, ft, accent=acc)
        add_bullets(s4, fx + 0.14, 5.54, 3.74, 1.40, blts, size=10.8, space_after=5)

    # =========================================================================
    # P5 · AI 使用方式（核心加分页）：武大大模型平台四路多模型协同
    # =========================================================================
    s5 = prs.slides.add_slide(blank)
    set_bg(s5, inner_bg)
    add_header(s5, "04", "AI 使用方式：武汉大学大模型平台四路异质模型协同",
               "依角色认知人格差异化路由 4 路大模型，以「混合双层 + 默认零消耗」兼顾推理深度与演示零风险", 5)

    # 左侧：四路多模型认知槽位卡片
    add_card(s5, 0.50, 1.22, 6.22, 4.12, "四路异质认知模型路由矩阵（OpenAI 兼容统一网关）", accent=C_JADE, fill=C_PANEL)
    slots = [
        ("甲 · 实证核查槽", "DeepSeek-R1", C_CYAN, "网安陈墨白 / 法学沈清和 / 计算机林知远 / 临床白杏林 —— 擅长域名溯源、程序正义与证据推理"),
        ("乙 · 公共传播槽", "Qwen2.5-72B", C_JADE, "新传苏念樱 / 权益部许星河 / AI院顾言之 —— 擅长提炼跨区共识、公共议程设置与折中微调"),
        ("丙 · 群体共鸣槽", "GLM-4-Plus", C_RED, "水院陆燃 / 考研周卷卷 / 樱园唐小满 / 圆堡方圆 —— 精准刻画一线体感、共情与情绪放大"),
        ("丁 · 博弈综述槽", "DeepSeek-V3", C_OCHRE, "弘毅赵明轩 / 遥感叶知微 / 隐私秦溯光 + 总控 —— 机制漏洞洞察与结构化复盘报告总纂"),
    ]
    for idx, (sname, model, col, desc) in enumerate(slots):
        sy = 1.76 + idx * 0.86
        add_rect(s5, 0.70, sy, 5.82, 0.76, fill=C_CARD_DARK, line=col, line_w=0.9)
        add_rect(s5, 0.70, sy, 0.08, 0.76, fill=col, line=None)
        add_text(s5, 0.88, sy + 0.05, 2.6, 0.28, sname, size=12, color=C_GOLD_B, bold=True)
        add_rect(s5, 4.72, sy + 0.07, 1.66, 0.26, fill=C_PANEL, line=col, line_w=0.8)
        add_text(s5, 4.72, sy + 0.07, 1.66, 0.26, model, size=9.5, color=col, bold=True,
                 font=FONT_MONO, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        add_text(s5, 0.88, sy + 0.36, 5.52, 0.36, desc, size=10.2, color=C_SUB)

    # 左下：AI 工程化双亮点
    add_card(s5, 0.50, 5.52, 6.22, 1.50, "安全代理与 AI 辅助工程双闭环", accent=C_GOLD)
    add_bullets(s5, 0.68, 6.02, 5.90, 0.94, [
        ("零消耗 + 密钥零泄露：", "默认本地引擎 0 Token 运行；Live 模式经 Python 代理隐藏 .env 密钥并容错 DeepSeek <think> 标签。"),
        ("Skill 驱动 AI Coding：", "全流程沉淀 6 套可复用领域 Skill，指导 AI 完成空间测绘、精绘图元、路网寻路与端到端回归验收。"),
    ], size=10.6, space_after=4)

    # 右侧：实机多模型路由配置截图 + 模型效能计量说明
    add_framed_image(s5, SHOT_DIR / "05_multimodel_router.png", 6.94, 1.22, 5.88, 4.12,
                     "实机界面：武汉大学大模型服务平台四路路由配置与连通性核验弹窗",
                     crop_box=(0.27, 0.14, 0.73, 0.86))
    add_card(s5, 6.94, 5.52, 5.88, 1.50, "为什么用“双层混合”而非 500 人全调 LLM？", accent=C_RED)
    add_bullets(s5, 7.12, 6.02, 5.56, 0.94, [
        ("降本 96% 以上：", "仅 18 位关键领航代表调用多模型语义推理，482 名学生由本地向量化 HK-SEIR 驱动。"),
        ("实时可观测：", "右栏同步计量各模型槽位调用数、Token 消耗、响应延迟与有效跨群说服人次。"),
    ], size=10.6, space_after=4)

    # =========================================================================
    # P6 · 核心运行效果实测对比（《网安钓鱼谣言》阻断实战）
    # =========================================================================
    s6 = prs.slides.add_slide(blank)
    set_bg(s6, inner_bg)
    add_header(s6, "05", "核心运行效果：《网安钓鱼谣言》跨区传播与一键阻断实测",
               "真实复现“深夜选课数据泄露+钓鱼短链”引发本部恐慌、网安基地率先识破与联合辟谣拐点反转全过程", 6)

    add_framed_image(s6, SHOT_DIR / "06_rumor_wall.png", 0.50, 1.22, 6.04, 3.68,
                     "【干预前】五区同步分化：本部恐慌扩散，35km 外网安基地率先发帖拆穿 .top 钓鱼域名")
    add_framed_image(s6, SHOT_DIR / "07_intervention_reversal.png", 6.78, 1.22, 6.04, 3.68,
                     "【干预后】下发联合溯源通告：朱砂辟谣涟漪扩散，「干预」拐点后理性曲线强势拉升")

    # 底部：左两块量化亮点 + 右一块大脑透视私聊小图
    add_card(s6, 0.50, 5.08, 4.10, 1.94, "跨区空间异质性与拐点反转", accent=C_JADE)
    add_bullets(s6, 0.68, 5.58, 3.78, 1.38, [
        ("空间分化真实：", "东西湖网安基地初始理性率显著领先，本部与杏园易受匿名截图恐慌扰动；"),
        ("干预立竿见影：", "下发「域名 WHOIS 溯源辟谣」后，Rt 有效再生数回落，SEIR 免疫核实态跃升。"),
    ], size=10.6, space_after=5)

    add_card(s6, 4.78, 5.08, 3.86, 1.94, "一对一代表大脑透视与深谈", accent=C_OCHRE)
    add_bullets(s6, 4.96, 5.58, 3.54, 1.38, [
        ("白盒可解释：", "点击任意代表名章，实时透视立场刻度、内心独白与逐轮记忆时间线；"),
        ("实时互动说服：", "调研员可直接对话陈墨白等代表，现场验证论据对其立场的真实撬动。"),
    ], size=10.6, space_after=5)

    add_framed_image(s6, SHOT_DIR / "08_leader_inspector.png", 8.82, 5.08, 4.00, 1.94,
                     "实机特写：国家网安学院陈墨白大脑透视与私聊",
                     crop_box=(0.76, 0.11, 0.995, 0.56))

    # =========================================================================
    # P7 · 群体动力学算法与全栈技术架构
    # =========================================================================
    s7 = prs.slides.add_slide(blank)
    set_bg(s7, inner_bg)
    add_header(s7, "06", "算法内核与技术架构：数学严谨性与零依赖工程美学",
               "将复杂社会计算模型压缩至浏览器毫秒级实时求解，一键输出决策级 Markdown 复盘案卷", 7)

    # 左半：数学模型卡片
    add_card(s7, 0.50, 1.22, 6.08, 5.78, "耦合 HK-SEIR 网络动力学与实时宏观指标体系", accent=C_CYAN, fill=C_PANEL)
    algo_blocks = [
        ("1. 双层耦合传播拓扑（线下潮汐 × 线上跨区）", C_JADE,
         "• 线下共现层：O(N) 空间网格哈希（72px 单元格 + 9 宫格邻域检索），消除 O(N²) 性能瓶颈；\n• 线上校园墙层：Barabási-Albert 无标度网络，每位学生关注 2~3 位跨学部 KOL，实现 35km 瞬时共振。"),
        ("2. 情绪耦合 Hegselmann-Krause (HK) 有限信任演化", C_GOLD,
         "• 动态信任窗 εᵢ(t) = ε₀ · (1 + 0.35 · arousalᵢ)，仅当 |sᵢ - sⱼ| ≤ εᵢ 时按影响力加权融合；\n• 图书馆与凌波门场域自动平复情绪唤醒度，真实模拟物理空间对理性讨论的锚定作用。"),
        ("3. SEIR 状态机 + 三大数理观测指标", C_RED,
         "• 易感(S) → 潜伏(E) → 主动扩散(I) → 理性免疫(R)，支持全校/定向学部/定向 KOL 三类干预；\n• 实时解算 Esteban-Ray 群体极化度 P、香农观点熵 H 与有效再生数 Rt，一目了然评估风险。"),
    ]
    for i, (at, col, body) in enumerate(algo_blocks):
        ay = 1.78 + i * 1.68
        add_rect(s7, 0.72, ay, 5.64, 1.52, fill=C_CARD_DARK, line=col, line_w=0.8)
        add_text(s7, 0.88, ay + 0.08, 5.32, 0.30, at, size=12, color=col, bold=True)
        add_text(s7, 0.88, ay + 0.42, 5.32, 1.02, body, size=10.6, color=C_INK, line_spacing=1.28)

    # 右上：4 层极简架构图
    add_card(s7, 6.80, 1.22, 6.02, 2.98, "零构建、零外部前端依赖的四层工程架构", accent=C_GOLD)
    layers = [
        ("渲染与交互层", C_GOLD, "60fps Canvas 2D · 离屏地形烘焙 · 4x Sprite Atlas · 纯 SVG 曲线/拓扑"),
        ("群体动力学层", C_JADE, "Float32Array 内存布局 · 全源 Dijkstra 路网 · 靠右分道 · 小白车状态机"),
        ("多模型认知层", C_CYAN, "4 路 OpenAI 兼容调度 · 异步队列防抖 · 本地零 Token 语料无缝降级"),
        ("部署与安全层", C_RED, "Python 3 零依赖代理（CORS+密钥隔离）· GitHub Pages 纯静态一键直达"),
    ]
    for i, (ln, col, ld) in enumerate(layers):
        ly = 1.74 + i * 0.58
        add_rect(s7, 7.00, ly, 1.56, 0.46, fill=C_CARD_DARK, line=col, line_w=1.0)
        add_text(s7, 7.00, ly, 1.56, 0.46, ln, size=10.5, color=col, bold=True,
                 align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        add_rect(s7, 8.64, ly, 3.98, 0.46, fill=C_PANEL, line=C_GOLD, line_w=0.5)
        add_text(s7, 8.74, ly, 3.80, 0.46, ld, size=10.0, color=C_SUB, valign=MSO_ANCHOR.MIDDLE)

    # 右下：一键推演复盘报告实机截图
    add_framed_image(s7, SHOT_DIR / "09_report_modal.png", 6.80, 4.38, 6.02, 2.62,
                     "实机效果：一键汇编含五区对照表、KOL 排行与四路模型能耗的 Markdown 决策报告",
                     crop_box=(0.25, 0.06, 0.75, 0.72))

    # =========================================================================
    # P8 · 开发迭代历程（v0.1 -> v1.0 -> v2.0 -> v3.0）
    # =========================================================================
    s8 = prs.slides.add_slide(blank)
    set_bg(s8, inner_bg)
    add_header(s8, "07", "开发迭代历程：从 10 人原型到博物级五区沙盒的三次自我重构",
               "面对“空间失真、审美模板化、美工简陋、小人乱窜”四大痛点，以领域 Skill 驱动三轮彻底迭代", 8)

    stages = [
        ("v1.0 · 原型验证期", "10 人抽象等距网格", C_MUTED, [
            ("跑通闭环：", "搭建零依赖 Python 多模型代理、校园墙与一键报告基础链路；"),
            ("自查痛点：", "抽象方格严重脱离武大真实格局；深蓝赛博风模板感重；10 人无法涌现群体规律。"),
        ]),
        ("v2.0 · 空间与算法重构", "一校五区 × 500 人 HK-SEIR", C_CYAN, [
            ("沉淀 3 套 Skill：", "落地空间测绘、编辑图志 UI 与大规模 ABM 规范；"),
            ("核心跃升：", "WGS84 校核 29 地标 + 东西湖分幅飞地；升级 500 人混合动力学与 0 Token 双引擎。"),
        ]),
        ("v3.0 · 博物美工与防乱窜", "重彩青绿 × 四级真实路网", C_GOLD_B, [
            ("再补 3 套 Skill：", "离屏 4x 精绘图元、四级路网寻路与黛青大漆鎏金装裱；"),
            ("细节打磨：", "编写脚本消除 15 处压路冲突；全员靠右沿路行走 + 4 辆小白车；1440×900 浏览器零误差验收。"),
        ]),
    ]
    for i, (st, sub, acc, blts) in enumerate(stages):
        sx = 0.50 + i * 4.18
        add_card(s8, sx, 1.24, 3.98, 2.84, st, accent=acc, fill=C_PANEL if i == 2 else C_CARD)
        add_text(s8, sx + 0.16, 1.72, 3.68, 0.28, sub, size=11, color=acc, bold=True)
        add_bullets(s8, sx + 0.14, 2.04, 3.74, 1.94, blts, size=10.8, space_after=6)
        if i < 2:
            arr = s8.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(sx + 4.00), Inches(2.50), Inches(0.16), Inches(0.28))
            arr.fill.solid()
            arr.fill.fore_color.rgb = C_GOLD
            arr.line.fill.background()

    # 下半区：双画卷颜值展示 + 真实工程排障清单
    add_framed_image(s8, SHOT_DIR / "10_sumi_overview.png", 0.50, 4.28, 6.20, 2.74,
                     "v3.0 双画卷模式实机演示：一键切换「松烟碑拓卷」，兼顾暗光展演与古典审美")

    add_card(s8, 6.94, 4.28, 5.88, 2.74, "AI Coding 真实工程攻关与自动化验收记录", accent=C_JADE)
    add_bullets(s8, 7.12, 4.80, 5.56, 2.12, [
        ("拓扑防压路校验：", "编写 tools/check_layout.py 自动扫描 29 地标与 57 路段距离，清零 15 处建筑压路与入湖问题；"),
        ("深度思维链兼容：", "在 llmClient 中剥离 DeepSeek-R1 <think> 推理段并做 JSON 容错提取，确保长链解析零崩溃；"),
        ("浏览器自动化回归：", "在 1440×900 与 1600×900 视口逐项修复图例避让、比例尺留白、侧栏高度与单行对齐，实现 0 控制台报错。"),
    ], size=10.6, space_after=6)

    # =========================================================================
    # P9 · 个人贡献、反思与未来拓展
    # =========================================================================
    s9 = prs.slides.add_slide(blank)
    set_bg(s9, inner_bg)
    add_header(s9, "08", "个人贡献、反思总结与未来演进",
               "明确人机协同边界：人类主导问题洞察、武大场景校准与审美把关，AI 赋能高密度全栈实现", 9)

    add_card(s9, 0.50, 1.24, 6.04, 5.76, "个人主导贡献与人机协同分工", accent=C_GOLD, fill=C_PANEL)
    contrib = [
        ("1. 创意选题与网安跨学科融合", C_RED,
         "结合国家网络安全学院专业背景，提出将“政策预演 + 钓鱼谣言阻断 + 35km 飞地联防”融入校园微观社会实验室，打破传统单一对话工具局限。"),
        ("2. 武大一校五区地理与人文校核", C_JADE,
         "逐一核定樱顶老图、老斋舍百步梯、八一路过街地下通道、东湖南路、小白车环线及东西湖竹简馆/时尚圆堡等真实地标拓扑与 18 位师生人格设定。"),
        ("3. 三轮严格产品验收与审美决策", C_GOLD_B,
         "主动叫停初版“AI 模板感、纯白寡淡、建筑粗糙、小人乱窜”等问题，确立《千里江山》黛青漆金装裱与“先绘后贴图注图例”设计铁律。"),
        ("4. 开源交付与零门槛部署打磨", C_CYAN,
         "统筹开源仓库规范、密钥零泄露安全设计、GitHub Pages 在线直达部署以及 1080P 全流程演示视频与参赛材料整合。"),
    ]
    for i, (ct, col, desc) in enumerate(contrib):
        cy = 1.78 + i * 1.26
        add_rect(s9, 0.70, cy, 5.64, 1.14, fill=C_CARD_DARK, line=col, line_w=0.8)
        add_text(s9, 0.86, cy + 0.07, 5.32, 0.28, ct, size=11.8, color=col, bold=True)
        add_text(s9, 0.86, cy + 0.38, 5.32, 0.68, desc, size=10.4, color=C_INK, line_spacing=1.24)

    add_card(s9, 6.78, 1.24, 6.04, 2.74, "当前客观局限与诚实反思", accent=C_OCHRE)
    add_bullets(s9, 6.96, 1.76, 5.70, 2.12, [
        ("参数校准待实证：", "当前 HK 信任阈值与学部偏好基于校园调研经验设定，尚未接入真实匿名问卷统计标定；"),
        ("建筑覆盖粒度：", "已涵盖 29 座核心地标与主要干道，更细粒度的各学院楼宇与宿舍单体仍可持续扩充；"),
        ("在线态 API 限制：", "GitHub Pages 静态预览仅运行 0 Token 本地动力学引擎，完整四路实调需启动本地 Python 代理。"),
    ], size=10.8, space_after=7)

    add_card(s9, 6.78, 4.18, 6.04, 2.82, "未来演进路线图", accent=C_JADE)
    add_bullets(s9, 6.96, 4.70, 5.70, 2.18, [
        ("真实数据同化（Data Assimilation）：", "导入脱敏问卷与校内公开选课/图书馆入馆高峰统计，动态校准 500~2000 人潮汐作息；"),
        ("多策略自动寻优（Policy Auto-Tune）：", "引入大语言模型强化反思闭环，自动对比多组治理补丁并推荐极化度最低的帕累托最优细则；"),
        ("网安教学靶场联动：", "结合国家网安学院反诈与舆情安全课程，成为可交互的社工钓鱼传播攻防教学沙盒。"),
    ], size=10.8, space_after=7)

    # =========================================================================
    # P10 · 封底与致谢
    # =========================================================================
    s10 = prs.slides.add_slide(blank)
    set_bg(s10, cover_bg)

    add_rect(s10, 6.26, 1.15, 0.82, 0.82, fill=C_RED_DK, line=C_GOLD_B, line_w=1.8)
    add_rect(s10, 6.33, 1.22, 0.68, 0.68, fill=None, line=C_WHITE, line_w=0.7)
    add_text(s10, 6.26, 1.15, 0.82, 0.82, "完卷", size=20, color=C_WHITE, bold=True,
             font=FONT_SERIF, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    add_text(s10, 0.8, 2.26, 11.73, 0.90, "让每一项校园好政策，\n在落地前先在硅基珞珈跑一遍！",
             size=38, color=C_GOLD_B, bold=True, font=FONT_SERIF, align=PP_ALIGN.CENTER, line_spacing=1.22)

    add_rect(s10, 4.6, 3.86, 4.13, 0.025, fill=C_GOLD, line=None)

    # 双体验信息卡（在线访问 + 开源代码仓库）
    add_card(s10, 1.45, 4.24, 5.00, 1.48, "在线零部署直接体验（0 Token）", accent=C_JADE, fill=C_PANEL)
    add_text(s10, 1.65, 4.78, 4.64, 0.34, "https://deteluo-coder.github.io/silicon-campus/",
             size=11.5, color=C_GOLD_B, bold=True, font=FONT_MONO)
    add_text(s10, 1.65, 5.16, 4.64, 0.42, "浏览器打开即玩：五区切换 · 图注全览 · 500 人沿路演化 · 干预拐点",
             size=10.5, color=C_SUB)

    add_card(s10, 6.88, 4.24, 5.00, 1.48, "完整开源仓库与本地多模型启动", accent=C_RED, fill=C_PANEL)
    add_text(s10, 7.08, 4.78, 4.64, 0.34, "https://github.com/deteluo-coder/silicon-campus",
             size=11.5, color=C_GOLD_B, bold=True, font=FONT_MONO)
    add_text(s10, 7.08, 5.16, 4.64, 0.42, "双击 start.bat 一键启动本地代理，支持无缝接入武大大模型平台 API",
             size=10.5, color=C_SUB)

    add_text(s10, 1.0, 6.18, 11.33, 0.42,
             "敬请评审老师审阅随附 1080P 实机演示讲解视频  ·  鸣谢武汉大学数智马拉松与武汉大学大模型服务平台",
             size=12.5, color=C_SUB, align=PP_ALIGN.CENTER)

    out_pptx = OUT_DIR / "SiliconCampus_珞珈舆图_参赛演示.pptx"
    prs.save(str(out_pptx))
    size_mb = out_pptx.stat().st_size / (1024 * 1024)
    print("=" * 64)
    print(f"[DONE] 10-page PPT generated: {out_pptx}")
    print(f"       Slides: {len(prs.slides)}  |  Size: {size_mb:.2f} MB (limit 50 MiB)")
    print("=" * 64)


if __name__ == "__main__":
    build_ppt()
