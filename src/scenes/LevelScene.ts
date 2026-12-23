import Phaser from "phaser";
import c1 from "../../levels/c1.json";
import { Footprint } from "../components/footprint";
import { FLOOR_ART, type FrameLook, frameLook, HAND_ART, itemKey, LEVEL_PICTURES } from "../config/assets";
import { ITEMS } from "../config/items";
import { COLORS, JUICE, NESTUI, PALETTE } from "../config/tuning";
import { Catalog } from "../core/catalog";
import { type LevelData, parseChapter } from "../core/level";
import { Puzzle } from "../core/puzzle";
import type { SaveData } from "../core/save";
import { Session } from "../core/session";
import { bounds, type Rot } from "../core/shape";
import { starsFor } from "../core/stars";
import { EventBus, type GameEvents, type ReturnWhy } from "../ecs/events";
import { Systems } from "../ecs/systems";
import { type Entity, World } from "../ecs/world";
import type { Platform } from "../platform";
import { askedLevel, nextLevel } from "../systems/flow";
import { ghostCells } from "../systems/ghost";
import { Hand } from "../systems/hand";
import { miniRow, minisOf } from "../systems/minis";
import { type OpenGrid, openGridOf } from "../systems/open-grid";
import { dimEdge, restRect } from "../systems/open-view";
import { type OpenBag, Opened } from "../systems/opened";
import { wellLook } from "../systems/well";
import { aged, ringAt, squash, type Tapped } from "../systems/tap";
import type { PauseReason, PlayState } from "../systems/play";
import { boxRect, trayPanel } from "../systems/box";
import { type ScreenLayout, screenLayout } from "../systems/hud";
import { type LevelLayout, puzzleLayout } from "../systems/layout";
import { type PointerAt, type PointerDown, Pointers } from "../systems/pointers";
import { cwAngle, type Pose, poseOf, shake, turnAround } from "../systems/pose";
import { Progress } from "../systems/progress";
import type { ScreenSpec } from "../systems/screen";
import { type Tutor, tutorFor } from "../systems/tutor";
import { drawBoard, drawFloor } from "../view/BoardView";
import { TURN, turnHost } from "../systems/turn-button";
import { roundButton } from "../view/Buttons";
import { CoachView } from "../view/CoachView";
import { DEPTH } from "../view/draw";
import { GhostView } from "../view/GhostView";
import { type ItemLook, ItemView, View } from "../view/ItemView";
import { closeLid } from "../view/LidView";
import { hideHtmlLoader } from "../view/loader";
import { type Dim, gridKey, LAYER, layerDepth, OpenView } from "../view/OpenView";
import { showResult } from "../view/ResultView";
import { SCREEN_CHANGED, screenNow } from "../view/screen";
import { TapRing } from "../view/TapRing";

const catalog = new Catalog(ITEMS);
const chapter = parseChapter(c1, catalog);
/** Temporary item colours until S1.5 art, by catalog order (ART_BIBLE §3). */
const STUB_COLORS = [PALETTE.coral, PALETTE.mint, PALETTE.sunflower, PALETTE.sky, PALETTE.teal, PALETTE.berry];
const now = () => performance.now();

/** What the level scene gets from main.ts (docs/features/platform.md §2.3, §2.5). */
export interface LevelServices {
  readonly platform: Platform;
  readonly play: PlayState;
  readonly save: SaveData;
}

/**
 * One level (docs/features/level-scene.md). All decisions live in Hand and Session (tested without Phaser);
 * this scene only turns their events into tweens and Phaser input into Hand calls.
 */
