/**
 * All tunable numbers live here (AGENTS.md, rule "Числа").
 * Every value is either source-backed or marked STARTING with a test and a fail direction
 * (game-design skill, Numbers Policy). Keep this file free of Phaser imports:
 * tools/ and src/core/ read it too.
 */

/** Load budget. Checked by tools/size-report.ts (CI fails with --strict). */
export const BUDGET = {
  /**
   * Max gzip size of all JS on first load, KB.
   * Source: Phaser 4.2.1 alone is 371 KB gzip (sandbox measurement 2026-10-29), +~230 KB for game code.
   * STARTING. Test: size-report on every build. Fail → lazy-load chapters, drop unused Phaser parts.
   */
  jsGzipKB: 600,
  /**
   * Max total gzip size of everything loaded before the first interaction, KB.
   * STARTING. Test: Yandex draft, DevTools "Fast 4G", mid-range Android; first interaction ≤ 5 s.
   * Fail → WebP, atlases, lazy chapter assets.
   */
  startupGzipKB: 2500,
} as const;

/** Board and input. Used from S1.3 on. */
export const INPUT = {
  /**
   * Minimum cell size on phones, CSS px.
   * Source: Apple Human Interface Guidelines, minimum hit target 44×44 pt.
   * Fail (cell smaller) → fewer columns, portrait up to 7 columns.
   */
  minCellCssPx: 44,
  /**
   * Tap vs drag: a press shorter than tapMaxMs that moved less than tapMaxMovePx is a tap (rotate).
   * STARTING. Test: share of rotations undone within 2 s < 5%. Fail → +4 px.
   */
  tapMaxMovePx: 10,
  tapMaxMs: 250,
  /**
   * Lift of the dragged piece above the finger, in cells (touch only; mouse = 0).
   * STARTING. Test: share of drops re-moved or undone within 2 s < 10%. Fail → ±0.3 cell.
   */
  touchLiftCells: 1.2,
  mouseLiftCells: 0,
  /**
   * Snap magnet, cells (src/core/snap.ts, D-019): if the nearest position is invalid, the closest valid one
   * within 0.5 (its own half cell) + this value, straight-line distance. 0 = plain rounding.
   * STARTING. Test: "it sticks to the wrong place" complaints, undo rate. Fail → 0.3 or 0.
   */
  snapMagnetCells: 0.5,
} as const;

/** Platform (docs/features/platform.md). */
export const PLATFORM = {
  /**
   * How long LocalPlatform's imitation of an ad covers the game, ms. Players never see it: Pages only, for checking pause.
   * STARTING. Test: Pages with ?ad=start, "did you notice the pause, did it bore you?". Fail ("missed it") → 3000; "boring" → 1000.
   */
  fakeAdMs: 2000,
  /**
   * Max wait for YaGames.init() before playing without the SDK (LocalPlatform), ms.
   * STARTING. Test: Yandex draft on DevTools "Fast 4G", init time in the console below this in 10 loads of 10. Fail → 8000.
   */
  sdkInitMs: 5000,
} as const;

/** Screen and canvas (docs/features/adaptive-layout.md). */
export const SCREEN = {
  /**
   * Max device pixels per CSS px on the canvas.
   * STARTING. Art is 128 px per cell (ART.sourceCellPx) and a phone cell is 44–70 CSS px: past 2 the art has nothing
   * to add and the canvas grows 2.25×. Test: sharpness on a dpr-3 phone, frame rate on a low-end Android while dragging.
   * Fail ("blurry") → 3; fail ("stutters") → 1.5.
   */
  maxDpr: 2,
} as const;

