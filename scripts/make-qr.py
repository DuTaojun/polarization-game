# -*- coding: utf-8 -*-
"""生成分享二维码：一张卡片图 + 一张纯二维码。

用法：python scripts/make-qr.py
输出：share/qr-share.png（卡片）、share/qr-plain.png（纯码，便于嵌到文档里）
"""
import os
import qrcode
from qrcode.constants import ERROR_CORRECT_H
from PIL import Image, ImageDraw, ImageFont

URL = "https://polarization-gate.app.workbuddy.host/?sharecode=PVAUQBL77X"
OUT_DIR = os.path.normpath(os.path.join(os.path.dirname(__file__), "..", "share"))

W, H = 1080, 1440
INK = (12, 18, 30)
DIM = (112, 126, 146)
PAPER = (247, 248, 250)
ACCENT = (196, 120, 40)

FONT_CJK = r"C:\Windows\Fonts\msyh.ttc"
FONT_CJK_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_MONO = r"C:\Windows\Fonts\consola.ttf"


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


def make_qr(url, box=1):
    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_H, box_size=box, border=0)
    qr.add_data(url)
    qr.make(fit=True)
    return qr.make_image(fill_color=(0, 0, 0), back_color=(255, 255, 255)).convert("RGB")


# ---------- 纯码 ----------
plain = make_qr(URL)
PLAIN_SIDE = 900
mods = plain.width                      # box_size=1 时，像素数就是模块数
scale = PLAIN_SIDE // mods
plain = plain.resize((mods * scale, mods * scale), Image.NEAREST)
canvas = Image.new("RGB", (PLAIN_SIDE, PLAIN_SIDE), (255, 255, 255))
canvas.paste(plain, ((PLAIN_SIDE - plain.width) // 2, (PLAIN_SIDE - plain.height) // 2))
os.makedirs(OUT_DIR, exist_ok=True)
p1 = os.path.join(OUT_DIR, "qr-plain.png")
canvas.save(p1)

# ---------- 卡片 ----------
card = Image.new("RGB", (W, H), PAPER)
d = ImageDraw.Draw(card)
d.rectangle([0, 0, W, 6], fill=ACCENT)

tracked(d, (96, 92), "POLARIZATION GAME", font(FONT_MONO, 26), DIM, tracking=3)
d.text((92, 140), "偏振实验场", font=font(FONT_CJK_BOLD, 74), fill=INK)
d.text((96, 240), "十一个房间 · 二十九种玩法", font=font(FONT_CJK, 36), fill=DIM)

QR_SIDE, PAD, TOP = 720, 48, 352
blk = [W // 2 - QR_SIDE // 2 - PAD, TOP - PAD,
       W // 2 + QR_SIDE // 2 + PAD, TOP + QR_SIDE + PAD]
d.rounded_rectangle(blk, radius=18, fill=(255, 255, 255),
                    outline=(232, 236, 242), width=2)

qr = make_qr(URL)
s = QR_SIDE // qr.width
qr = qr.resize((qr.width * s, qr.height * s), Image.NEAREST)
card.paste(qr, (W // 2 - qr.width // 2, TOP + (QR_SIDE - qr.height) // 2))

hint = font(FONT_CJK, 34)
t = "扫码即玩 · 手机竖屏更顺手"
d.text(((W - d.textlength(t, font=hint)) / 2, blk[3] + 46), t, font=hint, fill=INK)

# 链接分两行：域名一行，分享码一行
y = blk[3] + 108
for ln, f, c in ((("https://polarization-gate.app.workbuddy.host/"), 24, DIM),
                 (("?sharecode=PVAUQBL77X"), 24, INK)):
    fnt = font(FONT_MONO, f)
    d.text(((W - d.textlength(ln, font=fnt)) / 2, y), ln, font=fnt, fill=c)
    y += 38

d.rectangle([W // 2 - 118, H - 78, W // 2 - 96, H - 74], fill=ACCENT)
foot = font(FONT_CJK, 25)
t2 = "免注册 · 打开就能玩"
d.text((W // 2 - 82, H - 92), t2, font=foot, fill=DIM)

p2 = os.path.join(OUT_DIR, "qr-share.png")
card.save(p2)

for p in (p1, p2):
    print("写出", p, os.path.getsize(p) // 1024, "KB")
print("载荷", URL, "| 模块", mods, "x", mods)
