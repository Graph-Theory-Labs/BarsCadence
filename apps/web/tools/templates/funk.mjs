import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/**
 * A funk band on a one-chord vamp: drums and slap bass lock in first, the
 * clav and a clean guitar chop on top, the horns stab the chorus, and a sax
 * carries the tune. Sixteenth hats throughout; the bridge breaks the beat up.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t } = createTemplate("funk", { drummer: "played", fillsFrom: "built" });

    const sax = instrument("Sax", "alto_sax", "D3", "A5", 60);
    const horns = instrument("Horns", "brass_section", "G3", "C6", 55);
    const clav = instrument("Clav", "clavinet", "C3", "C6", 55);
    const guitar = instrument("Guitar", "electric_guitar_clean", "E2", "E5", 50);
    const bass = instrument("Bass", "slap_bass_1", "E1", "G3", 70);
    const drums = drumKit("Drums", 65);

    const vamp = progression("Vamp", "E", "minor", [chord("E", "m7"), chord("E", "m7"), chord("A", "7"), chord("E", "m7")]);
    const lift = progression("Lift", "E", "minor", [chord("C", "M7"), chord("D", "7"), chord("E", "m7"), chord("E", "m7")]);
    const turn = progression("Turn", "E", "minor", [chord("G", "M7"), chord("A", "7"), chord("C", "M7"), chord("B", "7")]);

    const groove = (key, duration, intensity, complexity, fills, pattern) =>
        t.groove(`${key}:drums`, 0, duration, { genre: "funk", intensity, complexity, fills, pattern });
    const slap = (key, duration, complexity, dynamics = 6) =>
        t.bass(`${key}:bass`, 0, duration, { style: "driving", lockToKick: "on", complexity, legato: 3, dynamics });
    const chop = (key, name, duration, density, register = "mid") =>
        t.chords(`${key}:${name}`, 0, duration, { density, syncopation: 8, legato: 2, dynamics: 6, register });
    const stabs = (key, duration) =>
        t.chords(`${key}:horns`, 0, duration, { density: 3, syncopation: 7, legato: 2, dynamics: 8, register: "high" });
    const tune = (key, options) =>
        t.melody(`${key}:sax`, 0, EIGHT_BARS, { bends: "bends", idiom: "blues", speed: 6, syncopation: 8, complexity: 6, repeatability: 7, range: 6, legato: 4, dynamics: 7, ...options });

    const intro = section("Intro", "intro", [vamp], {
        [drums]: [groove("intro", FOUR_BARS, 5, 5, "none", "funk one")],
        [bass]: [slap("intro", FOUR_BARS, 6)],
        [clav]: [chop("intro", "clav", FOUR_BARS, 6)],
    });

    const verse = section("Verse", "verse", [vamp, vamp], {
        [drums]: [groove("verse", EIGHT_BARS, 6, 7, "phrase", "funk sixteenths")],
        [bass]: [slap("verse", EIGHT_BARS, 7)],
        [clav]: [chop("verse", "clav", EIGHT_BARS, 7)],
        [guitar]: [chop("verse", "guitar", EIGHT_BARS, 8, "high")],
        [sax]: [tune("verse", {})],
        // The horns punch into the sax's phrase ends and leave its lines whole.
        [horns]: [t.response("verse:horns", 0, EIGHT_BARS, { style: "riff", answers: "phrases", legato: 3, dynamics: 7 })],
    });

    const chorus = section("Chorus", "chorus", [lift, lift], {
        [drums]: [groove("chorus", EIGHT_BARS, 8, 7, "phrase", "funk tight")],
        [bass]: [slap("chorus", EIGHT_BARS, 8, 7)],
        [clav]: [chop("chorus", "clav", EIGHT_BARS, 8)],
        [guitar]: [chop("chorus", "guitar", EIGHT_BARS, 8, "high")],
        [horns]: [stabs("chorus", EIGHT_BARS)],
        [sax]: [tune("chorus", { repeatability: 9, range: 7, dynamics: 8 })],
    });

    const bridge = section("Bridge", "bridge", [turn], {
        [drums]: [groove("bridge", FOUR_BARS, 6, 8, "section", "funk broken")],
        [bass]: [slap("bridge", FOUR_BARS, 5, 5)],
        [clav]: [t.chordArpeggio("bridge:clav", 0, FOUR_BARS, { pulse: "sixteenths", direction: "up-down", octaves: "1", legato: 3, dynamics: 6 })],
        [horns]: [stabs("bridge", FOUR_BARS)],
    });

    return song({ arrangement: "energy", harmony: "color", themes: "developed", expression: 5, name: "Funk", bpm: 104, tonic: "E", scale: "minor", order: [intro, verse, chorus, verse, chorus, bridge, chorus] });
}
