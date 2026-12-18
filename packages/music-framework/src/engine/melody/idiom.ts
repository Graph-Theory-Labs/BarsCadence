'use strict';

import { Rng } from "../random/Rng";
import { Gamut } from "../pitch/register";
import { PitchSpace } from "../pitch/space";
import { HarmonicContext } from "../timeline/Harmony";

/**
 * The language a line speaks: which notes it may pass through between its
 * chord tones, which chord tones it leans on, and the figures a player of
 * the style reaches for.
 *
 * - diatonic: the key's scale and the chord's tones, as every line has.
 * - pentatonic: the key's five-note scale, major or minor, which is what
 *   makes a pop or rock hook singable; a chord tone outside it is a little
 *   less likely on a beat.
 * - blues: the key's scale with its blue notes (the flat third and flat
 *   seventh of the key) added; a note sliding up a semitone into a
 *   chord's major third is the flat third bent up, and a dominant chord's
 *   seventh is leaned on. The flat fifth is left out: as a note to run
 *   through it would sound on every climb from the fourth to the fifth.
 * - bebop: the bebop scales' chromatic passing tone (the major seventh
 *   over a dominant, the sharp fifth in a major key), and a target note
 *   enclosed, approached from the scale step above and the semitone below.
 * - spanish: over a major chord on the key's tonic or fifth, the Phrygian
 *   dominant: the flat second and flat sixth, and the chord's major third
 *   in place of the key's minor one, so a run crosses the augmented second
 *   between them, as flamenco and much Latin music colors its home and
 *   dominant chords; a phrase lands from the semitone above.
 */
export type Idiom = "diatonic" | "pentatonic" | "blues" | "bebop" | "spanish";

export const IDIOMS: Idiom[] = ["diatonic", "pentatonic", "blues", "bebop", "spanish"];

/** How often a figure is played where it could be. */
const BLUE_SLIDE_CHANCE = 0.6;
const ENCLOSURE_CHANCE = 0.7;
const LANDING_TURN_CHANCE = 0.7;

/** Extra cost, for a pentatonic line, of a chord tone on a beat that is outside the five-note scale. */
const OUTSIDE_PENTATONIC_COST = 1.5;

/** Extra cost, for a blues line, of a dominant chord's seventh on a beat: negative, a preference. */
const BLUE_SEVENTH_COST = -1;

function tonicOf(harmony: HarmonicContext): number {
    return harmony.key.pitchClasses[0];
}

function isMajorKey(harmony: HarmonicContext): boolean {
    return harmony.key.pitchClasses.includes((tonicOf(harmony) + 4) % 12);
}

function pentatonic(harmony: HarmonicContext): number[] {
    const tonic = tonicOf(harmony);
    return (isMajorKey(harmony) ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10]).map((interval) => (tonic + interval) % 12);
}

function has(harmony: HarmonicContext, interval: number): boolean {
    return harmony.chord.pitchClasses.includes((harmony.chord.rootPitchClass + interval) % 12);
}

/** The pitch classes a line in this idiom moves through under a chord. The chord's own tones are always among them. */
export function idiomPitchClasses(idiom: Idiom, harmony: HarmonicContext): number[] {
    const chord = harmony.chord.pitchClasses;
    const key = harmony.key.pitchClasses;
    const tonic = tonicOf(harmony);
    const root = harmony.chord.rootPitchClass;
    switch (idiom) {
        case "diatonic":
            return key.concat(chord);
        case "pentatonic":
            return pentatonic(harmony).concat(chord);
        case "blues":
            return key.concat(chord, [3, 10].map((interval) => (tonic + interval) % 12));
        case "bebop": {
            const passing = has(harmony, 10) && has(harmony, 4) ? (root + 11) % 12 : isMajorKey(harmony) ? (tonic + 8) % 12 : null;
            return key.concat(chord, passing === null ? [] : [passing]);
        }
        case "spanish": {
            const home = root === tonic || root === (tonic + 7) % 12;
            if (!home || !has(harmony, 4) || has(harmony, 3)) {
                return key.concat(chord);
            }
            // The major third the chord has, not the minor third the key has.
            const minorThird = (root + 3) % 12;
            return key.filter((pitchClass) => pitchClass !== minorThird).concat(chord, [(root + 1) % 12, (root + 8) % 12]);
        }
    }
}

/** What the idiom adds to the cost of a chord tone on a beat. */
export function idiomCost(idiom: Idiom, pitchClass: number, harmony: HarmonicContext): number {
    if (idiom === "pentatonic" && !pentatonic(harmony).includes(pitchClass)) {
        return OUTSIDE_PENTATONIC_COST;
    }
    if (idiom === "blues" && has(harmony, 10) && has(harmony, 4) && pitchClass === (harmony.chord.rootPitchClass + 10) % 12) {
        return BLUE_SEVENTH_COST;
    }
    return 0;
}

export interface IdiomNote {
    structural: boolean;
    landing: boolean;
    harmony: HarmonicContext;
}

/**
 * The idiom's figures, laid over a realized line: each looks at a
 * structural note and rewrites the fill notes just before it. A figure
 * only uses notes inside the band, and never touches a structural note.
 */
export function ornament(idiom: Idiom, notes: IdiomNote[], pitches: number[], band: Gamut,
    spaceFor: (harmony: HarmonicContext) => PitchSpace, rng: Rng): void {
    const inBand = (pitch: number) => pitch >= band.low && pitch <= band.high;
    notes.forEach((note, i) => {
        if (!note.structural || i === 0) {
            return;
        }
        const target = pitches[i];
        const before = notes[i - 1];
        const roll = rng.child(i).next();
        switch (idiom) {
            case "blues": {
                // The flat third bent up into the major third.
                const intoMajorThird = ((target - note.harmony.chord.rootPitchClass) % 12 + 12) % 12 === 4;
                if (intoMajorThird && !before.structural && Math.abs(pitches[i - 1] - target) <= 2 && inBand(target - 1)
                    && roll < BLUE_SLIDE_CHANCE) {
                    pitches[i - 1] = target - 1;
                }
                return;
            }
            case "bebop": {
                // An enclosure: the scale step above, the semitone below, then the target.
                if (i < 2 || before.structural || notes[i - 2].structural || roll >= ENCLOSURE_CHANCE) {
                    return;
                }
                const above = spaceFor(note.harmony).step(target, 1);
                if (inBand(above) && inBand(target - 1)) {
                    pitches[i - 2] = above;
                    pitches[i - 1] = target - 1;
                }
                return;
            }
            case "spanish": {
                // A landing approached from the semitone above, the Phrygian turn home.
                if (note.landing && !before.structural && inBand(target + 1) && roll < LANDING_TURN_CHANCE) {
                    pitches[i - 1] = target + 1;
                }
                return;
            }
            default:
                return;
        }
    });
}
