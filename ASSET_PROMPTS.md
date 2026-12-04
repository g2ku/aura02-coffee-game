# Промпты для картинок Aura02 Coffee (Gemini)

Всё в игре **необязательно**: нет картинки — игра рисует по-старому. Каждая готовая картинка просто «встаёт» на своё место. Сколько осталось — смотри на странице проверки `index.html?test&assets` (открой игру с таким хвостом в адресе).

Слотов всего: **102**.

## Как добавить картинку (5 шагов)
1. **Сгенерируй** картинку в Gemini по промпту из списка ниже (стиль-якорь уже вставлен в начало каждого промпта — копируй блок целиком).
2. **Назови файл** точно так, как написано (например `barista_1.png`). Регистр и подчёркивания важны. **Только формат `.png`** (`.webp` игра не ищет). Бариста и гостей нумеруй подряд с 1 без пропусков (`barista_1`, `barista_2`…) — если нет `_1`, следующие не ищутся.
3. **Положи** в нужную папку внутри `assets/` (путь написан в заголовке каждого слота: `assets/bg/bg_classic.png`).
4. **Увеличь `ASSET_VER` в `data.js` на 1** (одна цифра в строке `const ASSET_VER = …`). Игра запоминает, каких файлов нет, чтобы не стучаться за ними при каждом запуске; новая цифра сбрасывает эту память (и обходит старый кэш Telegram, если ты заменил картинку на новую с тем же именем). Делай это каждый раз, когда добавил или заменил картинки.
5. **Обнови страницу** игры. Если картинка не появилась — открой `?test&assets`: эта страница проверяет все слоты заново и показывает, что игра нашла, а чего нет.

Размер: если Gemini выдал другой размер/пропорции — это нормально, игра подгонит. Главное — пропорции близки к указанным (квадрат — квадратный, гость — высокий и узкий). Файлы лучше сжать (tinypng.com или squoosh.app): фон ≤ 300 КБ, остальное ≤ 100 КБ — игра грузится в Telegram.

