# -*- coding: utf-8 -*-
"""生成底部导航矢量线条图标（纸墨风格 PNG，透明底）。
与启动印章同源的设计语言：茶棕线条 + 琥珀高亮。
用法：py -3 scripts/gen_icons.py
输出：src/assets/icons/{name}-off.png / {name}-on.png（192x192 @3x）
"""
import os

from PIL import Image, ImageDraw

SIZE = 192          # 画布（@3x，导航显示约 44rpx）
STROKE = 12         # 线宽（约等于 4rpx 显示）
PAD = 26
COLOR_OFF = (199, 178, 159, 255)   # 未选中：暖米灰（暗棕底上柔和）
COLOR_ON = (240, 203, 120, 255)    # 选中：琥珀 $nav-active
OUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'icons')


def _round_caps(draw, points, color, width):
    """PIL 折线端点是平头，补圆头模拟矢量描边。"""
    r = width / 2
    for x, y in (points[0], points[-1]):
        draw.ellipse([x - r, y - r, x + r, y + r], fill=color)


def polyline(draw, points, color, width=STROKE, close=False, caps=True):
    pts = list(points)
    if close:
        pts = pts + [pts[0]]
    draw.line(pts, fill=color, width=width, joint='curve')
    if caps:
        _round_caps(draw, pts, color, width)


def ring(draw, cx, cy, r, color, width=STROKE):
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=color, width=width)


def arc(draw, bbox, start, end, color, width=STROKE):
    draw.arc(bbox, start=start, end=end, fill=color, width=width)


def draw_home(d, c):
    polyline(d, [(30, 92), (96, 36), (162, 92)], c)                 # 屋顶
    polyline(d, [(46, 86), (46, 152), (146, 152), (146, 86)], c)    # 墙体
    polyline(d, [(82, 152), (82, 114), (110, 114), (110, 152)], c)  # 门


def draw_craft(d, c):
    # 方巾（右上折角）+ 两道丝巾折痕
    polyline(d, [(50, 50), (116, 50), (142, 76), (142, 142), (50, 142)], c, close=True)
    polyline(d, [(116, 50), (116, 76), (142, 76)], c)
    polyline(d, [(70, 116), (92, 94)], c)
    polyline(d, [(82, 128), (108, 102)], c)


def draw_play(d, c):
    # 纸船：帆三角 + 船身
    polyline(d, [(64, 108), (96, 48), (128, 108)], c)
    polyline(d, [(34, 110), (158, 110), (128, 148), (66, 148)], c, close=True)


def draw_know(d, c):
    # 山形 + 朝阳（认识饶平：山水意象）
    polyline(d, [(28, 148), (74, 82), (112, 148)], c)
    polyline(d, [(102, 148), (134, 98), (166, 148)], c)
    ring(d, 150, 54, 14, c, width=STROKE - 2)


def draw_profile(d, c):
    ring(d, 96, 64, 26, c)
    arc(d, [44, 104, 148, 200], 180, 360, c)  # 肩弧


def draw_chevron_left(d, c):
    polyline(d, [(108, 56), (64, 96), (108, 136)], c)


ICONS = {
    'home': draw_home,
    'craft': draw_craft,
    'play': draw_play,
    'know': draw_know,
    'profile': draw_profile,
}

# 单色特殊图标：{文件名: (绘制函数, 颜色)}
SPECIAL = {
    'chevron-left': (draw_chevron_left, (51, 33, 23, 255)),  # $app-text
}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for name, fn in ICONS.items():
        for suffix, color in (('off', COLOR_OFF), ('on', COLOR_ON)):
            img = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
            d = ImageDraw.Draw(img)
            fn(d, color)
            path = os.path.join(OUT_DIR, f'{name}-{suffix}.png')
            img.save(path)
            print('生成', path)

    for name, (fn, color) in SPECIAL.items():
        img = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        fn(d, color)
        path = os.path.join(OUT_DIR, f'{name}.png')
        img.save(path)
        print('生成', path)


if __name__ == '__main__':
    main()
