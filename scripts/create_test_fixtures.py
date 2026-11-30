from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / "tests" / "fixtures"
ROOT.mkdir(parents=True, exist_ok=True)

for filename, size, colors in [
    ("editor-sample-2.png", (640, 480), ((42, 92, 128), (224, 164, 92))),
    ("editor-sample-3.webp", (320, 240), ((96, 64, 128), (116, 190, 148))),
]:
    image = Image.new("RGB", size)
    pixels = image.load()
    for y in range(size[1]):
        for x in range(size[0]):
            amount = (x / max(1, size[0] - 1) + y / max(1, size[1] - 1)) / 2
            pixels[x, y] = tuple(round(a + (b - a) * amount) for a, b in zip(*colors))
    draw = ImageDraw.Draw(image)
    draw.ellipse((size[0] * 0.2, size[1] * 0.15, size[0] * 0.72, size[1] * 0.8), fill=(222, 192, 160))
    draw.rectangle((size[0] * 0.55, size[1] * 0.55, size[0] * 0.9, size[1] * 0.9), fill=(44, 60, 52))
    image.save(ROOT / filename)
    print(f"Created {filename}: {size[0]} x {size[1]}")
