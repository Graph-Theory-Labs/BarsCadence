import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/**
 * A swung quintet. Brushes and a walking bass open, the sax states the head,
 * the bridge drops into a straight bossa with the trumpet on the tune, the
 * head returns, each horn takes a solo chorus, and the head goes out.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t } = createTemplate("jazz", { drummer: "played" });

    const sax = instrument("Sax", "alto_sax", "D3", "A5", 60);
    const trumpet = instrument("Trumpet", "trumpet", "E3", "C6", 50);
    const piano = instrument("Piano", "acoustic_grand_piano", "C2", "C7", 50);
    const bass = instrument("Bass", "acoustic_bass", "E1", "G3", 65);
    const drums = drumKit("Drums", 55);

    const head = progression("Head", "F", "major", [chord("D", "m7"), chord("G", "m7"), chord("C", "7"), chord("F", "M7")]);
    const bridge = progression("Bridge", "F", "major", [chord("A", "m7"), chord("D", "7"), chord("G", "m7"), chord("C", "7")]);

    const groove = (key, duration, intensity, complexity, fills, pattern = "auto") =>
        t.groove(`${key}:drums`, 0, duration, { genre: "jazz", intensity, complexity, fills, pattern });
    const walking = (key, duration, dynamics = 5) =>
        t.bass(`${key}:bass`, 0, duration, { style: "walking", lockToKick: "off", complexity: 5, legato: 8, dynamics });
    // Rootless voicings on the offbeats, pushing into the changes; the bass has the roots.
    const comping = (key, duration, density) =>
        t.accompaniment(`${key}:piano`, 0, duration, { style: "jazz", activity: density + 2, legato: 4, dynamics: 5 });
    const tune = (key, name, options) =>
        t.melody(`${key}:${name}`, 0, EIGHT_BARS, { bends: "bends", ornaments: "slides", idiom: "bebop", speed: 5, syncopation: 6, complexity: 6, repeatability: 7, range: 6, legato: 7, dynamics: 6, ...options });
    const solo = (key, name, options) =>
        t.melody(`${key}:${name}`, 0, EIGHT_BARS, { bends: "bends", ornaments: "slides", idiom: "bebop", speed: 7, syncopation: 7, complexity: 8, repeatability: 3, range: 8, legato: 6, dynamics: 7, ...options });

    const intro = section("Intro", "intro", [head], {
        [drums]: [groove("intro", FOUR_BARS, 2, 3, "none", "jazz brushes")],
        [bass]: [walking("intro", FOUR_BARS, 4)],
        [piano]: [comping("intro", FOUR_BARS, 3)],
    });

    const headA = section("Head", "verse", [head, head], {
        [drums]: [groove("head", EIGHT_BARS, 4, 5, "phrase", "jazz ride")],
        [bass]: [walking("head", EIGHT_BARS)],
        [piano]: [comping("head", EIGHT_BARS, 4)],
        [sax]: [tune("head", "sax", {})],
    });

    // Straight eighths under a bossa beat, with the bass on roots and fifths: the tune's change of scenery.
    const bridgeB = section("Bridge", "bridge", [bridge, bridge], {
        [drums]: [groove("bridge", EIGHT_BARS, 4, 4, "phrase", "jazz bossa")],
        [bass]: [t.bass("bridge:bass", 0, EIGHT_BARS, { style: "root-fifth", lockToKick: "off", complexity: 3, legato: 8, dynamics: 5 })],
        [piano]: [t.chords("bridge:piano", 0, EIGHT_BARS, { density: 5, syncopation: 6, legato: 5, dynamics: 5 })],
        [trumpet]: [tune("bridge", "trumpet", { speed: 4, repeatability: 8, legato: 8 })],
        [sax]: [t.counter("bridge:sax", 0, EIGHT_BARS, { idiom: "bebop", speed: 4, independence: 8, complexity: 5, legato: 8, dynamics: 5 })],
    }, { feel: "straight" });

    const saxSolo = section("Sax Solo", "chorus", [head, head], {
        [drums]: [groove("sax-solo", EIGHT_BARS, 6, 7, "phrase")],
        [bass]: [walking("sax-solo", EIGHT_BARS, 6)],
        [piano]: [comping("sax-solo", EIGHT_BARS, 3)],
        [sax]: [solo("sax-solo", "sax", {})],
    });

    const trumpetSolo = section("Trumpet Solo", "chorus", [head, head], {
        [drums]: [groove("trumpet-solo", EIGHT_BARS, 7, 7, "phrase", "jazz driving")],
        [bass]: [walking("trumpet-solo", EIGHT_BARS, 7)],
        [piano]: [comping("trumpet-solo", EIGHT_BARS, 4)],
        [trumpet]: [solo("trumpet-solo", "trumpet", { range: 7, dynamics: 8 })],
    });

    return song({ harmony: "jazz", expression: 7, name: "Jazz", bpm: 132, tonic: "F", scale: "major", feel: "swing",
        order: [intro, headA, bridgeB, headA, saxSolo, trumpetSolo, headA] });
}