export class LevelScene extends Phaser.Scene {
  private index = 0;
  private session!: Session;
  private hand!: Hand;
  private bus!: EventBus;
  private pointers!: Pointers;
  private systems!: Systems;
  private world = new World();
  private layout!: LevelLayout;
  private ghost!: GhostView;
  private views: ItemView[] = [];
  private built: Phaser.GameObjects.GameObject[] = [];
  /** The open bags (systems/opened), shared with the hand: it aims there, the scene draws them. */
  private opened!: Opened;
  /** An open bag's view by the bag's idx, kept in step with `opened` every frame (nest-ui.md U7). */
  private layers = new Map<number, OpenView>();
  /** The "turn" button of the top open bag (U11): one per build, shown under its grid while that bag is open. */
  private turnDisc!: Phaser.GameObjects.Container;
  /** Items in draw order, the last picked last (DEPTH: their rank in a range). */
  private ranks: number[] = [];
  /** The last tap on a bag while it plays: the bag squashes, the ring spreads (docs/vfx/bag-open «Тап», systems/tap). */
  private tap: Tapped | undefined;
  private tapRing!: TapRing;
  /** The size the item in hand is drawn at: 1, or the open grid's scale over a bag (Hand.handScale, U8). */
  private heldSize = 1;
  private result: GameEvents["level:complete"] | undefined;
  /** The screen this scene is built for, CSS px (src/view/screen.ts). */
  private spec!: ScreenSpec;
  private readonly platform: Platform;
  private readonly play: PlayState;
  /** Lives as long as the scene object: a restart keeps it. */
  private readonly progress: Progress;
  private offPause: () => void = () => undefined;
  /** The tutorial hand (docs/features/tutorial-hand.md); none on a level that teaches nothing by hand. */
  private tutor: Tutor | undefined;
  private coachView: CoachView | undefined;
  /** `?level=N` on the web build (docs/RELEASE.md): where the first start goes instead of the save. */
  private readonly asked = askedLevel(location.search, __TARGET__, chapter.levels.length);

  constructor(services: LevelServices) {
    super("Level");
    this.platform = services.platform;
    this.play = services.play;
    this.progress = new Progress(services.save, chapter.levels.map((l) => l.id), (save) => void services.platform.save(save));
  }

  /** No index (the first start of the game): `?level=N` if asked, else the level the save says. */
  init(data: { index?: number }): void {
    this.index = data.index ?? this.progress.startIndex(this.asked);
    this.result = undefined;
  }

  /** Pictures load once per game; a restart finds them in the texture cache (loading a key again only warns). */
  preload(): void {
    LEVEL_PICTURES.filter((p) => !this.textures.exists(p.key)).forEach((p) => this.load.image(p.key, p.url));
  }

  create(): void {
    const level = levelAt(this.index);
    this.session = new Session(new Puzzle(level, catalog));
    this.bus = new EventBus();
    this.spec = screenNow();
    this.ranks = this.session.puzzle.items.map((it) => it.idx);
    this.tap = undefined;
    // Before the scene listens: after undo the stray bags close first, then the items snap (U12).
    this.opened = new Opened(this.session.puzzle);
    this.opened.listen(this.bus);
    this.hand = new Hand(this.session, this.bus, this.computeLayout(), now, this.opened);
    this.pointers = new Pointers(this.hand);
    this.systems = new Systems();
    this.systems.add({ name: "hand-clock", phase: "input", update: () => this.hand.tick(now()) });
    this.systems.add({ name: "open-clock", phase: "logic", update: (dt) => this.tickOpen(dt) });
    this.systems.add({ name: "tap-clock", phase: "logic", update: (dt) => this.tickTap(dt) });
    this.systems.add({ name: "open-render", phase: "view", update: () => this.renderOpen() });
    this.systems.add({ name: "item-render", phase: "view", update: () => this.world.query(View).forEach((e) => this.renderEntity(e)) });
    this.systems.add({ name: "tap-render", phase: "view", update: () => this.renderTap() });
    this.addTutor();
    this.build();
    this.listen();
    this.bus.emit("level:loaded", { levelId: level.id });
    this.offPause = this.play.onPaused((on, reason) => this.onPause(on, reason));
    this.applyPause(this.play.paused);
    this.play.levelOn();
    hideHtmlLoader();
    this.platform.ready();
  }

  override update(_time: number, deltaMs: number): void {
    this.systems.update(deltaMs);
  }

  /** Levels 1–3 teach by hand: the hand comes at once on a level never won, else only after idling (§2.2). */
  private addTutor(): void {
    this.tutor = tutorFor(this.session.puzzle, this.progress.isNew(this.index));
    const tutor = this.tutor;
    if (!tutor) return;
    tutor.listen(this.bus);
    this.systems.add({ name: "coach-clock", phase: "logic", update: (dt) => this.tickTutor(tutor, dt) });
    this.systems.add({ name: "coach-render", phase: "view", update: () => this.renderTutor(tutor) });
  }

  // ---- building and rebuilding (resize) ----

  private screen(): ScreenLayout {
    return screenLayout(this.spec);
  }

