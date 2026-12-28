"""docs/images の「育つ」GIF を横に並べ、note 記事用の 2 本を作る。使い方: python3 tools/note-gif.py（Pillow が必要）"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent / "docs"


def join(names, out, gap=6):
    gifs = [Image.open(ROOT / "images" / f"grow-{n}.gif") for n in names]
    frames = []
    for i in range(min(g.n_frames for g in gifs)):
        parts = []
        for g in gifs:
            g.seek(i)
            parts.append(g.convert("RGB"))
        width = sum(p.width for p in parts) + gap * (len(parts) - 1)
        canvas, x = Image.new("RGB", (width, parts[0].height), "#c4c5c2"), 0
        for p in parts:
            canvas.paste(p, (x, 0))
            x += p.width + gap
        frames.append(canvas.quantize(128, dither=0))
    # 最後のコマだけ長く止める
    time = [150] * (len(frames) - 1) + [1800]
    frames[0].save(ROOT / "note" / "images" / out, save_all=True, append_images=frames[1:], duration=time, loop=0)


join(["bark", "forest", "clover"], "grow1.gif")
join(["carpet", "mural"], "grow2.gif")
