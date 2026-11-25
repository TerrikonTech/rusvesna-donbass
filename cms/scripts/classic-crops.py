# Документальные кадры для версии по ТЗ: вырезаются из плакатов выставки.
# Берётся самый крупный доступный вариант плаката (презентация «макеты 2014» крупнее, чем posters-ru):
# для каждого плаката posters-ru ищется такой же в rv-src/maket2014 по уменьшенной копии.
# Запуск: python scripts/classic-crops.py  → public/assets/classic/<name>.jpg, затем classic-selective.py
import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'rv-src')
RU = os.path.join(ROOT, 'posters-ru')
BIG = os.path.join(ROOT, 'maket2014')
DST = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'classic')

# имя кадра, плакат, доли x0, y0, x1, y1
CROPS = [
    ('hero-crowd', '2014_03', 0.085, 0.592, 0.512, 0.716), ('oga-flags', '2014_07', 0.585, 0.285, 0.945, 0.425), ('oga-crowd', '2014_07', 0.585, 0.522, 0.945, 0.612),
    ('vote-crowd', '2014_10', 0.06, 0.485, 0.465, 0.645), ('ballot', '2014_10', 0.585, 0.725, 0.945, 0.915), ('basement', '2014_11', 0.575, 0.275, 0.925, 0.425),
    ('ruins-house', '2014_11', 0.06, 0.625, 0.445, 0.795), ('militia', '2014_12', 0.06, 0.485, 0.545, 0.745), ('soldier', '2014_13', 0.607, 0.258, 0.922, 0.422),
    ('airport', '2014_13', 0.06, 0.785, 0.515, 0.925), ('ballot-box', '2022_11', 0.575, 0.285, 0.925, 0.455), ('kremlin', '2022_13', 0.575, 0.305, 0.925, 0.465),
    ('flags-people', '2022_13', 0.068, 0.548, 0.448, 0.692), ('youth', '2022_16', 0.603, 0.29, 0.922, 0.462), ('crimea-troops', '2014_03', 0.615, 0.662, 0.895, 0.735),
]

def small(path):
    im = Image.open(path); im.draft('RGB', (200, 280))
    return np.asarray(im.convert('L').resize((40, 55))).astype(np.float32)

big = [f for f in os.listdir(BIG) if f.startswith('s') and f.endswith('.jpeg')]
big_small = {}
for f in big:
    w, h = Image.open(os.path.join(BIG, f)).size
    if abs(w / h - 0.728) < 0.01: big_small[f] = small(os.path.join(BIG, f))

for name, poster, x0, y0, x1, y1 in CROPS:
    ru = os.path.join(RU, poster + '.jpg')
    s = small(ru)
    best = min(big_small, key=lambda f: float(((big_small[f] - s) ** 2).mean()))
    err = float(((big_small[best] - s) ** 2).mean())
    src = os.path.join(BIG, best) if err < 400 else ru
    im = Image.open(src).convert('RGB')
    W, H = im.size
    if Image.open(ru).size[0] >= W: im = Image.open(ru).convert('RGB'); W, H = im.size; src = ru
    c = im.crop((int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H)))
    if c.width > 1400: c = c.resize((1400, int(c.height * 1400 / c.width)), Image.LANCZOS)
    c.save(os.path.join(DST, name + '.jpg'), quality=86, optimize=True, progressive=True)
    print(f'{name:14} {os.path.basename(src):26} err={err:6.0f} {c.size}')