  /** The world is CSS px: the camera covers the physical canvas and magnifies by dpr from the top-left corner. */
  private fitCamera(): void {
    this.cameras.main.setSize(this.scale.width, this.scale.height).setOrigin(0, 0).setZoom(this.spec.dpr).setBackgroundColor(COLORS.floor);
  }

  /** A finger in world (CSS) px: physical canvas px through the camera. */
  private pointerAt(p: Phaser.Input.Pointer): PointerAt {
    const at = this.cameras.main.getWorldPoint(p.x, p.y);
    return { id: p.id, x: at.x, y: at.y, t: now() };
  }

  private pointerDown(p: Phaser.Input.Pointer): PointerDown {
    return { ...this.pointerAt(p), touch: p.wasTouch, right: p.rightButtonDown() };
  }

  private computeLayout(): LevelLayout {
    const { hud, side } = this.screen();
    return puzzleLayout(hud.play, this.session.puzzle, side);
  }

  private build(): void {
    this.fitCamera();
    this.layout = this.computeLayout();
    this.hand.setLayout(this.layout);
    const { hud } = this.screen();
    const puzzle = this.session.puzzle;
    this.ghost = new GhostView(this, this.layout.board);
    this.layers = new Map();
    this.turnDisc = this.turnButton();
    this.tapRing = new TapRing(this);
    this.world = new World();
    this.views = puzzle.items.map((it) => this.spawnItem(it.idx));
    this.coachView = this.tutor && this.coachViewFor(this.tutor.lesson.idx);
    this.built = [
      ...drawFloor(this, this.spec, this.layout, this.textureIfLoaded(FLOOR_ART.key)),
      ...drawBoard(this, this.layout, puzzle, (id) => this.textureOf(id), this.frameOf(puzzle)),
      roundButton(this, hud.undo, COLORS.buttonUndo, "undo", () => this.hand.undo()),
      roundButton(this, hud.reset, COLORS.buttonReset, "reset", () => this.hand.reset()),
    ];
  }

  /** Full size, hidden: renderTurn moves and scales it each frame. A finger hits it within INPUT.minCellCssPx. */
  private turnButton(): Phaser.GameObjects.Container {
    const r = (TURN.size * this.layout.board.cellPx) / 2;
    const disc = { x: 0, y: 0, r };
    return roundButton(this, disc, COLORS.buttonRotate, "rotate", () => this.hand.turnOpen(), Math.max(r, TURN.minHit / 2)).setVisible(false);
  }

  private spawnItem(idx: number): ItemView {
    const view = new ItemView(this, idx, this.lookOf(idx), this.layout.board.cellPx, this.target(idx, 0), this.hand.restScale(idx));
    view.root.setDepth(DEPTH.items + this.rankOf(idx));
    this.showIfOut(view);
    const e = this.world.spawn();
    this.world.add(e, Footprint, { idx });
    this.world.add(e, View, view);
    return view;
  }

  /** The tutorial hand with its copy of the lesson item, built for this layout; no hand picture → a touch circle. */
  private coachViewFor(idx: number): CoachView {
    return new CoachView(this, this.layout.board, idx, this.lookOf(idx), this.textureIfLoaded(HAND_ART.key));
  }

  private lookOf(idx: number): ItemLook {
    const def = this.session.puzzle.get(idx).def;
    return { cells: def.cells, texture: this.textureOf(def.id), color: stubColor(def.id) };
  }

  /** The loaded picture of a catalog item, if it has one (src/config/assets.ts). */
  private textureOf(id: string): string | undefined {
    return this.textureIfLoaded(itemKey(id));
  }

  /** The key when its picture is in the texture cache: a missing file leaves the engine drawing (or COLORS.floor). */
  private textureIfLoaded(key: string): string | undefined {
    return this.textures.exists(key) ? key : undefined;
  }

  /** The loaded frame picture of the level's container, if it has one (src/config/assets.ts). */
  private frameOf(puzzle: Puzzle): FrameLook | undefined {
    return frameLook(puzzle.level.container.kind, (key) => this.textures.exists(key));
  }

  /** A new screen (src/view/screen.ts says only real changes): rebuild for it. */
  private onScreen(spec: ScreenSpec): void {
    this.spec = spec;
    this.relayout();
  }