**Прозрачный фон.** Gemini часто не умеет настоящую прозрачность и рисует «шахматку» или белый фон. Решение: проси «на ровном однотонном зелёном фоне (#00ff00)» — и удали фон бесплатно в remove.bg или в Photoshop/Photopea («волшебная палочка»). Или просто напиши Gemini вторым сообщением: «Теперь убери фон, оставь только персонажа, сохрани как PNG с прозрачностью». В списке ниже промпты уже написаны под зелёный фон там, где нужна прозрачность.

## Как держать единый стиль
- Делай **всё в одном чате** с Gemini (не открывай новый на каждую картинку) — он помнит стиль.
- Первой сделай картинку **фона «Классика»**. Когда получится красиво — прикрепи её к следующим запросам и добавь: «Keep exactly the same art style, line quality, color palette and lighting as the attached reference image».
- Затем одного бариста (`barista_1`) → к нему прикладывай референс при остальных бариста; одного гостя (`guest_1`) → при остальных гостях; один портрет → при остальных портретах.
- Всегда вставляй **стиль-якорь** целиком — одинаковый текст в каждом запросе.
- Не нравится — пиши «regenerate, same style, but …» и уточняй, а не начинай с нуля.
- Делай пачками: сначала все бариста, потом все гости и т.д. — так стиль точнее держится.

## Стиль-якорь (уже вставлен в начало каждого промпта ниже)

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark.
```

Общий ракурс сцены игры: **плоский вид «прямо в лоб»** (как театральная сцена): задняя стена, внизу пол, горизонт пола на 68% высоты картинки. Персонажи и мебель — тоже строго спереди/сбоку, без перспективы и изометрии. Тогда всё из разных картинок складывается в одну сцену.

> Для «зелёного фона» (прозрачные картинки) к каждому промпту уже добавлено: `isolated on a flat solid #00ff00 green background, no shadow on the background`.

## 1. Фоны интерьера (9 шт.) — папка `assets/bg/`
Только **стена и пол**. Окно, дверь, меню-доска, стойка, столы, люди рисуются игрой поверх, поэтому на картинке их быть **не должно**. Следи, чтобы линия, где стена переходит в пол, была на ~68% высоты (примерно 300 px из 440).

#### `bg/bg_classic.png` — Классика
- **Что это:** Тёмная коричневая стена с лёгким кирпичом, деревянный пол.
- **Размер:** 720×440 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Empty cafe interior, straight-on flat front view. The back wall fills the top 68% of the image: dark warm brown wall with subtle brick pattern, medium-brown wooden plank floor. The floor fills the bottom 32% with a straight horizontal floor line (no perspective). A thin darker baseboard where wall meets floor. NO windows, NO doors, NO furniture, NO plants, NO people, NO signs or pictures — only wall and floor. Aspect ratio 720:440 (about 16:10).
```

#### `bg/bg_scandi.png` — Скандинавский
- **Что это:** Светлая бежевая стена, светлый дубовый пол.
- **Размер:** 720×440 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Empty cafe interior, straight-on flat front view. The back wall fills the top 68% of the image: light beige-white plaster wall with soft texture, light honey-colored oak floor. The floor fills the bottom 32% with a straight horizontal floor line (no perspective). A thin darker baseboard where wall meets floor. NO windows, NO doors, NO furniture, NO plants, NO people, NO signs or pictures — only wall and floor. Aspect ratio 720:440 (about 16:10).
```

#### `bg/bg_loft.png` — Лофт
- **Что это:** Графитовая стена-бетон/кирпич, тёмный пол.
- **Размер:** 720×440 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Empty cafe interior, straight-on flat front view. The back wall fills the top 68% of the image: dark grey concrete and raw brick wall in graphite tones, dark polished concrete floor. The floor fills the bottom 32% with a straight horizontal floor line (no perspective). A thin darker baseboard where wall meets floor. NO windows, NO doors, NO furniture, NO plants, NO people, NO signs or pictures — only wall and floor. Aspect ratio 720:440 (about 16:10).
```

#### `bg/bg_emerald.png` — Изумруд
- **Что это:** Глубокая изумрудная стена, тёплый деревянный пол.
- **Размер:** 720×440 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Empty cafe interior, straight-on flat front view. The back wall fills the top 68% of the image: deep emerald-green painted wall with fine wainscoting, warm wooden floor. The floor fills the bottom 32% with a straight horizontal floor line (no perspective). A thin darker baseboard where wall meets floor. NO windows, NO doors, NO furniture, NO plants, NO people, NO signs or pictures — only wall and floor. Aspect ratio 720:440 (about 16:10).
```

#### `bg/bg_terra.png` — Терракота
- **Что это:** Терракотовая стена, тёмный деревянный пол.
- **Размер:** 720×440 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Empty cafe interior, straight-on flat front view. The back wall fills the top 68% of the image: warm terracotta-orange stucco wall, dark wood-plank floor. The floor fills the bottom 32% with a straight horizontal floor line (no perspective). A thin darker baseboard where wall meets floor. NO windows, NO doors, NO furniture, NO plants, NO people, NO signs or pictures — only wall and floor. Aspect ratio 720:440 (about 16:10).
```

#### `bg/bg_night.png` — Ночной город
- **Что это:** Тёмно-синяя ночная стена, тёмный пол.
- **Размер:** 720×440 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Empty cafe interior, straight-on flat front view. The back wall fills the top 68% of the image: deep midnight-blue navy wall with tiny faint star-like speckles, dark blue-grey floor, moody cozy night feeling. The floor fills the bottom 32% with a straight horizontal floor line (no perspective). A thin darker baseboard where wall meets floor. NO windows, NO doors, NO furniture, NO plants, NO people, NO signs or pictures — only wall and floor. Aspect ratio 720:440 (about 16:10).
```

#### `bg/bg_sakura.png` — Сакура
- **Что это:** Нежно-розовая стена с намёком на ветки сакуры.
- **Размер:** 720×440 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Empty cafe interior, straight-on flat front view. The back wall fills the top 68% of the image: soft pink wall with a faint cherry-blossom branch pattern, light warm wooden floor. The floor fills the bottom 32% with a straight horizontal floor line (no perspective). A thin darker baseboard where wall meets floor. NO windows, NO doors, NO furniture, NO plants, NO people, NO signs or pictures — only wall and floor. Aspect ratio 720:440 (about 16:10).
```

#### `bg/bg_steppe.png` — Степь
- **Что это:** Оливковая стена с едва заметным степным орнаментом.
- **Размер:** 720×440 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Empty cafe interior, straight-on flat front view. The back wall fills the top 68% of the image: olive-green wall with a subtle kazakh-steppe ornament pattern, warm brown wooden floor. The floor fills the bottom 32% with a straight horizontal floor line (no perspective). A thin darker baseboard where wall meets floor. NO windows, NO doors, NO furniture, NO plants, NO people, NO signs or pictures — only wall and floor. Aspect ratio 720:440 (about 16:10).
```

#### `bg/bg_gold.png` — Золотой век
- **Что это:** Золотисто-коричневая арт-деко стена, тёмный паркет.
- **Размер:** 720×440 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Empty cafe interior, straight-on flat front view. The back wall fills the top 68% of the image: rich golden-brown art-deco wall with thin gold lines, dark parquet floor. The floor fills the bottom 32% with a straight horizontal floor line (no perspective). A thin darker baseboard where wall meets floor. NO windows, NO doors, NO furniture, NO plants, NO people, NO signs or pictures — only wall and floor. Aspect ratio 720:440 (about 16:10).
```

### Вид из окна (3 шт.)
Рисуется **внутри окна** сцены (оно небольшое, ~110×90 в игре). Игра плавно перетекает день → вечер → ночь. Без рамы окна — только вид.

#### `bg/bg_window_day.png` — День
- **Что это:** Вид из окна днём.
- **Размер:** 220×180 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. View out of a window during a sunny day, no window frame: bright blue sky with a few soft white clouds, simple stylized city skyline of rounded mid-rise buildings in soft blue-grey, a little green trees at the bottom. Straight-on flat view. Aspect ratio 11:9.
```

#### `bg/bg_window_evening.png` — Вечер
- **Что это:** Вид из окна на закате.
- **Размер:** 220×180 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. View out of a window at sunset, no window frame: warm orange-pink-purple gradient sky, soft clouds lit gold, the same stylized city skyline as a darker bluish silhouette with a few warm lit windows. Straight-on flat view. Aspect ratio 11:9.
```

#### `bg/bg_window_night.png` — Ночь
- **Что это:** Вид из окна ночью.
- **Размер:** 220×180 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. View out of a window at night, no window frame: deep navy sky with soft stars and a crescent moon, the same stylized city skyline as dark silhouettes with many warm yellow lit windows. Straight-on flat view. Aspect ratio 11:9.
```

## 2. Предметы сцены (5 шт.) — папка `assets/props/`
Необязательные: если картинки нет, нарисуется как раньше. Все — строго спереди, на зелёном фоне.

#### `props/prop_counter.png` — Барная стойка
- **Что это:** Длинная стойка слева, вид спереди. Верх стойки — на самом верху картинки, низ упирается в нижний край.
- **Размер:** 576×176 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. A cafe service counter seen straight from the front, very wide and low: warm wooden top edge slab in caramel color, dark espresso-brown front panel with vertical wooden slats. Fills the entire image width, top edge of the counter at the very top of the image, bottom at the very bottom. Aspect ratio 576:176 (wide, about 3.3:1). Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `props/prop_table.png` — Столик
- **Что это:** Маленький круглый столик на одной ножке.
- **Размер:** 192×160 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. A small round cafe table on a single pedestal leg, side elevation, light caramel wooden round top seen almost edge-on (very slight top view), dark brown leg and small round base. Centered. Aspect ratio 6:5. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `props/prop_machine.png` — Кофемашина
- **Что это:** Профессиональная эспрессо-машина на стойке.
- **Размер:** 256×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. A professional two-group espresso machine seen straight from the front: brushed steel and cream body, two portafilter groups, small gauges, a tiny green indicator light on the right, drip tray at the bottom. Centered. Aspect ratio 4:3. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `props/prop_plant.png` — Растение в горшке
- **Что это:** Комнатное растение в терракотовом горшке.
- **Размер:** 160×256 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. A leafy indoor plant (like a ficus or monstera) in a terracotta pot, side elevation, full plant visible, pot at the bottom. Tall and narrow composition. Aspect ratio 5:8. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `props/prop_showcase.png` — Витрина с выпечкой
- **Что это:** Стеклянная витрина с круассанами и булочками.
- **Размер:** 320×160 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. A small glass pastry display case seen straight from the front: wooden base, transparent glass with soft highlights, croissants, buns and a small cake inside. Aspect ratio 2:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

## 3. Бариста (5 шт.) — папка `assets/barista/`
Показаны **по пояс** (ниже закрывает стойка), лицом к зрителю, в форме Aura02: кремовая футболка + тёмный фартук. Рисуются очень маленькими — делай крупные чёткие формы, выразительное лицо, без мелких деталей. Сначала сделай №1, потом прикладывай как референс.

#### `barista/barista_1.png` — Бариста 1
- **Что это:** Бариста 1: разный внешний вид.
- **Размер:** 240×320 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Waist-up portrait of a friendly barista, facing the viewer, symmetrical front view, young woman with a brown ponytail, friendly smile, cream t-shirt, dark brown apron, caramel cap. Chunky simple shapes, expressive face, hands not visible. Aspect ratio 3:4. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `barista/barista_2.png` — Бариста 2
- **Что это:** Бариста 2: разный внешний вид.
- **Размер:** 240×320 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Waist-up portrait of a friendly barista, facing the viewer, symmetrical front view, young man with short black hair and a light beard, big smile, cream t-shirt, dark brown apron, brown cap. Chunky simple shapes, expressive face, hands not visible. Aspect ratio 3:4. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `barista/barista_3.png` — Бариста 3
- **Что это:** Бариста 3: разный внешний вид.
- **Размер:** 240×320 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Waist-up portrait of a friendly barista, facing the viewer, symmetrical front view, woman with curly dark hair and round glasses, cheerful, cream t-shirt, dark apron, no cap. Chunky simple shapes, expressive face, hands not visible. Aspect ratio 3:4. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `barista/barista_4.png` — Бариста 4
- **Что это:** Бариста 4: разный внешний вид.
- **Размер:** 240×320 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Waist-up portrait of a friendly barista, facing the viewer, symmetrical front view, young man with tanned skin, short wavy hair and a headband, relaxed smile, cream t-shirt, dark apron. Chunky simple shapes, expressive face, hands not visible. Aspect ratio 3:4. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `barista/barista_5.png` — Бариста 5
- **Что это:** Бариста 5: разный внешний вид.
- **Размер:** 240×320 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Waist-up portrait of a friendly barista, facing the viewer, symmetrical front view, older woman with grey-streaked bun hair, warm kind smile, cream t-shirt, dark brown apron, small gold earrings. Chunky simple shapes, expressive face, hands not visible. Aspect ratio 3:4. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

## 4. Гости (8 шт.) — папка `assets/guests/`
Прохожие посетители. **Вид сбоку, весь рост, лицом ВПРАВО**, стоят ровно (нейтральная поза шага). Игра сама отзеркаливает и покачивает. Ноги — внизу картинки. Делай разных: возраст, одежда, цвет.

#### `guests/guest_1.png` — Гость 1
- **Что это:** Посетитель №1.
- **Размер:** 160×256 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Full-body side view of a cafe guest walking pose (neutral), facing RIGHT, student guy with a backpack, hoodie and sneakers. Head about one fifth of body height, feet at the very bottom of the image. Tall and narrow composition. Aspect ratio 5:8. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `guests/guest_2.png` — Гость 2
- **Что это:** Посетитель №2.
- **Размер:** 160×256 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Full-body side view of a cafe guest walking pose (neutral), facing RIGHT, office woman in a blazer and skirt holding a small bag. Head about one fifth of body height, feet at the very bottom of the image. Tall and narrow composition. Aspect ratio 5:8. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `guests/guest_3.png` — Гость 3
- **Что это:** Посетитель №3.
- **Размер:** 160×256 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Full-body side view of a cafe guest walking pose (neutral), facing RIGHT, elderly man with a walking cap, cardigan and a cane. Head about one fifth of body height, feet at the very bottom of the image. Tall and narrow composition. Aspect ratio 5:8. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `guests/guest_4.png` — Гость 4
- **Что это:** Посетитель №4.
- **Размер:** 160×256 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Full-body side view of a cafe guest walking pose (neutral), facing RIGHT, teenage girl with pigtails, colorful jacket and jeans. Head about one fifth of body height, feet at the very bottom of the image. Tall and narrow composition. Aspect ratio 5:8. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `guests/guest_5.png` — Гость 5
- **Что это:** Посетитель №5.
- **Размер:** 160×256 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Full-body side view of a cafe guest walking pose (neutral), facing RIGHT, young man in a business suit with a laptop bag. Head about one fifth of body height, feet at the very bottom of the image. Tall and narrow composition. Aspect ratio 5:8. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `guests/guest_6.png` — Гость 6
- **Что это:** Посетитель №6.
- **Размер:** 160×256 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Full-body side view of a cafe guest walking pose (neutral), facing RIGHT, mother in a casual coat with a tote bag. Head about one fifth of body height, feet at the very bottom of the image. Tall and narrow composition. Aspect ratio 5:8. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `guests/guest_7.png` — Гость 7
- **Что это:** Посетитель №7.
- **Размер:** 160×256 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Full-body side view of a cafe guest walking pose (neutral), facing RIGHT, tourist in a bright shirt and shorts with a camera around the neck. Head about one fifth of body height, feet at the very bottom of the image. Tall and narrow composition. Aspect ratio 5:8. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `guests/guest_8.png` — Гость 8
- **Что это:** Посетитель №8.
- **Размер:** 160×256 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Full-body side view of a cafe guest walking pose (neutral), facing RIGHT, bearded man in a denim jacket and beanie. Head about one fifth of body height, feet at the very bottom of the image. Tall and narrow composition. Aspect ratio 5:8. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

## 5. Портреты постоянных гостей (40 шт.) — папка `assets/regulars/`
Квадрат, **портрет по плечи**, лицо анфас/чуть в три четверти, смотрит на зрителя, **одинаковый ракурс и масштаб** у всех, фон — простой мягкий тёплый градиент (рамку не рисуй: игра обрежет кружком/скруглением и добавит свою рамку по редкости). Лицо — в центре, оставь поля. Делай по одному, всегда прикладывая первый удачный портрет как референс.

#### `regulars/regular_aigul.png` — Айгуль Сериковна
- **Что это:** Айгуль Сериковна — учительница из школы за углом. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, kind Kazakh schoolteacher in her 40s, hair in a neat bun, cardigan, a small chalk-dust smudge, holding a notebook. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_erlan.png` — Ерлан
- **Что это:** Ерлан — фрилансер, пишет код за дальним столом. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, young Kazakh freelance programmer, messy black hair, hoodie, headphones around the neck, laptop sticker vibes. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_raya.png` — Бабушка Рая
- **Что это:** Бабушка Рая — гуляет с внуками по парку. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, cheerful grandmother with a white headscarf and rosy cheeks, knitted shawl, warm smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_bakhyt.png` — Бахытжан
- **Что это:** Бахытжан — таксист, знает каждую яму в городе. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, middle-aged taxi driver with a mustache, flat cap, checkered shirt, friendly tired smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_dinara.png` — Динара
- **Что это:** Динара — студентка-медик, вечно с конспектами. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, female medical student with a ponytail, white coat, stethoscope, stacks of notes, sleepy but cheerful. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_vadim.png` — Вадим
- **Что это:** Вадим — мастер из автосервиса напротив. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, car mechanic with short hair, blue work jacket, a smudge of grease on the cheek, thumbs-up smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_gulmira.png` — Гульмира
- **Что это:** Гульмира — медсестра после ночной смены. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, nurse after a night shift, medical scrub cap, tired kind eyes, light-blue scrubs, soft smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_arman.png` — Арман
- **Что это:** Арман — курьер на велосипеде, приезжает только по будням. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, bike courier with a cycling cap and a delivery backpack, sporty, energetic grin. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_kolya.png` — Дядя Коля
- **Что это:** Дядя Коля — дачник с корзиной яблок. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, elderly village gardener with a straw hat and a basket of apples, weathered happy face. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_serik.png` — Серик
- **Что это:** Серик — шеф соседнего ресторана. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, chef in a white double-breasted jacket and tall hat, big jolly smile, small mustache. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_elvira.png` — Эльвира
- **Что это:** Эльвира — иллюстратор, рисует прямо за столом. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, illustrator woman with a colorful scarf, paint on her fingers, pencil behind the ear, creative smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_zhanar.png` — Жанар
- **Что это:** Жанар — школьница-отличница. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, schoolgirl straight-A student with braids and round glasses, school uniform, proud smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_aibek.png` — Айбек
- **Что это:** Айбек — гитарист из местной группы. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, rock guitarist with long hair, leather jacket, a guitar neck behind his shoulder, cool smirk. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_timur.png` — Тимур
- **Что это:** Тимур — инструктор с горнолыжной базы. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, ski instructor with a sunburned face, goggles on the forehead, puffy jacket, wide smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_lena.png` — Лена
- **Что это:** Лена — фуд-блогер с кольцевой лампой. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, food blogger woman with a trendy outfit, a ring-light reflection in her eyes, phone in hand, glamorous smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_nurlan.png` — Нурлан Маратович
- **Что это:** Нурлан Маратович — банкир, всегда в костюме. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, banker in a sharp dark suit and tie, neat hair, serious but polite expression. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_alfiya.png` — Альфия
- **Что это:** Альфия — кошатница с пятью кошками. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, cat lady with a cat on her shoulder, oversized sweater with cat-fur, gentle smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_anvar.png` — Анвар
- **Что это:** Анвар — химик, придирчив до слёз. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, chemist in a lab coat and safety glasses, strict perfectionist look, raised eyebrow. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_zarina.png` — Зарина
- **Что это:** Зарина — ведущая радио «Утро-FM». Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, radio host woman with big headphones and a microphone in front, expressive cheerful face. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_ilyas.png` — Ильяс
- **Что это:** Ильяс — поэт, пишет под дождь. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, poet in a dark turtleneck with a scarf, tousled hair, dreamy eyes, a notebook, rain droplets on the shoulders. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_serikbai.png` — Серикбай-ага
- **Что это:** Серикбай-ага — бывший ресторанный критик, которого все боятся. Редкость: легендарный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, elderly retired food critic, grey hair, thick eyebrows, monocle-like round glasses, bow tie, intimidating stern look. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_kamila.png` — Камила
- **Что это:** Камила — актриса, снимается в сериале. Редкость: легендарный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, glamorous actress with wavy hair, sunglasses pushed up, elegant scarf, star-like confident smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_kenzhe.png` — Кенжебай-ата
- **Что это:** Кенжебай-ата — аксакал, помнит город без этих высоток. Редкость: легендарный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, wise elderly Kazakh aksakal with a white beard, traditional kalpak hat, deep kind wrinkles. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_rustem.png` — Рустем
- **Что это:** Рустем — владелец сети кофеен из другого города — инкогнито. Редкость: легендарный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, mysterious incognito businessman with sunglasses, cap pulled low and a raised collar, subtle smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_ayaz.png` — Аяз Ата (событие)
- **Что это:** Аяз Ата — дед-мороз, который зашёл погреться между подарками. Редкость: легендарный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, Kazakh winter Santa (Ayaz Ata) with a white beard, blue fur-trimmed coat and hat, snowflakes, jolly. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_nurzhan.png` — Нуржан-ага (событие)
- **Что это:** Нуржан-ага — домбрист, ходит по кофейням в дни Наурыза. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, elderly dombra player in a traditional Kazakh chapan and tubeteika hat, holding a dombra, gentle smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_madina.png` — Мадина (событие)
- **Что это:** Мадина — флорист из цветочного напротив, разносит букеты. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, young florist woman with a flower crown and a bouquet, spring dress, bright happy smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_jack.png` — Джек (событие)
- **Что это:** Джек — тыква, которая оказалась человеком в костюме. Или наоборот. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, person in a big pumpkin-head costume with a carved smile, playful spooky-cute, orange tones, tiny bat accessory. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_madiyar.png` — Мадияр Ержанович (Астана)
- **Что это:** Мадияр Ержанович — чиновник из министерства, всегда при галстуке. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, middle-aged Kazakh man in a neat grey suit and tie with a ministry lanyard badge, calm formal expression, short dark hair. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_zhanel.png` — Жанель (Астана)
- **Что это:** Жанель — студентка, учит английский в кофейне. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, young Kazakh woman student with headphones around her neck and an English textbook, long dark hair, friendly curious smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_ilya.png` — Илья (Астана)
- **Что это:** Илья — курьер, которому не страшны −30. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, young courier in a thick puffy jacket and a frosty scarf, fur ushanka hat with frost, rosy cheeks, delivery backpack straps, shivering but cheerful. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_tolegen.png` — Төлеген-аға (Астана)
- **Что это:** Төлеген-аға — архитектор, рисовал башни столицы. Редкость: легендарный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, elderly Kazakh architect with silver hair and round glasses, tubular blueprint roll under his arm, tiny sketch of a tower in his pocket, wise warm smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_gulnara.png` — Гүлнар-апа (Шымкент)
- **Что это:** Гүлнар-апа — печёт баурсаки на углу. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, friendly middle-aged woman in a bright headscarf and apron, holding a plate of golden baursaki, warm motherly smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_azamat.png` — Азамат (Шымкент)
- **Что это:** Азамат — курьер на мопеде, сорок заказов в день. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, young delivery guy in a helmet with a thermal delivery bag, sweaty and tired but grinning, hot summer vibe. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_dilnoza.png` — Дильноза (Шымкент)
- **Что это:** Дильноза — певица, выступает на свадьбах по всему югу. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, glamorous singer in a sparkly stage dress holding a microphone, bold earrings, big cheerful smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_samat.png` — Самат-ага (Шымкент)
- **Что это:** Самат-ага — мастер с базара, торгуется даже за кофе. Редкость: легендарный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, older bazaar craftsman with a mustache and a skullcap (tubeteika), leather apron, sly bargaining smile, a measuring tape around his neck. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_khalid.png` — Халид (Дубай)
- **Что это:** Халид — местный предприниматель, любит финики к кофе. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, Emirati businessman in a white kandura and white ghutra headdress, small bowl of dates, calm dignified smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_irina.png` — Ирина (Дубай)
- **Что это:** Ирина — риелтор из Марины, говорит на пяти языках. Редкость: обычный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, smart realtor woman in a blazer with a keychain of apartment keys and a tablet, blonde hair in a bun, professional friendly smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_tom.png` — Том (Дубай)
- **Что это:** Том — турист из Лондона, снимает каждую чашку. Редкость: редкий.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, young tourist in a bright Hawaiian shirt with sunglasses on his head, smartphone photographing an iced coffee, sunburned nose, wide smile. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

#### `regulars/regular_rashid.png` — Шейх Рашид (Дубай)
- **Что это:** Шейх Рашид — владелец башни напротив, пьёт только лучшее. Редкость: легендарный.
- **Размер:** 256×256 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Square shoulders-up character portrait, facing the viewer, slight three-quarter angle, centered face with margin around, dignified elderly sheikh in an elegant white kandura and golden-trimmed bisht cloak, neat grey beard, subtle proud smile, tiny tower pin on the chest. Simple soft warm cream-to-peach gradient background (no frame, no border, no text). Same framing and scale as all other portraits in the series. Aspect ratio 1:1.
```

## 6. Иконки напитков (14 шт.) — папка `assets/drinks/`
Квадрат, предмет по центру, **крупно, с запасом полей**, лёгкий угол сверху (3/4), читается на маленьком размере (иконка в игре ~30–40 px). Последние 4 — сезонные (события).

#### `drinks/drink_espresso.png` — Эспрессо
- **Что это:** Иконка напитка «Эспрессо».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a small white espresso cup with thick golden crema on a saucer. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_americano.png` — Американо
- **Что это:** Иконка напитка «Американо».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a tall white cup of black americano coffee with light steam. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_cappuccino.png` — Капучино
- **Что это:** Иконка напитка «Капучино».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a wide cappuccino cup with a milk-foam heart latte art on a saucer. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_latte.png` — Латте
- **Что это:** Иконка напитка «Латте».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a tall clear glass of latte with layers of milk and coffee and a swirl of foam. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_flat.png` — Флэт уайт
- **Что это:** Иконка напитка «Флэт уайт».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a small tulip-shaped flat white cup with neat white microfoam dot latte art. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_raf.png` — Раф
- **Что это:** Иконка напитка «Раф».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a glass mug of creamy raf coffee with a dusting of vanilla and a vanilla pod. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_matcha.png` — Матча-латте
- **Что это:** Иконка напитка «Матча-латте».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a glass of green matcha latte with white milk swirl and a bamboo whisk beside. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_cocoa.png` — Какао
- **Что это:** Иконка напитка «Какао».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a mug of hot chocolate with whipped cream and small marshmallows. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_ice_latte.png` — Айс-латте
- **Что это:** Иконка напитка «Айс-латте».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a tall glass of iced latte with ice cubes, milk layers and a straw. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_tea.png` — Чай
- **Что это:** Иконка напитка «Чай».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a glass teapot and small cup of hot tea with a lemon slice. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_spiced.png` — Пряный латте
- **Что это:** Иконка напитка «Пряный латте».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a festive spiced latte in a mug with a cinnamon stick, star anise and a tiny pine sprig. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_kozhe.png` — Наурыз-коже латте
- **Что это:** Иконка напитка «Наурыз-коже латте».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a mug of Nauryz-kozhe latte, creamy, with a small tulip and wheat ears beside. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_pinkraf.png` — Розовый раф
- **Что это:** Иконка напитка «Розовый раф».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a glass of pink raf coffee with rose petals and pink foam. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `drinks/drink_pumpkin.png` — Тыквенный латте
- **Что это:** Иконка напитка «Тыквенный латте».
- **Размер:** 192×192 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Game icon of a pumpkin spice latte in a mug with orange foam, cinnamon and a tiny carved pumpkin. Slightly top-down three-quarter view, centered, large with comfortable margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

## 7. Карта города (9 шт.) — папка `assets/map/`

#### `map/map_city.png` — Фон карты города
- **Что это:** Карта сверху, на неё игра кладёт кружки районов и дороги. Центр и края — спокойные, без крупных деталей (под кружками).
- **Размер:** 680×624 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Top-down stylized cartoon city map background, cozy and soft: green parks, a winding blue river with soft banks along the bottom, light beige blocks of small rounded houses, gentle roads, trees. Low contrast and calm, with fewer details in the center and wide empty areas so icons can be placed on top. No text, no labels, no icons, no markers. Aspect ratio 680:624 (almost square).
```

#### `map/district_tech.png` — Район «IT-парк»
- **Что это:** Значок района IT-парк: программисты и стартапы.
- **Размер:** 128×128 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Cute isometric-free front-view map icon of a modern glass IT-park building with a small laptop sign and a green tree, a compact little scene on a small round grassy base. Centered with margins, readable at 40 px. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `map/district_uni.png` — Район «Студгородок»
- **Что это:** Значок района Студгородок: студенты и преподаватели.
- **Размер:** 128×128 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Cute isometric-free front-view map icon of a university building with a graduation cap on top and a small clock tower, a compact little scene on a small round grassy base. Centered with margins, readable at 40 px. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `map/district_bc.png` — Район «Деловой квартал»
- **Что это:** Значок района Деловой квартал: офисные сотрудники.
- **Размер:** 128×128 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Cute isometric-free front-view map icon of a tall office business tower with glass facade and little windows, a compact little scene on a small round grassy base. Centered with margins, readable at 40 px. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `map/district_center.png` — Район «Туристический центр»
- **Что это:** Значок района Туристический центр: туристы и горожане.
- **Размер:** 128×128 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Cute isometric-free front-view map icon of a historic tourist center building with columns and a small dome, a little flag, a compact little scene on a small round grassy base. Centered with margins, readable at 40 px. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `map/district_station.png` — Район «Вокзал»
- **Что это:** Значок района Вокзал: пассажиры и таксисты.
- **Размер:** 128×128 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Cute isometric-free front-view map icon of a railway station building with a clock and a small train in front, a compact little scene on a small round grassy base. Centered with margins, readable at 40 px. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `map/district_sleep.png` — Район «Спальный район»
- **Что это:** Значок района Спальный район: семьи и пенсионеры.
- **Размер:** 128×128 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Cute isometric-free front-view map icon of two cozy residential houses with chimneys and a tree, a compact little scene on a small round grassy base. Centered with margins, readable at 40 px. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `map/district_mall.png` — Район «ТРЦ «Aura Plaza»»
- **Что это:** Значок района ТРЦ «Aura Plaza»: шопинг и семьи.
- **Размер:** 128×128 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Cute isometric-free front-view map icon of a big shopping mall with colorful bags and a sign-less glass entrance, a compact little scene on a small round grassy base. Centered with margins, readable at 40 px. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `map/district_embank.png` — Район «Набережная»
- **Что это:** Значок района Набережная: прогулки и свидания.
- **Размер:** 128×128 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Cute isometric-free front-view map icon of a riverside embankment with a lamp post, small boat and gentle waves, a compact little scene on a small round grassy base. Centered with margins, readable at 40 px. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

## 8. Интерфейс (3 шт.) — папка `assets/ui/`

#### `ui/ui_level.png` — Значок уровня
- **Что это:** Медаль/щит, внутри которого игра пишет номер уровня. **Центр оставь пустым**, номер рисует игра.
- **Размер:** 128×128 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. A round golden medal badge with a laurel wreath border and a small ribbon at the top, glossy, the CENTER is an empty smooth warm-cream disc (no number, no text). Symmetrical, centered. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `ui/ui_chest.png` — Сундучок выручки
- **Что это:** Сундучок с монетами для окна «Пока тебя не было».
- **Размер:** 256×256 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. A cute wooden treasure chest slightly open and overflowing with shiny gold coins, brass corners, coffee-bean emblem on the front, soft golden glow. Front 3/4 view, centered, margins. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

#### `ui/ui_beans.png` — Зёрна ✨
- **Что это:** Иконка валюты «зёрна»: кофейное зерно с искрами.
- **Размер:** 96×96 px · **Фон:** прозрачный (PNG)
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. A single glossy coffee bean with a golden shine and three tiny sparkles around it, simple and bold, readable at 20 px. Centered. Aspect ratio 1:1. Isolated on a flat solid #00ff00 green background, no ground shadow, nothing else in the frame.
```

## С каких картинок начать (максимум эффекта)
1. `bg/bg_classic.png` — фон главной сцены, сразу меняет весь экран.
2. `props/prop_counter.png` — стойка, вторая по площади деталь сцены.
3. `barista/barista_1.png` — всегда на виду (потом ещё 2–3 бариста).
4. `guests/guest_1.png` + `guests/guest_2.png` — по залу ходят десятки гостей. Пока гостей-картинок нет, рисуются старые человечки; как появились — выбираются только картинки.
5. `map/map_city.png` + 8 значков районов — карта сети будет выглядеть как настоящая.

Дальше по эффекту: окна (день/вечер/ночь) → портреты постоянных → иконки напитков → остальное.

## 9. Города (6 шт.) — папки `assets/bg/` и `assets/map/`
У каждого нового города два своих слота: вид из окна (вместо обычных окон, пока играешь в этом городе) и фон карты. Алматы использует обычные `bg_window_day/evening/night` и `map_city`. Список городов — `CITIES` в `data.js` (слоты берутся из `ASSET_CITIES`).

#### `bg/bg_window_astana.png` — Вид из окна: Астана
- **Что это:** Пейзаж за окном кофейни в городе Астана.
- **Размер:** 220×180 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. View out of a cafe window, no window frame, a cold winter morning view of a modern capital: stylized futuristic glass towers, a golden tower with a ball on top and a big white tent-shaped dome, pale pink-blue sky, light snow, wind-swept flags. Simple stylized skyline, calm low contrast, no people, no text. Aspect ratio 220:180.
```

#### `map/map_city_astana.png` — Фон карты: Астана
- **Что это:** Карта сверху для сети кофеен в городе Астана. Центр и края спокойные, без крупных деталей (под кружками районов).
- **Размер:** 680×624 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Top-down stylized cartoon city map background, cozy and soft, inspired by Астана: stylized futuristic glass towers, a golden tower with a ball on top and a big white tent-shaped dome, pale pink-blue sky, light snow, wind-swept flags. Low contrast and calm, with fewer details in the center and wide empty areas so icons can be placed on top. No text, no labels, no icons, no markers. Aspect ratio 680:624 (almost square).
```

#### `bg/bg_window_shymkent.png` — Вид из окна: Шымкент
- **Что это:** Пейзаж за окном кофейни в городе Шымкент.
- **Размер:** 220×180 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. View out of a cafe window, no window frame, a hot sunny day in a southern city: low sand-coloured houses, a green tree-lined street, minarets and an old bazaar roof in the distance, strong yellow sun, hazy pale-blue sky. Simple stylized skyline, calm low contrast, no people, no text. Aspect ratio 220:180.
```

#### `map/map_city_shymkent.png` — Фон карты: Шымкент
- **Что это:** Карта сверху для сети кофеен в городе Шымкент. Центр и края спокойные, без крупных деталей (под кружками районов).
- **Размер:** 680×624 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Top-down stylized cartoon city map background, cozy and soft, inspired by Шымкент: low sand-coloured houses, a green tree-lined street, minarets and an old bazaar roof in the distance, strong yellow sun, hazy pale-blue sky. Low contrast and calm, with fewer details in the center and wide empty areas so icons can be placed on top. No text, no labels, no icons, no markers. Aspect ratio 680:624 (almost square).
```

#### `bg/bg_window_dubai.png` — Вид из окна: Дубай
- **Что это:** Пейзаж за окном кофейни в городе Дубай.
- **Размер:** 220×180 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. View out of a cafe window, no window frame, a sunny day in a futuristic desert metropolis: an ultra-tall spired glass skyscraper and other stylized towers, palm trees, a sparkling sea strip, deep blue sky with a few thin clouds. Simple stylized skyline, calm low contrast, no people, no text. Aspect ratio 220:180.
```

#### `map/map_city_dubai.png` — Фон карты: Дубай
- **Что это:** Карта сверху для сети кофеен в городе Дубай. Центр и края спокойные, без крупных деталей (под кружками районов).
- **Размер:** 680×624 px · **Фон:** обычный, без прозрачности
- **Промпт:**

```text
STYLE: cozy 2D game illustration, soft flat shading with a gentle hand-painted feel, rounded friendly shapes, thin warm-brown outlines (#3a2619), soft ambient shadows, warm coffee-shop palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, muted sage green, dusty terracotta), cheerful and cosy mood, clean readable silhouette, straight-on side-elevation view with no perspective distortion, no text, no letters, no logos, no watermark. Top-down stylized cartoon city map background, cozy and soft, inspired by Дубай: an ultra-tall spired glass skyscraper and other stylized towers, palm trees, a sparkling sea strip, deep blue sky with a few thin clouds. Low contrast and calm, with fewer details in the center and wide empty areas so icons can be placed on top. No text, no labels, no icons, no markers. Aspect ratio 680:624 (almost square).
```

