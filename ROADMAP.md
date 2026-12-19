# Roadmap

Development plan for **Parc Fermé**, a browser-based motorsport career simulator.

Each milestone ends with something playable or testable, and each one adds a layer without forcing a rewrite of the previous one. Tick items off as they are completed.

## Guiding principles

- **Simulation first, UI second.** The engine is a pure TypeScript library with no DOM or framework dependencies: `state + action -> new state`.
- **Determinism.** All randomness goes through a seeded PRNG. The same seed must always produce the same season.
- **Data over code.** Rulesets, calendars, teams and ratings live in JSON, validated by a schema (e.g. Zod). Adding a series or an era should be a data change, not a code change.
- **Serializable state.** `GameState` is a plain object. Saving is JSON in IndexedDB, with no backend.
- **Versioned saves.** Every breaking change to the state shape ships with a migration function.
- **Real names, no logos.** The default data is based on the 2026 season and stays isolated in `engine/world/data/`, so it can be swapped without code changes. Ratings are our own estimates.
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
- [x] Unit tests and snapshot tests for seasons

**Done when:** a script simulates 100 seasons, the champion distribution looks plausible (no dominant outliers), and the same seed gives identical results.

---

## Milestone 2: Playable single season

**Goal:** the first UI, and a full season you can play in the browser.

- [x] Screens: main menu, choose driver, calendar, race result, standings
- [x] "Next race" loop, with the UI as a pure view of a single state store
- [x] Save/load via IndexedDB, with a `schemaVersion` field
- [x] Basic error handling for corrupted or outdated saves

**Done when:** you can play a full season, close the tab, and resume exactly where you left off.

---

## Milestone 3: Career loop

**Goal:** seasons chain together into a coherent multi-year world.

- [x] End-of-season rollover
- [x] Driver ageing, progression and retirement
- [x] New rookies entering the world each year (prospects join a free-agent pool; teams sign the ones they want)
- [x] Contract system for AI drivers: contracts and their lengths, being dropped or signed
- [x] Contract system for the player: offers when the contract runs out (own team included), being dropped or signed. The player follows the same market rules as AI drivers: with no seat they sit out a year as a free agent and try again
- [x] Simple driver market (AI teams)
- [x] Transfers screen: every driver who moved to a new team during the career
- [x] Team strength changing year to year (development, regulation shake-ups every 5 years; budgets later)
- [x] Player retirement: the player follows the same retirement rules as AI drivers (age, too many winters without a seat), and can also choose to retire at the end of a season
- [x] After the player retires, the career keeps simulating season after season until the player starts a new career from the main menu

**Done when:** you can play 10+ consecutive seasons and the world still feels coherent.

> **Boundary:** career code depends only on `RaceResult`, never on how a race is simulated, so Milestone 4 can replace the race model without touching it.

---

## Milestone 4: Race strategy

**Goal:** the player makes decisions during the race, not just between races.

Built in two phases. Phase A makes strategy playable with a plan chosen before the race; phase B
adds decisions while the race runs. A pre-race plan is already a list of race actions
(`chooseStartingTyre`, then `pit(compound)` on a given lap), so phase B only adds places where the
race stops and lets the plan change; it does not rewrite the race model.

**Design decisions**

- The race model runs lap by lap (lap times, gaps, tyre age), while the player decides only at
  stint level.
- Each race gets its own seed, drawn from the career RNG at the start of the race. The career RNG
  moves forward by exactly one draw per race, whatever strategy is chosen, so strategy choices never
  change the randomness of later races or seasons.
- Replacing the old race model is one planned snapshot break: seeded careers change once, in that
  PR, and the balance targets are checked again there. Afterwards seeded careers must again play
  out exactly as before.
- A dry race must use at least two different tyre compounds, so every car makes at least one stop.
  The rule is data in the ruleset, so wet races (later) can lift it.
- `RaceResult` keeps its shape. At most it gains an optional summary of stints and stops; laps are
  never stored, to keep saves small.
- Left for later: safety car, weather, fuel load, qualifying tyre rules, thermal degradation,
  per-circuit lap times, and slower in- and out-laps (for now a stop's whole pit loss goes on the
  in-lap).

### Phase A: strategy planned before the race