/** Juice timings. Each effect gets a reference image in docs/vfx/ before code. */
/** Layout v0 of the level scene (docs/features/level-scene.md §2), in cells. S1.4 replaces it with the adaptive layout. */
export const TRAY = {
  /** STARTING. Gap between tray slots, and between the board and the tray. Test: S1.4 sheets at 270 and 430 px. Fail ("cramped") → 0.75. */
  gapCells: 0.5,
  /** STARTING. Free border around board and tray. Test: same. Fail ("touches the edge") → 0.75. */
  marginCells: 0.5,
  /**
   * STARTING. Smallest tray scale (items in the tray at this share of the board cell) when a full-size tray would
   * cost the cell its INPUT.minCellCssPx. Source: the option the user chose for c1-l05 (adaptive-layout §7, 2026-12-22).
   * Test: c1-l05 asks for 0.9 on 640×304 and 0.85 on 320×512, so there is headroom; level sheets, "can you still tell the shapes apart
   * in the tray?". Fail → 0.7.
   */
  minScale: 0.6,
  /** STARTING. Step from 1 down to minScale: the tray shrinks no more than the cell needs. Fail ("jumps") → 0.025. */
  scaleStep: 0.05,
} as const;

/** Button band above the board (docs/features/level-scene.md §2). Buttons are round, no text (ART_BIBLE §6). */
export const HUD = {
  /** Button diameter, CSS px. Source: Apple HIG minimum hit target 44 pt; 48 = Material minimum touch target 48 dp. */
  buttonCssPx: 48,
  /** STARTING. Space around buttons, CSS px. Test: S1.4 sheets at 270 and 430 px. Fail ("cramped") → 12. */
  marginCssPx: 8,
  /**
   * STARTING. Engine shadow under a button, down-right, as a share of its radius; COLORS.outline at JUICE.shadowAlpha,
   * like an item lying on the floor. The style board CA shows ~0.1 R. Test: docs/art/sheets/buttons.png and Pages at 360 px,
   * "do the buttons sit on the floor or float?". Fail ("flat") → 0.14; ("dirty", eats the gap) → 0.06.
   */
  buttonShadowR: 0.1,
  /** STARTING. Title of the result card. Test: 270-px sheet, readable at arm's length. Fail ("small") → 34. */
  titleCssPx: 30,
  /** STARTING. Result card, shrinks to the screen width minus margins. Test: sheets at 270 and 430 px. Fail ("cramped") → 340 × 300. */
  cardWCssPx: 300,
  cardHCssPx: 280,
  /** STARTING. Star diameter on the result card. Test: same sheets, "how many stars?". Fail → 52. */
  starCssPx: 44,
} as const;

/** Result card layout as shares of the card height, and gaps as shares of a star / button. STARTING; same test as HUD. */
export const RESULT = {
  titleAt: 0.2,
  starsAt: 0.48,
  buttonsAt: 0.78,
  /** Star centres this many star diameters apart. */
  starGap: 1.2,
  /** Button centres this many button diameters apart. */
  buttonGap: 1.8,
} as const;

/** Shapes the engine draws (box frame, plates, temporary items), in cells. STARTING. Test: readability sheet at 270 px. */
export const DRAW = {
  /** Cardboard frame around the lining. Fail ("thin") → 0.3. */
  frameCells: 0.22,
  /** Corner radius of the frame, cells, plates and tray. Fail ("sharp") → 0.2. */
  cornerCells: 0.14,
  /** Gap between neighbour cells of the lining: the stitched seam. Fail (cells merge) → 0.05. */
  seamCells: 0.03,
  /** Plate and temporary item inset from the cell edge, so neighbours read apart. Fail (merge) → 0.08. */
  insetCells: 0.05,
  /** Outline width of engine-drawn items and the cat, cells (ART_BIBLE §2: thin). Fail ("heavy") → 0.025. */
  outlineCells: 0.035,
  /** Tray padding around its slots, cells. Fail ("cramped") → 0.35. */
  trayPadCells: 0.25,
  /** Temporary item (no picture yet) drawn this much smaller than its plate, so the plate shows around it. Fail → 0.85. */
  stubScale: 0.88,
} as const;

