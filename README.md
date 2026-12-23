# Pokémon GO PvP Evaluator

Quick Pokémon PvP analysis: https://kallisx.github.io/pok/

Shows which Pokémon evolution lines are worth investing in for Great, Ultra, and Master League.

Search for a Pokémon to see what to evolve it into, or filter and sort all evolution lines by league and tier. See [spec.md.txt](spec.md.txt) for the plan.

## Commands

Requires Node.js LTS.

```
npm install      # install dependencies
npm run dev      # run locally at http://localhost:5173
npm test         # run tests
npm run build    # type-check and build into dist/
npm run update-data   # import the latest PvPoke rankings
```

PvPoke's evolution links contain some errors. Corrections, with reasons, are in [evolution-overrides.json](scripts/evolution-overrides.json).

IV ranks and fast move damage are calculated in the browser, in [iv.ts](src/logic/iv.ts) and [matchups.ts](src/logic/matchups.ts), with formulas and constants from PvPoke.

Raid ratings are calculated from raw game data in [build-raids.ts](scripts/build-raids.ts). Pokémon that rankings undervalue, such as gym defenders, are protected from the junk list in [keep-overrides.json](scripts/keep-overrides.json).

Rankings and Pokémon data come from [PvPoke](https://github.com/pvpoke/pvpoke) (MIT). Raid move data comes from the [game file archive by alexelgt](https://github.com/alexelgt/game_masters). See [licenses.txt](public/licenses.txt).

## Publishing

Every push to `main` is tested, built, and published to GitHub Pages. A daily run imports new PvPoke rankings and publishes them if the data checks and tests pass. Both are in [publish.yml](.github/workflows/publish.yml).

Unofficial fan project. Not affiliated with Niantic, Nintendo, or The Pokémon Company.
