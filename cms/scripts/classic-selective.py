# Фото для версии по ТЗ: как в макетах — чёрно-белый кадр, в цвете остаются только флаги (красный и синий).
# Запуск: python scripts/classic-selective.py   → public/assets/classic/sel-*.jpg
import os
import numpy as np
from PIL import Image, ImageFilter

SRC = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'classic')
NAMES = ['hero-crowd', 'flags-people', 'kremlin', 'oga-flags', 'crimea-troops', 'oga-crowd', 'vote-crowd', 'youth', 'ballot-box', 'militia',
         'soldier', 'airport', 'ruins-house', 'ballot', 'basement']

for name in NAMES:
    im = Image.open(os.path.join(SRC, name + '.jpg')).convert('RGB')
    # кадры вырезаны из плакатов: срезаем белые поля по краям
    a = np.asarray(im).mean(-1)
    rows = np.where(a.mean(1) < 228)[0]; cols = np.where(a.mean(0) < 228)[0]
    im = im.crop((cols[0], rows[0], cols[-1] + 1, rows[-1] + 1))
    hsv = np.asarray(im.convert('HSV')).astype(np.float32) / 255
    h, s, v = hsv[..., 0] * 360, hsv[..., 1], hsv[..., 2]
    red = (h < 14) | (h > 338)
    blue = (h > 214) & (h < 250) & (s > 0.55)  # без неба: оно светлее и голубее флагов
    mask = ((red | blue) & (s > 0.42) & (v > 0.18) & (v < 0.97)).astype(np.float32)
    m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.6))
    m = np.asarray(m).astype(np.float32)[..., None] / 255
    rgb = np.asarray(im).astype(np.float32)
    gray = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    gray = np.clip((gray - 128) * 1.12 + 124, 0, 255)[..., None].repeat(3, -1)
    # цвет флагов чуть приглушаем, чтобы не спорил с бумажным фоном
    col = gray + (rgb - gray) * 0.85
    out = gray * (1 - m) + col * m
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(os.path.join(SRC, 'sel-' + name + '.jpg'), quality=86, optimize=True, progressive=True)
    print(name, im.size)
