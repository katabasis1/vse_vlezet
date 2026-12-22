declare const entityBrand: unique symbol;

/** An entity is only an id; what it is comes from its components (D-006). Not a plain number: idx cannot pass for it. */
export type Entity = number & { readonly [entityBrand]: true };

/**
 * A component type: the key under which entities keep one kind of data. Each type keeps its own store per world,
 * so reading it back is typed without casts.
 */
export class ComponentType<T> {
  private readonly stores = new WeakMap<World, Map<Entity, T>>();

  constructor(readonly name: string) {}

  /** This type's data in `world`, created empty on first use. */
  storeIn(world: World): Map<Entity, T> {
    const found = this.stores.get(world);
    if (found) return found;
    const fresh = new Map<Entity, T>();
    this.stores.set(world, fresh);
    return fresh;
  }
}

export function defineComponent<T>(name: string): ComponentType<T> {
  return new ComponentType<T>(name);
}

/** Entities and their components. No Phaser here: the Phaser root of an entity is data of the View component. */
export class World {
  /** Starts at 1: an entity is never falsy, so a stray `if (entity)` cannot skip the first one. */
  private nextId = 1;
  private readonly living = new Set<Entity>();
  private readonly used = new Set<ComponentType<unknown>>();

  /** A new entity. Ids are never reused, so a stale id cannot reach a newer entity. */
  spawn(): Entity {
    const e = this.nextId as Entity;
    this.nextId += 1;
    this.living.add(e);
    return e;
  }

  alive(e: Entity): boolean {
    return this.living.has(e);
  }

  /** Remove the entity with all its components. Again: nothing happens. */
  despawn(e: Entity): void {
    for (const type of this.used) type.storeIn(this).delete(e);
    this.living.delete(e);
  }

  /** Attach or replace a component. Throws for a dead entity: that is a bug, not a game state. */
  add<T>(e: Entity, type: ComponentType<T>, data: T): void {
    if (!this.alive(e)) throw new Error(`add ${type.name} to dead entity ${e}`);
    this.used.add(type);
    type.storeIn(this).set(e, data);
  }

  get<T>(e: Entity, type: ComponentType<T>): T | undefined {
    return type.storeIn(this).get(e);
  }

  has(e: Entity, type: ComponentType<unknown>): boolean {
    return type.storeIn(this).has(e);
  }

  /** Detach a component. Missing: nothing happens. */
  remove(e: Entity, type: ComponentType<unknown>): void {
    type.storeIn(this).delete(e);
  }

  /** Entities that have every listed component, in spawn order. */
  query(...types: ComponentType<unknown>[]): Entity[] {
    return [...this.living].filter((e) => types.every((t) => this.has(e, t)));
  }
}
