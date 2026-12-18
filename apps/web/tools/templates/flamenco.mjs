import { createTemplate } from "./lib.mjs";

/**
 * Flamenco por bulería, after the Paco de Lucía sextet: two guitars, a bass,
 * a flute where the cante would be, cajón and palmas. The bar is the twelve
 * of the compás in 12/8, accented on 3, 6, 8, 10 and 12. E Phrygian with
 * its major tonic, por arriba: the Andalusian descent A minor, G, F, E is
 * the cadence everything comes home by. The guitar opens with a falseta
 * as the palmas come in, the flute sings over a rasgueado, the cambio
 * turns to C major with the cajón underneath, and a remate closes on E.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t, bars } = createTemplate("flamenco", { timeSignature: "12/8", drummer: "played" });

    const flute = instrument("Flute", "flute", "D4", "D6", 55);
    const guitar = instrument("Guitar", "acoustic_guitar_nylon", "E3", "B5", 62);
    const toque = instrument("Rasgueado", "acoustic_guitar_nylon", "E2", "E5", 52);
    const bass = instrument("Bass", "electric_bass_finger", "E1", "G3", 60);
    const drums = drumKit("Cajón y palmas", 60);

    // A compás split in half: the E holds to 6, the next chord takes 7 to 12.
    const half = ["2", "4"];
    // The Andalusian descent: the flat second under the E is what makes it flamenco rather than minor.
    const cierre = progression("Cierre", "E", "phrygian", [chord("A", "m"), chord("G", "M"), chord("F", "M"), chord("E", "M")]);
    // The cante's harmony rocks between the E and the F above it, and climbs once to G before falling back.
    const cante = progression("Cante", "E", "phrygian", [chord("E", "M", half), chord("F", "M", half), chord("E", "M", half), chord("F", "M", half),
        chord("G", "M"), chord("F", "M", half), chord("E", "M", half)]);
    // The cambio: into C major by its own dominant, then the descent brings it back to E.
    const cambio = progression("Cambio", "C", "major", [chord("C", "7"), chord("F", "M"), chord("G", "7"), chord("C", "M")]);
    const remate = progression("Remate", "E", "phrygian", [chord("A", "m"), chord("G", "M"), chord("F", "M"), chord("E", "M"), chord("E", "M")]);

    const compas = (key, start, duration, intensity, fills, pattern) =>
        t.groove(`${key}:drums`, start, duration, { genre: "latin", intensity, complexity: 5, fills, pattern });
    // Short, hard strums: dense, pushed off the beat, cut off as the hand comes back.
    const rasgueado = (key, duration, density, dynamics) =>
        t.chords(`${key}:rasgueado`, 0, duration, { density, syncopation: 6, legato: 2, dynamics, register: "mid" });
    const falseta = (key, duration, options) =>
        t.melody(`${key}:guitar`, 0, duration, { idiom: "spanish", speed: 7, syncopation: 5, complexity: 7, repeatability: 5, range: 6, legato: 5, dynamics: 6, ...options });
    // The flute sings as the cantaor would: long notes, turned around, never square.
    const sing = (key, duration, options) =>
        t.melody(`${key}:flute`, 0, duration, { idiom: "spanish", speed: 4, syncopation: 5, complexity: 6, repeatability: 6, range: 5, legato: 8, dynamics: 6, ...options });
    const roots = (key, duration, style, dynamics = 5) =>
        t.bass(`${key}:bass`, 0, duration, { style, lockToKick: "off", complexity: 3, legato: 6, dynamics });

    const intro = section("Falseta", "intro", [cierre], {
        [guitar]: [falseta("falseta", bars(4), {})],
        [drums]: [compas("falseta", bars(2), bars(2), 2, "none", "twelve eight palmas")],
    });

    const verse = section("Cante", "verse", [cante, cierre], {
        [drums]: [compas("cante", 0, bars(8), 4, "phrase", "twelve eight palmas")],
        [bass]: [roots("cante", bars(8), "roots", 4)],
        [toque]: [rasgueado("cante", bars(8), 6, 5)],
        [guitar]: [t.counter("cante:guitar", 0, bars(8), { idiom: "spanish", speed: 3, independence: 7, complexity: 5, range: 4, legato: 6, dynamics: 4 })],
        [flute]: [sing("cante", bars(8), {})],
    });

    const chorus = section("Cambio", "chorus", [cambio, cierre], {
        [drums]: [compas("cambio", 0, bars(8), 7, "phrase", "twelve eight compas")],
        [bass]: [roots("cambio", bars(8), "root-fifth", 6)],
        [toque]: [rasgueado("cambio", bars(8), 8, 7)],
        // Picado: the guitar runs sixteenths up and down the chord under the flute.
        [guitar]: [t.arpeggio("cambio:guitar", 0, bars(8), { pulse: "sixteenths", direction: "up-down", octaves: "2", legato: 3, dynamics: 6 })],
        [flute]: [sing("cambio", bars(8), { speed: 5, range: 7, dynamics: 8 })],
    });

    const outro = section("Remate", "outro", [remate], {
        [drums]: [compas("remate", 0, bars(5), 5, "none", "twelve eight compas")],
        [bass]: [roots("remate", bars(5), "roots", 5)],
        [toque]: [rasgueado("remate", bars(5), 7, 6)],
        [guitar]: [falseta("remate", bars(5), { speed: 6, repeatability: 7 })],
    });

    return song({ arrangement: "energy", themes: "developed", expression: 7, name: "Flamenco", bpm: 108, tonic: "E", scale: "phrygian", order: [intro, verse, chorus, verse, chorus, outro],
        description: "Bulería in 12/8, E Phrygian: a guitar falseta, rasgueado, a flute for the cante, cajón and palmas on the compás" });
}
