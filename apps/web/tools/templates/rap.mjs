import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/** A loop for the verse with the lead track left empty for a voice, and a hook with a short synth line. */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t } = createTemplate("rap", { drummer: "played" });

    const synth = instrument("Synth", "lead_2_sawtooth", "C4", "C6", 50);
    const keys = instrument("Keys", "electric_piano_2", "C3", "C6", 50);
    const pad = instrument("Pad", "pad_1_new_age", "C3", "C6", 35);
    const bass = instrument("Bass", "synth_bass_1", "E1", "G3", 70);
    const drums = drumKit();

    const loop = progression("Loop", "A", "minor", [chord("A", "m"), chord("F", "M"), chord("C", "M"), chord("G", "M")]);
    const hook = progression("Hook", "A", "minor", [chord("F", "M"), chord("G", "M"), chord("A", "m"), chord("A", "m")]);

    const groove = (key, duration, intensity, complexity, fills, pattern = "auto") =>
        t.groove(`${key}:drums`, 0, duration, { genre: "hip-hop", intensity, complexity, fills, pattern });
    const held = (key, duration) => t.chords(`${key}:pad`, 0, duration, { density: 1, syncopation: 1, legato: 10, dynamics: 2 });

    const intro = section("Intro", "intro", [loop], {
        [drums]: [groove("intro", FOUR_BARS, 4, 5, "none", "hip-hop rim")],
        [keys]: [t.chords("intro:keys", 0, FOUR_BARS, { density: 2, syncopation: 3, legato: 8, dynamics: 4 })],
        [pad]: [held("intro", FOUR_BARS)],
    });

    const verse = section("Verse", "verse", [loop, loop], {
        [drums]: [groove("verse", EIGHT_BARS, 5, 6, "phrase", "hip-hop boom bap")],
        [bass]: [t.bass("verse:bass", 0, EIGHT_BARS, { style: "roots", legato: 5, dynamics: 6 })],
        [keys]: [t.chords("verse:keys", 0, EIGHT_BARS, { density: 2, syncopation: 3, legato: 9, dynamics: 4 })],
        [pad]: [held("verse", EIGHT_BARS)],
    });

    const hookSection = section("Hook", "chorus", [hook, hook], {
        [drums]: [groove("hook", EIGHT_BARS, 7, 6, "phrase", "hip-hop bounce")],
        [bass]: [t.bass("hook:bass", 0, EIGHT_BARS, { style: "root-fifth", legato: 5, dynamics: 6 })],
        [keys]: [t.chordArpeggio("hook:keys", 0, EIGHT_BARS, { pulse: "eighths", direction: "down", legato: 6 })],
        [pad]: [held("hook", EIGHT_BARS)],
        [synth]: [t.melody("hook:synth", 0, EIGHT_BARS, { idiom: "pentatonic", speed: 3, syncopation: 4, complexity: 3, repeatability: 9, range: 4, legato: 8, dynamics: 7 })],
    });

    return song({ expression: 3, name: "Rap", bpm: 88, tonic: "A", scale: "minor", order: [intro, verse, hookSection, verse, hookSection] });
}