export const JUICE = {
  /** STARTING. Pick-up scale and duration. Test: compare with VFX ref + "heavy or light?" poll. Fail ("sluggish") → 30% shorter. */
  pickScale: 1.08,
  pickMs: 80,
  /**
   * STARTING. From a shrunken tray (LevelLayout.trayScale) a lifted item grows to full size; it shrinks back over
   * returnMs when it goes home to the tray. Test: docs/vfx/lift-drop row "Подъём из уменьшенного лотка", 640×304 sheet,
   * "does it jump?". Fail ("jumps") → 160.
   */
  growMs: 120,
  /** STARTING. Drop squash 1.12×0.90 → 1.0. Same test as above. */
  dropSquashX: 1.12,
  dropSquashY: 0.9,
  dropMs: 220,
  /** STARTING. Glide from the finger to the snapped cell before the squash. Test: docs/vfx/lift-drop + "sticky or jumpy?" poll. Fail ("teleports") → 120. */
  snapMs: 70,
  /** STARTING. Engine shadow offset, cells, light top-left → shadow bottom-right: lying / lifted. Test: 270-px sheet + "is it lifted?" poll. Fail ("flat") → lift 0.16. */
  shadowRestCells: 0.03,
  shadowLiftCells: 0.1,
  shadowAlpha: 0.25,
  /** STARTING. "No" shake after a bad drop: amplitude in cells, total time, swings. Test: playtest "did it say no?". Fail ("missed it") → 0.1 cells. */
  badShakeCells: 0.06,
  badShakeMs: 180,
  badShakeSwings: 3,
  /** STARTING. Flight home after a bad drop or an interruption. Test: playtest "where did it go?". Fail → 340. */
  returnMs: 260,
  /** STARTING. Quarter turn with a small pop. Test: 5 fast taps (docs/features/ecs.md §6, scenario 2). Fail ("laggy") → 90. */
  rotateMs: 120,
  rotatePopScale: 1.04,
  /** STARTING. "Cannot turn" wiggle, degrees there and back. Test: playtest on the cat. Fail ("looks like a bug") → 20°. */
  rotateDenyDeg: 12,
  rotateDenyMs: 160,
  /** STARTING. Ghost (docs/vfx/ghost): fill, border and dash in cells, hatch, fade. Test: 270-px gray sheet tells ok from bad. Fail → fill 0.28. */
  ghostFillAlpha: 0.18,
  ghostLineCells: 0.04,
  ghostDashCells: 0.12,
  /** STARTING. Hatch step of the "does not fit" ghost, cells (docs/vfx/ghost-preview). Fail (reads as solid) → 0.3. */
  ghostHatchCells: 0.22,
  ghostHatchAlpha: 0.35,
  ghostFadeMs: 60,
  /** STARTING. Lid v1 (docs/vfx/lid-v1): wait for the last squash, close, thump, then "Готово". Test: "satisfying?" poll, 5 players. Fail ("slow") → close 300. */
  lidDelayMs: 220,
  lidCloseMs: 400,
  lidThumpScale: 1.03,
  /** STARTING. The flap is this much darker while it is still turned away, light when shut (docs/vfx/lid-v1). Fail ("flat") → 0.5. */
  lidShadeAlpha: 0.35,
  lidThumpMs: 160,
  resultDelayMs: 350,
} as const;

/**
 * Tutorial hand on levels 1–3 (docs/features/tutorial-hand.md, D-029). All STARTING; tests: playtest 1 and 3 (§6).
 * Phase lengths: §2.3; each fail direction: §7.
 */
export const TUTORIAL = {
  /** STARTING. First visit: the hand after this long. Fail: novices start before it → less; experienced players see it → more. */
  startDelayMs: 600,
  /** STARTING. Shown again after this long without an action. Fail: "the hand is in the way" → 8000; silent stuck players → 3500. */
  idleMs: 5000,
  /** STARTING. Drag cycle, 3000 ms. Fail: a viewer cannot tell from where to where in one cycle → moveMs 1200; boring → 700. */
  drag: { appearMs: 250, pressMs: 200, moveMs: 900, holdMs: 300, releaseMs: 200, fadeMs: 250, gapMs: 900 },
  /** STARTING. Tap cycle, 2000 ms. Fail: the tap is not noticed → holdMs 600. */
  tap: { appearMs: 250, pressMs: 150, releaseMs: 150, turnMs: 250, holdMs: 300, fadeMs: 250, gapMs: 650 },
  /**
   * STARTING. Height of the hand picture: handCells of a cell within [handMinPx, handMaxPx] CSS px. The picture is
   * handMaxPx × SCREEN.maxDpr tall (tools/art/hand.py). Fail: it covers a 1×1 item on 320×568 → handCells 1.0.
   */
  handCells: 1.2,
  handMinPx: 56,
  handMaxPx: 96,
  /** STARTING. A pressed finger squeezes the hand to this. Fail: the press is not seen from the side → 0.75. */
  pressScale: 0.85,
  /** STARTING. Opacity of the item's copy. Fail: taken for the real item → 0.4. */
  phantomAlpha: 0.55,
} as const;

