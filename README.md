# Pokémon GO PvP Evaluator

Shows which Pokémon evolution lines are worth investing in for Great, Ultra, and Master League.

Status: Phase 2. The table shows real PvPoke rankings for each Pokémon. Grouping by evolution line comes next. See [spec.md.txt](spec.md.txt) for the plan.

## Commands

Requires Node.js LTS.

```
npm install      # install dependencies
npm run dev      # run locally at http://localhost:5173
npm test         # run tests
npm run build    # type-check and build into dist/
npm run update-data   # import the latest PvPoke rankings
```

Rankings and Pokémon data come from [PvPoke](https://github.com/pvpoke/pvpoke) (MIT). See [licenses.txt](public/licenses.txt).

Unofficial fan project. Not affiliated with Niantic, Nintendo, or The Pokémon Company.
