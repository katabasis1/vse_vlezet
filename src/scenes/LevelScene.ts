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
import type { PauseReason, PlayState } from "../systems/play";
import { boxRect } from "../systems/box";
import { type ScreenLayout, screenLayout } from "../systems/hud";
import { type LevelLayout, puzzleLayout } from "../systems/layout";
import { type PointerAt, type PointerDown, Pointers } from "../systems/pointers";
import { cwAngle, type Pose, poseOf, shake, turnAround } from "../systems/pose";
import { Progress } from "../systems/progress";
import type { ScreenSpec } from "../systems/screen";
import { type Tutor, tutorFor } from "../systems/tutor";
import { drawBoard, drawFloor } from "../view/BoardView";
import { roundButton } from "../view/Buttons";
import { CoachView } from "../view/CoachView";
import { DEPTH } from "../view/draw";
import { GhostView } from "../view/GhostView";
import { type ItemLook, ItemView, View } from "../view/ItemView";
import { closeLid } from "../view/LidView";
import { hideHtmlLoader } from "../view/loader";
import { showResult } from "../view/ResultView";
import { SCREEN_CHANGED, screenNow } from "../view/screen";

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
  private top = 0;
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
    this.hand = new Hand(this.session, this.bus, this.computeLayout(), now);
    this.pointers = new Pointers(this.hand);
    this.systems = new Systems();
    this.systems.add({ name: "hand-clock", phase: "input", update: () => this.hand.tick(now()) });
    this.systems.add({ name: "item-render", phase: "view", update: () => this.world.query(View).forEach((e) => this.renderEntity(e)) });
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
    this.world = new World();
    this.views = puzzle.items.map((it) => this.spawnItem(it.idx));
    this.top = DEPTH.items + this.views.length;
    this.coachView = this.tutor && this.coachViewFor(this.tutor.lesson.idx);
    this.built = [
      ...drawFloor(this, this.spec, this.layout, this.textureIfLoaded(FLOOR_ART.key)),
      ...drawBoard(this, this.layout, puzzle, (id) => this.textureOf(id), this.frameOf(puzzle)),
      roundButton(this, hud.undo, COLORS.buttonUndo, "undo", () => this.hand.undo()),
      roundButton(this, hud.reset, COLORS.buttonReset, "reset", () => this.hand.reset()),
    ];
  }

  private spawnItem(idx: number): ItemView {
    const view = new ItemView(this, idx, this.lookOf(idx), this.layout.board.cellPx, this.target(idx, 0), this.hand.restScale(idx));
    view.root.setDepth(DEPTH.items + idx);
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

  /** Resize: let every finger go, redraw for the new size, finish every animation the hand waits for. */
  private relayout(): void {
    this.pointers.cancel();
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
    bus.on("item:hover", (e) => this.ghost.show(ghostCells(this.session.puzzle, e.host ?? e.idx, e.x, e.y, e.rot), e.fate));
    bus.on("item:drop", (e) => this.onDrop(e.idx));
    bus.on("item:nest", (e) => this.onNest(e.idx));
    bus.on("bag:refuse", (e) => this.deny(this.viewOf(e.idx), () => undefined));
    bus.on("item:return", (e) => this.onReturn(e.idx, e.why));
    bus.on("item:rotate", (e) => this.onRotate(e.idx, e.ok));
    bus.on("history:undo", () => this.snapAll());
    bus.on("history:reset", () => this.snapAll());
    bus.on("level:complete", (e) => this.onWin(e));
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      this.tutor?.press();
      this.pointers.down(this.pointerDown(p));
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

  private onPick(idx: number): void {
    const v = this.viewOf(idx);
    this.stop(v);
    v.root.setDepth(++this.top);
    this.tweens.add({ targets: v.anim, scaleX: JUICE.pickScale, scaleY: JUICE.pickScale, lift: 1, duration: JUICE.pickMs, ease: "Quad.easeOut" });
    this.tweens.add({ targets: v.anim, size: 1, duration: JUICE.growMs, ease: "Quad.easeOut" });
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
    if (why === "miss" || why === "full") return this.shakeThen(v, () => this.flyHome(idx));
    this.flyHome(idx);
  }

  /** Into a closed bag: the item is only seen as its bag from now on (nest-ui.md U6; the gulp comes in S2.2i). */
  private onNest(idx: number): void {
    this.ghost.hide();
    const v = this.viewOf(idx);
    this.stop(v);
    v.root.setVisible(false);
  }

  private shakeThen(v: ItemView, then: () => void): void {
    const amp = JUICE.badShakeCells * this.layout.board.cellPx;
    this.tweens.add({
      targets: v.anim,
      shakeP: 1,
      duration: JUICE.badShakeMs,
      onUpdate: () => {
        v.anim.shakeX = shake(v.anim.shakeP, JUICE.badShakeSwings) * amp;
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
    Object.assign(v.anim, { scaleX: JUICE.pickScale, scaleY: JUICE.pickScale, lift: 1, wiggle: 0, turn: v.anim.turn - 1 });
    this.tweens.add({ targets: v.anim, turn: 1, duration: JUICE.rotateMs, ease: "Quad.easeOut" });
  }

  /** On the board or in the tray: glide to the new frame (kicks move it), with a small pop. */
  private turnLying(idx: number, ok: boolean): void {
    const v = this.viewOf(idx);
    if (!ok) return this.deny(v, () => this.hand.tweenEnd(idx));
    this.stop(v);
    Object.assign(v.anim, { scaleX: 1, scaleY: 1 });
    const t = this.target(idx, v.anim.angle);
    this.tweens.add({ targets: v.anim, x: t.x, y: t.y, angle: t.angle, duration: JUICE.rotateMs, ease: "Quad.easeOut", onComplete: () => this.hand.tweenEnd(idx) });
    this.tweens.add({ targets: v.anim, scaleX: JUICE.rotatePopScale, scaleY: JUICE.rotatePopScale, duration: JUICE.rotateMs / 2, yoyo: true });
  }

  /** "Cannot turn": a wiggle there and back. */
  private deny(v: ItemView, then: () => void): void {
    this.tweens.add({ targets: v.anim, wiggle: JUICE.rotateDenyDeg, duration: JUICE.rotateDenyMs / 2, yoyo: true, ease: "Sine.easeInOut", onComplete: then });
  }

  /** Undo and reset put everything where Session says, without animation (S7: smooth). Items in bags are not drawn. */
  private snapAll(): void {
    for (const v of this.views) {
      this.stop(v);
      this.showIfOut(v);
      Object.assign(v.anim, this.target(v.idx, 0), { scaleX: 1, scaleY: 1, size: this.hand.restScale(v.idx), lift: 0 });
    }
  }

  /** Items in bags are not drawn, only their bag's mini icons (nest-ui.md U6); also after a resize rebuilds the views. */
  private showIfOut(v: ItemView): void {
    v.root.setVisible(this.session.puzzle.get(v.idx).loc.where !== "inside");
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

  private renderEntity(e: Entity): void {
    const v = this.world.get(e, View);
    if (!v) return;
    v.render(this.poseNow(v));
    this.renderMinis(v);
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

  /** In hand: under the finger, mid-turn around it; the pose is kept so the drop glides from here. Else: the tweens. */
  private poseNow(v: ItemView): Pose {
    if (this.hand.state(v.idx).kind !== "dragging") return v.anim;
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

function levelAt(index: number): LevelData {
  const level = chapter.levels[index];
  if (!level) throw new Error(`no level ${index} in chapter ${chapter.id}`);
  return level;
}

function stubColor(id: string): number {
  return STUB_COLORS[catalog.ids().indexOf(id) % STUB_COLORS.length] ?? PALETTE.coral;
}
