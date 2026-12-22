/**
 * Numbers for the tutorial hand storyboard (tools/art/coach_story.py): the real scene geometry of chapter 1 levels 1–3
 * on one screen and the demo at chosen moments, from the same code the game runs (Tutor, demoLook, layout).
 *   bun tools/art/coach_story.ts [w] [h]   → JSON on stdout
 */
import c1 from "../../levels/c1.json";
import { HAND_ART } from "../../src/config/assets";
import { ITEMS } from "../../src/config/items";
import { TUTORIAL } from "../../src/config/tuning";
import { Catalog } from "../../src/core/catalog";
import { type LevelData, parseChapter } from "../../src/core/level";
import { Puzzle } from "../../src/core/puzzle";
import { Session } from "../../src/core/session";
import { bounds } from "../../src/core/shape";
import { EventBus } from "../../src/ecs/events";
import { boxRect, liningRects, trayPanel } from "../../src/systems/box";
import { cycleMs, demoFor, demoFrame, demoLook, handPx } from "../../src/systems/demo";
import { Hand } from "../../src/systems/hand";
import { screenLayout } from "../../src/systems/hud";
import { puzzleLayout } from "../../src/systems/layout";
import { poseOf } from "../../src/systems/pose";
import { tutorFor } from "../../src/systems/tutor";

const [w, h] = [Number(process.argv[2] ?? 360), Number(process.argv[3] ?? 640)];
const catalog = new Catalog(ITEMS);
const chapter = parseChapter(c1, catalog);
/** Moments of each demo, ms into the cycle: appear, press, half way / turning, ghost / turned, release / fading. */
const MOMENTS = { drag: [120, 400, 900, 1600, 1750], tap: [120, 330, 520, 700, 1100] };

const levels = [0, 1, 2].map((i) => {
  const puzzle = new Puzzle(chapter.levels[i] as LevelData, catalog);
  const { hud, side } = screenLayout({ w, h, dpr: 1, insets: { top: 0, right: 0, bottom: 0, left: 0 } });
  const layout = puzzleLayout(hud.play, puzzle, side);
  const hand = new Hand(new Session(puzzle), new EventBus(), layout, () => 0);
  const tutor = tutorFor(puzzle, true);
  if (!tutor) throw new Error(`level ${i + 1} has no lesson`);
  const idx = tutor.lesson.idx;
  const way = tutor.way(layout.board, hand.home(idx), hand.restScale(idx));
  const demo = demoFor(tutor.lesson.kind);
  const items = puzzle.items.map((it) => {
    const home = hand.home(it.idx);
    return { idx: it.idx, id: it.def.id, cells: it.def.cells, pose: poseOf(layout.board, home, bounds(puzzle.cellsAt(it.idx, home.rot))), size: hand.restScale(it.idx) };
  });
  return {
    id: puzzle.level.id,
    kind: tutor.lesson.kind,
    idx,
    board: layout.board,
    box: boxRect(layout.board, puzzle.board),
    lining: liningRects(layout.board, puzzle.board),
    tray: trayPanel(layout),
    items,
    cycleMs: cycleMs(demo),
    moments: MOMENTS[tutor.lesson.kind].map((t) => ({ t, look: demoLook(way, demoFrame(demo, t), TUTORIAL) })),
  };
});

console.log(JSON.stringify({ w, h, handPx: levels.map((l) => handPx(l.board.cellPx, TUTORIAL)), tip: HAND_ART.tip, levels }));
