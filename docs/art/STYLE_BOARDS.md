# S0.3 · Доски стиля

Дата: 2026-10-29. Генератор: image_generation (агент). Одна и та же сцена в четырёх стилях, портрет 9:16 (телефон — 50% плейтайма на Яндексе).
Доски — только референс настроения. Предметы на досках не попадают в клетки точно; в игре каждый предмет рисуется отдельно и встаёт на сетку движком.

| Файл | Стиль |
|---|---|
| `style-boards/A-soft-toy.jpg` | A. Мягкая игрушка: глина и фетр, диорама |
| `style-boards/B-gouache.jpg` | B. Гуашь и бумага: книжная иллюстрация |
| `style-boards/C-vector-sticker.jpg` | C. Чистый вектор с объёмом и белой «стикерной» обводкой |
| `style-boards/CA-vector-toy.jpg` | C+A. Вектор-игрушка: тонкая тёмная обводка, мягкий виниловый объём |
| `style-boards/readability-test.jpg` | Тест читаемости: каждая доска при ширине 270 px и в градациях серого |

## Оценка геймдизайнера

Критерий Clarity важнее Fit (приоритет навыка game-design: Response > Clarity > Satisfaction > Fit > Motivation).

| Критерий | A игрушка | B гуашь | C вектор-стикер | C+A вектор-игрушка |
|---|---|---|---|---|
| Читаемость силуэта на 270 px | средняя, фактура шумит | низкая, предметы сливаются с бумагой | **высокая**, белая обводка отделяет предмет от сетки | высокая, но светлые предметы сливаются с подкладкой |
| Контраст в сером (дальтоники, яркое солнце) | средний | низкий | **высокий** | средний |
| Уют, «тактильность» (Fit для аудитории 25+) | **высокий** | высокий | средний | высокий |
| Стабильность серии в ChatGPT Image | низкая: фактура «плывёт» между генерациями | низкая | **высокая**: простые формы и плоские заливки повторяются | средняя |
| Вырезка фона и края в игре | сложно: пушистые края | сложно | **легко**: обводка = чистый край альфы | легко |
| Подсветка «влезает / не влезает» | тонировать фактуру | тонировать бумагу | **красим обводку** в зелёный/красный | красим обводку |
| Вес PNG/WebP | большой (шум) | большой | **малый** | малый |

## Рекомендация

**C (вектор с объёмом и белой стикерной обводкой) + тёплый свет и палитра от A.**
- Обводка решает три задачи сразу: читаемость на маленьком экране, чистая вырезка, цветная подсветка валидности без новых спрайтов.
- От A берём тёплый свет сверху слева и пастельную палитру, но без фактуры фетра.
- Тени в картинках не рисуем: их рисует движок (Plate + Shadow), иначе при подъёме предмета тень «отрывается» неправильно.

После выбора — тест серии: 6 предметов отдельными генерациями. Если 2 из 6 выбиваются из стиля, правим базовый промпт (S0.3, PLAN §4.2).

## Промпт сцены (общий для всех досок)

```
Vertical mobile puzzle game screen mockup, portrait 9:16. Strictly top-down orthographic camera looking straight down. Center: an open vintage suitcase lying on a warm wooden floor, interior lined with cream fabric with a subtle 6 columns by 7 rows grid of square cells stitched into the lining. About half the cells are filled with travel items, each item neatly occupying whole grid cells like polyomino puzzle pieces: a folded knitted sweater filling a 2x2 square, a hardcover book 1x2, a toothbrush 1x3 strip, rolled socks 1x1, an L-shaped pair of sneakers, a small zip pouch holding tiny items inside. Several empty cells remain visible. Bottom of the screen: a soft rounded tray holding three remaining items waiting to be packed (a teddy bear 2x2, a camera 2x1, a T-shaped hair dryer). Top of the screen: a round portrait badge of the client, a kind elderly hedgehog grandma in a knitted cardigan and round glasses, smiling, next to a small speech bubble with only a heart and a parcel icon. Small round icon buttons: undo arrow, lightbulb hint, three empty stars. Absolutely no text, no letters, no numbers anywhere.
```

## Суффиксы стиля

- **A:** `STYLE A, SOFT TOY DIORAMA: matte clay and felt look, chunky rounded forms, soft subsurface glow, warm afternoon light from the top left, gentle ambient occlusion, pastel warm palette (cream, peach, sage green, terracotta, butter yellow, dusty blue). Cozy and tactile, like miniature handmade toys photographed from directly above.`
- **B:** `STYLE B, GOUACHE AND PAPER: gouache storybook illustration on textured watercolor paper, visible brush strokes and paper grain, slightly uneven hand-painted edges, muted warm palette (ochre, rust, sage, faded teal, cream), cozy picture-book feel, soft painted shadows.`
- **C:** `STYLE C, CLEAN VECTOR WITH SOFT VOLUME: modern vector game art, bold readable silhouettes, smooth subtle gradients, a thick cream-white sticker outline around every item, simple crisp highlights, flat colors with gentle shading, crisp edges, warm cheerful palette (cream, coral, mint, sunflower yellow, sky blue, warm brown). Premium mobile puzzle game look.`
- **C+A:** `STYLE C+A HYBRID, VECTOR TOY: crisp bold vector silhouettes with a thin warm dark-brown outline, every object rendered as a soft rounded matte vinyl toy with gentle top-left lighting, one soft highlight and smooth gradient shading, no noise, no paper grain, no photo texture. Warm cheerful palette (cream, coral, mint, sunflower yellow, sky blue, warm brown). Premium cozy casual mobile game look, very readable shapes.`

## Проверка названия «Всё влезет!» (2026-10-29)

- yg-screener, поиск «влезет» за 12 месяцев: 0 игр. В каталоге Яндекс Игр название свободно.
- RuStore: «ПандаПочта: головоломка с блоками» (Mavkin Games, октябрь 2026, меньше 1 тыс. загрузок) использует фразу «Всё влезет — если найти правильное место!» в описании. Это блок-пазл 6×6 с очисткой линий (как Block Blast) в оформлении почты с пандой. На Яндекс Играх его нет.
- Вывод: название можно брать. Отличие от ПандаПочты: у нас нет очистки линий, есть вложенные контейнеры и клиенты с историями. Следим за ней как за ближайшим тематическим конкурентом.
