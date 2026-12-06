# Картинки из Gemini для этапа 19б — список и промпты

> **Готово 2026-12-06** — все картинки сделаны в Gemini (Pro) и проверены, лежат в `assets/raw/` (37 файлов). Отличия от плана ниже:
> - `counter_front_c` не делали: стойку игра вырезает из самой сцены по многоугольнику (см. ROADMAP 19б) — так совпадение до пикселя.
> - Гости смотрят **вправо** (Gemini упорно рисует так), игра отзеркаливает. Добавлены `guest_1…8_stand` — та же фигура, ноги вместе: второй кадр шага и поза у стойки.
> - Эспрессо — терракотовая чашечка с зёрнами (иначе путался с американо); матча — приглушённая, чтобы не вырезалась с зелёным фоном.
> - Окна — правки одного дневного вида, поэтому совпадают по композиции; капель и хлопьев на них нет (их рисует анимация).
> - Карта: районы стоят там же, где на схеме в игре (IT-парк сверху по центру, Студгородок слева, Деловой справа, Центр в середине, Вокзал справа, Спальный слева внизу, ТРЦ справа внизу, Набережная внизу у реки). Флажок своей кофейни рисует игра.
30 картинок, 4 чата в Gemini. Каждый промпт ниже уже готов: копируй блок целиком.
**Как сохранять:** скачай картинку и положи в папку `assets/raw/` под именем из заголовка (например, `assets/raw/guest_3.png`). Формат неважен: даже если внутри WebP — нормально. Запускать `node tools/assets-prep` не нужно: это сделает сессия этапа 19б (часть имён для неё новые — она заведёт под них места в игре).
**Как держать стиль:** в каждом чате первым сообщением прикладывай образец, указанный в заголовке чата. Если вышло не так — пиши в том же чате: «regenerate, same style, but …», не начинай новый чат.
**Проверка на глаз перед сохранением:** нет букв и надписей; обводка тонкая коричневая, как на образце; фон ровно зелёный (#00ff00), без теней на нём; персонаж целиком, ноги не обрезаны.
Не обязательно делать всё сразу: этап 19б можно начать, когда готовы **чаты 1 и 2** (сцена, стойка, люди). Напитки и карта можно догнать позже — до их прихода игра покажет эмодзи на кремовой плашке.

## Чат 1. Сцена (10 картинок) — образец: `assets/style-test/C_scene.png`
Здесь одна и та же кофейня: сначала основа с зелёным окном, потом ступени роста правкой предыдущей, потом виды из окна. Зелёное окно нужно, чтобы игра подставляла за стекло утро, вечер, ночь, дождь или снег.

### 1. `scene_c_1.png` — основа (уровень 1). Приложи `C_scene.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. Edit the attached coffee shop scene: fill only the glass area of the big window with flat solid #00ff00 green (no mountains, no city, no reflections, window frame stays as is). Keep everything else exactly the same: camera, furniture, counter, plants, lamps, colors, lighting. Wide 16:10 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### 2. `scene_c_2.png` — уровень 5. Приложи `scene_c_1.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. Edit the attached coffee shop scene: add a second espresso machine on the counter and a small glass pastry showcase with croissants at the right end of the counter, plus one more potted plant. Keep the window glass flat #00ff00 green. Keep everything else exactly the same: camera, furniture positions, colors, lighting. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### 3. `scene_c_3.png` — уровень 10. Приложи `scene_c_2.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. Edit the attached coffee shop scene: add a glowing warm neon sign shape on the back wall (abstract coffee cup shape, no letters), a third small round table with two chairs, a shelf with coffee bags and jars, string lights under the ceiling. Keep the window glass flat #00ff00 green. Keep everything else exactly the same. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### 4. `scene_c_4.png` — флагман (уровень 15+). Приложи `scene_c_3.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. Edit the attached coffee shop scene: make it a premium flagship: brass pendant lamps instead of bulbs, a big bookshelf wall, a cozy sofa corner with a Kazakh ornament rug, a large plant in the corner, a polished stone top on the counter. Keep the same layout, camera and counter position. Keep the window glass flat #00ff00 green. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### 5. `counter_front_c.png` — передняя панель стойки. Приложи `scene_c_1.png`
Это главное против «парящих» бариста: игра рисует бариста, а поверх — эту панель, и бариста оказываются за стойкой.
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. Only the front wooden panel of the coffee counter from the attached scene, exactly the same shape, size, colors and position, with the countertop edge on top. Everything else removed. Isolated on a flat solid #00ff00 green background, no shadow on the background. Wide 16:10 image, same size and framing as the attached scene, the panel stays in the same place. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `window_day.png` — вид из окна. Приложи `C_scene.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. View through a big coffee shop window, only the landscape outside with no window frame and no interior: sunny day, blue sky, snowy Almaty mountains and the city below, green trees. Same mountains and city as in the attached image. Wide 16:9 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `window_evening.png` — вид из окна. Приложи `C_scene.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. View through a big coffee shop window, only the landscape outside with no window frame and no interior: evening, pink-orange sunset sky, snowy Almaty mountains in warm light, city lights turning on. Same mountains and city as in the attached image. Wide 16:9 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `window_night.png` — вид из окна. Приложи `C_scene.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. View through a big coffee shop window, only the landscape outside with no window frame and no interior: night, dark blue sky with stars, dark mountain silhouettes, glowing city windows and street lights. Same mountains and city as in the attached image. Wide 16:9 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `window_rain.png` — вид из окна. Приложи `C_scene.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. View through a big coffee shop window, only the landscape outside with no window frame and no interior: rainy day, grey clouds, soft rain streaks, wet city, mountains hidden in mist. Same mountains and city as in the attached image. Wide 16:9 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `window_snow.png` — вид из окна. Приложи `C_scene.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. View through a big coffee shop window, only the landscape outside with no window frame and no interior: heavy snowfall, white sky, snowy rooftops, mountains barely visible, cozy winter mood. Same mountains and city as in the attached image. Wide 16:9 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

## Чат 2. Люди (10 картинок) — образец: `assets/style-test/C_barista.png`
Все в одних пропорциях с бариста: большая голова, маленькое тело, та же обводка. Гости смотрят влево (идут к стойке).

### `barista_c_2.png` — бариста
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute chibi character: a young Kazakh man barista with short dark hair and a light beard, caramel apron over a cream shirt, holding a milk pitcher, friendly smile, full body, standing, front view, big head and small body, exactly the same proportions as the attached barista. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `barista_c_3.png` — бариста
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute chibi character: a cheerful barista girl with a short bob haircut and round glasses, sage green apron over a cream shirt, holding a coffee cup, friendly smile, full body, standing, front view, big head and small body, exactly the same proportions as the attached barista. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `guest_1.png` — гость 1
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute chibi coffee shop guest: a young Kazakh man in a puffer jacket and a knitted beanie, full body, standing, three-quarter view facing left, big head and small body, exactly the same proportions, line thickness and lighting as the attached barista. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `guest_2.png` — гость 2
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute chibi coffee shop guest: an office woman in a beige coat with a laptop bag, full body, standing, three-quarter view facing left, big head and small body, exactly the same proportions, line thickness and lighting as the attached barista. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `guest_3.png` — гость 3
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute chibi coffee shop guest: a university student with a big backpack and headphones around the neck, full body, standing, three-quarter view facing left, big head and small body, exactly the same proportions, line thickness and lighting as the attached barista. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `guest_4.png` — гость 4
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute chibi coffee shop guest: a grandfather in a flat cap and a warm vest, with a cane, full body, standing, three-quarter view facing left, big head and small body, exactly the same proportions, line thickness and lighting as the attached barista. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `guest_5.png` — гость 5
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute chibi coffee shop guest: a young mom in a parka holding a small teddy bear, full body, standing, three-quarter view facing left, big head and small body, exactly the same proportions, line thickness and lighting as the attached barista. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `guest_6.png` — гость 6
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute chibi coffee shop guest: an IT guy in a hoodie with a laptop under his arm, full body, standing, three-quarter view facing left, big head and small body, exactly the same proportions, line thickness and lighting as the attached barista. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `guest_7.png` — гость 7
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute chibi coffee shop guest: a stylish girl in a long coat and a colorful scarf with a phone, full body, standing, three-quarter view facing left, big head and small body, exactly the same proportions, line thickness and lighting as the attached barista. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `guest_8.png` — гость 8
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute chibi coffee shop guest: a businessman in a dark suit with a briefcase, full body, standing, three-quarter view facing left, big head and small body, exactly the same proportions, line thickness and lighting as the attached barista. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

## Чат 3. Напитки (9 картинок) — образец: `assets/style-test/C_drink.png` (капучино)
Капучино уже есть. Все остальные — того же размера, ракурса и света.

### `drink_espresso.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A single an espresso in a small white cup on a saucer with golden crema, game item icon, three-quarter view from slightly above, exactly the same size, framing and lighting as the attached cappuccino. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `drink_americano.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A single an americano in a white cup on a saucer, dark coffee, game item icon, three-quarter view from slightly above, exactly the same size, framing and lighting as the attached cappuccino. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `drink_latte.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A single a latte in a tall clear glass with layered milk and coffee and a leaf latte art, game item icon, three-quarter view from slightly above, exactly the same size, framing and lighting as the attached cappuccino. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `drink_flat.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A single a flat white in a small cream ceramic cup with a tulip latte art, game item icon, three-quarter view from slightly above, exactly the same size, framing and lighting as the attached cappuccino. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `drink_raf.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A single a raf coffee in a tall glass with thick creamy foam and a sprinkle of vanilla, game item icon, three-quarter view from slightly above, exactly the same size, framing and lighting as the attached cappuccino. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `drink_matcha.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A single a matcha latte in a ceramic cup with green foam and a leaf latte art, game item icon, three-quarter view from slightly above, exactly the same size, framing and lighting as the attached cappuccino. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `drink_cocoa.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A single a hot cocoa in a mug with whipped cream and small marshmallows, game item icon, three-quarter view from slightly above, exactly the same size, framing and lighting as the attached cappuccino. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `drink_ice_latte.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A single an iced latte in a tall glass with ice cubes, milk swirls and a straw, game item icon, three-quarter view from slightly above, exactly the same size, framing and lighting as the attached cappuccino. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

### `drink_tea.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A single black tea in a traditional glass with a saucer and a slice of lemon, game item icon, three-quarter view from slightly above, exactly the same size, framing and lighting as the attached cappuccino. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

## Чат 4. Карта города (1 картинка) — образец: `C_scene.png`

### `map_city.png`
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. Top-down illustrated map of a cozy stylized city at the foot of snowy mountains (Almaty), 8 small distinct districts as cute building clusters: IT park with glass towers, university campus, business center with offices, old central square with a theater, railway station with a train, residential blocks, shopping mall, riverside embankment with a promenade. Soft paths connect the districts, snowy mountains along the top edge, a river along the bottom. Leave a little calm space around each district for labels. Vertical 3:4 image. Keep exactly the same art style, line quality, palette and lighting as the attached image.
```

## Потом, для этапа 20 (сейчас не нужно)
Заставка (вертикальная), 2 картинки истории, портреты постоянных гостей (`regulars/…`), иконки статей расходов. Промпты дадим к этапу 20.
