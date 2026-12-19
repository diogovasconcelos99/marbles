# Architecture

Parc Fermé is split along the lines of the game itself, following the strategic side of
Domain-Driven Design: the engine into **contexts** (one area of the simulation each) and the UI
into **features** (one screen, or a few closely related ones, each). Every folder owns its
code, its tests and its part of the data model, and the rest of the code reaches it only through
its `index.ts`. ESLint enforces all of this (see the boundaries in `eslint.config.js`, guarded
by `tests/boundary.test.ts`).

The engine stays plain data and pure functions: Zod schemas define the model and its invariants,
and functions turn one state into the next. There are no entity classes or repositories, and
the tactical patterns of DDD map onto this as follows:

| DDD idea       | In Parc Fermé                                                             |
| -------------- | ------------------------------------------------------------------------- |
| Aggregate root | `World` (the static data a season is built from) and `Season`             |
| Entity         | A schema with an `id`: driver, team, circuit                              |
| Value object   | A schema without one: entry, seat, race result, each balance section      |
| Invariant      | A schema's `refine`/`superRefine`, checked on seed data and on every load |
| App service    | `engine/career/gameState.ts`: what the UI calls to play the game          |
| Read model     | `engine/stats`: derived on demand, never saved                            |

[GLOSSARY.md](GLOSSARY.md) defines the terms used across both. Use them in code, comments and
screens with the meanings given there.

## Engine contexts

Dependencies run one way only, down this table: a context may import only the contexts in its
"Depends on" column. Any context may also import the **types** of the two aggregate roots,
`World` and `Season`, because engine functions take them whole (a race needs its season, the
market needs the world). Their code stays off-limits to the contexts above them in the table.

| Context  | Owns                                                                       | Depends on                                   |
| -------- | -------------------------------------------------------------------------- | -------------------------------------------- |
| `shared` | Seeded RNG, portable math, schema building blocks (id, name, rating scale) | nothing                                      |
| `racing` | Circuits, entries, qualifying and race, results, points, standings         | shared                                       |
| `driver` | The driver, ageing, retirement, new prospects and their names              | shared                                       |
| `team`   | The team and its car, car development, regulation cycles                   | shared                                       |
| `market` | Seats and contracts, the winter driver market, the player's offers         | shared, driver                               |
| `season` | The season: calendar, entries, form, ratings, running it race by race      | shared, racing, driver                       |
| `world`  | The world aggregate, the composed balance, the seed data (`world/data/`)   | shared, racing, driver, team, market, season |
| `stats`  | Career stats, records, head-to-heads, expected positions                   | shared, racing, season, world                |
| `career` | A career's seasons, the game state, the off-season, free agents, saves     | everything above                             |

`engine/index.ts` is the engine's public API: the UI and the scripts use only that. It re-exports
from the contexts' indexes. `engine/testing/` holds helpers for tests only.

### Inside a context

- `schema.ts`: the context's part of the data model, as Zod schemas, with the types and small
  predicates derived from them (`isActive`, `isProspect`). In that order: schemas first, then their types, then the helpers.
- `balance.ts`: the schema of the context's tuning knobs. `world/balance.ts` composes them into
  the one `balance.json`, keeping its layout.
- One file per behaviour (`ageing.ts`, `retirement.ts`, `race.ts`), with its tests next to it.
- `index.ts`: what other contexts may use. Files inside the context import each other directly,
  never through their own index.

## UI layers

| Folder          | Holds                                                                | May import                |
| --------------- | -------------------------------------------------------------------- | ------------------------- |
| `ui/shared/`    | Components, formatting, names, sorting and caches every feature uses | the engine's public API   |
| `ui/features/*` | One screen each (or a few related ones), with its view and tests     | `ui/shared`, the engine   |
| `ui/save/`      | The save slot and the screens and warnings about it                  | `ui/shared`, the engine   |
| `ui/app/`       | The shell: `main.tsx`, `App.tsx`, the store, navigation              | everything, through index |
| `ui/testing/`   | Fakes and helpers for tests                                          | everything, through index |

Features never import each other, the app or the save layer: the app wires them together and
hands them what they need through props. When two features need the same thing, it moves to
`ui/shared`. Features and the save layer are imported through their `index.ts`. `ui/shared` has
no index: its files are small and independent, so they are imported directly.

A feature folder holds:

- the screen component (`Standings.tsx`) and its CSS module, if any;
- the view (`standingsView.ts`): a plain function that turns a career into what the screen
  shows. Logic lives here, not in the component;
- their tests;
- `index.ts`, exporting what the app uses.

## Where does new code go?

1. **Is it game logic?** It goes in the engine, in the context that owns the concept. If it
   needs a context that comes later in the table, it belongs in that later context, or in
   `career` if it ties several together.
2. **Is it a new concept?** Put its schema in the owning context's `schema.ts` and its tuning in
   that context's `balance.ts`. If no context owns it, that may be a new context: add it to the
   table above and to `ENGINE_CONTEXTS` in `eslint.config.js`, in dependency order.
3. **Is it a new screen?** Make a feature folder in `ui/features/`. The lint rules pick it up
   on their own.
4. **Does a second feature need it?** Move it to `ui/shared/`.
5. **Does the UI need something new from the engine?** Export it from the owning context's
   `index.ts`, then from `engine/index.ts`.

Upcoming milestones fit in as follows: race strategy (stints, tyres, a race state that stops at decision points) grows
inside `racing`; feeder series and rulesets fit in `racing` and `world`; team principal mode is
a second set of actions in `career`, sharing every other context.