/** Art pipeline. */
export const ART = {
  /** STARTING. Source art pixels per cell. Test: sharpness at DPR 3, texture memory on low-end Android. Fail → 96. */
  sourceCellPx: 128,
  /**
   * Empty margin between the drawing and its footprint frame, source px (ART_BIBLE §2).
   * STARTING. Test: readability sheet, neighbours do not merge. Fail → 12.
   */
  insetPx: 8,
  /**
   * Acceptance of a drawing by tools/art/ingest.py, proportions first (ART_BIBLE §2, DECISIONS D-023).
   * maxAspectError: the drawing's width/height may differ from the real object's (`real:` in art/prompts/<id>.md)
   * by at most this share. STARTING. Test: readability sheet shown to the owner, "does anything look stretched
   * or fattened?". Fail → 0.1.
   */
  maxAspectError: 0.2,
  /**
   * Each footprint cell at least this share covered, at most maxSpill of the drawing's pixels outside its own cells.
   * A floor that says "the object reaches this cell", not a target to fill: the plate under the item shows the shape
   * (PLAN §4.1). STARTING. Test: readability sheet, "which cells does it take?" asked of a new player.
   * Fail → choose another object or another shape for the item, never a fatter drawing.
   */
  minCellCoverage: 0.25,
  maxSpill: 0.03,
  /**
   * Container frame art (tools/art/frame.py, docs/features/container-frames.md). The thinnest side of the frame is
   * scaled to DRAW.frameCells; the others may be this share thicker, so they overlap the edge cells a little and no
   * gap ever shows. STARTING. Test: docs/art/sheets/frames.png, "do the edge cells look cut?". Fail → 0.1.
   */
  maxBandSpread: 0.15,
  /**
   * Mean colour difference (0..1) allowed where one edge tile meets the next and where the last tile meets a corner.
   * STARTING. Test: docs/art/sheets/frames.png at 2×, "can you see where the stitches repeat?". Fail → 0.05.
   */
  maxSeamError: 0.08,
  /**
   * Floor tile (tools/art/floor.py, docs/features/floor.md): one plank is this many cells high, at the item scale.
   * STARTING (on style board CA a plank is a little taller than a cell). Test: levels 1 and 5 at 360×640, "does the floor
   * flicker?". Fail → 1.25.
   */
  floorPlankCells: 1,
  /**
   * Largest WCAG contrast between the floor tile's mean colour and COLORS.floor, so the switch from colour to picture does
   * not show and the contrast checks against COLORS.floor stay true. STARTING. Test: load on a slow network, "does the
   * floor change colour when it appears?". Fail → 1.08.
   */
  maxFloorDrift: 1.15,
  /**
   * Button pictures (tools/art/button.py, docs/features/buttons.md). buttonPx: diameter of the disc in the source.
   * Must be ≥ HUD.buttonCssPx × SCREEN.maxDpr (96) so it is only scaled down (tests/config/assets.test.ts); 128 = a cell,
   * so the outline and detail sizes of ART_BIBLE §2 hold as they are. STARTING. Test: phone at DPR 3, "is the button
   * sharp?". Fail → 192.
   */
  buttonPx: 128,
  /**
   * The disc's area may differ from a circle on its longer side by this share: catches an oval (1.05:1 → 0.05) and a
   * rounded square (up to +27%). The tap circle must match the drawing. STARTING. Test: docs/art/sheets/buttons.png,
   * "are all buttons round?"; a tap just outside the drawn disc does nothing. Fail → 0.02.
   */
  maxButtonRoundError: 0.04,
  /**
   * Largest colour difference (0..1 per channel) between the main fill of a button picture and its COLORS.button*, so
   * the engine button and the picture are the same button. STARTING. Test: load on a slow network, "does any button
   * change colour?". Fail → 0.08.
   */
  maxButtonDrift: 0.12,
} as const;

