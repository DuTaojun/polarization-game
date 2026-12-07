# -*- coding: utf-8 -*-
"""生成分享二维码：浅底卡片、深底卡片 + 一张纯二维码。

用法：python scripts/make-qr.py  （或 npm run qr）
输出：
  share/qr-share.png        浅底卡片
  share/qr-share-dark.png   深底卡片（与游戏同一套配色）
  share/qr-plain.png        纯二维码，白底

深底版刻意让二维码本身保持"深码浅底"：微信扫一扫不认反色码，
卡片可以暗，可扫的那一块必须是亮的。
"""
import os
import qrcode
from qrcode.constants import ERROR_CORRECT_H
from PIL import Image, ImageDraw, ImageFilter, ImageFont

URL = "https://polarization-gate.app.workbuddy.host/?sharecode=PVAUQBL77X"
OUT_DIR = os.path.normpath(os.path.join(os.path.dirname(__file__), "..", "share"))

W, H = 1080, 1440
FONT_CJK = r"C:\Windows\Fonts\msyh.ttc"
FONT_CJK_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_MONO = r"C:\Windows\Fonts\consola.ttf"

# 取自 styles.css 的 :root 变量
DARK = dict(bg=(5, 7, 15), ink=(231, 237, 255), muted=(158, 170, 196),
            accent=(255, 179, 64), cyan=(92, 225, 255), card=(232, 241, 255),
            qr_fg=(7, 12, 24), qr_bg=(232, 241, 255))
LIGHT = dict(bg=(247, 248, 250), ink=(12, 18, 30), muted=(112, 126, 146),
             accent=(196, 120, 40), cyan=(92, 225, 255), card=(255, 255, 255),
             qr_fg=(0, 0, 0), qr_bg=(255, 255, 255))

QR_SIDE, PAD, TOP = 720, 48, 352


def font(path, size):
    for p in (path, FONT_CJK):
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            continue
    return ImageFont.load_default()


def tracked(draw, xy, text, fnt, fill, tracking=0):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=fnt, fill=fill)
        x += draw.textlength(ch, font=fnt) + tracking
    return x


def make_qr(url, box=1, fg=(0, 0, 0), back=(255, 255, 255)):
    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_H, box_size=box, border=0)
    qr.add_data(url)
    qr.make(fit=True)
    return qr.make_image(fill_color=fg, back_color=back).convert("RGB")


def qr_tile(url, side, fg=(0, 0, 0), back=(255, 255, 255)):
    qr = make_qr(url, fg=fg, back=back)
    s = side // qr.width
    return qr.resize((qr.width * s, qr.height * s), Image.NEAREST)


def glow(card, box, color, strength=110):
    layer = Image.new("RGBA", card.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle(box, radius=40, fill=color + (strength,))
    layer = layer.filter(ImageFilter.GaussianBlur(70))
    return Image.alpha_composite(card.convert("RGBA"), layer).convert("RGB")


def dark_backdrop(card):
    """复刻游戏背景：网格 + 几团极光。"""
    d = ImageDraw.Draw(card)
    step, line = 48, (11, 15, 28)
    for x in range(0, W + step, step):
        d.line([(x, 0), (x, H)], fill=line, width=1)
    for y in range(0, H + step, step):
        d.line([(0, y), (W, y)], fill=line, width=1)

    for cx, cy, r, col in ((120, -100, 560, (24, 96, 200, 110)),
                           (1010, -60, 400, (177, 140, 255, 58)),
                           (540, 1560, 620, (46, 230, 168, 38))):
        blob = Image.new("RGBA", card.size, (0, 0, 0, 0))
        ImageDraw.Draw(blob).ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        blob = blob.filter(ImageFilter.GaussianBlur(120))
        card = Image.alpha_composite(card.convert("RGBA"), blob).convert("RGB")
    return card


def top_scrim(card, height=360, strength=150):
    """顶部压一层暗，让标题在光晕上也能读清。"""
    layer = Image.new("RGBA", card.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for y in range(height):
        a = int(strength * (1 - y / height) ** 1.6)
        d.line([(0, y), (W, y)], fill=(5, 7, 15, a))
    return Image.alpha_composite(card.convert("RGBA"), layer).convert("RGB")


def build_card(theme, dark=False, out="qr-share.png"):
    card = Image.new("RGB", (W, H), theme["bg"])
    if dark:
        card = top_scrim(dark_backdrop(card))

    blk = [W // 2 - QR_SIDE // 2 - PAD, TOP - PAD,
           W // 2 + QR_SIDE // 2 + PAD, TOP + QR_SIDE + PAD]
    if dark:
        card = glow(card, [b - 6 for b in blk], (92, 225, 255), strength=90)

    d = ImageDraw.Draw(card)
    d.rectangle([0, 0, W, 6], fill=theme["accent"])

    tracked(d, (96, 92), "POLARIZATION GAME", font(FONT_MONO, 26),
            theme["cyan"] if dark else theme["muted"], tracking=3)
    d.text((92, 140), "偏振实验场", font=font(FONT_CJK_BOLD, 74), fill=theme["ink"])
    d.text((96, 240), "十一个房间 · 二十九种玩法", font=font(FONT_CJK, 36), fill=theme["muted"])

    d.rounded_rectangle(blk, radius=18, fill=theme["card"],
                        outline=theme["accent"] if not dark else (44, 66, 116), width=2)
    tile = qr_tile(URL, QR_SIDE, theme["qr_fg"], theme["qr_bg"])
    card.paste(tile, (W // 2 - tile.width // 2, TOP + (QR_SIDE - tile.height) // 2))

    d = ImageDraw.Draw(card)
    hint = font(FONT_CJK, 34)
    t = "扫码即玩 · 手机竖屏更顺手"
    d.text(((W - d.textlength(t, font=hint)) / 2, blk[3] + 46), t, font=hint, fill=theme["ink"])

    y = blk[3] + 108
    for ln, col in (("https://polarization-gate.app.workbuddy.host/", theme["muted"]),
                    ("?sharecode=PVAUQBL77X", theme["accent"])):
        fnt = font(FONT_MONO, 24)
        d.text(((W - d.textlength(ln, font=fnt)) / 2, y), ln, font=fnt, fill=col)
        y += 38

    d.rectangle([W // 2 - 118, H - 78, W // 2 - 96, H - 74], fill=theme["accent"])
    foot = font(FONT_CJK, 25)
    t2 = "免注册 · 打开就能玩"
    d.text((W // 2 - 82, H - 92), t2, font=foot, fill=theme["muted"])

    path = os.path.join(OUT_DIR, out)
    card.save(path)
    print("写出", path, os.path.getsize(path) // 1024, "KB")


# ---------- 纯码 ----------
os.makedirs(OUT_DIR, exist_ok=True)
plain = qr_tile(URL, 900)
canvas = Image.new("RGB", (900, 900), (255, 255, 255))
canvas.paste(plain, ((900 - plain.width) // 2, (900 - plain.height) // 2))
canvas.save(os.path.join(OUT_DIR, "qr-plain.png"))

build_card(LIGHT, dark=False, out="qr-share.png")
build_card(DARK, dark=True, out="qr-share-dark.png")
print("载荷", URL)
