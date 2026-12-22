# Всё влезет! (working title)

Cozy packing puzzle for [Yandex Games](https://yandex.ru/games/): fit every item into the suitcase,
use bags and boxes as containers inside containers, deliver the parcel to a client with a story.

Stack: **Phaser 4.2.1 + TypeScript + Bun**. Top-down grid, polyomino items, no gravity.

**Play in the browser:** https://katabasis1.github.io/vse_vlezet/ (updated on every push to `main`).
Address parameters: `?level=3` opens level 3 (1–5, web build only, the save is not touched), `?dpr=1` without
dense pixels, `?ad=start` imitates the Yandex start-up ad. Releases, Pages and the browser checklist: `docs/RELEASE.md`.

## Quick start

```bash
bun install
bun run dev          # http://localhost:8080, rebuilds on change
bun run check        # typecheck + tests + build + size report
bun run build        # dist/web (GitHub Pages) and dist/yandex (with /sdk.js)
bun run zip          # dist/vse-vlezet-yandex-<version>.zip for the Yandex console
```

## Layout

| Path | What |
|---|---|
| `src/core/` | Pure game logic, no Phaser (grid, shapes, rules, solver). Tested with `bun test`. |
| `src/ecs/`, `src/systems/` | Composition: entities = components, behaviour in systems, EventBus between them |
| `src/scenes/` | Phaser scenes (thin) |
| `src/config/tuning.ts` | Every tunable number, each with a source or a test plan |
| `levels/` | Level JSON |
| `art/` | Art bible prompts (`art/prompts/`), sources; `public/assets/` holds runtime files |
| `tools/` | Build, dev server, size report, zip. `tools/sandbox-*` are for the AI agent sandbox only |
| `docs/` | Plan, progress log, decisions, feature specs, skills used by agents |

AI agents: read `AGENTS.md` first.

## License

Not chosen yet: all rights reserved by the author until a `LICENSE` file is added.
