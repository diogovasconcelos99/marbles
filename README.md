# Marbles

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

A free, open-source, browser-based motorsport career simulator. Start at the bottom of the grid, negotiate contracts, survive the driver market, and build a legacy one season at a time.

> **Status:** early development. The simulation engine is the current focus; the UI is minimal.

## Features (planned)

- Driver career from feeder series to the top category
- Contract market, driver progression and team development
- Deterministic, seeded simulation (same seed, same season)
- Data-driven rulesets, so new series and eras are config, not code
- Local-only saves: everything runs in your browser, no account or backend

## Tech

TypeScript, Vite and Vitest. The simulation engine is a pure library with no DOM dependencies, and the UI is a thin layer on top of it.

## Getting started

```bash
npm install
npm run dev
npm test
```

## Roadmap

See [ROADMAP.md](./ROADMAP.md).

## Disclaimer

Marbles is an independent project. It is not affiliated with or endorsed by any racing series, governing body or team. All default data is fictional.

## License

Released under the [MIT License](./LICENSE). You're free to use, modify and distribute this software, provided the copyright notice and license text are included.
