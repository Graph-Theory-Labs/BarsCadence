'use strict';

import { Gamut } from "./register";

/** A guitar's open strings, low E to high E, as MIDI notes. */
const STRINGS = [40, 45, 50, 55, 59, 64];

/** The highest position (fret a barre sits at) a shape is looked for at. */
const HIGHEST_POSITION = 9;

/** How many frets a hand spans from its position. */
const SPAN = 3;

/** The highest note a shape can hold before it is fitted to an instrument: the top string at the top of the highest position's reach. */
export const HIGHEST_SHAPE_NOTE = STRINGS[STRINGS.length - 1] + HIGHEST_POSITION + SPAN;

/**
 * A chord as a guitarist frets it: for each position up the neck, every
 * string takes the lowest fret within the hand's reach that sounds one of
 * the chord's tones, and the strings below the one carrying the bass are
 * left out. A shape must sound the bass, the third and any seventh; the
 * fifth and extensions are welcome but may go. Of the shapes that do, the
 * one kept sits low on the neck, rings on more strings, and moves least
 * from the last chord's shape. Returned low to high, moved by octaves (a
 * note at a time, if it must) into the instrument's gamut.
 */
export function guitarVoicing(pitchClasses: number[], bassPitchClass: number, previous: number[] | null, gamut: Gamut): number[] {
    const root = pitchClasses[0];
    const essential = new Set([bassPitchClass, ...pitchClasses.filter((pitchClass) => {
        const interval = (pitchClass - root + 12) % 12;
        return interval === 3 || interval === 4 || interval === 10 || interval === 11;
    })]);

    let best: number[] | null = null;
    let bestCost = Number.POSITIVE_INFINITY;
    for (let position = 0; position <= HIGHEST_POSITION; position++) {
        const frets = position === 0 ? [0, 1, 2, 3] : Array.from({ length: SPAN + 1 }, (_, i) => position + i);
        const notes = STRINGS.map((open) => {
            const fret = frets.find((candidate) => pitchClasses.includes((open + candidate) % 12));
            return fret === undefined ? null : open + fret;
        });
        const bassString = notes.findIndex((note) => note !== null && note % 12 === bassPitchClass);
        if (bassString < 0) {
            continue;
        }
        // The strings above the bass that ring; a string with no chord tone in reach is muted.
        const shape = notes.slice(bassString).filter((note): note is number => note !== null);
        if (shape.length < 4 || [...essential].some((pitchClass) => !shape.some((note) => note % 12 === pitchClass))) {
            continue;
        }
        const missing = pitchClasses.filter((pitchClass) => !shape.some((note) => note % 12 === pitchClass)).length;
        let cost = position * 0.6 + (6 - shape.length) * 0.8 + missing;
        if (previous && previous.length > 0) {
            cost += 0.35 * (Math.abs(shape[shape.length - 1] - previous[previous.length - 1]) + Math.abs(shape[0] - previous[0]));
        }
        if (cost < bestCost) {
            best = shape;
            bestCost = cost;
        }
    }

    const shape = best ?? fallbackShape(pitchClasses, bassPitchClass);
    return fitToGamut(shape, gamut);
}

/** For a chord no position frets well: the bass on the low strings and the chord stacked above it. */
function fallbackShape(pitchClasses: number[], bassPitchClass: number): number[] {
    const bass = STRINGS[0] + ((bassPitchClass - STRINGS[0]) % 12 + 12) % 12;
    const shape = [bass];
    for (const pitchClass of [...pitchClasses, ...pitchClasses]) {
        const floor = shape[shape.length - 1] + 3;
        shape.push(floor + ((pitchClass - floor) % 12 + 12) % 12);
        if (shape.length === 6) {
            break;
        }
    }
    return shape;
}

/** The shape moved by octaves to sit in the gamut; notes that still stick out move alone, and doubles are dropped. */
function fitToGamut(shape: number[], gamut: Gamut): number[] {
    let shift = 0;
    while (shape[0] + shift < gamut.low && shape[shape.length - 1] + shift + 12 <= gamut.high + 12) {
        shift += 12;
    }
    while (shape[shape.length - 1] + shift > gamut.high && shape[0] + shift - 12 >= gamut.low - 12) {
        shift -= 12;
    }
    const moved = shape.map((note) => {
        let pitch = note + shift;
        while (pitch < gamut.low) {
            pitch += 12;
        }
        while (pitch > gamut.high) {
            pitch -= 12;
        }
        return pitch;
    }).filter((pitch) => pitch >= gamut.low && pitch <= gamut.high);
    return [...new Set(moved)].sort((a, b) => a - b);
}
