# Тест стиля для Gemini: выбираем, как будет выглядеть Aura02 Coffee

Задача: сгенерировать **одни и те же 3 картинки в трёх стилях** и выбрать лучший. Займёт около 30–40 минут. Выбранный стиль станет основой для всех картинок игры (этап 18).

## Что делать
1. Для каждого стиля открой **отдельный чат** в Gemini (чтобы стили не смешивались).
2. В каждом чате сделай по очереди 3 картинки: **сцена кофейни → бариста → капучино**. При 2-й и 3-й картинке прикрепи первую и допиши: *«Keep exactly the same art style, lighting and palette as the attached image.»*
3. Если что-то не так — пиши в том же чате «regenerate, same style, but …», не начинай заново.
4. Сохрани лучшие варианты в `assets/style-test/` с именами `A_scene.png`, `A_barista.png`, `A_drink.png`, `B_...`, `C_...`.
5. Посмотри на все три стиля **на телефоне** (игра живёт в Telegram на маленьком экране) и выбери. Можно смешать: например, «сцена как в A, персонажи как в B».

## На что смотреть при выборе
- **Хочется ли «зайти» в эту кофейню?** Это главное.
- **Читается ли на маленьком экране:** видно, где бариста, где гость, где чашка.
- **Держит ли Gemini стиль:** бариста похож на сцену, а не на картинку из другой игры.
- **Можно ли нарисовать ещё 100 картинок в этом стиле** и не устать от несовпадений.

Ракурс во всех стилях — **вид спереди, как кукольный домик в разрезе**. Игра уже так устроена: стена сзади, пол внизу, персонажи ходят слева направо. Изометрия красивая, но потребует переделки всей сцены.

---

## Стиль A — «Тёплая миниатюра» (рекомендую)
Мягкий 3D-рендер, как игрушечная диорама из глины и дерева: тёплый свет из окна, мягкие тени, лёгкое размытие краёв. Так выглядят самые «дорогие» мобильные тайкуны. Gemini держит этот стиль очень стабильно.

**Стиль-якорь A** (вставлен в промпты ниже):
```text
STYLE: cozy miniature diorama, soft 3D clay-and-wood render, rounded toy-like shapes, warm golden-hour light from the left, soft ambient occlusion, gentle depth of field, rich warm palette (espresso brown, caramel, cream, golden yellow, sage green, terracotta), premium mobile game art, clean readable shapes, no text, no letters, no logos, no watermark.
```

**A1. Сцена:**
```text
STYLE: cozy miniature diorama, soft 3D clay-and-wood render, rounded toy-like shapes, warm golden-hour light from the left, soft ambient occlusion, gentle depth of field, rich warm palette (espresso brown, caramel, cream, golden yellow, sage green, terracotta), premium mobile game art, clean readable shapes, no text, no letters, no logos, no watermark. A small cozy coffee shop seen straight from the front like a dollhouse cut open, no perspective tilt. Wooden counter with an espresso machine on the left, a big window in the back wall showing snowy mountains and a city at golden hour (Almaty), two small round tables with chairs, potted plants, warm pendant lamps, a chalkboard menu without readable text, a subtle Kazakh ornament pattern on a cushion. Empty of people. Wide 16:10 image.
```

**A2. Бариста:**
```text
STYLE: cozy miniature diorama, soft 3D clay-and-wood render, rounded toy-like shapes, warm golden-hour light from the left, soft ambient occlusion, gentle depth of field, rich warm palette (espresso brown, caramel, cream, golden yellow, sage green, terracotta), premium mobile game art, clean readable shapes, no text, no letters, no logos, no watermark. A cute chibi barista character, young Kazakh woman with a dark bun, caramel apron over a cream shirt, friendly smile, holding a coffee cup, full body, standing, front view. Big head, small body, toy figurine proportions. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image.
```

**A3. Капучино:**
```text
STYLE: cozy miniature diorama, soft 3D clay-and-wood render, rounded toy-like shapes, warm golden-hour light from the left, soft ambient occlusion, gentle depth of field, rich warm palette (espresso brown, caramel, cream, golden yellow, sage green, terracotta), premium mobile game art, clean readable shapes, no text, no letters, no logos, no watermark. A single cappuccino in a cream ceramic cup on a saucer with a heart latte art, a little steam, game item icon, three-quarter view from slightly above. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image.
```

---

## Стиль B — «Тёплая живопись»
Будто нарисовано гуашью для детской книги: мягкие мазки, тёплый вечерний свет, уютные детали. Самый «душевный» стиль, но Gemini чаще уходит от него на отдельных персонажах.

