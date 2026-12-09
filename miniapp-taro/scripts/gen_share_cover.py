# -*- coding: utf-8 -*-
"""生成首页品牌分享卡（5:4 静态图，微信分享卡建议比例）。
与启动印章/日签同源的设计语言：深茶棕底 + 琥珀品牌字 + 朱红印章 + 山水线条。
用法：py -3 scripts/gen_share_cover.py
输出：src/assets/share-cover.png（1200x960）
"""
import math
import os

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 960
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'share-cover.png')

# 主题色（与 theme.scss 对齐）
TOP = (74, 46, 27)       # #4a2e1b 深茶棕
MID = (110, 67, 30)      # #6e431e
BOTTOM = (140, 87, 43)   # #8c572b
AMBER = (240, 203, 120)  # #f0cb78 琥珀
CREAM = (251, 245, 237)  # #fbf5ed 宣纸
SEAL = (180, 48, 40)     # 朱红

FONT_BOLD = 'C:/Windows/Fonts/msyhbd.ttc'
FONT_REG = 'C:/Windows/Fonts/msyh.ttc'


def vertical_gradient(size, top, mid, bottom):
    """三段式垂直渐变。"""
    w, h = size
    img = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(img)
    half = h // 2
    for y in range(h):
        if y < half:
            t = y / half
            c = tuple(int(top[i] + (mid[i] - top[i]) * t) for i in range(3))
        else:
            t = (y - half) / (h - half)
            c = tuple(int(mid[i] + (bottom[i] - mid[i]) * t) for i in range(3))
        d.line([(0, y), (w, y)], fill=c)
    return img


def paper_fiber(img, alpha=10):
    """纸张纤维纹理：细密斜线叠加。"""
    d = ImageDraw.Draw(img, 'RGBA')
    for x in range(-H, W, 9):
        d.line([(x, H), (x + H, 0)], fill=(255, 255, 255, alpha), width=1)


def seal(img):
    """右下角朱红方印（4x 超采样抗锯齿，旋转 -6°）。"""
    size = 240
    scale = 4
    big = size * scale
    pad = 16 * scale
    stamp = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(stamp)
    d.rounded_rectangle([pad, pad, big - pad, big - pad], radius=28 * scale,
                        outline=SEAL + (190,), width=9 * scale)
    d.rounded_rectangle([pad + 10 * scale, pad + 10 * scale, big - pad - 10 * scale,
                         big - pad - 10 * scale], radius=20 * scale, fill=SEAL + (18,))
    font = ImageFont.truetype(FONT_BOLD, 50 * scale)
    for i, ch in enumerate('饶有趣'):
        d.text((big / 2, (62 + i * 58) * scale), ch, font=font, fill=SEAL + (215,), anchor='mm')
    stamp = stamp.rotate(6, resample=Image.BICUBIC, expand=True)
    stamp = stamp.resize((int(stamp.width / scale), int(stamp.height / scale)), Image.LANCZOS)
    img.alpha_composite(stamp, (W - stamp.width - 60, H - stamp.height - 60))


def landscape(img):
    """底部山水线条（认识饶平意象）：细奶油色折线与水波。"""
    d = ImageDraw.Draw(img, 'RGBA')
    c = CREAM + (70,)
    lw = 5
    # 远山两叠
    d.line([(140, 830), (330, 736), (500, 830)], fill=c, width=lw, joint='curve')
    d.line([(430, 830), (590, 762), (720, 830)], fill=c, width=lw - 1, joint='curve')
    # 水波三纹
    for i, y in enumerate((856, 878, 900)):
        d.arc([160 + i * 30, y - 14, 640 + i * 30, y + 14], 200, 340,
              fill=CREAM + (52 - i * 8,), width=4)


def main():
    img = vertical_gradient((W, H), TOP, MID, BOTTOM).convert('RGBA')
    paper_fiber(img)
    landscape(img)

    d = ImageDraw.Draw(img, 'RGBA')

    # 顶部小字：非遗文化传播
    d.text((W / 2, 250), '非 遗 文 化 传 播 · 深 饶 文 旅 联 动', font=ImageFont.truetype(FONT_REG, 40),
           fill=CREAM + (170,), anchor='mm')

    # 品牌主字
    d.text((W / 2, 430), '饶 有 趣', font=ImageFont.truetype(FONT_BOLD, 190), fill=AMBER, anchor='mm')

    # 分隔细线 + 副题
    d.line([(390, 560), (810, 560)], fill=AMBER + (140,), width=4)
    d.text((W / 2, 640), '遇 见 饶 平 的 有 趣', font=ImageFont.truetype(FONT_REG, 56),
           fill=CREAM + (235,), anchor='mm')

    seal(img)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    img.convert('RGB').save(OUT, 'PNG', optimize=True)
    print('生成', OUT, f'{os.path.getsize(OUT) / 1024:.0f}KB')


if __name__ == '__main__':
    main()