  /**
   * Resize: let every finger go, redraw for the new size, finish every animation the hand waits for. Open bags stay (U15);
   * a tap still playing ends: its point was on the old screen.
   */
  private relayout(): void {
    this.pointers.cancel();
    this.tap = undefined;
    this.teardown();
    this.build();
    for (const view of this.views) this.hand.tweenEnd(view.idx);
    this.tutor?.rewind();
    if (this.result) this.showResult(this.result);
  }

  /**
   * Destroy, not just remove: `children.removeAll(true)` only skips the callbacks, and a removed button still takes
   * taps (Phaser hit-tests every interactive object), so after a resize one tap on Undo undid twice.
   */
  private teardown(): void {
    this.tweens.killAll();
    this.time.removeAllEvents();
    [...this.children.list].forEach((o) => o.destroy());
  }

  // ---- input and events ----

  private listen(): void {
    const bus = this.bus;
    bus.on("item:pick", (e) => this.onPick(e.idx));
    bus.on("item:hover", (e) => this.onHover(e));
    bus.on("item:drop", (e) => this.onDrop(e.idx));
    bus.on("item:nest", (e) => this.onNest(e.idx, e.host));
    bus.on("bag:refuse", (e) => this.deny(this.viewOf(e.idx), () => undefined));
    bus.on("bag:open", (e) => (this.tap = { idx: e.idx, x: e.x, y: e.y, ms: 0 }));
    bus.on("item:return", (e) => this.onReturn(e.idx, e.why));
    bus.on("item:rotate", (e) => this.onRotate(e.idx, e.ok));
    bus.on("history:undo", () => this.snapAll());
    bus.on("history:reset", () => this.snapAll());
    bus.on("level:complete", (e) => this.onWin(e));
    // A press on a button is the button's: a tap on Undo does not close the open bag (nest-ui.md U12).
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer, over: readonly Phaser.GameObjects.GameObject[]) => {
      this.tutor?.press();
      this.pointers.down({ ...this.pointerDown(p), ui: over.length > 0 });
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => this.pointers.move(this.pointerAt(p)));
    this.input.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => this.pointers.up(this.pointerAt(p)));
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, (p: Phaser.Input.Pointer) => this.pointers.up(this.pointerAt(p)));
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, (p: Phaser.Input.Pointer) => {
      this.tutor?.press();
      const at = this.pointerAt(p);
      this.hand.turnAt(at.x, at.y);
    });
    this.input.keyboard?.on("keydown-R", () => {
      this.tutor?.press();
      this.hand.turn();
    });
    this.game.events.on(Phaser.Core.Events.BLUR, this.letGo, this);
    this.game.events.on(SCREEN_CHANGED, this.onScreen, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
  }

  private letGo(): void {
    this.pointers.cancel();
  }

  /**
   * Pause (hidden tab, ad, the platform; docs/features/platform.md §2.3): fingers let go, no input, tweens and
   * timers stand still. Sound is muted for the whole game in main.ts.
   */
  private onPause(on: boolean, reason: PauseReason): void {
    this.pointers.cancel();
    this.applyPause(on);
    this.bus.emit(on ? "platform:pause" : "platform:resume", { reason });
  }

  /** Input, tweens and timers belong to the scene object and outlive a restart: set them on every create. */
  private applyPause(on: boolean): void {
    this.input.enabled = !on;
    this.tweens.paused = on;
    this.time.paused = on;
  }

  private shutdown(): void {
    this.offPause();
    this.play.levelOff();
    this.game.events.off(Phaser.Core.Events.BLUR, this.letGo, this);
    this.game.events.off(SCREEN_CHANGED, this.onScreen, this);
    this.systems.dispose();
    this.bus.clear();
  }

  // ---- item animations (docs/vfx/*, numbers in JUICE) ----

  /** Lift and grow to the size in hand: full over the board, the open grid's over a bag (U8). */
  private onPick(idx: number): void {
    const v = this.viewOf(idx);
    this.stop(v);
    this.ranks = [...this.ranks.filter((i) => i !== idx), idx];
    this.tweens.add({ targets: v.anim, scaleX: JUICE.pickScale, scaleY: JUICE.pickScale, lift: 1, duration: JUICE.pickMs, ease: "Quad.easeOut" });
    this.growInHand(v, this.hand.handScale());
  }

  private growInHand(v: ItemView, size: number): void {
    this.heldSize = size;
    this.tweens.add({ targets: v.anim, size, duration: JUICE.growMs, ease: "Quad.easeOut" });
  }

  /**
   * The ghost: on the board, or on the open grid it aims at (`open`, nest-ui.md U8) over that bag's dim, in the grid's
   * cells as it is when open.
   */
  private onHover(e: GameEvents["item:hover"]): void {
    if (e.open === undefined) return this.ghost.show(ghostCells(this.session.puzzle, e.host ?? e.idx, e.x, e.y, e.rot), e.fate);
    this.ghostOn(e, e.open);
  }

  private ghostOn(e: GameEvents["item:hover"], open: number): void {
    const puzzle = this.session.puzzle;
    const grid = openGridOf(puzzle, open, this.layout.board);
    if (!grid) return;
    const depth = (this.layers.get(open)?.depth ?? layerDepth(0)) + LAYER.ghost;
    this.ghost.showOn(ghostCells(puzzle, e.host ?? e.idx, e.x, e.y, e.rot, grid.size), e.fate, grid.layout, depth);
  }

  /** Glide into the cell, then squash once. */
  private onDrop(idx: number): void {
    this.ghost.hide();
    const v = this.viewOf(idx);
    this.stop(v);
    const t = this.target(idx, v.anim.angle);
    this.tweens.chain({
      tweens: [
        { targets: v.anim, x: t.x, y: t.y, angle: t.angle, scaleX: 1, scaleY: 1, lift: 0, duration: JUICE.snapMs, ease: "Quad.easeOut" },
        { targets: v.anim, scaleX: JUICE.dropSquashX, scaleY: JUICE.dropSquashY, duration: JUICE.dropMs / 2, yoyo: true, ease: "Quad.easeOut" },
      ],
    });
  }

  /** "No": shake on the spot, then fly home. Back to the tray or a lost finger: just fly home. */
  private onReturn(idx: number, why: ReturnWhy): void {
    this.ghost.hide();
    const v = this.viewOf(idx);
    this.stop(v);
    if (why === "miss" || why === "full") return this.shakeThen(v.anim, () => this.flyHome(idx));
    this.flyHome(idx);
  }

  /**
   * Into an open bag: it glides into its cell on the grid, as onto the board (U8). Into a closed bag: the item is only
   * seen as its bag from now on (nest-ui.md U6; the gulp comes in S2.2i).
   */
  private onNest(idx: number, host: number): void {
    if (this.opened.has(host)) return this.onDrop(idx);
    this.ghost.hide();
    const v = this.viewOf(idx);
    this.stop(v);
    v.root.setVisible(false);
  }

  /** "No" (JUICE.badShake*): an item, or an open bag's grid (OpenView), shakes sideways; then `then`. */
  private shakeThen(o: Shaking, then: () => void): void {
    const amp = JUICE.badShakeCells * this.layout.board.cellPx;
    o.shakeP = 0;
    this.tweens.add({
      targets: o,
      shakeP: 1,
      duration: JUICE.badShakeMs,
      onUpdate: () => {
        o.shakeX = shake(o.shakeP, JUICE.badShakeSwings) * amp;
      },
      onComplete: then,
    });
  }

  private flyHome(idx: number): void {
    const v = this.viewOf(idx);
    const t = this.target(idx, v.anim.angle);
    const size = this.hand.restScale(idx);
    this.tweens.add({ targets: v.anim, x: t.x, y: t.y, angle: t.angle, scaleX: 1, scaleY: 1, size, duration: JUICE.returnMs, ease: "Cubic.easeInOut", onComplete: () => this.hand.tweenEnd(idx) });
    this.tweens.add({ targets: v.anim, lift: 0, duration: JUICE.returnMs, ease: "Quad.easeIn" });
  }

  private onRotate(idx: number, ok: boolean): void {
    if (this.hand.state(idx).kind === "dragging") return this.turnInHand(this.viewOf(idx), ok);
    this.turnLying(idx, ok);
  }

  /** Around the finger (turnAround). A second turn before the first ends goes on from where the item is now. */
  private turnInHand(v: ItemView, ok: boolean): void {
    if (!ok) return this.deny(v, () => undefined);
    this.tweens.killTweensOf(v.anim);
    Object.assign(v.anim, { scaleX: JUICE.pickScale, scaleY: JUICE.pickScale, size: this.heldSize, lift: 1, wiggle: 0, turn: v.anim.turn - 1 });
    this.tweens.add({ targets: v.anim, turn: 1, duration: JUICE.rotateMs, ease: "Quad.easeOut" });
  }

  /** On the board or in the tray: glide to the new frame (kicks move it), with a small pop. */
  private turnLying(idx: number, ok: boolean): void {
    const v = this.viewOf(idx);
    if (!ok) return this.refuseTurn(idx, v);
    this.stop(v);
    Object.assign(v.anim, { scaleX: 1, scaleY: 1 });
    const t = this.target(idx, v.anim.angle);
    this.tweens.add({ targets: v.anim, x: t.x, y: t.y, angle: t.angle, duration: JUICE.rotateMs, ease: "Quad.easeOut", onComplete: () => this.hand.tweenEnd(idx) });
    this.tweens.add({ targets: v.anim, scaleX: JUICE.rotatePopScale, scaleY: JUICE.rotatePopScale, duration: JUICE.rotateMs / 2, yoyo: true });
  }

  /**
   * "Cannot turn" a lying item: it wiggles. An open bag (its turn button, U11): its grid shakes with all on it and the
   * button, as a refused drop (U10); its picture under the dim stays.
   */
  private refuseTurn(idx: number, v: ItemView): void {
    const done = () => this.hand.tweenEnd(idx);
    const layer = this.layers.get(idx);
    if (!layer) return this.deny(v, done);
    this.shakeThen(layer, done);
  }

  /** "Cannot turn": a wiggle there and back. */
  private deny(v: ItemView, then: () => void): void {
    this.tweens.add({ targets: v.anim, wiggle: JUICE.rotateDenyDeg, duration: JUICE.rotateDenyMs / 2, yoyo: true, ease: "Sine.easeInOut", onComplete: then });
  }

  /** Undo and reset put everything where Session says, without animation (S7: smooth). Items in closed bags are not drawn. */
  private snapAll(): void {
    this.views.forEach((v) => this.rest(v));
  }

  /** At rest where Hand says now, without animation: undo, reset, a bag opening or closing. Not an item on its way. */
  private rest(v: ItemView): void {
    if (this.hand.state(v.idx).kind !== "idle") return;
    this.stop(v);
    this.showIfOut(v);
    Object.assign(v.anim, this.target(v.idx, 0), { scaleX: 1, scaleY: 1, size: this.hand.restScale(v.idx), lift: 0 });
  }

  /**
   * Items in closed bags are not drawn, only their bag's mini icons (nest-ui.md U6); also after a resize rebuilds the
   * views. In an open bag they lie on its grid (U7).
   */
  private showIfOut(v: ItemView): void {
    const loc = this.session.puzzle.get(v.idx).loc;
    v.root.setVisible(loc.where !== "inside" || this.opened.has(loc.host));
  }

  /** Kill the item's animations and clear what only they would bring back to rest. */
  private stop(v: ItemView): void {
    this.tweens.killTweensOf(v.anim);
    Object.assign(v.anim, { turn: 1, wiggle: 0, shakeP: 0, shakeX: 0 });
  }

  // ---- win ----

  private onWin(e: GameEvents["level:complete"]): void {
    this.result = e;
    this.play.levelOff();
    this.progress.win(this.index, e.stars);
    this.ghost.hide();
    const box = boxRect(this.layout.board, this.session.puzzle.board);
    this.time.delayedCall(JUICE.lidDelayMs, () => this.built.push(closeLid(this, box, this.layout.board.cellPx, () => this.showResult(e))));
  }

  private showResult(e: GameEvents["level:complete"]): void {
    const again = () => this.scene.restart({ index: this.index });
    const next = () => this.scene.restart({ index: nextLevel(this.index, chapter.levels.length) });
    this.built.push(showResult(this, this.spec, this.platform.lang, starsFor(e.gift, e.hintsUsed), again, next));
  }

  // ---- per frame ----

  /** The lesson clock stands while the game is paused: neither the demo nor the idle count runs (§2.2). */
  private tickTutor(tutor: Tutor, dtMs: number): void {
    if (!this.play.paused) tutor.tick(dtMs, (idx) => this.hand.state(idx));
  }

  /** The lesson item's home and size now: it may have turned in the tray since the last frame. */
  private renderTutor(tutor: Tutor): void {
    const idx = tutor.lesson.idx;
    this.coachView?.render(tutor.shown, tutor.frame(), () => tutor.way(this.layout.board, this.hand.home(idx), this.hand.restScale(idx)));
  }

  /** A pause stops the bags where they are (U15). */
  private tickOpen(dtMs: number): void {
    if (!this.play.paused) this.opened.tick(dtMs);
  }

  /** The tap plays on the same clock as the bag it opens: a pause stops both. */
  private tickTap(dtMs: number): void {
    if (!this.play.paused) this.tap = aged(this.tap, dtMs);
  }

  /** The ring of the tap playing, round the point where the finger let go. */
  private renderTap(): void {
    this.tapRing.draw(ringAt(this.tap, this.layout.board.cellPx));
  }

  /** The tapped bag is squashed while its tap plays (docs/vfx/bag-open «Тап»); any other item is whole. */
  private squashOf(idx: number): number {
    return this.tap?.idx === idx ? squash(this.tap.ms) : 1;
  }

  /**
   * The open bags as Opened says this frame, bottom first, closing ones on top (U7, U13): a bag just opened gets its view
   * and its items come out onto its grid; a bag closed loses it and its items go back into it.
   */
  private renderOpen(): void {
    const bags = this.opened.bags();
    for (const [host, view] of this.layers) {
      if (bags.some((b) => b.idx === host)) continue;
      view.destroy();
      this.layers.delete(host);
      this.itemsIn(host).forEach((v) => this.rest(v));
    }
    bags.forEach((bag, k) => this.layerOf(bag.idx)?.render(bag, this.pictureOf(bag.idx), layerDepth(k)));
    this.renderTurn(turnHost(bags));
  }

  /** The turn button under the grid of the top bag drawn, moved and scaled with it (systems/turn-button); else hidden. */
  private renderTurn(bag: OpenBag | undefined): void {
    const layer = bag && this.layers.get(bag.idx);
    const at = bag && layer?.turn(bag);
    this.turnDisc.setVisible(!!at && at.scale > 0);
    if (at && layer) this.turnDisc.setPosition(at.x, at.y).setScale(at.scale).setDepth(layer.depth + LAYER.button);
  }

  /** The view of an open bag; a new one when it has just opened or its grid changed (a turn of the bag). */
  private layerOf(host: number): OpenView | undefined {
    const grid = openGridOf(this.session.puzzle, host, this.layout.board);
    if (!grid) return undefined;
    const had = this.layers.get(host);
    return had?.key === gridKey(grid) ? had : this.newLayer(host, grid, had);
  }

  /** Its items come out onto the grid, or onto the turned grid (U11). */
  private newLayer(host: number, grid: OpenGrid, had: OpenView | undefined): OpenView {
    had?.destroy();
    const puzzle = this.session.puzzle;
    const def = puzzle.get(host).def;
    const view = new OpenView(this, this.layout.board, this.dimOf(), grid, def.inner?.walls ?? [], wellLook(def.id));
    this.layers.set(host, view);
    this.itemsIn(host).forEach((v) => this.rest(v));
    return view;
  }

  /** The dim of an open bag: the box, its soft edge never on the tray (docs/vfx/bag-open). */
  private dimOf(): Dim {
    const board = this.layout.board;
    const box = boxRect(board, this.session.puzzle.board);
    return { box, edge: dimEdge(box, trayPanel(this.layout), board.cellPx) };
  }

  /** The items lying right in a bag. */
  private itemsIn(host: number): ItemView[] {
    return this.views.filter((v) => {
      const loc = this.session.puzzle.get(v.idx).loc;
      return loc.where === "inside" && loc.host === host;
    });
  }

  /** A bag's picture where it rests, px: its open grid grows from here and goes back here. */
  private pictureOf(idx: number): ReturnType<typeof restRect> {
    const at = this.hand.home(idx);
    return restRect(this.layout.board, at, this.sizeAt(idx, at.rot), this.hand.restScale(idx));
  }

  /**
   * In hand or flying home: over everything. Lying in an open bag: on its layer, moved and scaled with its grid while it
   * grows or shrinks. Else where the tweens put it. Each in the order last picked on top.
   */
  private renderEntity(e: Entity): void {
    const v = this.world.get(e, View);
    if (!v) return;
    const layer = this.layerUnder(v.idx);
    const depth = this.depthBase(v.idx, layer) + this.rankOf(v.idx);
    if (v.root.depth !== depth) v.root.setDepth(depth);
    const pose = this.poseNow(v);
    const press = this.squashOf(v.idx);
    if (layer) this.renderOn(v, pose, layer, press);
    else v.render(pose, press);
    this.renderMinis(v);
  }

  /** The open bag an item lies right in and is drawn by, unless it is in hand or flying home. */
  private layerUnder(idx: number): OpenView | undefined {
    const loc = this.session.puzzle.get(idx).loc;
    if (this.moving(idx) || loc.where !== "inside") return undefined;
    return this.layers.get(loc.host);
  }

  private moving(idx: number): boolean {
    const kind = this.hand.state(idx).kind;
    return kind === "dragging" || kind === "returning";
  }

  private depthBase(idx: number, layer: OpenView | undefined): number {
    if (layer) return layer.depth + LAYER.items;
    return this.moving(idx) ? DEPTH.lifted : DEPTH.items;
  }

  /** On a growing or shrinking grid: moved and scaled with it; `press` squashes a tapped bag on it (U13). */
  private renderOn(v: ItemView, pose: Pose, layer: OpenView, press: number): void {
    const at = layer.place(pose);
    v.render({ ...pose, x: at.x, y: at.y }, at.scale * press);
  }

  private rankOf(idx: number): number {
    return this.ranks.indexOf(idx);
  }

  /** A container shows what lies in it (nest-ui.md U5), in hand too, on its last cell at the turn it shows now. */
  private renderMinis(v: ItemView): void {
    const puzzle = this.session.puzzle;
    if (!puzzle.get(v.idx).def.inner) return;
    const minis = minisOf(puzzle.items.map((it) => it.loc), v.idx, NESTUI.miniMax);
    const rot = this.hand.frameOf(v.idx).rot;
    const row = miniRow(minis, puzzle.cellsAt(v.idx, rot), this.layout.board.cellPx, NESTUI.miniScale);
    const key = `${rot}|${minis.map((m) => (m.kind === "item" ? m.idx : "+")).join(",")}`;
    v.showMinis(key, row.map((m) => (m.kind === "item" ? { ...m, look: this.lookOf(m.idx) } : m)));
  }

  /**
   * In hand: under the finger, mid-turn around it, at the size in hand (it changes when a bag closes under it, U8); the
   * pose is kept so the drop glides from here. Else: the tweens.
   */
  private poseNow(v: ItemView): Pose {
    if (this.hand.state(v.idx).kind !== "dragging") return v.anim;
    const size = this.hand.handScale();
    if (size !== this.heldSize) this.growInHand(v, size);
    const f = this.hand.frameOf(v.idx);
    const p = turnAround(this.hand.pivot(), poseOf(this.layout.board, f, this.sizeAt(v.idx, f.rot)), v.anim.turn);
    Object.assign(v.anim, { x: p.x, y: p.y, angle: p.angle });
    return p;
  }

  /** Where the item rests now (board cell or tray slot), its angle the nearest clockwise from `fromAngle`. */
  private target(idx: number, fromAngle: number): Pose {
    const f = this.hand.frameOf(idx);
    const p = poseOf(this.layout.board, f, this.sizeAt(idx, f.rot));
    return { x: p.x, y: p.y, angle: cwAngle(fromAngle, f.rot) };
  }

  private sizeAt(idx: number, rot: Rot): { w: number; h: number } {
    return bounds(this.session.puzzle.cellsAt(idx, rot));
  }

  private viewOf(idx: number): ItemView {
    const v = this.views[idx];
    if (!v) throw new Error(`no view for item ${idx}`);
    return v;
  }
}

/** What shakes for "no": how far through the shake, 0…1, and the sideways offset it gives, px. */
interface Shaking {
  shakeP: number;
  shakeX: number;
}

function levelAt(index: number): LevelData {
  const level = chapter.levels[index];
  if (!level) throw new Error(`no level ${index} in chapter ${chapter.id}`);
  return level;
}

function stubColor(id: string): number {
  return STUB_COLORS[catalog.ids().indexOf(id) % STUB_COLORS.length] ?? PALETTE.coral;
}
