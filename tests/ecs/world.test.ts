import { describe, expect, test } from "bun:test";
import { defineComponent, World } from "../../src/ecs/world";

const Footprint = defineComponent<{ idx: number }>("Footprint");
const Draggable = defineComponent<{ lift: number }>("Draggable");
const Rotatable = defineComponent<true>("Rotatable");

describe("World", () => {
  test("a component added to an entity is read back with its data", () => {
    const w = new World();
    const e = w.spawn();
    w.add(e, Footprint, { idx: 3 });
    expect(w.get(e, Footprint)).toEqual({ idx: 3 });
    expect(w.has(e, Footprint)).toBe(true);
    expect(w.has(e, Draggable)).toBe(false);
    expect(w.get(e, Draggable)).toBeUndefined();
  });

  test("add replaces the previous data of the same component", () => {
    const w = new World();
    const e = w.spawn();
    w.add(e, Draggable, { lift: 1.2 });
    w.add(e, Draggable, { lift: 0 });
    expect(w.get(e, Draggable)).toEqual({ lift: 0 });
  });

  test("entities do not share components", () => {
    const w = new World();
    const a = w.spawn();
    const b = w.spawn();
    w.add(a, Footprint, { idx: 0 });
    expect(a).not.toBe(b);
    expect(w.has(b, Footprint)).toBe(false);
  });

  test("query returns the entities that have every listed component, in spawn order", () => {
    const w = new World();
    const tray = w.spawn();
    const cat = w.spawn();
    const scarf = w.spawn();
    for (const [e, idx] of [[scarf, 1], [tray, 0], [cat, 2]] as const) w.add(e, Footprint, { idx });
    w.add(scarf, Draggable, { lift: 1.2 });
    w.add(tray, Draggable, { lift: 1.2 });
    w.add(scarf, Rotatable, true);
    expect(w.query(Footprint)).toEqual([tray, cat, scarf]);
    expect(w.query(Footprint, Draggable)).toEqual([tray, scarf]);
    expect(w.query(Footprint, Draggable, Rotatable)).toEqual([scarf]);
    expect(w.query()).toEqual([tray, cat, scarf]);
  });

  test("remove drops one component; removing a missing one is harmless", () => {
    const w = new World();
    const e = w.spawn();
    w.add(e, Footprint, { idx: 0 });
    w.add(e, Rotatable, true);
    w.remove(e, Rotatable);
    w.remove(e, Rotatable);
    expect(w.has(e, Rotatable)).toBe(false);
    expect(w.query(Rotatable)).toEqual([]);
    expect(w.query(Footprint)).toEqual([e]);
  });

  test("despawn removes the entity and all its components; twice is harmless", () => {
    const w = new World();
    const a = w.spawn();
    const b = w.spawn();
    w.add(a, Footprint, { idx: 0 });
    w.add(b, Footprint, { idx: 1 });
    w.despawn(a);
    w.despawn(a);
    expect(w.alive(a)).toBe(false);
    expect(w.alive(b)).toBe(true);
    expect(w.get(a, Footprint)).toBeUndefined();
    expect(w.query(Footprint)).toEqual([b]);
    expect(w.query()).toEqual([b]);
  });

  test("ids are never reused, so a stale id cannot reach a new entity", () => {
    const w = new World();
    const old = w.spawn();
    w.despawn(old);
    const fresh = w.spawn();
    expect(fresh).not.toBe(old);
    expect(w.alive(old)).toBe(false);
  });

  test("no entity is falsy, so `if (entity)` never skips the first one", () => {
    const w = new World();
    expect(Boolean(w.spawn())).toBe(true);
  });

  test("adding a component to a dead entity is a programmer error", () => {
    const w = new World();
    const e = w.spawn();
    w.despawn(e);
    expect(() => w.add(e, Rotatable, true)).toThrow(/dead entity/);
    expect(w.query(Rotatable)).toEqual([]);
  });

  test("component names show up in errors and debugging", () => {
    expect(Footprint.name).toBe("Footprint");
  });
});
