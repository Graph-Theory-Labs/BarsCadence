'use strict';

import { clampToGamut, Gamut } from "./register";

/**
 * A close voicing of the chord: each pitch class placed just above the one
 * below it, starting from a chosen inversion, so the whole chord sits within
 * an octave and a bit. The chosen voicing is the one that moves least from
 * the previous voicing while keeping its top under the ceiling and its
 * bottom above the floor.
 *
 * A chord of five notes or more (a ninth, a thirteenth) leaves out its
 * fifth, as a pianist would, since it adds nothing the root does not imply.
 * No voicing reaches outside the instrument's gamut: when none fits, the
 * notes that stick out move inside by octaves.
 */
export function voiceChord(chordPitchClasses: number[], previous: number[] | null, band: Gamut, gamut: Gamut): number[] {
    const fifth = (chordPitchClasses[0] + 7) % 12;
    const pitchClasses = chordPitchClasses.length >= 5 && chordPitchClasses.includes(fifth)
        ? chordPitchClasses.filter((pitchClass) => pitchClass !== fifth)
        : chordPitchClasses;
    const candidates: number[][] = [];

    for (let inversion = 0; inversion < pitchClasses.length; inversion++) {
        const order = pitchClasses.slice(inversion).concat(pitchClasses.slice(0, inversion));
        // Try the bottom note in each octave that keeps the voicing near the band.
        for (let bottom = band.low - 12; bottom <= band.high; bottom += 12) {
            const voicing = stackClose(order, bottom);
            if (voicing[0] >= Math.max(band.low - 5, gamut.low) && voicing[voicing.length - 1] <= Math.min(band.high + 5, gamut.high)) {
                candidates.push(voicing);
            }
        }
    }

    if (candidates.length === 0) {
        const folded = stackClose(pitchClasses, band.low).map((pitch) => clampToGamut(pitch, gamut));
        return [...new Set(folded)].sort((a, b) => a - b);
    }

    let best = candidates[0];
    let bestCost = Number.POSITIVE_INFINITY;
    for (const candidate of candidates) {
        const cost = voicingCost(candidate, previous, band);
        if (cost < bestCost) {
            best = candidate;
            bestCost = cost;
        }
    }
    return best;
}

function stackClose(pitchClassOrder: number[], bottomNear: number): number[] {
    const voicing: number[] = [];
    let floor = bottomNear;
    for (const pitchClass of pitchClassOrder) {
        const pitch = floor + ((pitchClass - floor) % 12 + 12) % 12;
        voicing.push(pitch);
        floor = pitch + 1;
    }
    return voicing;
}

function voicingCost(voicing: number[], previous: number[] | null, band: Gamut): number {
    const center = (band.low + band.high) / 2;
    let cost = 0;

    if (previous) {
        // Movement per voice, matching by position; extra voices count as a leap.
        const count = Math.max(voicing.length, previous.length);
        for (let i = 0; i < count; i++) {
            const from = previous[Math.min(i, previous.length - 1)];
            const to = voicing[Math.min(i, voicing.length - 1)];
            cost += Math.abs(to - from);
        }
    } else {
        const mean = voicing.reduce((sum, pitch) => sum + pitch, 0) / voicing.length;
        cost += Math.abs(mean - center);
    }

    const top = voicing[voicing.length - 1];
    const bottom = voicing[0];
    if (top > band.high) {
        cost += (top - band.high) * 4;
    }
    if (bottom < band.low) {
        cost += (band.low - bottom) * 4;
    }
    return cost;
}

/**
 * A voicing widened for a bigger section: the chord's root added under it,
 * at least a fourth below its lowest note, where the gamut reaches.
 */
export function widened(voicing: number[], rootPitchClass: number, gamut: Gamut): number[] {
    let root = voicing[0] - 1 - (((voicing[0] - 1 - rootPitchClass) % 12) + 12) % 12;
    if (voicing[0] - root < 5) {
        root -= 12;
    }
    return root >= gamut.low ? [root, ...voicing] : voicing;
}
