---
id: hand
subject: tutorial hand pointing with the index finger
kind: UI picture (not an item): public/assets/hand/point.webp, touch point HAND_ART.tip from src/config/hand.json
---

Как пользоваться: сгенерировать в ChatGPT Image квадратную картинку по промпту ниже (можно приложить доску `docs/art/style-boards/CA-vector-toy.jpg` как образец стиля), положить в `art/incoming/hand.png`, затем `python3 tools/art/hand.py art/incoming/hand.png` и `python3 tools/art/hand_sheet.py`. Скрипт сам вырезает фон (прозрачный, пурпурный или белый), добавляет тонкую обводку до веса обводки предметов, уменьшает до 192 px в высоту и находит кончик пальца (`src/config/hand.json`). Требования — `docs/features/tutorial-hand.md` §2.3, стиль — `docs/ART_BIBLE.md`.

Чек-лист (на глаз, по листу `docs/art/sheets/hand.png`):
- [ ] Это рука, а не набор кружков: пальцы разной длины, у согнутых видны костяшки, большой палец прижат сбоку.
- [ ] Стиль предметов: тонкая тёмно-коричневая обводка, мягкий матовый объём, свет сверху слева. Без глянца и фото.
- [ ] Указательный палец явно длиннее кулака по высоте; жест «нажми сюда» читается при 56 px.
- [ ] Палец смотрит вверх-влево, кисть ниже и правее: кончик на середине предмета, рука не закрывает предмет целиком.
- [ ] Видна на полу и на светлой подкладке, в сером тоже.
- [ ] Нет тени на полу, текста, руки дальше манжеты.

Промпт:

```
Cartoon tutorial hand for a cozy casual mobile puzzle game. Match ONLY the rendering style of the reference images (do not copy any object from them): "vector toy" style — a crisp clean vector silhouette, a thin even warm dark-brown outline (#4A2C1D) around the whole shape, smooth soft matte gradient shading like a soft vinyl toy, gentle light from the top left with one soft cream highlight, slightly deeper warm shading toward the bottom right. No noise, no paper grain, no photo texture, no gloss.

SUBJECT: a friendly, beautifully drawn cartoon right hand seen from above (the back of the hand), pointing with the index finger up and slightly to the left (tilted about 20 degrees from vertical). Natural, appealing anatomy like a polished mobile game tutorial hand: a plump soft hand, the index finger straight, long and slightly tapered with a rounded tip and a small subtle pale fingernail; the middle, ring and little fingers curled into the palm, their bent knuckles showing as soft rounded bumps of decreasing size; the thumb tucked along the side, its tip resting on the curled middle finger. A couple of short soft crease lines at the finger joints, no wrinkles, no veins. Warm peach skin (#F2C29B) with rosy shading (#E3A27F) between the fingers and a soft cream highlight (#FFF8EC) along the top-left of the index finger and on the back of the hand. At the wrist, a short cozy knitted sweater cuff in coral (#E8735A) with vertical ribbing, ending cleanly at the bottom; no arm beyond the cuff.

COMPOSITION: square picture, the whole hand and cuff fit inside with a small margin; the index fingertip is in the upper part, about 40% from the left; the fist is lower and to the right; the cuff at the bottom. The index finger is clearly the longest part so the gesture reads as "tap here" even at 60 pixels tall.

BACKGROUND: solid flat pure magenta #FF00FF background, no gradient, no vignette. No cast shadow, no drop shadow, no floor, no text, no letters, no numbers, no watermark, nothing else in the picture.
```
