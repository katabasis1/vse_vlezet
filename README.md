# Всё влезет! (working title)

Cozy packing puzzle for [Yandex Games](https://yandex.ru/games/): fit every item into the suitcase,
use bags and boxes as containers inside containers, deliver the parcel to a client with a story.

Stack: **Phaser 4.2.1 + TypeScript + Bun**. Top-down grid, polyomino items, no gravity.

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
