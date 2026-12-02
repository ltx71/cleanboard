"""准备演示素材：室内照片裁切 + 手写签名图。

运行：python tools/prepare_demo.py
输入：demo/raw/a-f.jpg（Unsplash 免费授权图片）
输出：demo/photo-1..6.jpg、demo/sig-1..5.png
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "demo", "raw")
OUT = os.path.join(ROOT, "demo")
KEYS = ["e", "c", "b", "f", "a", "d"]  # 明亮、整洁的室内照片优先


def crop_photo(src: str, dst: str) -> None:
    im = Image.open(src).convert("RGB")
    target = (1200, 900)
    ratio = max(target[0] / im.width, target[1] / im.height)
    im = im.resize((int(im.width * ratio) + 1, int(im.height * ratio) + 1), Image.LANCZOS)
    left = (im.width - target[0]) // 2
    top = (im.height - target[1]) // 2
    im = im.crop((left, top, left + target[0], top + target[1]))
    # 轻微提亮 + 柔光，统一成「刚打扫完」的清爽观感
    from PIL import ImageEnhance

    im = ImageEnhance.Brightness(im).enhance(1.04)
    im = ImageEnhance.Color(im).enhance(1.05)
    im.save(dst, quality=84, optimize=True)


def signature(path: str, seed: int) -> None:
    rnd = random.Random(seed)
    W, H = 640, 220
    im = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(im)

    def stroke(x0, y0, width, amp, freq, phase, lift=0.0):
        pts = []
        for i in range(90):
            t = i / 89
            x = x0 + t * 470
            y = y0 - math.sin(t * freq * math.pi + phase) * amp - t * lift
            y += math.sin(t * 17 + seed) * 2.2
            pts.append((x, y))
        d.line(pts, fill=(12, 20, 40), width=width, joint="curve")

    stroke(60, 120 + rnd.randint(-8, 8), 4, 34, 1.6, 0.4, 12)
    stroke(70, 150 + rnd.randint(-6, 6), 2, 20, 2.3, 1.9, 4)
    # 收尾的一笔挑锋
    tail = [(520 + i * 3, 150 - i * 1.6 + math.sin(i / 2) * 2) for i in range(24)]
    d.line(tail, fill=(12, 20, 40), width=2, joint="curve")
    # 轻扫的笔锋阴影
    im = im.filter(ImageFilter.GaussianBlur(0.25))
    im.save(path)


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for i, key in enumerate(KEYS, start=1):
        src = os.path.join(RAW, f"{key}.jpg")
        if not os.path.exists(src):
            print("missing", src)
            continue
        crop_photo(src, os.path.join(OUT, f"photo-{i}.jpg"))
    for i in range(1, 6):
        signature(os.path.join(OUT, f"sig-{i}.png"), seed=i * 7 + 3)
    print("demo assets ready:", OUT)


if __name__ == "__main__":
    main()
