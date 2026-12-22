---
id: hand
subject: tutorial hand pointing with the index finger
kind: UI picture (not an item): public/assets/hand/point.webp, touch point HAND_ART.tip in src/config/assets.ts
---

Как пользоваться: сгенерировать в ChatGPT Image квадратную картинку по промпту ниже. Затем найти на ней кончик указательного пальца (точку касания) и записать его долями ширины и высоты в `HAND_ART.tip` (`src/config/assets.ts`), уменьшить картинку до 192×192 и сохранить в `public/assets/hand/point.webp`. Проверить на листе `docs/art/sheets/hand.png` (`python3 tools/art/hand_sheet.py`): рука видна на полу, не закрывает предмет целиком, кончик пальца на середине предмета. Требования — `docs/features/tutorial-hand.md` §2.3, стиль — `docs/ART_BIBLE.md`.

Промпт:

```
Cartoon hand for the tutorial of a cozy casual mobile puzzle game, "vector toy" style: crisp bold vector shapes, a thin even warm dark-brown outline (#4A2C1D) around the whole hand, smooth soft matte shading, gentle light from the top left. No noise, no texture, no gloss.

HAND: a friendly cartoon right hand seen from the back, the index finger pointing straight up, the other three fingers folded into a soft round fist, the thumb tucked against them. Chunky, rounded, simple shapes, like a toy glove: no nails, no knuckle wrinkles, no realistic skin. Colour: warm cream #F6EBD9 with a slightly darker cream #E6D2B8 in the shaded folds. A short sky-blue cuff #6FA8DC at the wrist.

FRAME: square picture. The tip of the index finger touches the top edge, about one third of the width from the left; the fist fills the lower part, the cuff touches the bottom edge. The finger is clearly longer than the fist is tall, so it reads as "pointing" even at 56 pixels.

BACKGROUND: transparent background (PNG with alpha). If transparency is not possible, a solid flat magenta #FF00FF background with no gradient.

No arm, no sleeve beyond the cuff, no shadow on the ground, no text, no letters, no numbers, no watermark, nothing else in the picture.
```