/** Nesting: items inside items (docs/features/nesting.md). Checked by Puzzle.canPut (src/core/puzzle.ts). */
export const NEST = {
  /**
   * Containers around an item, the level's container not counted (N6): a case in a bag on the board, a ring in the case.
   * STARTING (PLAN §2.3). Test: Gate S2, nesting.md §6 "stress". Fail (players lose items, cannot find the case) → 1;
   * testers ask for deeper → 3.
   */
  maxDepth: 2,
} as const;

/** Interface of nesting (docs/features/nest-ui.md §7). The rest of NESTUI comes with its steps (S2.2g–S2.2i). */
export const NESTUI = {
  /**
   * Mini icon side, board cells: a closed bag shows what is in it (U5). STARTING. Test: nest-ui.md §6 "readability",
   * a screenshot with two closed bags, testers name the contents by the icons, 4 of 5. Fail (not recognised) → 0.5 and
   * miniMax 2. The icons of a full bag stay inside its frame at every turn (tests/config/items.test.ts).
   */
  miniScale: 0.4,
  /** Icons in a row at most; over it the last one becomes three dots. STARTING, same test as miniScale. */
  miniMax: 3,
  /** The dots: radius and step between centres, shares of the icon side. STARTING. Fail (reads as one blot) → step 0.32. */
  moreDotR: 0.09,
  moreDotStep: 0.28,
  /**
   * Opening of a bag: its inner grid grows from the bag over the board (U7, docs/vfx/bag-open), ms. STARTING, after
   * JUICE.returnMs 260 (docs/vfx/lift-drop). Test: nest-ui.md §6, level 6 on a phone. Fail ("slow") → 160; fail ("where
   * did the grid come from?") → 300.
   */
  openMs: 220,
  /** Closing: the grid goes back into the bag, ms. STARTING, shorter than openMs: leaving is not news. Same test → 120 / 220. */
  closeMs: 160,
  /**
   * The grid grows with back.out of this overshoot `s` (docs/vfx/bag-open: "Движение"): the curve tops out at
   * 1 + 4s³ / 27(s + 1)² = 1.05, so the grid opens 5 % past its place and settles. STARTING with the targets. Test:
   * nest-ui.md §6 on a phone. Fail ("jumps") → peak 1.02 (s 0.86); fail ("flat") → 1.08 (s 1.44).
   */
  openBack: 1.1653,
  /**
   * Dim over the board and its frame while a bag is open (U7): COLORS.outline at this alpha. Measured on the targets
   * (docs/vfx/bag-open, the lining #EBC696 → #7A5134). STARTING. Test: nest-ui.md §6 "readability", the open grid and the
   * tray read in grey on 360×640. Fail ("cannot see what is under") → 0.6.
   */
  dimAlpha: 0.72,
  /**
   * The dim's soft edge out over the floor, board cells (docs/vfx/bag-open, row «Край затемнения у лотка»: on the peak
   * the frame's edge, on the close-up a soft fall of 0.4 to the tray). STARTING; the tray never darkens, the edge stops
   * short of it (systems/open-view dimEdge). Test: S2.2h2d storyboard next to the targets. Fail ("a hard cut") → 0.4.
   */
  dimEdge: 0.15,
  /**
   * The open grid fits in this share of the board's width and height (U7). STARTING. Test: on 360×640 the open grid
   * covers neither the buttons nor the tray (nest-ui.md §7). Fail → 0.6.
   */
  viewShare: 0.7,
  /** An open cell is at most this many board cells (U7): a 1×1 boot does not fill the screen. STARTING. "Too big" → 1.25. */
  maxCellScale: 1.5,
  /**
   * Carrying out (U8): the point an item is held by stays over the dim past the open grid's edge this long, ms, and the
   * top bag closes, the item still in hand. STARTING. Test: nest-ui.md §6 "carrying out", 3 of 5 take an item out
   * straight onto the board unprompted. Fail (bags close by accident while moving inside or on the way from the tray)
   * → 450; fail ("waits too long") → 200.
   */
  leaveMs: 300,
  /*
   * The well of an open bag (docs/vfx/bag-open «Разбор на числа»): walls of the bag's material around its open grid,
   * board cells unless said otherwise. All measured on target_open-peak.png / target_open-edges.png, STARTING. Test for
   * all of them: S2.2h2d, a storyboard frame of level 6 next to the targets, the same rows of the breakdown, and in grey
   * (row «Чтение в сером»). The well with its shadow stays on the box on every reference screen (tests/systems/well.test.ts).
   */
  /** Side walls (row «Колодец сумки»). Fail ("the walls eat the grid") → 0.3. */
  wellSide: 0.4,
  /** Bottom wall (row «Колодец сумки»). Same fail → 0.25. */
  wellBottom: 0.32,
  /** Top wall under the trim (row «Колодец сумки»). Same fail → 0.35. */
  wellTop: 0.45,
  /** The trim band on top of the top wall (row «Колодец сумки»). Fail ("not seen at 360×640") → 0.25. */
  wellTrim: 0.19,
  /**
   * Dark rim of the walls along the cells: the felt goes darker towards the middle (row «Колодец сумки»), measured on
   * target_open-edges.png, right wall at y 100: a dark band x 316–346 at a board cell of ~340 px. Fail ("flat") → 0.15.
   */
  wellRim: 0.1,
  /** How dark the rim gets at the cells: WELLS.deep at this alpha. Fail ("a hole") → 0.4. */
  wellRimAlpha: 0.6,
  /** Corner radius of the well, measured on target_open-edges.png (bottom-right corner, ~75 px at ~340). Fail → 0.14. */
  wellCorner: 0.22,
  /** Inner shade of the cells from the top and left walls, GRID cells (row «Клетка в колодце»). Fail ("dirty") → 0.08. */
  cellShade: 0.12,
  cellShadeAlpha: 0.3,
  /** The well's shadow, down-right (row «Тень колодца»): offset, blur, COLORS.outline at this alpha. Fail ("floats") → 0.3. */
  shadowDx: 0.06,
  shadowDy: 0.1,
  shadowBlur: 0.3,
  shadowAlpha: 0.45,
  /**
   * Soft edges (shadow, rim, inner shade) are drawn as this many see-through rectangles: no filter, so Canvas draws
   * them too. STARTING. Test: the S2.2h2d storyboard at 2× zoom shows no steps. Fail (steps seen) → 8.
   */
  softSteps: 6,
  /*
   * The tap on a bag (docs/vfx/bag-open «Тап», target_tap-peak.png and target_tap-ring.png): the bag squashes, a cream
   * ring with a warm glow spreads under the finger, the grid starts to grow at once. Board cells unless said otherwise.
   * STARTING, measured on the targets. Test for all: S2.2h2d, a storyboard frame at 50 ms next to target_tap-peak.png,
   * in grey too (row «Чтение в сером»); nest-ui.md §6 on a phone, "did the bag answer the tap?" 4 of 5 yes.
   */
  /** The ring lives this long, ms (row «Движение»). Fail ("lingers", the grid is open and the ring is still there) → 200. */
  tapRingMs: 250,
  /** Its radius grows from this… (row «Радиус на пике»: 0.32 at 50 ms, as in the target). Fail ("a dot") → 0.25. */
  tapRingFrom: 0.2,
  /** …to this, cubic.out. Fail ("too big", spills off a 1-cell bag) → 0.4. */
  tapRingTo: 0.45,
  /** Its line (row «Линия»: 5 px at a cell of 171), COLORS.icon. Fail ("not seen" on 360×640) → 0.045. */
  tapRingLine: 0.03,
  /** Warm glow inside the line, share of the radius (row «Свечение»). Fail ("a blot") → 0.2. */
  tapGlowIn: 0.3,
  /** Warm glow outside the line, share of the radius (row «Свечение»). Same fail → 0.12. */
  tapGlowOut: 0.2,
  /** The glow at the line, COLORS.tapGlow; it falls to 0 at its edges as the square, in softSteps bands. Fail ("not seen") → 1. */
  tapGlowAlpha: 0.8,
  /** The bag squashes to this in the frame of the tap (row «Сжатие»). Fail ("did not feel it") → 0.9; ("jumps") → 0.97. */
  tapSquash: 0.94,
  /** Squashing takes this, sine.out, ms (row «Движение»). Fail ("late") → 33, one frame less. */
  tapSquashMs: 50,
  /** Back to whole in this, cubic.out, ms (row «Движение»). Fail ("rubbery") → 70. */
  tapBackMs: 100,
  /*
   * The "turn" button under an open grid (U11, docs/vfx/bag-open rows «Кнопка «повернуть»» and «Движение»), board cells
   * unless said otherwise. STARTING, measured on target_open-peak.png. Test for all: S2.2h2d, a storyboard frame next to
   * the target, in grey too; nest-ui.md §6 on a phone, "how do you turn the open boot?" 4 of 5 find the button. The disc
   * stays on the box frame on every reference screen (tests/systems/turn-button.test.ts).
   */
  /** Its diameter. Fail ("not seen") → 0.85 with turnBelow 0.2: its bottom edge stays where it is, on the box. */
  turnSize: 0.76,
  /** Its middle this far under the well's bottom edge: it overlaps the wall. Fail ("covers the grid") → 0.32. */
  turnBelow: 0.26,
  /** It pops when the opening is this far (share of openMs), back.out like the grid (openBack). Fail ("late") → 0.5. */
  turnFrom: 0.7,
  /** Closing, it leaves first, cubic.in in this, ms (under closeMs). Fail ("lingers") → 60. */
  turnOutMs: 80,
} as const;

