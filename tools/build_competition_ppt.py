# -*- coding: utf-8 -*-
"""
《珞珈舆图 · 硅基微城 (SiliconCampus)》10 页参赛演示 PPT 生成器（通俗易懂 + 硬核递进版）
结构策略：「前 6 页大白话讲清是什么、3 步怎么用、界面看图指路与实战故事；后 4 页展现硬核技术、迭代与贡献」
视觉风格：与作品一脉相承的「千里江山 · 黛青大漆鎏金装裱」（16:9 宽屏，10 页）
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
    d.rectangle([28, 28, W - 28, H - 28], outline=(200, 162, 90, 145), width=2)
    d.rectangle([38, 38, W - 38, H - 38], outline=(200, 162, 90, 62), width=1)
    c = 22
    for (cx, cy, sx, sy) in [(28, 28, 1, 1), (W - 28, 28, -1, 1), (28, H - 28, 1, -1), (W - 28, H - 28, -1, -1)]:
        d.line([(cx, cy + sy * c), (cx, cy), (cx + sx * c, cy)], fill=(232, 204, 140, 220), width=4)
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
    add_rect(slide, 0.44, 0.34, 0.46, 0.46, fill=C_RED_DK, line=C_GOLD_B, line_w=1.0)
    add_text(slide, 0.44, 0.34, 0.46, 0.46, num_str, size=13, color=C_WHITE, bold=True,
             font=FONT_MONO, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
    add_text(slide, 1.02, 0.30, 9.6, 0.44, title, size=23, color=C_GOLD_B, bold=True, font=FONT_SERIF)
    add_text(slide, 1.02, 0.69, 9.8, 0.25, subtitle, size=10.5, color=C_MUTED)
    add_text(slide, 10.6, 0.36, 2.3, 0.28, "珞珈舆图 · 硅基微城", size=10.5, color=C_GOLD,
             bold=True, font=FONT_SERIF, align=PP_ALIGN.RIGHT)
    add_text(slide, 10.6, 0.62, 2.3, 0.24, f"P{page_no:02d} / 10", size=10, color=C_MUTED,
             font=FONT_MONO, align=PP_ALIGN.RIGHT)


def add_framed_image(slide, img_path: Path, x, y, w, h, caption: str = "", crop_box=None):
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
    # P1 · 封面页（第一眼大白话看懂定位）
    # =========================================================================
    s1 = prs.slides.add_slide(blank)
    set_bg(s1, cover_bg)

    add_rect(s1, 6.26, 1.10, 0.82, 0.82, fill=C_RED_DK, line=C_GOLD_B, line_w=1.8)
    add_rect(s1, 6.33, 1.17, 0.68, 0.68, fill=None, line=C_WHITE, line_w=0.7)
    add_text(s1, 6.26, 1.10, 0.82, 0.82, "珞珈", size=21, color=C_WHITE, bold=True,
             font=FONT_SERIF, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    add_rect(s1, 4.35, 2.16, 4.63, 0.40, fill=C_PANEL, line=C_GOLD, line_w=1.0)
    add_text(s1, 4.35, 2.16, 4.63, 0.40, "2026 武汉大学数智马拉松大赛 · 参赛作品",
             size=13, color=C_GOLD_B, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    add_text(s1, 0.9, 2.76, 11.53, 1.02, "珞珈舆图 · 硅基微城", size=50, color=C_GOLD_B,
             bold=True, font=FONT_SERIF, align=PP_ALIGN.CENTER)
    add_text(s1, 0.9, 3.80, 11.53, 0.56,
             "给武汉大学造一座“政策与舆情模拟试验田”——新规上线前，先让 500 位 AI 师生跑一遍",
             size=18.5, color=C_INK, bold=True, align=PP_ALIGN.CENTER)

    add_rect(s1, 4.4, 4.50, 4.53, 0.025, fill=C_GOLD, line=None)

    tags = ["真实还原武大五个校区", "点点按钮 3 步直接上手", "500 位 AI 师生互动推演", "0 元默认可玩 · 兼容大模型"]
    for idx, tg in enumerate(tags):
        bx = 1.38 + idx * 2.70
        add_rect(s1, bx, 4.84, 2.50, 0.44, fill=C_CARD, line=C_GOLD, line_w=0.9)
        add_text(s1, bx, 4.84, 2.50, 0.44, tg, size=11.5, color=C_INK, bold=True,
                 align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    add_text(s1, 1.2, 5.74, 10.93, 0.36,
             "申报单位：武汉大学 · 国家网络安全学院     |     网页打开即用，无需安装任何软件",
             size=12.5, color=C_SUB, align=PP_ALIGN.CENTER)
    add_text(s1, 1.2, 6.18, 10.93, 0.34,
             "在线试玩：https://deteluo-coder.github.io/silicon-campus/     ·     开源代码：github.com/deteluo-coder/silicon-campus",
             size=11, color=C_GOLD, font=FONT_MONO, align=PP_ALIGN.CENTER)

    # =========================================================================
    # P2 · 一句话看懂：它是干什么的？三步怎么用？（零门槛大白话导览）
    # =========================================================================
    s2 = prs.slides.add_slide(blank)
    set_bg(s2, inner_bg)
    add_header(s2, "01", "先说人话：这是干什么的？怎么用？",
               "零专业门槛 · 30 秒看懂这款武大专属的“校园政策与谣言模拟试验田”", 2)

    # 顶部通俗定位横幅
    add_rect(s2, 0.50, 1.20, 12.33, 1.14, fill=C_PANEL, line=C_GOLD_B, line_w=1.2)
    add_rect(s2, 0.50, 1.20, 0.12, 1.14, fill=C_JADE, line=None)
    add_text(s2, 0.78, 1.28, 11.85, 0.34,
             "一句话说清它是干什么的：把 500 位性格各异的“AI 武大同学”放进真实武大地图里，提前试跑校园新规和突发消息！",
             size=14.5, color=C_GOLD_B, bold=True)
    add_text(s2, 0.78, 1.66, 11.85, 0.62,
             "现实中，学校每次出新规定（比如查占座、改班车）常要“上线后才知道大家骂什么”；深夜校园墙传出假消息时，往往“还没辟谣就已经传遍全校”。\n"
             "有了这个网页沙盒，不管你是学校老师、学生会还是普通同学，都能像玩《模拟人生》一样，先在电脑里把消息扔进去预演一遍，提前找到最让大家满意的做法。",
             size=11.3, color=C_INK, line_spacing=1.28)

    # 中部：零门槛 3 步怎么用（大号清晰步骤卡）
    add_text(s2, 0.52, 2.48, 5.0, 0.32, "怎么用？打开网页只需 3 步：", size=14, color=C_GOLD_B, bold=True, font=FONT_SERIF)

    steps = [
        ("第一步", "扔进一个校园话题", C_JADE,
         "点左侧准备好的 4 个热门剧本（或者自己随便打字写一条新通知/传闻），按下绿色「钤印投放」按钮，系统马上把消息广播给全校五个校区。",
         "例：图书馆离座超 20 分钟自动清座并扣分"),
        ("第二步", "看 500 人反应，还能直接聊", C_OCHRE,
         "地图上的绿/黄/红小人（代表赞同/观望/反对）会沿真实校道边走边讨论；右边实时刷新「校园墙」热帖和五个学部的态度，点开任何学生代表都能直接私聊追问！",
         "例：问问医学生和考研党到底为什么反对"),
        ("第三步", "改规则发补丁，看风向反转", C_RED,
         "在左下角试着补一条人性化改进措施（或发辟谣通告），按下红色按钮！立刻看到地图由红转绿、右边曲线直接拐头向上，最后右上角一键导出总结报告。",
         "例：加上「午晚饭点放宽到 50 分钟」后好评暴涨"),
    ]
    for i, (num, stitle, acc, body, ex) in enumerate(steps):
        sx = 0.50 + i * 4.20
        add_rect(s2, sx, 2.86, 3.92, 2.74, fill=C_CARD, line=C_GOLD, line_w=0.9)
        add_rect(s2, sx, 2.86, 3.92, 0.08, fill=acc, line=None)
        # 步骤小徽章
        add_rect(s2, sx + 0.16, 3.04, 0.90, 0.32, fill=acc, line=None)
        add_text(s2, sx + 0.16, 3.04, 0.90, 0.32, num, size=11, color=C_BG, bold=True,
                 align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        add_text(s2, sx + 1.16, 3.03, 2.64, 0.34, stitle, size=14, color=C_GOLD_B, bold=True, font=FONT_SERIF)
        add_text(s2, sx + 0.16, 3.48, 3.60, 1.46, body, size=11.2, color=C_INK, line_spacing=1.28)
        # 底部大白话例子条
        add_rect(s2, sx + 0.14, 5.02, 3.64, 0.46, fill=C_CARD_DARK, line=acc, line_w=0.6)
        add_text(s2, sx + 0.22, 5.04, 3.48, 0.42, ex, size=10.0, color=acc, valign=MSO_ANCHOR.MIDDLE)

        if i < 2:
            arr = s2.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(sx + 3.96), Inches(4.06), Inches(0.20), Inches(0.32))
            arr.fill.solid()
            arr.fill.fore_color.rgb = C_GOLD_B
            arr.line.fill.background()

    # 底部：能测哪些武大身边事（4 个接地气场景卡）
    add_text(s2, 0.52, 5.74, 8.0, 0.28, "已内置 4 个武大师生最关心的日常剧本（开箱点一下就能试跑）：",
             size=11.5, color=C_SUB, bold=True)
    quick_cases = [
        ("占座怎么管？", "五馆离座 20 分钟扫码清座新规", C_JADE),
        ("谣言怎么拦？", "深夜“选课泄露”假链接防骗辟谣", C_RED),
        ("AI 论文怎么交？", "开放用 AI 但要交全量聊天记录", C_CYAN),
        ("赏樱怎么分流？", "樱花季限流与外校区班车平衡", C_OCHRE),
    ]
    for i, (qt, qd, acc) in enumerate(quick_cases):
        qx = 0.50 + i * 3.12
        add_rect(s2, qx, 6.08, 2.96, 0.90, fill=C_PANEL, line=C_GOLD, line_w=0.7)
        add_rect(s2, qx, 6.08, 0.07, 0.90, fill=acc, line=None)
        add_text(s2, qx + 0.16, 6.14, 2.70, 0.30, qt, size=12, color=C_GOLD_B, bold=True)
        add_text(s2, qx + 0.16, 6.46, 2.70, 0.44, qd, size=10.2, color=C_SUB)

    # =========================================================================
    # P3 · 看图秒懂界面：左控场、中看图、右看民意（大白话界面导览）
    # =========================================================================
    s3 = prs.slides.add_slide(blank)
    set_bg(s3, inner_bg)
    add_header(s3, "02", "界面长什么样？一张图看懂怎么操作",
               "摒弃花哨难懂的极客面板，采用《千里江山》国风画卷布局：左发指令、中看武大、右看民意", 3)

    add_framed_image(s3, SHOT_DIR / "01_overview_xuan.png", 0.50, 1.22, 8.85, 5.75,
                     "实机主界面：深黛青漆金外框衬托重彩青绿武大地图，支持在线打开即玩（默认 0 费用）")

    guide = [
        ("左栏 · 像导演一样控场", "选话题 · 调人数 · 发补救措施", C_JADE,
         "上半区选剧本或自己写通知点投放；中间可随时把人数从 150 调到 500 人、调 1~3 倍速；下半区随时发政策补丁或辟谣公告。"),
        ("中屏 · 会动的真实武大地图", "五个校区一键切换 · 放大看细节", C_GOLD,
         "按真实地理还原文理、工学、信息、医学和 35 公里外的东西湖网安基地；绿点赞同、黄点观望、红点反对，东北角自带手绘图例。"),
        ("右栏 · 实时民意与私聊窗", "看五个学部投票 · 刷校园墙 · 聊代表", C_CYAN,
         "第一页看五区分块支持率与曲线走势；第二页刷 18 位同学的「校园墙」热评；第三页点开任意代表直接发消息互动采访！"),
    ]
    for i, (big, sub, acc, txt) in enumerate(guide):
        ky = 1.22 + i * 1.97
        add_rect(s3, 9.56, ky, 3.30, 1.81, fill=C_CARD, line=C_GOLD, line_w=0.9)
        add_rect(s3, 9.56, ky, 3.30, 0.06, fill=acc, line=None)
        add_text(s3, 9.72, ky + 0.14, 2.98, 0.36, big, size=16.5, color=C_GOLD_B, bold=True, font=FONT_SERIF)
        add_text(s3, 9.72, ky + 0.52, 2.98, 0.26, sub, size=10.5, color=acc, bold=True)
        add_text(s3, 9.72, ky + 0.82, 2.98, 0.92, txt, size=10.6, color=C_SUB, line_spacing=1.26)

    # =========================================================================
    # P4 · 地图有多逼真？手绘图例、真实校道与武大小白车
    # =========================================================================
    s4 = prs.slides.add_slide(blank)
    set_bg(s4, inner_bg)
    add_header(s4, "03", "细节有多逼真？真实地标、看懂图例、小人不乱窜",
               "拒绝粗糙色块和穿墙乱跑：先手绘高清图例再贴到地图上，500 位师生和 4 辆小白车严格按校道通行", 4)

    add_framed_image(s4, SHOT_DIR / "02_legend_full.png", 0.50, 1.22, 3.98, 3.62,
                     "地图东北角自带《图注图例》全览：图标和地图长得一模一样",
                     crop_box=(0.45, 0.13, 0.78, 0.88))
    add_framed_image(s4, SHOT_DIR / "03_wenli_closeup.png", 4.67, 1.22, 4.00, 3.62,
                     "放大看文理学部：老图、老斋舍百步梯、樱花大道与斑马线",
                     crop_box=(0.20, 0.14, 0.73, 0.92))
    add_framed_image(s4, SHOT_DIR / "04_cyber_base.png", 8.86, 1.22, 3.97, 3.62,
                     "单独画框展示 35km 外网安基地：竹简图书馆、土楼圆堡与空中连廊",
                     crop_box=(0.21, 0.14, 0.72, 0.92))

    feats = [
        ("先画图例再上图 · 29 座武大真地标", C_GOLD, [
            ("一眼认出母校：", "精绘樱顶八角老图、老斋舍百步梯、国立武大牌坊、万林博物馆、九一二操场与凌波门栈桥；"),
            ("立体山水画感：", "离线烘焙珞珈山/狮子山光影、东湖深浅水色、樱花林与绿树，告别单调白底。"),
        ]),
        ("四级真实校道 · 彻底杜绝小人乱窜", C_JADE, [
            ("路网画到细节：", "区分八一路/东湖南路沥青虚线、林荫道斑马线、百步梯石阶、过街地下通道和空中连廊；"),
            ("守规矩靠右走：", "所有学生从楼门出发、沿最短校道靠右分道走，绝不穿墙、翻山或掉进东湖。"),
        ]),
        ("4 辆武大“小白车” + 鼠标指路提示", C_RED, [
            ("校园活起来了：", "4 辆象牙白绿腰线「小白车」沿跨学部环线匀速开行，到站自动微停上下客；"),
            ("边看边认路：", "鼠标移到任意一条路或一栋楼，自动高亮并弹出真实路名与建筑名字。"),
        ]),
    ]
    for i, (ft, acc, blts) in enumerate(feats):
        fx = 0.50 + i * 4.18
        add_card(s4, fx, 5.04, 3.98, 1.98, ft, accent=acc)
        add_bullets(s4, fx + 0.14, 5.54, 3.74, 1.40, blts, size=10.6, space_after=5)

    # =========================================================================
    # P5 · AI 怎么用？给不同性格师生配 4 种“AI 大脑”
    # =========================================================================
    s5 = prs.slides.add_slide(blank)
    set_bg(s5, inner_bg)
    add_header(s5, "04", "AI 怎么用？给不同性格的师生配 4 种专属大模型",
               "对接武汉大学大模型平台：18 位带头发言代表各司其职，同时支持“0 Token 免费本地模式”防演示断网", 5)

    add_card(s5, 0.50, 1.22, 6.22, 4.12, "为什么用 4 个不同模型？让校园里的声音像真人一样多元", accent=C_JADE, fill=C_PANEL)
    slots = [
        ("爱查证据的理性派", "DeepSeek-R1", C_CYAN, "网安陈墨白 / 法学沈清和 / 计算机林知远 / 临床白杏林 —— 擅长查漏洞、抠规则、摆实证"),
        ("会沟通的传播派", "Qwen2.5-72B", C_JADE, "新传苏念樱 / 权益部许星河 / AI院顾言之 —— 擅长汇总各方痛点、提折中方案与校园墙发声"),
        ("接地气的情绪派", "GLM-4-Plus", C_RED, "水院陆燃 / 考研周卷卷 / 樱园新生唐小满 / 圆堡方圆 —— 真实还原一线干饭、自习与焦虑体感"),
        ("看全局的复盘派", "DeepSeek-V3", C_OCHRE, "弘毅赵明轩 / 遥感叶知微 / 隐私秦溯光 + 报告总纂 —— 洞察博弈漏洞并撰写总结报告"),
    ]
    for idx, (sname, model, col, desc) in enumerate(slots):
        sy = 1.76 + idx * 0.86
        add_rect(s5, 0.70, sy, 5.82, 0.76, fill=C_CARD_DARK, line=col, line_w=0.9)
        add_rect(s5, 0.70, sy, 0.08, 0.76, fill=col, line=None)
        add_text(s5, 0.88, sy + 0.05, 2.8, 0.28, sname, size=12, color=C_GOLD_B, bold=True)
        add_rect(s5, 4.72, sy + 0.07, 1.66, 0.26, fill=C_PANEL, line=col, line_w=0.8)
        add_text(s5, 4.72, sy + 0.07, 1.66, 0.26, model, size=9.5, color=col, bold=True,
                 font=FONT_MONO, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        add_text(s5, 0.88, sy + 0.36, 5.52, 0.36, desc, size=10.2, color=C_SUB)

    add_card(s5, 0.50, 5.52, 6.22, 1.50, "既省钱又安全的“双引擎”设计", accent=C_GOLD)
    add_bullets(s5, 0.68, 6.02, 5.90, 0.94, [
        ("平时体验不花一分钱：", "没填 API Key 时自动用本地仿真引擎（0 Token），断网或在 GitHub 网页也能流畅演示。"),
        ("接入平台密钥不泄露：", "开启实时 API 后经本地 Python 代理安全转发，避免把活动 Key 暴露在浏览器前端。"),
    ], size=10.6, space_after=4)

    add_framed_image(s5, SHOT_DIR / "05_multimodel_router.png", 6.94, 1.22, 5.88, 4.12,
                     "实机设置页：一键在「0 Token 本地引擎」与「武大大模型平台 4 路接口」间切换",
                     crop_box=(0.27, 0.14, 0.73, 0.86))
    add_card(s5, 6.94, 5.52, 5.88, 1.50, "为什么是「18 位代表 + 482 名同学」混合跑？", accent=C_RED)
    add_bullets(s5, 7.12, 6.02, 5.56, 0.94, [
        ("省下 96% 调用费：", "如果 500 人全调大模型又慢又贵；让 18 位代表用大模型发言、带动 482 人演化，又快又省。"),
        ("效能实时看得见：", "右栏同步统计 4 个模型各调用了多少次、花了多少 Token、成功说服了多少同学。"),
    ], size=10.6, space_after=4)

    # =========================================================================
    # P6 · 实战故事：一条“选课泄露”假消息怎么被一键拦住？
    # =========================================================================
    s6 = prs.slides.add_slide(blank)
    set_bg(s6, inner_bg)
    add_header(s6, "05", "实测效果：看一条“选课泄露”诈骗谣言如何被瞬间反转",
               "真实演练网安场景：深夜冒出钓鱼短链 → 本部恐慌蔓延 → 网安基地一眼识破 → 联合辟谣全校转绿", 6)

    add_framed_image(s6, SHOT_DIR / "06_rumor_wall.png", 0.50, 1.22, 6.04, 3.68,
                     "【辟谣前】本部很多同学慌了（变红），但 35km 外网安基地 100% 识破假域名（全绿）")
    add_framed_image(s6, SHOT_DIR / "07_intervention_reversal.png", 6.78, 1.22, 6.04, 3.68,
                     "【发辟谣通告后】全校泛起辟谣涟漪，右边绿线在「干预」红虚线处垂直拉升至近 100%")

    add_card(s6, 0.50, 5.08, 4.10, 1.94, "这一幕说明了什么价值？", accent=C_JADE)
    add_bullets(s6, 0.68, 5.58, 3.78, 1.38, [
        ("能看出不同学部差异：", "网安学院同学专业敏感度高、最早发帖拆穿；其他学部大一新生容易轻信转发；"),
        ("能验证哪招辟谣最管用：", "比起空泛喊话，发出「域名溯源铁证」后恐慌几乎瞬间清零。"),
    ], size=10.6, space_after=5)

    add_card(s6, 4.78, 5.08, 3.86, 1.94, "还能点开人物直接“面对面”聊天", accent=C_OCHRE)
    add_bullets(s6, 4.96, 5.58, 3.54, 1.38, [
        ("看清他在想什么：", "点任意代表名章，直接看到他的态度刻度、心里话和刚才和谁吵过架；"),
        ("当场互动采访：", "像右侧这样直接问网安代表陈墨白怎么防钓鱼，他会按自己人设实时回复。"),
    ], size=10.6, space_after=5)

    add_framed_image(s6, SHOT_DIR / "08_leader_inspector.png", 8.82, 5.08, 4.00, 1.94,
                     "实机特写：点开网安学院陈墨白，实时查看想法并私聊互动",
                     crop_box=(0.76, 0.11, 0.995, 0.56))

    # =========================================================================
    # P7 · 底层硬核支撑：让模拟像真社会一样的数学模型与工程架构
    # =========================================================================
    s7 = prs.slides.add_slide(blank)
    set_bg(s7, inner_bg)
    add_header(s7, "06", "硬核内核：为什么 500 人的讨论规律这么像真实校园？",
               "前台简单好玩，后台扎扎实实跑着社会计算动力学模型与零依赖轻量架构", 7)

    add_card(s7, 0.50, 1.22, 6.08, 5.78, "三大核心算法机制（全部在浏览器本地毫秒级计算）", accent=C_CYAN, fill=C_PANEL)
    algo_blocks = [
        ("1. 线下擦肩 + 线上刷墙，双层社交网同时传播", C_JADE,
         "• 线下同处一地：用 O(N) 空间网格哈希，快速找出在同一食堂/教室附近相遇的同学互相影响；\n• 线上刷校园墙：用 Barabási-Albert 无标度网络，让 35 公里外的网安基地与本部瞬间共振。"),
        ("2. 不是谁说话都听：情绪耦合 HK 有限信任模型", C_GOLD,
         "• 观点差距在信任窗 εᵢ 内才会互相说服，差距太大反而各执一词（真实还原“回声室”现象）；\n• 走进图书馆或东湖凌波门时情绪唤醒度自然平复，体现真实校园环境对讨论氛围的影响。"),
        ("3. 传播状态机（SEIR）+ 三项一眼看懂的体检指标", C_RED,
         "• 每个学生经历「未听说(S) → 刚听说(E) → 积极转发(I) → 理性免疫(R)」完整演化过程；\n• 实时算出群体极化度 P（吵得有多撕裂）、观点熵 H（意见多分散）与传播再生数 Rt。"),
    ]
    for i, (at, col, body) in enumerate(algo_blocks):
        ay = 1.78 + i * 1.68
        add_rect(s7, 0.72, ay, 5.64, 1.52, fill=C_CARD_DARK, line=col, line_w=0.8)
        add_text(s7, 0.88, ay + 0.08, 5.32, 0.30, at, size=12, color=col, bold=True)
        add_text(s7, 0.88, ay + 0.42, 5.32, 1.02, body, size=10.5, color=C_INK, line_spacing=1.28)

    add_card(s7, 6.80, 1.22, 6.02, 2.98, "轻巧好部署的四层全栈架构（零外部前端框架）", accent=C_GOLD)
    layers = [
        ("地图渲染层", C_GOLD, "60fps Canvas 2D · 离屏山体烘焙 · 4x 手绘图元库 · 纯 SVG 统计图"),
        ("人群与路网层", C_JADE, "Float32Array 高速内存 · 全源 Dijkstra 寻路 · 靠右分道 · 小白车巡航"),
        ("大模型认知层", C_CYAN, "4 路 OpenAI 兼容调度 · 防卡顿异步队列 · 本地 0 Token 引擎兜底"),
        ("安全与发布层", C_RED, "零依赖 Python 代理（防 CORS 与密钥泄露）· GitHub Pages 在线直连"),
    ]
    for i, (ln, col, ld) in enumerate(layers):
        ly = 1.74 + i * 0.58
        add_rect(s7, 7.00, ly, 1.56, 0.46, fill=C_CARD_DARK, line=col, line_w=1.0)
        add_text(s7, 7.00, ly, 1.56, 0.46, ln, size=10.5, color=col, bold=True,
                 align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        add_rect(s7, 8.64, ly, 3.98, 0.46, fill=C_PANEL, line=C_GOLD, line_w=0.5)
        add_text(s7, 8.74, ly, 3.80, 0.46, ld, size=10.0, color=C_SUB, valign=MSO_ANCHOR.MIDDLE)

    add_framed_image(s7, SHOT_DIR / "09_report_modal.png", 6.80, 4.38, 6.02, 2.62,
                     "推演完一键导出结构化复盘报告：五区对比表、关键人物与模型能耗全齐备",
                     crop_box=(0.25, 0.06, 0.75, 0.72))

    # =========================================================================
    # P8 · 开发迭代历程（三次推翻重做，越打磨越惊艳）
    # =========================================================================
    s8 = prs.slides.add_slide(blank)
    set_bg(s8, inner_bg)
    add_header(s8, "07", "开发迭代历程：从 10 人粗糙方格到博物级五区沙盒",
               "不满足于“能跑就行”，针对空间失真、AI 味太重、美工简陋和小人乱窜连做三轮彻底重构", 8)

    stages = [
        ("v1.0 · 早期原型", "10 人小方格 + 深蓝赛博风", C_MUTED, [
            ("跑通想法：", "做出基础 Python 代理、校园墙发帖和报告导出闭环；"),
            ("发现硬伤：", "方格地图完全不像武大；紫蓝赛博风模板感重；10 个人吵不出群体趋势。"),
        ]),
        ("v2.0 · 空间与规模重塑", "真实五区地图 × 500 人演化", C_CYAN, [
            ("先立规矩再写码：", "沉淀 3 套开发规范（地理测绘、人文图志 UI、大规模 ABM）；"),
            ("大幅升级：", "按真实坐标定位 29 地标 + 东西湖分幅画框；扩展到 500 人并支持 0 Token 免费跑。"),
        ]),
        ("v3.0 · 美工与路网精修", "千里江山漆金 × 严禁小人乱窜", C_GOLD_B, [
            ("再补 3 套美术规范：", "离屏 4x 精绘图元、四级路网寻路与黛青大漆鎏金装裱；"),
            ("抠到像素级：", "写脚本清零 15 处建筑压路；全员靠右沿路走 + 4 辆小白车；浏览器 0 报错验收。"),
        ]),
    ]
    for i, (st, sub, acc, blts) in enumerate(stages):
        sx = 0.50 + i * 4.18
        add_card(s8, sx, 1.24, 3.98, 2.84, st, accent=acc, fill=C_PANEL if i == 2 else C_CARD)
        add_text(s8, sx + 0.16, 1.72, 3.68, 0.28, sub, size=11, color=acc, bold=True)
        add_bullets(s8, sx + 0.14, 2.04, 3.74, 1.94, blts, size=10.6, space_after=6)
        if i < 2:
            arr = s8.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(sx + 4.00), Inches(2.50), Inches(0.16), Inches(0.28))
            arr.fill.solid()
            arr.fill.fore_color.rgb = C_GOLD
            arr.line.fill.background()

    add_framed_image(s8, SHOT_DIR / "10_sumi_overview.png", 0.50, 4.28, 6.20, 2.74,
                     "v3.0 额外支持一键切换「松烟碑拓卷」，满足深色展演偏好")

    add_card(s8, 6.94, 4.28, 5.88, 2.74, "与 AI 结对攻克的真实工程坑", accent=C_JADE)
    add_bullets(s8, 7.12, 4.80, 5.56, 2.12, [
        ("防建筑压路脚本：", "编写自动校验脚本扫描 29 地标与 57 路段距离，清零 15 处压路和入湖穿帮；"),
        ("兼容推理模型输出：", "自动剥离 DeepSeek-R1 思考标签并做 JSON 容错解析，杜绝长文本报错卡死；"),
        ("全自动视觉回归：", "实机跑浏览器逐项修复图例遮挡、比例尺重叠、侧栏裁切与字幕字库，确保 0 报错。"),
    ], size=10.6, space_after=6)

    # =========================================================================
    # P9 · 个人贡献、反思与未来拓展
    # =========================================================================
    s9 = prs.slides.add_slide(blank)
    set_bg(s9, inner_bg)
    add_header(s9, "08", "个人贡献、坦诚反思与未来拓展",
               "清晰分工：人定方向、校武大真景、把审美与验收关；AI 承担高密度编码、绘图与素材生成", 9)

    add_card(s9, 0.50, 1.24, 6.04, 5.76, "我的核心主导工作", accent=C_GOLD, fill=C_PANEL)
    contrib = [
        ("1. 选题破局与网安专业结合", C_RED,
         "不想做千篇一律的问答助手，结合国家网安学院背景，创意融合“校园政策预演 + 钓鱼谣言阻断 + 35km 飞地联动”，打造一眼难忘的互动沙盒。"),
        ("2. 武大一校五区真实场景校核", C_JADE,
         "把关老图、老斋舍百步梯、八一路地下通道、东湖南路、小白车线路与网安基地竹简馆/时尚圆堡等真实细节，设计 18 位贴近武大生活的角色。"),
        ("3. 严苛的三轮产品验收与美学拍板", C_GOLD_B,
         "连续叫停“地图不真实、界面太像 AI、白底太寡淡、小人乱窜”等问题，拍板确立先装专属 Skill、先画图例再上图和黛青漆金画卷方案。"),
        ("4. 开源发布与零门槛体验打磨", C_CYAN,
         "把控 API Key 不入库、静态托管到 GitHub Pages 让评委点开网址就能玩，并协同完成 1080P 配音讲解视频与全套参赛交付。"),
    ]
    for i, (ct, col, desc) in enumerate(contrib):
        cy = 1.78 + i * 1.26
        add_rect(s9, 0.70, cy, 5.64, 1.14, fill=C_CARD_DARK, line=col, line_w=0.8)
        add_text(s9, 0.86, cy + 0.07, 5.32, 0.28, ct, size=11.8, color=col, bold=True)
        add_text(s9, 0.86, cy + 0.38, 5.32, 0.68, desc, size=10.4, color=C_INK, line_spacing=1.24)

    add_card(s9, 6.78, 1.24, 6.04, 2.74, "当前的不足与诚实反思", accent=C_OCHRE)
    add_bullets(s9, 6.96, 1.76, 5.70, 2.12, [
        ("参数还偏经验设定：", "目前各学部初始偏好主要基于校园观察设定，未来可结合匿名问卷数据做真实标定；"),
        ("楼宇还能更精细：", "已覆盖 29 座核心标志地标与主干道，更多院系楼和宿舍单体还可以继续细化；"),
        ("纯网页版限制：", "GitHub 在线直连版只能跑 0 Token 本地仿真，若要实调武大平台 4 路 API 需本地启动脚本。"),
    ], size=10.8, space_after=7)

    add_card(s9, 6.78, 4.18, 6.04, 2.82, "未来可以怎么继续长大？", accent=C_JADE)
    add_bullets(s9, 6.96, 4.70, 5.70, 2.18, [
        ("接入真实校园统计：", "导入脱敏问卷、选课与图书馆入馆高峰规律，让 500~2000 人的潮汐行为更贴近现实；"),
        ("AI 自动帮你找最优政策：", "让大模型自动试跑 10 种修订细则，挑出大家最满意、争议最小的最佳方案；"),
        ("变成网安反诈实训沙盒：", "配合国家网安学院反诈教育，直观演示一条钓鱼链接如何在校园里扩散以及如何最快阻断。"),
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

    add_card(s10, 1.45, 4.24, 5.00, 1.48, "欢迎点开网址直接试玩（0 费用免安装）", accent=C_JADE, fill=C_PANEL)
    add_text(s10, 1.65, 4.78, 4.64, 0.34, "https://deteluo-coder.github.io/silicon-campus/",
             size=11.5, color=C_GOLD_B, bold=True, font=FONT_MONO)
    add_text(s10, 1.65, 5.16, 4.64, 0.42, "浏览器打开即玩：五区切换 · 精绘图例 · 500 人沿路演练 · 一键反转",
             size=10.5, color=C_SUB)

    add_card(s10, 6.88, 4.24, 5.00, 1.48, "开源代码仓库（欢迎本地体验多模型版）", accent=C_RED, fill=C_PANEL)
    add_text(s10, 7.08, 4.78, 4.64, 0.34, "https://github.com/deteluo-coder/silicon-campus",
             size=11.5, color=C_GOLD_B, bold=True, font=FONT_MONO)
    add_text(s10, 7.08, 5.16, 4.64, 0.42, "下载后双击 start.bat 即可启动本地代理，自由配置武大大模型平台 Key",
             size=10.5, color=C_SUB)

    add_text(s10, 1.0, 6.18, 11.33, 0.42,
             "敬请评审老师审阅随附 3 分钟实机配音讲解视频  ·  鸣谢武汉大学数智马拉松与武汉大学大模型服务平台",
             size=12.5, color=C_SUB, align=PP_ALIGN.CENTER)

    out_pptx = OUT_DIR / "SiliconCampus_珞珈舆图_参赛演示.pptx"
    prs.save(str(out_pptx))
    size_mb = out_pptx.stat().st_size / (1024 * 1024)
    print("=" * 64)
    print(f"[DONE] 10-page PPT (plain-language opening) generated: {out_pptx}")
    print(f"       Slides: {len(prs.slides)}  |  Size: {size_mb:.2f} MB (limit 50 MiB)")
    print("=" * 64)


if __name__ == "__main__":
    build_ppt()
