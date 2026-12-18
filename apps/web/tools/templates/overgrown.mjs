import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/**
 * A quiet score for a ruined place: fingerpicked nylon guitar over a held
 * drone, no drums anywhere, and everything slow enough to hear the room.
 * The guitar picks alone, a steel guitar carries a plain tune over an
 * upright bass, the dulcimer and cello open the piece up at its widest,
 * a bare four bars pull it back to almost nothing, and it ends the way it
 * started. Aeolian throughout: the harmony leans on the flat sixth and
 * seventh and never takes a dominant, so nothing ever quite resolves.
 */
export default function build() {
    const { instrument, chord, progression, section, song, t } = createTemplate("overgrown");

    const nylon = instrument("Nylon Guitar", "acoustic_guitar_nylon", "E2", "E5", 62);
    const steel = instrument("Steel Guitar", "acoustic_guitar_steel", "G2", "A5", 48);
    const dulcimer = instrument("Dulcimer", "dulcimer", "C4", "C6", 34);
    const cello = instrument("Cello", "cello", "C2", "G4", 46);
    const bass = instrument("Bass", "acoustic_bass", "E1", "G3", 52);

    // Two bars of the tonic before anything moves: the stillness is the point.
    const still = progression("Still", "A", "minor", [chord("A", "m"), chord("A", "m"), chord("F", "M"), chord("C", "M")]);
    // The one lift in the piece, and it falls back onto the tonic rather than cadencing to it.
    const open = progression("Open", "A", "minor", [chord("F", "M"), chord("C", "M"), chord("G", "M"), chord("A", "m")]);
    // The plagal turn: the minor fourth and home, twice, going nowhere on purpose.
    const turn = progression("Turn", "A", "minor", [chord("D", "m"), chord("D", "m"), chord("A", "m"), chord("A", "m")]);
    const close = progression("Close", "A", "minor", [chord("F", "M"), chord("G", "M"), chord("A", "m"), chord("A", "m")]);

    /** The figure the whole piece is built on: two octaves of the chord, picked up and back down. */
    const picking = (key, duration, options = {}) => t.accompaniment(`${key}:nylon`, 0, duration,
        { style: "fingerpick", activity: 4, legato: 8, dynamics: 3, register: "mid", ...options });
    /** The drone under it, struck once a chord and left to ring. */
    const drone = (key, duration, options = {}) => t.pedal(`${key}:cello`, 0, duration,
        { source: "tonic", pulse: "held", octave: "fixed", register: "low", legato: 10, dynamics: 2, ...options });
    /** The tune: few notes a bar, most of them the same ones, always hanging back. */
    const tune = (key, duration, options = {}) => t.melody(`${key}:steel`, 0, duration,
        { ornaments: "slides", speed: 2, syncopation: 2, complexity: 3, repeatability: 8, range: 5, legato: 9, dynamics: 4, ...options });
    const roots = (key, duration, options = {}) => t.bass(`${key}:bass`, 0, duration,
        { style: "roots", lockToKick: "off", complexity: 2, legato: 9, dynamics: 3, ...options });

    const dust = section("Dust", "intro", [still], {
        [nylon]: [picking("dust", FOUR_BARS, { dynamics: 2 })],
        [cello]: [drone("dust", FOUR_BARS)],
    });

    const ashes = section("Ashes", "verse", [still, still], {
        [nylon]: [picking("ashes", EIGHT_BARS)],
        [cello]: [drone("ashes", EIGHT_BARS, { dynamics: 3 })],
        [bass]: [roots("ashes", EIGHT_BARS)],
        [steel]: [tune("ashes", EIGHT_BARS)],
    });

    const overgrown = section("Overgrown", "chorus", [open, open], {
        [nylon]: [picking("overgrown", EIGHT_BARS, { dynamics: 5 })],
        [cello]: [t.voices("overgrown:cello", 0, EIGHT_BARS, { voices: "3", motion: 2, legato: 10, dynamics: 4, register: "low" })],
        [bass]: [roots("overgrown", EIGHT_BARS, { dynamics: 5 })],
        [steel]: [tune("overgrown", EIGHT_BARS, { speed: 3, range: 6, dynamics: 6 })],
        // The only high part in the piece, and it only answers the tune in its gaps.
        [dulcimer]: [t.counter("overgrown:dulcimer", 0, EIGHT_BARS,
            { speed: 3, independence: 8, complexity: 3, range: 4, legato: 9, dynamics: 4 })],
    });

    const hollow = section("Hollow", "breakdown", [turn], {
        // One held chord a bar and the drone: the arrangement stripped to the two oldest parts.
        [nylon]: [t.chords("hollow:nylon", 0, FOUR_BARS, { density: 1, syncopation: 1, legato: 10, dynamics: 3, register: "mid" })],
        [cello]: [drone("hollow", FOUR_BARS)],
    });

    const regrowth = section("Regrowth", "outro", [close], {
        [nylon]: [picking("regrowth", FOUR_BARS, { dynamics: 2 })],
        [cello]: [drone("regrowth", FOUR_BARS)],
        [bass]: [roots("regrowth", FOUR_BARS, { dynamics: 2 })],
        [steel]: [tune("regrowth", FOUR_BARS, { speed: 2, range: 4, dynamics: 3 })],
    });

    return song({ arrangement: "energy", harmony: "color", themes: "developed",
        expression: 9, name: "Overgrown", bpm: 72, tonic: "A", scale: "minor",
        description: "A quiet score: fingerpicked nylon guitar over a drone, no drums, nothing in a hurry",
        order: [dust, ashes, overgrown, ashes, hollow, overgrown, regrowth],
    });
}
