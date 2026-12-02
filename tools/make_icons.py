"""生成净界 CleanBoard 的 PNG 图标（PWA / iOS / favicon）。

运行：python tools/make_icons.py
输出：web/assets/icon-192.png、icon-512.png、icon-maskable-512.png、apple-touch-icon.png、favicon-32.png
"""
from __future__ import annotations

import math
import os

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web", "assets")
SIZE = 512


def gradient(size: int) -> Image.Image:
    y, x = np.mgrid[0:size, 0:size]
    t = (x + y) / (2 * (size - 1))
    c1 = np.array([196, 255, 236], dtype=float)
    c2 = np.array([139, 240, 210], dtype=float)
    c3 = np.array([124, 200, 255], dtype=float)
    stage1 = np.clip(t / 0.45, 0, 1)[..., None]
    stage2 = np.clip((t - 0.45) / 0.55, 0, 1)[..., None]
    rgb = np.where(t[..., None] < 0.45, c1 * (1 - stage1) + c2 * stage1, c2 * (1 - stage2) + c3 * stage2)
    return Image.fromarray(rgb.astype(np.uint8), "RGB").convert("RGBA")


def highlight(img: Image.Image) -> Image.Image:
    size = img.width
    y, x = np.mgrid[0:size, 0:size]
    d = np.sqrt(((x - size * 0.22) / (size * 0.75)) ** 2 + ((y - size * 0.12) / (size * 0.75)) ** 2)
    alpha = np.clip(1 - d, 0, 1) ** 2 * 0.55
    layer = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    layer.putalpha(Image.fromarray((alpha * 255).astype(np.uint8)))
    return Image.alpha_composite(img, layer)


def drop_points(cx: float, cy: float, r: float, apex_y: float) -> list[tuple[float, float]]:
    """水滴轮廓：顶点 + 两条切线 + 大圆弧（屏幕坐标系，y 向下）。"""
    d = cy - apex_y
    alpha = math.asin(min(1.0, r / d))
    start = 1.5 * math.pi - alpha          # 左上方切点
    span = -(2 * math.pi - 2 * alpha)      # 逆时针走大弧：左 → 下 → 右
    points: list[tuple[float, float]] = [(cx, apex_y)]
    steps = 120
    for i in range(steps + 1):
        a = start + span * (i / steps)
        points.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    points.append((cx, apex_y))
    return points


def draw_logo(img: Image.Image, scale: float = 1.0, factor: float = 1.0) -> Image.Image:
    draw = ImageDraw.Draw(img, "RGBA")
    cx, cy = 256.0 * factor, 300.0 * factor
    r = 96 * scale * factor
    apex = cy - (cy - 112 * scale * factor)
    pts = drop_points(cx, cy, r, apex)
    width = max(4, int(20 * scale * factor))
    draw.line(pts, fill=(4, 35, 31, 220), width=width, joint="curve")
    # 加号（圆角矩形，避免线条端点为直角）
    bar = max(3, int(11 * scale * factor))
    length = 84 * scale * factor
    draw.rounded_rectangle(
        [cx - bar, cy - length / 2, cx + bar, cy + length / 2], radius=bar, fill=(4, 35, 31, 220)
    )
    draw.rounded_rectangle(
        [cx - length / 2, cy - bar, cx + length / 2, cy + bar], radius=bar, fill=(4, 35, 31, 220)
    )
    return img


def rounded(img: Image.Image, radius: int) -> Image.Image:
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width - 1, img.height - 1], radius=radius, fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    # 4 倍超采样后缩放，边缘更平滑
    factor = 4
    big = SIZE * factor
    base = highlight(gradient(big))
    icon_big = rounded(draw_logo(base.copy(), 1.0, factor), 116 * factor)
    icon = icon_big.resize((SIZE, SIZE), Image.LANCZOS)
    icon.save(os.path.join(OUT, "icon-512.png"))

    icon.resize((192, 192), Image.LANCZOS).save(os.path.join(OUT, "icon-192.png"))
    icon.resize((180, 180), Image.LANCZOS).save(os.path.join(OUT, "apple-touch-icon.png"))
    icon.resize((32, 32), Image.LANCZOS).save(os.path.join(OUT, "favicon-32.png"))

    maskable_big = draw_logo(highlight(gradient(big)), 0.72, factor)
    maskable_big.resize((SIZE, SIZE), Image.LANCZOS).save(os.path.join(OUT, "icon-maskable-512.png"))

    print("icons written to", OUT)


if __name__ == "__main__":
    main()