/** Colours of a well's walls (docs/vfx/bag-open, row «Колодец сумки»). */
export interface WellLook {
  /** The wall's material. */
  readonly wall: number;
  /** Towards the cells it goes this dark (NESTUI.wellRim). */
  readonly deep: number;
  /** The band on top. */
  readonly trim: number;
}

/**
 * Well materials by item id. Only the boot has a target yet (felt #CCAB8D, darker #6A4E36 towards the middle, coral
 * stitched trim #F99673, measured on target_open-peak.png). The rest are the box's cardboard until their targets come
 * (teapot porcelain, bubble box: S2.6 with their art).
 */
export const WELLS: Readonly<Record<string, WellLook>> = {
  valenok: { wall: 0xccab8d, deep: 0x6a4e36, trim: 0xf99673 },
};

/** Level data limits. Checked once when a chapter file is parsed (src/core/level.ts). */
export const LEVEL = {
  /**
   * Max container side, cells. Technical limit, not a design target.
   * Source: INPUT.minCellCssPx 44 px × 12 = 528 px, which still fits a 360 px-wide phone only in landscape;
   * portrait chapters stay ≤ 7 columns (PLAN §2.6). Raise only together with a layout test.
   */
  maxSide: 12,
  /**
   * Free cells allowed after all required items are packed (gift not counted).
   * STARTING. Test: GDD §6 paper levels; playtest "the box felt half-empty" complaints.
   * Fail (box feels loose) → 1; fail (no room for a gift) → 3.
   */
  maxSlackCells: 2,
} as const;

