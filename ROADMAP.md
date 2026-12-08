# Roadmap

Development plan for **Marbles**, a browser-based motorsport career simulator.

Each milestone ends with something playable or testable, and each one adds a layer without forcing a rewrite of the previous one. Tick items off as they are completed.

## Guiding principles

- **Simulation first, UI second.** The engine is a pure TypeScript library with no DOM or framework dependencies: `state + action -> new state`.
- **Determinism.** All randomness goes through a seeded PRNG. The same seed must always produce the same season.
- **Data over code.** Rulesets, calendars, teams and ratings live in JSON, validated by a schema (e.g. Zod). Adding a series or an era should be a data change, not a code change.
- **Serializable state.** `GameState` is a plain object. Saving is JSON in IndexedDB, with no backend.
- **Versioned saves.** Every breaking change to the state shape ships with a migration function.
- **Real names, no logos.** The default data is based on the 2026 season and stays isolated in `engine/data/`, so it can be swapped without code changes. Ratings are our own estimates.
- **Time-boxed balancing.** Balance work never finishes. Set a "good enough" bar per milestone and move on.

---

## Milestone 0: Foundations

**Goal:** a repo where tests run and the architecture boundary is enforced.

- [x] Vite + TypeScript + Vitest project
- [x] Linting, formatting and CI running tests on every push
- [x] Folder structure with a hard boundary: `/engine` (pure TS) and `/ui`
- [x] Seeded PRNG utility
- [x] Versioned, serializable `GameState` type

**Done when:** `npm test` runs in CI and a trivial deterministic test passes.

---

## Milestone 1: Headless season simulator

**Goal:** simulate full seasons with no UI.

- [x] Domain types: `Driver`, `Team`, `Circuit`, `Season`, `RaceResult`
- [x] 2026 seed data in JSON (11 teams, 22 drivers, 23 circuits)
- [x] Race simulator: `driver skill + car rating + noise`, plus a reliability roll
- [x] Points system and standings calculator
- [x] Season loop: calendar, results, final standings
- [ ] Unit tests and snapshot tests for seasons

**Done when:** a script simulates 100 seasons, the champion distribution looks plausible (no dominant outliers), and the same seed gives identical results.

---

## Milestone 2: Playable single season

**Goal:** the first UI, and a full season you can play in the browser.

- [ ] Screens: main menu, create driver, calendar, race result, standings
- [ ] "Next race" loop, with the UI as a pure view of a single state store
- [ ] Save/load via IndexedDB, with a `schemaVersion` field
- [ ] Basic error handling for corrupted or outdated saves

**Done when:** you can play a full season, close the tab, and resume exactly where you left off.

---

## Milestone 3: Career loop

**Goal:** seasons chain together into a coherent multi-year world.

- [ ] End-of-season rollover
- [ ] Driver ageing, progression and retirement
- [ ] New rookies entering the world each year
- [ ] Contract system: offers, negotiation, being dropped or signed
- [ ] Simple driver market
- [ ] Team strength changing year to year (development, budget swings)

**Done when:** you can play 10+ consecutive seasons and the world still feels coherent.

> **Go/no-go checkpoint.** If this milestone is not fun, nothing after it will save the project. Evaluate before investing in eras and real data.

---

## Milestone 4: Depth in decisions

**Goal:** turn the simulation into a game with real trade-offs.

- [ ] Qualifying, with a simple strategy choice (e.g. aggressive vs. conservative)
- [ ] Driver traits and driving style affecting different circuit types
- [ ] Crashes and injuries, with a realism toggle
- [ ] Reputation and press (optional)

**Done when:** the player faces meaningful choices rather than just clicking "next".

---

## Milestone 5: Feeder categories and multiple series

**Goal:** prove the architecture generalizes.

- [ ] Generalize `Ruleset` and series definitions as data (points, grid size, calendar)
- [ ] Add 2 to 3 lower categories
- [ ] Promotion and relegation between categories

**Done when:** adding a new category is a data change, not a code change.

---

## Milestone 6: Real data and eras

**Goal:** historical depth.

- [ ] Import and normalize historical results (check the licence of each source)
- [ ] Derive driver and car ratings (e.g. an Elo-style model)
- [ ] Era selector, with rules, points systems and safety levels varying by decade
- [ ] Optional fictional-names data layer
- [ ] Revisit the disclaimer and legal positioning

**Done when:** you can start in a chosen year and the grid and rules feel right for that era.

---

## Milestone 7: Team principal mode

**Goal:** a second way to play, reusing the same engine.

- [ ] New action layer: hiring, engine supplier, development budget
- [ ] Owner expectations and end-of-year accountability
- [ ] Shared simulation with driver mode

**Done when:** both modes share the engine and differ only in the actions available to the player.

---

## Milestone 8: Polish and release

- [ ] Internationalization (i18n)
- [ ] Audio and animations
- [ ] Onboarding and tutorial
- [ ] PWA support and offline play
- [ ] Performance pass
- [ ] Optional: scenario mode, achievements, shareable career summaries
- [ ] Final public name, domain and trademark check
- [ ] Choose and add a licence

---

## Cross-cutting checklist

- [ ] Snapshot-test seasons so balance changes show up as diffs
- [ ] Validate all JSON data against a schema
- [ ] Write a save migration for every breaking state change
- [ ] Keep the engine free of DOM and framework imports
- [ ] Keep the README and this roadmap up to date
