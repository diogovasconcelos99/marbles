# Parc Fermé

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

A free, open-source, browser-based motorsport career simulator. Start at the bottom of the grid, negotiate contracts, survive the driver market, and build a legacy one season at a time.

> **Status:** early development. You can play a full season in the browser, as any driver on the 2026 grid. The career loop comes next.

## Features (planned)

- Driver career from feeder series to the top category
- Contract market and negotiation, driver progression and team development
- Deterministic, seeded simulation (same seed, same season)
- Data-driven rulesets, so new series and eras are config, not code
- Local-only saves: everything runs in your browser, no account or backend

## Tech

TypeScript, React, Vite and Vitest. The simulation engine is a pure library with no DOM dependencies, and the UI is a thin layer on top of it.

## Getting started

Requires Node 22.13+ or 24+ (CI uses the version in `.nvmrc`).

```bash
npm install
npm run dev
npm test
npm run simulate
```

`npm run simulate -- --seasons 2000 --seed 1` simulates many seasons and prints the title spread and
driver statistics, with each driver's race and qualifying pace. Each season is an independent run of 2026. Add `--career` to play one career for
that many seasons in a row instead and see how the world changes year by year: every driver's
race pace and qualifying pace with their age, every car's rating, the grid's average paces and
champions, the driver market of every winter (rookies, moves, returns, renewals and lost seats, with
contract lengths), then every retirement and rookie. Add `--runs 20` as well to play that many
careers from consecutive seeds and see only retirements by age (by choice or for lack of a seat),
rookies by age, contract lengths, moves by how much better the new car is, how many rookies per decade reach 90 race pace, and the grid
over time: average pace and age, retirements, rookies, team changes, drivers dropped and free
agents. Every season gets a
column, and seasons under new regulations are marked ★ and shown in yellow on a terminal.

Season snapshots fail when ratings, tuning or race logic change the results. If that is intended,
run `npx vitest run -u` and commit the updated snapshots.

`npm run check` runs formatting, lint, type checks and tests. `npm run format` fixes formatting.

## Project layout

| Path       | Contents                                                                 |
| ---------- | ------------------------------------------------------------------------ |
| `engine/`  | Pure TypeScript simulation, split into contexts. Public API: `index.ts`  |
| `scripts/` | Command-line tools that run the engine in Node                           |
| `ui/`      | Browser layer, split into features. Depends on the engine, never reverse |
| `tests/`   | Repo-level tests, such as the boundary checks                            |

[ARCHITECTURE.md](ARCHITECTURE.md) maps the engine's contexts and the UI's features, which
direction their dependencies run in and where new code goes. [GLOSSARY.md](GLOSSARY.md) defines
the game's terms, such as seat, entry, prospect and free agent.

The engine may import only its own modules and `zod`, has no DOM types, and cannot use
`Math.random` or the current time. ESLint and the TypeScript config enforce this, and ESLint
enforces the boundaries between contexts and features too.

### How the UI works

Data flows one way:

1. **Engine** (`engine/`): pure functions that take a `GameState` and return the next one.
2. **Store** (`ui/app/gameStore.ts`): holds the current state, runs player actions through the engine
   and saves after each change through a `SaveSlot` (IndexedDB in the browser, in memory in tests).
   It is plain TypeScript, so it is tested without React.
3. **Views** (`ui/features/*/*View.ts`): plain functions that turn a career into what a screen shows, such as
   `standingsView`. Logic lives here, not in components.
4. **Screens** (in each `ui/features/*/`, next to their view): React components that render the
   data they are given and report clicks through callbacks. `ui/app/App.tsx` connects them to the
   store and decides which screen is open.

Component tests check this contract (what is shown, which callback fires), not looks.

