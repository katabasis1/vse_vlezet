# Блоки промпта (стиль CA, docs/ART_BIBLE.md)

Меняется только здесь. После правки: `python3 tools/art/prompts.py`, он пересоберёт раздел «Промпт» во всех `art/prompts/<id>.md`.
Плейсхолдеры: `{subject}`, `{w}`, `{h}`, `{footprint}`, `{background}`.
Во front matter каждого предмета обязателен `real: ШxВ` — размер настоящего предмета в нарисованной позе, см. По нему `ingest.py` проверяет пропорции (ART_BIBLE §2).

## STYLE

```
Single game item for a cozy casual mobile puzzle game, "vector toy" style: a crisp bold vector silhouette with a thin, even, warm dark-brown outline around the whole object; smooth soft matte gradient shading, gentle light from the top left and one soft highlight. No noise, no paper grain, no fabric fuzz, no photo texture. Warm cheerful palette: cream, coral, mint, sunflower yellow, sky blue, warm brown.
```

## ITEM

```
SUBJECT: {subject}
```

## TECH

```
VIEW: strictly top-down orthographic, the camera looks straight down at the object lying flat on a table. No perspective, no side view, no three-quarter view.
FOOTPRINT: the object lies inside a {w} by {h} frame ({footprint}). PROPORTIONS: keep the real proportions of the real object; never stretch it, fatten it or enlarge any part to fill the frame, empty space in the frame is fine.
BACKGROUND: {background}
No cast shadow, no drop shadow, no floor, no other objects, no text, no letters, no numbers, no watermark.
```

## BACKGROUND

- `chatgpt`: `transparent background (PNG with alpha). If transparency is not possible, a solid flat magenta #FF00FF background with no gradient.`
- `agent`: `solid flat pure magenta #FF00FF background, no gradient, no vignette.`

## Чек-лист приёмки (общий)

- [ ] Вид строго сверху, без перспективы.
- [ ] Обводка тёмно-коричневая, ровная, по всему силуэту; белой стикерной обводки нет.
- [ ] Пропорции как у настоящего предмета: ничего не растянуто, не раздуто, ни одна часть не увеличена ради клеток (`ingest.py`: отношение сторон в пределах 20% от `real`; на глаз — детали тоже).
- [ ] Предмет дотягивается до каждой клетки своей формы и почти не заходит в чужие (`ingest.py`: покрытие каждой клетки ≥ 25%, вылет ≤ 3%). Не дотягивается — меняем предмет или форму, а не рисунок.
- [ ] Нет теней, пола, текста, лишних предметов.
- [ ] Свет сверху слева, один блик.
- [ ] Кремового и белого не больше половины площади.
- [ ] На листе читаемости (270 px, серый) предмет узнаётся и отделяется от подкладки.
