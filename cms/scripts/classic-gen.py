# Картинки, сгенерированные по макетам ТЗ (ChatGPT), → ассеты версии по ТЗ.
# Коллажи и плашка приходят на бежевом фоне: фон делаем прозрачным, чтобы они легли на «бумагу» сайта.
# Прозрачность считается так, чтобы картинка поверх того же бежевого выглядела ровно как исходник
# (цвет «распремножается» обратно), — тогда светлая плашка не бледнеет, а брызги не дают ореола.
# Запуск: python scripts/classic-gen.py  (исходники — rv-src/gen)
import os
import numpy as np
from PIL import Image

SRC = os.path.join(os.path.dirname(__file__), '..', '..', 'rv-src', 'gen')
DST = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'classic')


def unbackground(name, out, full, width, quality=80):
    """full — расстояние до цвета фона, при котором пиксель считается полностью непрозрачным;
    шум бумаги (до 14 единиц) уходит в полную прозрачность, иначе файл раздувается."""
    a = np.asarray(Image.open(os.path.join(SRC, name)).convert('RGB')).astype(np.float32)
    edge = np.concatenate([a[:16].reshape(-1, 3), a[-16:].reshape(-1, 3), a[:, :16].reshape(-1, 3), a[:, -16:].reshape(-1, 3)])
    bg = np.median(edge, 0)
    dist = np.sqrt(((a - bg) ** 2).sum(-1))
    alpha = np.clip((dist - 14) / (full - 14), 0, 1)
    k = np.maximum(alpha, 0.02)[..., None]
    rgb = np.clip((a - bg * (1 - k)) / k, 0, 255)
    img = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')
    img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    img.save(os.path.join(DST, out), quality=quality, alpha_quality=70, method=6)
    print(out, 'bg', bg.round(), img.size, os.path.getsize(os.path.join(DST, out)))


unbackground('rv-hero-collage.png', 'hero-collage.webp', 60, 1280)
unbackground('rv-chrono-collage.png', 'chrono-collage.webp', 60, 1100)
unbackground('rv-slab.png', 'hero-slab.webp', 40, 960, 70)

# баннеры-шапки разделов (как шапка «Хронологии» в макете ТЗ): слева пустая бумага с серыми плашками, справа фото
for key in ('chronology', 'geography', 'testimonies', 'media', 'sources', 'analytics', 'about', 'submit'):
    unbackground(f'rv-banner-{key}.png', f'banner-{key}.webp', 40, 1400, 76)

# фото митинга целиком — запасной фон
Image.open(os.path.join(SRC, 'rv-hero-gen.png')).convert('RGB').resize((1200, 800), Image.LANCZOS).save(os.path.join(DST, 'hero-rally.jpg'), quality=82, optimize=True, progressive=True)

# руины для боковой панели (высокий вариант): узкая колонна, достаточно 520 px по ширине
side = Image.open(os.path.join(SRC, 'rv-side-tall.png')).convert('RGB')
side.resize((520, int(side.height * 520 / side.width)), Image.LANCZOS).save(os.path.join(DST, 'side-ruins-tall.jpg'), quality=80, optimize=True, progressive=True)
print('side-ruins-tall.jpg', os.path.getsize(os.path.join(DST, 'side-ruins-tall.jpg')))
