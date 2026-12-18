# @barscadence/barsmusicframework

The generation engine. `renderComposition` turns a composition model into one MIDI file plus a preview per intent, and `exportMidi` emits the whole piece, some sections, or one intent as a file for a DAW. Both are pure functions of the model: every intent carries a seed, and the same model always gives the same music, so nothing has to be kept between the two calls.

Also exports the chord progression generator (a Markov chain over scale degrees).

The engine runs in the web client, which loads this package in the browser. See `docs/engine.md` at the repo root for the design.

```bash
npm run build -w packages/music-framework
npm test -w packages/music-framework
```

## Layout

```
src/engine/
  Engine.ts       renderComposition, exportMidi, validation, and the section pipeline
  random/         the seeded generator every technique draws from
  time/           ticks: 480 per quarter, so triplets and sixteenths are integers
  timeline/       the section on a sixteenth grid: meter, chords and their function, metric weight,
                  and occupancy (what earlier intents are already playing)
  rhythm/         the onset picker, articulation and feel, and the per-genre drum pattern library
  pitch/          gamut, register planning, close voicings, and the pitch space a line moves through
  melody/         motif planning, pitch realization (structural tones, arc, fills), and the shared
                  line builder that scores candidates
  score/          the engine's output types and the line scorer
  techniques/     one module per technique, registered in index.ts
  render/         score -> MIDI (@tonejs/midi) and score -> SVG preview
  testing/        the fixture composition the tests build on
src/framework/progressions/   chord progression generation
```

Techniques: `melody`, `counter-melody`, `riff` and `arpeggio` for melody intents; `chords`, `bass-line`, `chord-arpeggio` and `pedal-tone` for rhythm intents; `groove` for drum kits. Intents are built drums first, then rhythm, then melody, so each technique can hear the foundation under it; a counter melody is built after the melody it answers.

A technique's controls (name, blurb, sliders, selects) are declared in `@barscadence/barsdatamodels` so the client can render them; a test here checks that the two lists agree.