**Стиль-якорь B:**
```text
STYLE: hand-painted storybook illustration, soft gouache brush strokes, warm glowing evening light, painterly textures, cozy and nostalgic mood, gentle color palette (coffee brown, honey, cream, dusty rose, sage green, warm lamp yellow), soft edges, clean readable shapes, no text, no letters, no logos, no watermark.
```

**B1. Сцена:**
```text
STYLE: hand-painted storybook illustration, soft gouache brush strokes, warm glowing evening light, painterly textures, cozy and nostalgic mood, gentle color palette (coffee brown, honey, cream, dusty rose, sage green, warm lamp yellow), soft edges, clean readable shapes, no text, no letters, no logos, no watermark. A small cozy coffee shop seen straight from the front like a theater stage, no perspective tilt. Wooden counter with an espresso machine on the left, a big window in the back wall showing snowy mountains and a city in the evening (Almaty), two small round tables with chairs, potted plants, warm pendant lamps, a chalkboard menu without readable text, a subtle Kazakh ornament pattern on a cushion. Empty of people. Wide 16:10 image.
```

**B2. Бариста:**
```text
STYLE: hand-painted storybook illustration, soft gouache brush strokes, warm glowing evening light, painterly textures, cozy and nostalgic mood, gentle color palette (coffee brown, honey, cream, dusty rose, sage green, warm lamp yellow), soft edges, clean readable shapes, no text, no letters, no logos, no watermark. A cute barista character, young Kazakh woman with a dark bun, caramel apron over a cream shirt, friendly smile, holding a coffee cup, full body, standing, front view, slightly stylized proportions with a larger head. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image.
```

**B3. Капучино:**
```text
STYLE: hand-painted storybook illustration, soft gouache brush strokes, warm glowing evening light, painterly textures, cozy and nostalgic mood, gentle color palette (coffee brown, honey, cream, dusty rose, sage green, warm lamp yellow), soft edges, clean readable shapes, no text, no letters, no logos, no watermark. A single cappuccino in a cream ceramic cup on a saucer with a heart latte art, a little steam, game item icon, three-quarter view from slightly above. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image.
```

---

## Стиль C — «Сочный вектор»
Чистая плоская графика с крупными формами, мягкими градиентами и лёгким зерном. Самый лёгкий по весу и самый стабильный, но менее «вау». Это улучшенная версия того, что сейчас описано в `ASSET_PROMPTS.md`.

**Стиль-якорь C:**
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark.
```

**C1. Сцена:**
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A small cozy coffee shop seen straight from the front like a theater stage, no perspective tilt. Wooden counter with an espresso machine on the left, a big window in the back wall showing snowy mountains and a city in daylight (Almaty), two small round tables with chairs, potted plants, pendant lamps, a chalkboard menu without readable text, a subtle Kazakh ornament pattern on a cushion. Empty of people. Wide 16:10 image.
```

**C2. Бариста:**
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A cute barista character, young Kazakh woman with a dark bun, caramel apron over a cream shirt, friendly smile, holding a coffee cup, full body, standing, front view, big head and small body. Isolated on a flat solid #00ff00 green background, no shadow on the background. Tall 3:4 image.
```

**C3. Капучино:**
```text
STYLE: modern flat vector illustration, bold rounded shapes, soft gradients, subtle grain texture, thin warm-brown outlines (#3a2619), warm vibrant palette (espresso brown, caramel #d4a373, cream #f6ece2, golden yellow #f0c766, sage green, terracotta), cheerful mobile game art, clean readable silhouettes, no text, no letters, no logos, no watermark. A single cappuccino in a cream ceramic cup on a saucer with a heart latte art, a little steam, game item icon, three-quarter view from slightly above. Isolated on a flat solid #00ff00 green background, no shadow on the background. Square 1:1 image.
```

---

## Что будет дальше
Когда стиль выбран, на этапе 18 мы:
- напишем `STYLE.md` — правила стиля;
- перепишем все промпты в `ASSET_PROMPTS.md` под выбранный стиль;
- сделаем инструмент, который сам убирает зелёный фон, обрезает и сжимает картинки.

Главная хитрость: фон кофейни будет **целой картинкой** со стойкой и мебелью. Каждая следующая ступень роста (больше столиков, вторая кофемашина) делается **правкой предыдущей картинки** в Gemini («add a second espresso machine and two more tables, keep everything else exactly the same»). Так стиль не разъезжается.
