# @barscadence/web

React single-page client for Bars Cadence. Sign-in through Cognito, a portal listing the user's compositions, and the editor where sections, chord progressions, instruments, and intent blocks are arranged. The generation engine (`@barscadence/barsmusicframework`) runs in the browser, loaded when a song is first rendered. Playback runs in the browser through Tone.js with sampled instruments; compositions export as MIDI files. The radio (`src/app/routes/radio`) plays generated songs one after another.

```bash
npm run build:packages          # once, from the repo root
npm start -w apps/web           # https://localhost:9000
npm run typecheck -w apps/web
```

The production build is served at `https://graphtheorylabs.com/bars/`, so its asset paths and the router's basename are `/bars`; the dev server serves it at `/`.