/**
 * Colours the engine draws itself (cells, plates, ghost, tray), 0xRRGGBB. Art colours for prompts live in
 * docs/ART_BIBLE.md §3; these are the only copies of the engine ones. Style CA «вектор-игрушка» (D-020).
 * Pairs that carry meaning are checked against WCAG 2.1 SC 1.4.11 (3:1) in tests/config/colors.test.ts.
 */
export const COLORS = {
  /** Behind the container when the floor art is not loaded yet. Sampled from style board CA. */
  floor: 0xc67836,
  /** Empty cell of the container lining. */
  lining: 0xefd9bc,
  /**
   * Stitched seam between cells. Decorative: the grid also reads by the plates and the ghost.
   * STARTING (1.44:1 to lining). Test: readability sheet at 270 px, "how many cells is the box?" asked of a new player.
   * Fail (miscounted) → darker seam, towards 0xc9a77c.
   */
  seam: 0xd2b48c,
  /** Soft plate under a placed item, in the item's footprint (PLAN §4.1 rule "shape first"). */
  plate: 0xe2c49e,
  /**
   * Plate vs lining contrast, lower bound; the upper bound is WCAG 3:1 so the plate never reads as an outline.
   * STARTING 1.15 (now 1.21). Test: readability sheet, grayscale, a light item on a plate. Fail → darker plate.
   */
  plateContrastMin: 1.15,
  /** Thin warm dark-brown outline of all art (ART_BIBLE §2); also UI strokes drawn by the engine. */
  outline: 0x4a2c1d,
  /** Tray under the items waiting to be packed. */
  tray: 0xe8d3b4,
  /**
   * Ghost border: the item fits / does not fit. Same lightness on purpose; colour is never the only cue
   * (WCAG 2.1 SC 1.4.1): invalid also gets a dashed border, hatching and a shake (ART_BIBLE §5).
   */
  ghostOk: 0x277a52,
  ghostBad: 0xc8402b,
  /**
   * Engine-drawn box frame: under the frame art (hidden there), alone on Canvas, where Phaser 4.2.1 does not draw NineSlice,
   * and for a container kind without art (docs/features/container-frames.md). Also blocked corners. STARTING.
   */
  box: 0xd99a5b,
  /**
   * Round buttons (ART_BIBLE §6). Undo and hint are measured on the buttons of style board CA (median of the face):
   * orange #FDB250 and light teal #63AC93. Reset = sky, next = mint from the palette. Cream icon, as on the board; the
   * engine disc outlines it with COLORS.outline. The pictures are checked against these (tools/art/button.py,
   * ART.maxButtonDrift) and the temporary ones are drawn from them (tools/art/button_temp.py).
   */
  buttonUndo: 0xfdb250,
  buttonReset: 0x6fa8dc,
  buttonNext: 0x7cc6a4,
  buttonHint: 0x63ac93,
  /**
   * The open bag's "turn" button (nest-ui.md U11): PALETTE.coral, as on docs/vfx/bag-open/target_open-peak.png (measured
   * #F5705C, row «Кнопка «повернуть»»), so it differs from undo and reset by colour as well as by its sign.
   */
  buttonRotate: 0xe8735a,
  icon: 0xfff1d6,
  /** Warm glow around the tap's ring (docs/vfx/bag-open «Свечение»): halfway between `icon` and PALETTE.sunflower. */
  tapGlow: 0xfad484,
  /** Earned star = sunflower; a missed one is an empty outline. */
  star: 0xf5b731,
  /** Dim behind the result card: outline colour at this alpha. STARTING. Test: result screen readable on the 270-px sheet. */
  dimAlpha: 0.45,
} as const;

/**
 * Engine copy of the art palette (docs/ART_BIBLE.md §3), for things the engine draws in item colours: items without a
 * picture yet (temporary, S1.5) and obstacles. tests/config/colors.test.ts keeps it equal to the table in ART_BIBLE.
 */
export const PALETTE = {
  cream: 0xf6ebd9,
  coral: 0xe8735a,
  mint: 0x7cc6a4,
  sunflower: 0xf5b731,
  sky: 0x6fa8dc,
  brown: 0x9a5b34,
  teal: 0x3e8e7e,
  berry: 0xc9463d,
  outline: 0x4a2c1d,
  highlight: 0xfff8ec,
} as const;
