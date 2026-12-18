import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/**
 * A light-cycle chase. One minor ostinato that barely moves, four-bar
 * phrases throughout, and every section bigger than the last by what is
 * playing rather than by anyone leaning in: a pulse and a pad open, the
 * bass and drums bring the ride, brass and low brass hit one figure
 * together over the theme, and a breakdown clears the floor before the
 * last chorus.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t } = createTemplate("thegrid");

    const pad = instrument("Pad", "pad_2_warm", "C2", "C6", 42);
    const pulse = instrument("Pulse", "lead_2_sawtooth", "C3", "C6", 45);
    const strings = instrument("Strings", "synth_strings_1", "G2", "C6", 55);
    const brass = instrument("Brass", "brass_section", "C2", "C5", 52);
    const low = instrument("Low Brass", "trombone", "E1", "C4", 58);
    const bass = instrument("Bass", "synth_bass_1", "E1", "E3", 68);
    const drums = drumKit("Drums", 66);

    // The ostinato: two bars of the tonic, then a lift that falls back to it.
    const loop = progression("Loop", "E", "minor", [chord("E", "m"), chord("E", "m"), chord("C", "M"), chord("D", "M")]);
    // The breakdown turns the same chords around, so the harmony is familiar but off balance.
    const turn = progression("Turn", "E", "minor", [chord("C", "M"), chord("D", "M"), chord("E", "m"), chord("E", "m")]);

    /** The sequencer cell every section runs on: one shape, kept through every chord change, with a gap in it. */
    const cell = (name, duration, options = {}) => t.sequence(name, 0, duration,
        { pulse: "sixteenths", shape: "octaves", octaves: "2", rests: 3, legato: 3, dynamics: 4, register: "mid", ...options });
    const wash = (name, duration, options = {}) => t.chords(name, 0, duration,
        { density: 1, syncopation: 1, legato: 10, dynamics: 3, register: "high", ...options });

    const intro = section("Intro", "intro", [loop, loop], {
        [pad]: [wash("intro:pad", EIGHT_BARS)],
        [pulse]: [cell("intro:pulse", EIGHT_BARS, { octaves: "1", dynamics: 3, rests: 4 })],
    });

    const ride = section("Ride", "verse", [loop, loop], {
        [drums]: [t.groove("ride:drums", 0, EIGHT_BARS, { genre: "electronic", intensity: 5, complexity: 4, fills: "phrase" })],
        [bass]: [t.bass("ride:bass", 0, EIGHT_BARS, { style: "driving", complexity: 4, legato: 4 })],
        [pulse]: [cell("ride:pulse", EIGHT_BARS)],
        [pad]: [wash("ride:pad", EIGHT_BARS)],
    });

    const grid = section("The Grid", "chorus", [loop, loop], {
        [drums]: [t.groove("grid:drums", 0, EIGHT_BARS, { genre: "electronic", intensity: 8, complexity: 6, fills: "phrase" })],
        [bass]: [t.bass("grid:bass", 0, EIGHT_BARS, { style: "driving", complexity: 5, legato: 4, dynamics: 6 })],
        [pulse]: [cell("grid:pulse", EIGHT_BARS, { double: "up", dynamics: 5 })],
        [brass]: [t.stabs("grid:brass", 0, EIGHT_BARS, { density: 4, syncopation: 8, voicing: "chord", dynamics: 8 })],
        [low]: [t.stabs("grid:low", 0, EIGHT_BARS, { voicing: "octaves", dynamics: 8, register: "low" })],
        [strings]: [t.melody("grid:strings", 0, EIGHT_BARS,
            { speed: 3, syncopation: 2, complexity: 3, repeatability: 8, range: 6, legato: 9, dynamics: 7, double: "up" })],
    });

    const derez = section("Derez", "breakdown", [turn], {
        [pad]: [wash("derez:pad", FOUR_BARS, { dynamics: 4 })],
        [pulse]: [cell("derez:pulse", FOUR_BARS, { octaves: "1", dynamics: 3, rests: 5, shape: "zigzag" })],
        [strings]: [t.counter("derez:strings", 0, FOUR_BARS, { speed: 3, independence: 4, complexity: 3, range: 5, legato: 10 })],
    });

    const end = section("End of Line", "outro", [loop], {
        [pad]: [wash("end:pad", FOUR_BARS)],
        [strings]: [t.melody("end:strings", 0, FOUR_BARS,
            { speed: 2, complexity: 2, repeatability: 8, range: 5, legato: 10, dynamics: 6, double: "both" })],
        [bass]: [t.bass("end:bass", 0, FOUR_BARS, { style: "roots", complexity: 2, legato: 8 })],
        [drums]: [t.groove("end:drums", 0, FOUR_BARS, { genre: "electronic", intensity: 6, complexity: 4 })],
    });

    const model = song({ arrangement: "energy", themes: "shared",
        expression: 7, name: "TheGrid", bpm: 120, tonic: "E", scale: "minor",
        description: "A light-cycle chase: one ostinato, four-bar phrases, each section bigger than the last.",
        order: [intro, ride, grid, ride, grid, derez, grid, end],
    });

    // The driving sections hold one material throughout; four bars is one phrase, so Derez needs no form.
    const forms = { Intro: "AAAA", Ride: "AAAA", "The Grid": "AAAA", "End of Line": "AAAA" };
    for (const block of model.songBlocks) {
        block.form = forms[block.songBlockShortName];
    }
    return model;
}
