# Bars Cadence

Intent-based music composition on the web. You arrange a song out of sections, chord progressions, instruments, and "intent blocks" (a melody here, a bass line there, a groove underneath), pick a technique and a few settings for each block, and the generation engine turns it into MIDI you can play in the browser or export to a DAW.

Every block carries a seed, and the engine is a pure function of the composition: the same song always renders to the same music, a block's reload glyph gives it a new take, and nothing else changes. The engine runs in the browser, so writing and playing a song asks nothing of a server.

The radio (`/app/portal/radio`) plays for as long as it is left on, in one of two ways. As songs, it plays one generated song after another: each is a template given a new take, a nearby key and a nudged tempo. As one endless song, it plays a template on without a break, a cycle of a few sections at a time: the chorus's hook comes back in every cycle, the verses are new each time, and the key and tempo wander. Either way, what is playing can be kept as a composition and opened in the editor.

There are no accounts and no server-side storage. Compositions live in the browser's localStorage and are dropped after 30 days without an edit; the song list warns a week ahead. A song can be saved to a `.bars.json` file or shared as a link that carries the song after the `#`, and either opens as a new copy. Songs stored or saved by an older version are upgraded as they open (`apps/web/src/app/storage/CompositionMigrations.ts`). The engine is reached through three stateless calls (synthesize a progression, render, export) that each take the composition they act on; the client makes them in the browser.

This is an npm-workspaces monorepo.

```
apps/
  web/              React client (Vite, MUI, Tone.js playback); runs the engine in the browser
packages/
  data-models/      @barscadence/barsdatamodels: shared types, the engine's request and response shapes, music utils
  music-framework/  @barscadence/barsmusicframework: the generation engine, composition model -> MIDI
```

`apps/web` and `packages/music-framework` depend on the local packages through the workspace, so the packages must be built before the apps.

## Getting started

Node 22 or newer; `.nvmrc` pins it for nvm.

```bash
npm install
npm run build:packages
npm test
```

Run the client locally. It needs no configuration and no AWS credentials:

```bash
npm run dev:web     # https://localhost:9000
```


The web dev server uses a self-signed certificate. For a browser that refuses it, `npm run dev:web -- --env SERVER=http` serves plain HTTP instead.

## Scripts

| Script | What it does |
|---|---|
| `npm run build` | Builds the packages, then the web client |
| `npm run build:packages` | Builds `data-models` then `music-framework` |
| `npm run typecheck` | Type-checks the client |
| `npm test` | Jest in both packages, the client's types and its own tests (the radio's render every station's songs through the engine) |
| `npm run build:web` | Builds the packages and the production client |
| `npm run templates -w apps/web` | Regenerates the portal's templates from `apps/web/tools/templates/` |
| `npm run clean` | Removes `node_modules` and all build output |

Any workspace script can be run directly with `-w`, for example `npm test -w packages/music-framework`.

## How it fits together

1. The client edits a `CompositionModel` (defined in `data-models`) and saves it to localStorage as it changes (`apps/web/src/app/storage/LocalCompositions.ts`).
2. On play, the client calls `renderComposition` from `music-framework` (`apps/web/src/app/clients/engine/BarsEngine.ts`), which runs each intent block's technique and returns a MIDI file plus a preview per block. The engine is its own chunk, loaded the first time it is asked for something. Rendering is deterministic: every intent carries a seed.
3. The client plays the MIDI through Tone.js with sampled instruments. On export the engine renders the requested part afresh, which is the piece that was heard. See `docs/engine.md`.

Hosted, the app lives at [graphtheorylabs.com/bars](https://graphtheorylabs.com/bars/). The client is all it needs: the static build `npm run build:web` makes. Hosting and deploys are not part of this repository.

## Intents and techniques

An intent block is a span of a section on an instrument track with a type (melody, rhythm, or drum kit), a technique, and an options bag that always holds a seed. The technique decides what the block plays:

| Type | Techniques |
|---|---|
| Melody | Melody, Counter Melody, Response, Riff, Arpeggio |
| Rhythm | Chords, Accompaniment (strummed, fingerpicked, jazz comping, montuno, skank, stride, Alberti), Voices (three or four in counterpoint), Bass Line, Arpeggio, Pedal Tone, Sequence, Stabs |
| Drum kit | Groove |

Each technique's controls (sliders and selects) are declared once in `data-models` (`TechniqueSchema.ts`); the editor renders them from that, and a test in `music-framework` fails if the engine and the schemas disagree about which techniques exist. How the engine works, from the sixteenth-note timeline to motifs, scoring, and the drum pattern library, is in [docs/engine.md](docs/engine.md).

The portal's templates (Latin, Rock, Pop, Metal, Rap, Classical, Jazz) are short songs generated from scripts under `apps/web/tools/templates/`, one per genre, by `npm run templates -w apps/web`. Sections carry a type (intro, verse, chorus, bridge, breakdown, outro) that reaches every technique.

The engine ran only in a server-side API until December 2026, to keep the generation logic off the client. It now ships to the browser as part of the client, which is what lets the radio write songs without a round trip each, and the API is gone. Its calls keep the request and response shapes the API had: render returns MIDI, a track map, a preview per block, and the engine version; export renders the model again and emits the part asked for.

Bars Cadence is a [Graph Theory Labs](https://graphtheorylabs.com) project. Write-ups on how it was built are at [graphtheorylabs.com/lab/bars](https://graphtheorylabs.com/lab/bars/).

## License

MIT. See [LICENSE](LICENSE).
