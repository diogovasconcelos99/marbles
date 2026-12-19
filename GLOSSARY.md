# Glossary

The game's vocabulary. Code, comments and screens use these words with these meanings, and the
folder in brackets is the engine context that owns the term (see [ARCHITECTURE.md](ARCHITECTURE.md)).

## The game

- **Career**: one playthrough. The world it started from, the season being played and the
  completed seasons before it. `[career]`
- **Game state**: the career (none until the player picks a driver) plus the seed and state of
  its random numbers: what is saved and what the UI drives. `[career]`
- **Player**: the driver the person plays as, picked from the grid at the start. They follow the
  same market and retirement rules as every other driver. `[career]`
- **World**: the static data a season is built from: teams, drivers, circuits, seats, balance,
  points and names. It changes only between seasons. `[world]`
- **Seed data**: the world a new career starts from, in `engine/world/data/`, based on the 2026
  season. `[world]`
- **Balance**: every tuning knob of the game, in `balance.json`. Each context owns its section.
  `[world]`

## Racing

- **Circuit**: a track a race is held at. A calendar may visit one more than once. `[racing]`
- **Entry**: one car on the grid: a driver and their team. `[racing]`
- **Grid**: every entry in starting order, set by qualifying. Index 0 is pole. `[racing]`
- **Qualifying**: the one-lap session that sets the grid, decided by qualifying pace. `[racing]`
- **Qualifying failure** (**NT**, no time): a car whose qualifying ended in a mechanical
  failure. It starts from the back and does not count in the teammate qualifying head-to-head.
  `[racing]`
- **Classified**: the cars that finished a race, in finishing order. `[racing]`
- **Retired from a race**: a car that did not finish (a DNF) and gets no position. Not to be
  confused with a driver retiring from the sport. `[racing]`
- **Overtaking margin**: how much faster a car must be than the one ahead to pass it. Closer
  cars keep their grid order. `[racing]`
- **Points system**: the points each finishing position scores. `[racing]`
- **Standings**: drivers' and constructors' tables, by points. `[racing]`

## Race strategy

Terms for the race model of Milestone 4. The code takes them up as that milestone lands.

- **Lap**: one time round the circuit. A race is a fixed number of laps, set per circuit.
  `[racing]`
- **Lap time**: how long a car takes for one lap, in seconds: its pace, its tyres and noise.
  Gaps between cars are the sums of their lap times. `[racing]`
- **Tyre compound**: a kind of dry tyre, such as soft, medium or hard. Softer compounds are
  faster but wear sooner. Each one's pace, wear and drop-off is data in the ruleset. `[racing]`
- **Tyre age**: how many laps a set of tyres has done. `[racing]`
- **Tyre wear**: the lap time a set loses as it ages. Past its **cliff** it loses far more each
  lap (**drop-off**). How hard a circuit is on tyres is its **tyre stress**. `[racing]`
- **Stint**: the laps a car runs on one set of tyres, from the start or a pit stop to the next
  stop or the flag. A race is a sequence of stints. `[racing]`
- **Pit stop**: a car leaving the track to change tyres, which starts a new stint. It costs the
  circuit's **pit loss**, the time lost against staying out. `[racing]`
- **Two-compound rule**: in a dry race every car must use at least two different compounds, so
  each makes at least one stop. Part of the ruleset. `[racing]`
- **Strategy**: a car's plan for a race: its starting compound and its planned stops, each with
  a lap and a compound. A **one-stop** or **two-stop** strategy by its number of stops.
  `[racing]`
- **Team plan**: the strategy the player's car races when the player plans none: its own AI
  strategy, the plan the strategy screen offers first. `[racing]`
- **Pit window**: the laps in which a planned stop makes sense, before the tyres fall off their
  cliff. `[racing]`
- **Undercut**: stopping before the car ahead to gain time on fresh tyres and come out ahead of
  it once it stops. **Overcut**: staying out longer to the same end. `[racing]`
- **Held up**: a car close behind the car ahead but not quick enough to pass it, so it ends the
  lap the **following gap** behind. To pass, a car must start the lap within the **gap
  threshold** of the car ahead and be more than the **pace delta** quicker on the lap, judged on
  both cars' pace and tyres in clean air, without the lap's noise. `[racing]`
