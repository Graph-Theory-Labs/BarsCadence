# @barscadence/barsdatamodels

Shared TypeScript types for Bars Cadence: the composition model (song framework, song blocks, intent blocks, chord progressions, instruments), the request and response shapes of the engine's calls, and small music utilities (chord, duration, hashing helpers).

Consumed by `apps/web` and `packages/music-framework` through the npm workspace. Build output goes to `dist/`.

```bash
npm run build -w packages/data-models
npm test -w packages/data-models
```
