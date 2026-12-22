# Pokémon GO PvP Evaluator

Quick Pokémon PvP analysis.

Shows which Pokémon evolution lines are worth investing in for Great, Ultra, and Master League.

Status: Phase 4, the complete MVP. Search for a Pokémon to see what to evolve it into, or filter and sort all evolution lines by league and tier. See [spec.md.txt](spec.md.txt) for the plan.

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

Rankings and Pokémon data come from [PvPoke](https://github.com/pvpoke/pvpoke) (MIT). See [licenses.txt](public/licenses.txt).

Unofficial fan project. Not affiliated with Niantic, Nintendo, or The Pokémon Company.
