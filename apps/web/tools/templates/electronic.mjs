import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/**
 * A club track. A pad and a downtempo beat open, the build brings the bass
 * and a plucked arpeggio in on four to the floor, the drop puts a gliding
 * lead over busy hats, and a breakbeat section clears the floor before the
 * last drop.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t } = createTemplate("electronic");

    const lead = instrument("Lead", "lead_2_sawtooth", "C3", "C6", 60);
    const pluck = instrument("Pluck", "lead_4_chiff", "C3", "C6", 45);
    const pad = instrument("Pad", "pad_2_warm", "C2", "C6", 45);
    const bass = instrument("Bass", "synth_bass_1", "C1", "C3", 70);
    const drums = drumKit("Drums", 70);

    const loop = progression("Loop", "A", "minor", [chord("A", "m"), chord("F", "M"), chord("C", "M"), chord("G", "M")]);
    const drop = progression("Drop", "A", "minor", [chord("F", "M"), chord("G", "M"), chord("A", "m"), chord("A", "m")]);

    const groove = (key, duration, intensity, complexity, fills, pattern) =>
        t.groove(`${key}:drums`, 0, duration, { genre: "electronic", intensity, complexity, fills, pattern });
    const sub = (key, duration, dynamics = 6) =>
        t.bass(`${key}:bass`, 0, duration, { style: "driving", lockToKick: "on", complexity: 3, legato: 5, dynamics });
    const wash = (key, duration, dynamics = 4) =>
        t.chords(`${key}:pad`, 0, duration, { density: 1, syncopation: 1, legato: 10, dynamics });
    const arp = (key, duration, pulse, octaves) =>
        t.arpeggio(`${key}:pluck`, 0, duration, { pulse, direction: "up", octaves, legato: 3, dynamics: 5 });
    // Long, connected notes so the lead glides between them.
    const hook = (key, options) =>
        t.melody(`${key}:lead`, 0, EIGHT_BARS, { speed: 5, syncopation: 5, complexity: 4, repeatability: 9, range: 5, legato: 9, dynamics: 7, ...options });

    const intro = section("Intro", "intro", [loop], {
        [drums]: [groove("intro", FOUR_BARS, 3, 3, "none", "downtempo")],
        [pad]: [wash("intro", FOUR_BARS)],
        [pluck]: [arp("intro", FOUR_BARS, "eighths", "1")],
    });

    const build_ = section("Build", "verse", [loop, loop], {
        [drums]: [groove("build", EIGHT_BARS, 5, 4, "phrase", "four on the floor")],
        [bass]: [sub("build", EIGHT_BARS)],
        [pad]: [wash("build", EIGHT_BARS)],
        [pluck]: [arp("build", EIGHT_BARS, "sixteenths", "2")],
    });

    const dropSection = section("Drop", "chorus", [drop, drop], {
        [drums]: [groove("drop", EIGHT_BARS, 8, 6, "phrase", "four on the floor busy")],
        [bass]: [sub("drop", EIGHT_BARS, 7)],
        [pad]: [wash("drop", EIGHT_BARS, 5)],
        [pluck]: [arp("drop", EIGHT_BARS, "sixteenths", "2")],
        [lead]: [hook("drop", {})],
    });

    const breakSection = section("Break", "bridge", [loop], {
        [drums]: [groove("break", FOUR_BARS, 6, 6, "section", "breakbeat")],
        [pad]: [wash("break", FOUR_BARS, 5)],
        [lead]: [t.melody("break:lead", 0, FOUR_BARS, { speed: 3, syncopation: 3, complexity: 3, repeatability: 8, range: 4, legato: 10, dynamics: 5 })],
    });

    return song({ themes: "shared", expression: 3, name: "Electronic", bpm: 124, tonic: "A", scale: "minor",
        order: [intro, build_, dropSection, build_, dropSection, breakSection, dropSection] });
}
