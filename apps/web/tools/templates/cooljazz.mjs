import { createTemplate } from "./lib.mjs";

/**
 * Cool jazz in 5/4, felt 3 + 2 and swung. A two-chord minor vamp on piano,
 * bass and ride; the alto states the head, the vibraphone takes the bridge
 * on the relative major's side of the key, the alto blows a chorus over the
 * vamp, the head comes back, and the vamp fades out.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t, bars } = createTemplate("cooljazz", { timeSignature: "5/4", drummer: "played" });

    const sax = instrument("Alto Sax", "alto_sax", "D3", "A5", 60);
    const vibes = instrument("Vibraphone", "vibraphone", "F3", "F6", 45);
    const piano = instrument("Piano", "acoustic_grand_piano", "C2", "C7", 50);
    const bass = instrument("Bass", "acoustic_bass", "E1", "G3", 65);
    const drums = drumKit("Drums", 50);

    const vamp = progression("Vamp", "Eb", "minor", [chord("Eb", "m7"), chord("Bb", "m7"), chord("Eb", "m7"), chord("Bb", "m7")]);
    const bridge = progression("Bridge", "Eb", "minor", [chord("Cb", "M7"), chord("Ab", "m7"), chord("Bb", "m7"), chord("Eb", "m7")]);

    const ride = (key, duration, intensity, fills) =>
        t.groove(`${key}:drums`, 0, duration, { genre: "jazz", intensity, complexity: 5, fills, pattern: "five jazz" });
    const comping = (key, duration, dynamics = 4) =>
        t.accompaniment(`${key}:piano`, 0, duration, { style: "jazz", activity: 4, legato: 5, dynamics, register: "mid" });
    const walk = (key, duration, dynamics = 5) =>
        t.bass(`${key}:bass`, 0, duration, { style: "walking", lockToKick: "off", complexity: 4, legato: 8, dynamics });
    const head = (key, duration, options) =>
        t.melody(`${key}:sax`, 0, duration, { bends: "bends", ornaments: "slides", idiom: "bebop", speed: 4, syncopation: 5, complexity: 5, repeatability: 7, range: 6, legato: 7, dynamics: 6, ...options });

    const intro = section("Intro", "intro", [vamp], {
        [drums]: [ride("intro", bars(4), 3, "none")],
        [piano]: [comping("intro", bars(4))],
        [bass]: [walk("intro", bars(4), 4)],
    });

    const theme = section("Head", "verse", [vamp, vamp], {
        [drums]: [ride("head", bars(8), 4, "phrase")],
        [piano]: [comping("head", bars(8))],
        [bass]: [walk("head", bars(8))],
        [sax]: [head("head", bars(8), {})],
    });

    const bridgeSection = section("Bridge", "bridge", [bridge, bridge], {
        [drums]: [ride("bridge", bars(8), 4, "phrase")],
        [piano]: [comping("bridge", bars(8), 3)],
        [bass]: [walk("bridge", bars(8))],
        [vibes]: [t.melody("bridge:vibes", 0, bars(8), { idiom: "bebop", speed: 4, syncopation: 4, complexity: 5, repeatability: 6, range: 6, legato: 6, dynamics: 5 })],
    });

    const solo = section("Alto Solo", "chorus", [vamp, vamp], {
        [drums]: [ride("solo", bars(8), 6, "phrase")],
        [piano]: [comping("solo", bars(8), 5)],
        [bass]: [walk("solo", bars(8), 6)],
        [sax]: [head("solo", bars(8), { speed: 7, syncopation: 7, complexity: 8, repeatability: 3, range: 8, legato: 6, dynamics: 7 })],
    });

    const outro = section("Out", "outro", [vamp], {
        [drums]: [ride("out", bars(4), 3, "none")],
        [piano]: [comping("out", bars(4), 3)],
        [bass]: [walk("out", bars(4), 4)],
        [vibes]: [t.melody("out:vibes", 0, bars(4), { idiom: "bebop", speed: 2, legato: 9, dynamics: 4 })],
    });

    return song({ harmony: "jazz", expression: 7, name: "CoolJazz", bpm: 168, tonic: "Eb", scale: "minor", feel: "swing",
        order: [intro, theme, bridgeSection, solo, theme, outro],
        description: "Cool jazz in 5/4, felt 3 + 2 and swung: a minor vamp, an alto head, a vibraphone bridge" });
}