- [x] Glossary terms: stint, compound, pit window, lap time, tyre age, undercut
- [x] Race data per circuit: laps, pit-stop time loss, tyre stress
- [x] Tyre compounds and pit rules defined as data in the ruleset (pace, wear rate, drop-off, the two-compound rule), and a lap time from pace, compound and tyre age
- [x] Stint-based race model: a race is a sequence of stints, each with a tyre compound and a length in laps
- [x] Race as a `RaceState`: `state + action -> new state`, seeded and deterministic, with a pre-race plan applied as actions
- [x] AI strategies (e.g. one-stop vs. two-stop, matched to the circuit), within the pit rules
- [x] Quick-sim path that runs a race to the flag, producing the same `RaceResult` shape
- [x] Per-race seed and the switch to the new race model in seasons (the snapshot break)
- [x] Pre-race strategy screen: starting tyre and planned stops, with the AI's suggestion filled in
- [x] Stints and stops shown on the race result, with each finisher's gap to the winner
- [ ] Strategy metrics: how much finishing positions change between strategies, the one-stop/two-stop mix per circuit

### Phase B: decisions during the race

- [ ] Decision points: pit windows where the race stops (box now, or stay out), and room for events (safety car, weather) later
- [ ] Changing the plan mid-race: a decision replaces the stops still planned
- [ ] Saving and resuming in the middle of a race: the save stores the race seed plus the decisions made so far, and loading replays them to return to the same decision point (no restarting a race to try another strategy)
- [ ] Race UI for the decision points: positions, gaps, compound and tyre age for each car
- [ ] Strategy metrics again: planned-only against in-race calls, e.g. how often the undercut works

**Done when:** the player's strategy calls visibly change race outcomes, the same seed and strategy give identical results, and a race can be skipped with a quick sim.

> **Go/no-go checkpoint.** If the career loop with race strategy is not fun, nothing after it will save the project. Evaluate before investing in eras and real data.

---

## Milestone 5: Depth in decisions

**Goal:** turn the simulation into a game with real trade-offs.

- [ ] Qualifying, with a simple strategy choice (e.g. aggressive vs. conservative)
- [ ] Driver traits and driving style affecting different circuit types
- [ ] Contract negotiation: the player negotiates the terms of the offers they get, starting with contract length
- [ ] Crashes and injuries, with a realism toggle
- [ ] Reputation and press (optional)

**Done when:** the player faces meaningful choices rather than just clicking "next".

---

## Milestone 6: Feeder categories and multiple series

**Goal:** prove the architecture generalizes.

- [ ] Generalize `Ruleset` and series definitions as data (points, grid size, calendar)
- [ ] Add 2 to 3 lower categories
- [ ] Promotion and relegation between categories

**Done when:** adding a new category is a data change, not a code change.

---

## Milestone 7: Real data and eras

**Goal:** historical depth.

- [ ] Import and normalize historical results (check the licence of each source)
- [ ] Derive driver and car ratings (e.g. an Elo-style model)
- [ ] Era selector, with rules, points systems and safety levels varying by decade
- [ ] Optional fictional-names data layer
- [ ] Revisit the disclaimer and legal positioning

**Done when:** you can start in a chosen year and the grid and rules feel right for that era.

---

## Milestone 8: Team principal mode

**Goal:** a second way to play, reusing the same engine.

- [ ] New action layer: hiring, engine supplier, development budget
- [ ] Owner expectations and end-of-year accountability
- [ ] Shared simulation with driver mode

**Done when:** both modes share the engine and differ only in the actions available to the player.

---

## Milestone 9: Polish and release

- [ ] Internationalization (i18n)
- [ ] UI/UX polish: the screens are plain tables so far (e.g. compound colours in stint lines, clearer layouts)
- [ ] Audio and animations
- [ ] Onboarding and tutorial
- [ ] PWA support and offline play
- [ ] Performance pass
- [ ] Lighter autosaves: every race rewrites the whole career, about 65 KB per season (6.5 MB after 100 seasons). Store completed seasons apart from the current one so a race only rewrites the current season, keep less per race result, and consider compressing saves
- [ ] Optional: scenario mode, achievements, shareable career summaries
- [ ] Final public name, domain and trademark check
- [ ] Choose and add a licence

---

## Milestone 10: Multiplayer

**Goal:** several players share one career, each racing as their own driver on the same grid.

- [ ] Decide the model: same-device turns first, then online (turn by turn, or everyone live at once)
- [ ] Several player drivers in one career, each with their own offers, decisions and stats
- [ ] Turn flow: a race or a winter only runs once every player has made their decisions
- [ ] One shared career: since the engine is deterministic, a career can be rebuilt from its seed plus every player's decisions, which is all that needs syncing
- [ ] Online play needs a backend (accounts, hosting a career, syncing turns), which changes the "local saves, no backend" principle; keep the engine unaware of it

**Done when:** two players can race a full season against each other on the same grid, and the same seed and decisions give identical results on every player's screen.

---

## Cross-cutting checklist

- [x] Snapshot-test seasons so balance changes show up as diffs
- [ ] Validate all JSON data against a schema
- [ ] Write a save migration for every breaking state change
- [ ] Keep the engine free of DOM and framework imports
- [ ] Keep the README and this roadmap up to date