- **Race state**: a race in progress: lap, gaps, each car's tyres and its strategy. It moves on
  only through race actions, so the same seed and actions always give the same race. `[racing]`
- **Race action**: a choice that changes a race state, such as choosing the starting compound or
  making a stop. A strategy is applied as race actions. `[racing]`
- **Race seed**: the seed a race weekend is run with, drawn from the career's random numbers
  (one draw a race) when the weekend starts. Qualifying, the AI strategies and the race take
  their randomness from it, in that order, so strategy choices never change later races.
  `[racing]`
- **Decision point**: a moment in a race when it stops for the player to choose, such as a pit
  window (box now, or stay out). `[racing]`
- **Quick sim**: running a race to the flag with no decision points, every car on its strategy.
  `[racing]`

## Seasons

- **Season**: one year of racing: its calendar, entries, form, ratings and results so far.
  History is kept season by season. `[season]`
- **Calendar**: the circuits of a season, in race order. `[season]`
- **Round**: one race of the calendar, by its position in it. `[season]`
- **Form**: a seeded offset, in rating points, that each driver on the grid carries for a whole
  season. Cars have none. `[season]`
- **Season ratings**: the car ratings and paces a season is raced with, recorded when it starts,
  so past seasons keep their own. `[season]`

## Drivers

- **Race pace**: what a driver brings over a race distance. `[driver]`
- **Qualifying pace**: what a driver brings over one lap, on the same scale. `[driver]`
- **Overall pace**: the average of race and qualifying pace, where one number has to stand for
  the driver, as in retirement and the market. `[driver]`
- **Rating scale**: 0 to 99, decimals included, for paces and car ratings alike. `[shared]`
- **Ageing**: the change in a driver's paces each winter, by their age: growth while young, a
  plateau at their peak, then decline. `[driver]`
- **Prospect**: a driver who has never raced. Generated ones join the free-agent pool each
  winter. `[driver]`
- **Debut**: a driver's first season in the category. **Rookie**: a driver in their debut season.
  `[driver]`
- **Retirement**: a driver leaving the sport for good, after a season, for a reason: **age** (the
  roll after each season), **seatless** (too many winters in a row without a seat) or
  **voluntary** (the player choosing to). Retired drivers stay in the world for history.
  `[driver]`
- **Active driver**: a driver who has not retired, with a seat or without one. `[driver]`

## Teams

- **Car rating**: how fast a team's car is, on the rating scale. `[team]`
- **Reliability**: the chance that one of a team's cars finishes a race. Mechanical failures
  only. `[team]`
- **Development**: the change in car ratings each winter. Within a regulation set every car closes
  part of its gap to the top (**catch-up**), so the field tightens. `[team]`
- **Regulation set**: the years between two regulation changes. **Regulation year**: the first
  season of a new set, when the order shuffles and the field spreads out again. `[team]`

## The market

- **Winter** (**off-season**): the break between two seasons, when cars develop, drivers age or
  retire, and the market fills the grid. `[career]`
- **Market**: how teams fill their open seats each winter, best car first, from the free-agent
  pool. `[market]`
- **Seat**: a driver's place at a team for the next season, with the contract behind it. Seasons
  record only the entry. `[market]`
- **Contract**: how long a seat is a driver's, up to and including the season `contractUntil`.
  `[market]`
- **Free agent**: an active driver without a seat. The **free-agent pool** holds them, the
  prospects included. `[market]`
- **Rated pace**: the overall pace teams judge a candidate by, projected ahead along the ageing
  curve while the driver is still improving. `[market]`
- **Offer**: a team's proposal of a seat to the player, with its contract length. The player
  receives offers only when their contract ends or they have no seat. `[market]`
- **Sit out**: declining every offer, or getting none, and spending the season as a free agent.
  `[market]`
- **Transfer**: a driver moving to another team in a winter. `[market]`

## Stats

- **Head-to-head**: how two teammates compare: in races both finished, in qualifying sessions
  both set a time in, and in the standings of completed seasons. `[stats]`
- **Expected position**: where a driver or team would rank on pace alone, before noise and
  reliability. `[stats]`
- **Records**: the career's all-time leaders, counted over the simulated seasons only. `[stats]`