Each race weekend has a qualifying session (`engine/racing/qualifying.ts`) and a race
(`engine/racing/race.ts`), both run on the weekend's race seed: one draw from the career's random
numbers. Qualifying ranks the cars by their car rating and the drivers' qualifying pace, plus a
little noise, to set the grid; a car can fail to set a time and start at the back. The race then
runs lap by lap (`engine/racing/raceState.ts`): every car on a tyre strategy, its lap times from
its pace and its tyres (`engine/racing/tyres.ts`), pit stops and mechanical failures. A car only
gets past the one ahead when it starts the lap close behind and is quicker on pace and tyres by
more than the pace delta, so qualifying matters: pole wins a little over half of the races. Tuning
lives in `engine/world/data/balance.json` (`qualifyingNoise`, `raceNoise`, `overtaking`, `tyres`),
and `npm run simulate -- --race-outcomes` counts the races' outcomes: wins from pole and the front
row, places moved, cars not classified and overtakes.

Every AI car races a strategy picked around the circuit's fastest plans
(`engine/racing/strategyOptions.ts`). The player plans their own after qualifying: Next race opens
the strategy screen on the grid, with the team plan (the player's car's own AI strategy) filled in,
every plan with its time behind the fastest, and the starting compound and up to three stops to
edit. The weekend is worked out ahead from the career's state without saving anything
(`upcomingRaceWeekend`), so the race then runs on the same grid, and the player's plan changes no
other car's strategy or luck. Next race is offered only while the player has a seat. Sim race runs
the next race at once, and Sim to season end every race left; both, and every race the player is
not in, keep the player's car on its AI strategy.

`npm run simulate -- --strategy-metrics` measures how much those plans matter
(`scripts/strategyMetrics.ts`). Every race of 20 independent seasons (or `--seasons`) is raced
again once for each classified car and each strategy option, with that car on the option as a
player's plan would put it and every other car on its AI strategy. The report gives, by grid band,
the places each car could gain or lose against its team plan: the best and worst option in
hindsight, the fastest option, and the informed pick (the option that did best at that circuit
from that grid band in the even seasons, scored in the odd ones). It then counts the stops the AI
raced at each circuit.

The race result shows each car's stints (compound and laps completed, such as "S 26 · M 32") and
each finisher's gap to the winner, or the lap a retired car broke down on. Results keep them in
their `details`, written short to keep saves small: each car's strategy as raced as a strategy
code (`engine/racing/strategyCode.ts`, "M27H" for medium, then hard from lap 28), each retired
car's lap of retirement and each finisher's gap, to the thousandth. Laps are never stored, and
results saved before the details were kept show "-" in their place.

Between seasons every car develops (`engine/team/development.ts`). Under one set of regulations, every
car closes part of its gap to the top rating (99) each winter, plus a small seeded change: worse
cars have more to gain, so the field tightens year after year, as it did from 2022 to 2025. New
regulations (every 5 years from 2031) shuffle the order, put the field's average back where it
started and spread it out wider than the 2026 grid, with no car above 95 so even the best one has
room to develop. Car ratings keep their decimals, like driver paces, and screens show one decimal.
Tuning lives under `development` in `engine/world/data/balance.json`.
Each season records the ratings it was raced with.

Drivers age too (`engine/driver/ageing.ts`). A driver's age in a season is its year minus their birth
year. Each winter their skill moves by an amount that depends only on that age: young drivers
improve less every year until 27, skill holds until 33, then the decline starts slowly and speeds
up. Both sides of the curve are parabolas. Gains also scale with how far a driver is from the top
rating (99), so weaker young drivers improve more and the young field tightens without changing
order; declines are the same for everyone. There is no randomness in ageing, since season form
already varies how a driver performs from year to year.
Drivers have two skills: race pace and qualifying pace, their one-lap speed, which ages by the same
rule separately. Skills keep their decimals so small changes add up;
screens show one decimal. Tuning lives under
`ageing` in `engine/world/data/balance.json`.

