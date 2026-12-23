import type { Loc } from "../core/puzzle";
import type { Rot } from "../core/shape";

/**
 * What a drop here would do: fit = stands on these cells, miss = shakes "no" and flies home, tray = back to the tray,
 * nest = goes into the closed bag under it, full = that bag cannot take it (docs/features/nest-ui.md U3).
 */
export type Fate = "fit" | "miss" | "tray" | "nest" | "full";

/** Why an item flies home: a miss or a full bag shakes "no" first (docs/vfx/lift-drop, docs/vfx/gulp). */
export type ReturnWhy = Exclude<Fate, "fit" | "nest"> | "cancel";

/** Where a picked item came from. */
export type From = Loc["where"];

/**
 * Every game event and its data (GDD §7). `idx` is the item instance index (GLOSSARY), never the catalog id.
 * A name that is not here, or wrong data, does not compile.
 */
export interface GameEvents {
  "level:loaded": { readonly levelId: string };
  "item:pick": { readonly idx: number; readonly from: From };
  /**
   * The ghost: cells where a drop now would land (`fit`) or the nearest ones (`miss`); `tray` draws no ghost.
   * `nest`/`full`: `host` is the bag aimed at, x, y, rot its frame (Hand.home: on the board, in the tray, on an open
   * grid). `open`: a bag is open (nest-ui.md U8), x, y are cells of its open grid on screen (systems/open-grid).
   */
  "item:hover": {
    readonly idx: number;
    readonly x: number;
    readonly y: number;
    readonly rot: Rot;
    readonly fate: Fate;
    readonly host?: number;
    readonly open?: number;
  };
  "item:drop": { readonly idx: number; readonly x: number; readonly y: number; readonly rot: Rot };
  /** An item went into a bag: its place on the bag's inner grid (docs/vfx/gulp). */
  "item:nest": { readonly idx: number; readonly host: number; readonly x: number; readonly y: number; readonly rot: Rot };
  /** The bag `idx` would not take `item` (no room, or a rule says no): the bag wobbles (nest-ui.md U10). */
  "bag:refuse": { readonly idx: number; readonly item: number };
  /**
   * The player tapped the bag `idx`: it opens over the board (nest-ui.md U1, U7, U13; systems/opened). x, y: where the
   * finger let go, px: the tap's ring spreads there (docs/vfx/bag-open «Тап», systems/tap).
   */
  "bag:open": { readonly idx: number; readonly x: number; readonly y: number };
  /** `why`: miss = dropped where it does not fit (shake first), full = a bag refused it (shake first), tray = dropped
   * over the tray, cancel = interrupted. */
  "item:return": { readonly idx: number; readonly why: ReturnWhy };
  "item:rotate": { readonly idx: number; readonly rot: Rot; readonly ok: boolean };
  "history:undo": Record<string, never>;
  "history:reset": Record<string, never>;
  "level:complete": {
    readonly levelId: string;
    readonly stars: number;
    readonly hintsUsed: number;
    readonly gift: boolean;
    readonly ms: number;
    readonly moves: number;
  };
  "hint:request": { readonly idx?: number };
  "hint:shown": { readonly idx?: number };
  "platform:pause": { readonly reason: string };
  "platform:resume": { readonly reason: string };
}

export type EventName = keyof GameEvents;
export type Handler<K extends EventName> = (data: GameEvents[K]) => void;
export type OnError = (error: unknown, type: EventName) => void;

/** One subscription. Stored without its event type: TypeScript cannot correlate a generic key with a map value. */
interface Sub {
  readonly fn: (data: never) => void;
  live: boolean;
}

const logError: OnError = (error, type) => console.error(`[bus] ${type}`, error);

/**
 * Typed synchronous event bus: the only link between systems (PLAN §3.3).
 * A failing handler never stops the others (a broken sound must not lose the stars); its error goes to onError.
 */
export class EventBus {
  private readonly subs = new Map<EventName, Sub[]>();

  constructor(private readonly onError: OnError = logError) {}

  /** Subscribe; returns the unsubscribe function (calling it again does nothing). */
  on<K extends EventName>(type: K, fn: Handler<K>): () => void {
    const sub: Sub = { fn, live: true };
    this.subs.set(type, [...this.list(type), sub]);
    return () => {
      sub.live = false;
      this.subs.set(type, this.list(type).filter((s) => s !== sub));
    };
  }

  /** Call the handlers subscribed before this emit, in order. One removed meanwhile is skipped. */
  emit<K extends EventName>(type: K, data: GameEvents[K]): void {
    for (const sub of this.list(type)) {
      // Sound: a Sub is only ever stored under the key of the event its handler was typed for (see on()).
      if (sub.live) this.call(sub.fn as Handler<K>, data, type);
    }
  }

  /** Drop every subscription (scene shutdown). An emit already running still finishes: the save must not be lost. */
  clear(): void {
    this.subs.clear();
  }

  private list(type: EventName): Sub[] {
    return this.subs.get(type) ?? [];
  }

  private call<K extends EventName>(fn: Handler<K>, data: GameEvents[K], type: K): void {
    try {
      fn(data);
    } catch (error) {
      this.onError(error, type);
    }
  }
}