After each season AI drivers may retire (`engine/driver/retirement.ts`), on the grid or off it. The chance
follows a parabola of their age that season, from nothing at 33 to 80% at 49, and every 2 points of
overall pace (race and qualifying pace averaged) above that season's grid average halve it, every 2
below double it, so good drivers race on for longer. An AI driver always retires after a season
raced at 50, and the player's driver never retires at random. Retired drivers stay in the world,
marked with the last season they raced, so history keeps their names. Tuning lives under
`retirement` in `engine/world/data/balance.json`.

Every seat has a contract (`contractUntil`, its last season). The 2026 grid starts with the
contracts known at the end of 2026, such as Ocon to 2026, most drivers to 2027 and Norris to 2030.
Each winter the driver market (`engine/market/market.ts`) fills the grid:

1. Seats of retired drivers and of contracts that ended open up, and their drivers join the
   free-agent pool, along with drivers who sat the last season out.
2. Four new prospects join the pool (`engine/driver/rookie.ts`): aged 18 to 21, more often older, with a
   fictional name from one of ten nationalities weighted by how many Formula 1 drivers each has
   had (`engine/world/data/names.json`), and a race pace drawn on arrival.
3. Teams pick in order of car rating, best first. Each takes the candidate with the best overall
   pace projected three seasons ahead along the ageing curve while they are still improving (their
   pace now once they are not, so veterans are not marked down for the decline ahead), plus a
   small random offset per candidate each winter, and a loyalty bonus for the driver whose
   contract with that team just ended. A team keeps a driver whose contract just ended if he
   ranks among its best candidates; he then only leaves for a car more than 2 points better. Prospects debut when signed, so the number of rookies varies from year to year.
4. The contract length depends on skill and age: one season by default, longer the closer the
   driver is to the best on the market and the nearer to 30, up to five.
5. A driver without a seat in a third winter in a row retires; a prospect who never raced is
   removed.

Until the player gets offers, the player's contract is renewed at the same team. A driver is a
rookie in their debut season. Tuning lives under `market`, `contracts` and `rookies` in
`engine/world/data/balance.json`.

Career stats (wins, podiums, titles, head-to-heads, records) are derived from the stored seasons by
`engine/stats/stats.ts` whenever a screen needs them, and are never saved. While the game is being
balanced, the standings and driver profiles also show debug values from the world: ratings,
season form and the position pace alone would give. The calendar has a **Sim 10 seasons (debug)**
button to build up history quickly.

A save is the serialized `GameState`, including a copy of the world it started with. During early
development `schemaVersion` stays at 1 and saves are not migrated: after a change to the shape of
`GameState` or of the world data, an older save shows the "Saved game unavailable" screen.

## Releasing

The game is hosted on Cloudflare Pages, and only releases deploy it. To release, run the
**Release** workflow (`.github/workflows/release.yml`) from the Actions tab on `main`, with a
version such as `v0.1.0`. Its `build` job runs `npm run check` and `npm run build`, then creates
the GitHub Release and its tag, with the build attached as a zip. Its `deploy` job then uploads
that same build to the `parc-ferme` Pages project's production branch. If only the deploy fails,
re-run that job. Pushes to `main` and pull requests only run CI.

The workflow needs a repository secret, `CLOUDFLARE_API_TOKEN` (a Cloudflare API token with the
**Account › Cloudflare Pages › Edit** permission), and a repository variable,
`CLOUDFLARE_ACCOUNT_ID`. The first release creates the Pages project. `public/_headers` sets the site's security headers, including its
Content-Security-Policy.

## Roadmap

See [ROADMAP.md](./ROADMAP.md).

## Disclaimer

Parc Fermé is an independent project. It is not affiliated with or endorsed by any racing series, governing body or team. The default data uses real names from the 2026 season; names and trademarks belong to their owners. Ratings are subjective estimates, not official data.

## License

Released under the [MIT License](./LICENSE). You're free to use, modify and distribute this software, provided the copyright notice and license text are included.
