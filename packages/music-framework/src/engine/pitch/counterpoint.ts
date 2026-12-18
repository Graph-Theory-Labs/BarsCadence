'use strict';

import { Rng } from "../random/Rng";
import { HarmonicContext } from "../timeline/Harmony";
import { Gamut, pitchesOfClass } from "./register";

/** One chord of a chorale to voice: its harmony, and whether it closes a phrase. */
export interface ChoraleSlot {
    harmony: HarmonicContext;
    /** The phrase lands here: the top voice prefers the root. */
    cadence: boolean;
    /** The same chord as the slot before, re-voiced: some voice should move. */
    continues: boolean;
}

/** Pitches low to high: bass first, the top voice last. */
export type Voicing = number[];

/**
 * What the rules of voice leading cost, in the units of a semitone moved
 * by an inner voice. Parallel perfect intervals are all but forbidden;
 * the rest are tendencies a good chorale mostly keeps.
 */
const COST = {
    parallel: 12,
    hiddenOuter: 3,
    overlap: 2,
    leadingTone: 4,
    innerLeadingTone: 1.5,
    seventh: 3,
    innerLeap: 2,
    doubledThird: 1.5,
    doubledTendency: 5,
    contraryOuter: -1,
    cadenceRoot: -2,
    stasis: 3,
};

/** How far each voice's motion counts: the inner voices most, the bass least, as a bass may leap. */
const MOTION_WEIGHT = { bass: 0.3, inner: 1, top: 0.6 };

/**
 * Each voice's range, low to high, for three or four voices in a band
 * around a center: bass, (tenor,) alto, soprano, overlapping as real
 * voices do, kept inside the instrument.
 */
export function voiceRanges(count: 3 | 4, center: number, gamut: Gamut): Gamut[] {
    const offsets: [number, number][] = count === 4
        ? [[-15, -2], [-9, 4], [-4, 9], [1, 14]]
        : [[-14, -1], [-6, 7], [1, 14]];
    return offsets.map(([low, high]) => ({ low: Math.max(gamut.low, center + low), high: Math.min(gamut.high, center + high) }));
}

/**
 * The voicings a chord allows: the bass on the chord's bass note, each
 * voice above it on a chord tone in its range, no voice crossing the one
 * below, upper voices within an octave of each other, and the root, the
 * third and any seventh all present. The fifth may be left out.
 */
export function candidateVoicings(harmony: HarmonicContext, ranges: Gamut[]): Voicing[] {
    const { pitchClasses, rootPitchClass, bassPitchClass } = harmony.chord;
    const interval = (pitchClass: number) => (pitchClass - rootPitchClass + 12) % 12;
    const essential = pitchClasses.filter((pitchClass) => [0, 3, 4, 9, 10, 11].includes(interval(pitchClass)) || pitchClass === bassPitchClass);
    const results: Voicing[] = [];
    const extend = (partial: number[]) => {
        const voice = partial.length;
        if (voice === ranges.length) {
            const present = new Set(partial.map((pitch) => pitch % 12));
            if (essential.every((pitchClass) => present.has(pitchClass))) {
                results.push(partial);
            }
            return;
        }
        const classes = voice === 0 ? [bassPitchClass] : pitchClasses;
        for (const pitchClass of classes) {
            for (const pitch of pitchesOfClass(pitchClass, ranges[voice].low, ranges[voice].high)) {
                const below = partial[voice - 1];
                if (below !== undefined && (pitch <= below || (voice > 1 && pitch - below > 12) || (voice === 1 && pitch - below > 19))) {
                    continue;
                }
                extend([...partial, pitch]);
            }
        }
    };
    extend([]);
    return results;
}

/** What a voicing costs on its own: its doublings, and at a cadence where its top voice lands. */
function voicingCost(voicing: Voicing, slot: ChoraleSlot, leadingTone: number | null): number {
    const { rootPitchClass, pitchClasses } = slot.harmony.chord;
    const classes = voicing.map((pitch) => pitch % 12);
    const count = (pitchClass: number) => classes.filter((candidate) => candidate === pitchClass).length;
    let cost = 0;
    const third = pitchClasses.find((pitchClass) => [3, 4].includes((pitchClass - rootPitchClass + 12) % 12));
    if (third !== undefined && count(third) > 1) {
        cost += COST.doubledThird;
    }
    const seventh = pitchClasses.find((pitchClass) => [10, 11].includes((pitchClass - rootPitchClass + 12) % 12));
    if ((seventh !== undefined && count(seventh) > 1) || (leadingTone !== null && count(leadingTone) > 1)) {
        cost += COST.doubledTendency;
    }
    if (slot.cadence && classes[classes.length - 1] === rootPitchClass) {
        cost += COST.cadenceRoot;
    }
    return cost;
}

/** What moving from one voicing to the next costs by the rules of voice leading. */
function transitionCost(from: Voicing, to: Voicing, fromSlot: ChoraleSlot, toSlot: ChoraleSlot, leadingTone: number | null, tonic: number): number {
    const last = from.length - 1;
    let cost = 0;
    let moved = 0;
    for (let voice = 0; voice <= last; voice++) {
        const motion = to[voice] - from[voice];
        const weight = voice === 0 ? MOTION_WEIGHT.bass : voice === last ? MOTION_WEIGHT.top : MOTION_WEIGHT.inner;
        cost += Math.abs(motion) * weight;
        if (motion !== 0) {
            moved++;
        }
        if (voice > 0 && voice < last && Math.abs(motion) > 5) {
            cost += COST.innerLeap;
        }
        // Overlap: a voice moving past where its neighbour just was.
        if ((voice > 0 && to[voice] < from[voice - 1]) || (voice < last && to[voice] > from[voice + 1])) {
            cost += COST.overlap;
        }
        // The leading tone rises to the tonic when a dominant goes home; an inner voice may fall to the fifth instead.
        const pitchClass = from[voice] % 12;
        if (leadingTone !== null && pitchClass === leadingTone && fromSlot.harmony.harmonicFunction === "dominant"
            && toSlot.harmony.chord.rootPitchClass === tonic && motion !== 1) {
            cost += voice === last ? COST.leadingTone : COST.innerLeadingTone;
        }
        // A chord's seventh falls by step.
        const { rootPitchClass } = fromSlot.harmony.chord;
        const isSeventh = [10, 11].includes((pitchClass - rootPitchClass + 12) % 12);
        if (isSeventh && toSlot.harmony.index !== fromSlot.harmony.index && motion !== -1 && motion !== -2) {
            cost += COST.seventh;
        }
    }
    // Parallel fifths and octaves between any two voices that both move the same way.
    for (let a = 0; a < last; a++) {
        for (let b = a + 1; b <= last; b++) {
            const before = ((from[b] - from[a]) % 12 + 12) % 12;
            const after = ((to[b] - to[a]) % 12 + 12) % 12;
            const bothMove = to[a] !== from[a] && to[b] !== from[b];
            const sameWay = Math.sign(to[a] - from[a]) === Math.sign(to[b] - from[b]);
            if (bothMove && sameWay && before === after && (after === 0 || after === 7)) {
                cost += COST.parallel;
            }
        }
    }
    // The outer voices: hidden fifths and octaves when the top leaps into one, and contrary motion welcomed.
    const bassMotion = to[0] - from[0];
    const topMotion = to[last] - from[last];
    const outer = ((to[last] - to[0]) % 12 + 12) % 12;
    if (Math.sign(bassMotion) === Math.sign(topMotion) && bassMotion !== 0 && Math.abs(topMotion) > 2 && (outer === 0 || outer === 7)) {
        cost += COST.hiddenOuter;
    }
    if (bassMotion !== 0 && topMotion !== 0 && Math.sign(bassMotion) !== Math.sign(topMotion)) {
        cost += COST.contraryOuter;
    }
    if (toSlot.continues && moved === 0) {
        cost += COST.stasis;
    }
    return cost;
}

/**
 * The chorale: a voicing for every slot, found by trying every voicing
 * each chord allows and keeping the path through them that the rules
 * cost least, with a little seeded noise so two seeds voice the same
 * chords differently. A chord with no voicing in the ranges is looked
 * for again with every range five semitones wider, never past the
 * instrument's own, and failing that it is left silent.
 */
export function voiceChorale(slots: ChoraleSlot[], ranges: Gamut[], gamut: Gamut, rng: Rng): Voicing[] {
    if (slots.length === 0) {
        return [];
    }
    const layers = slots.map((slot) => {
        const candidates = candidateVoicings(slot.harmony, ranges);
        return candidates.length > 0 ? candidates : candidateVoicings(slot.harmony,
            ranges.map((range) => ({ low: Math.max(gamut.low, range.low - 5), high: Math.min(gamut.high, range.high + 5) })));
    });
    const leadingToneOf = (slot: ChoraleSlot) => (slot.harmony.key.pitchClasses.length === 7 ? (slot.harmony.key.pitchClasses[0] + 11) % 12 : null);

    // Best cost to reach each candidate of each slot, and where it came from.
    const costs: number[][] = [];
    const back: number[][] = [];
    layers.forEach((candidates, s) => {
        const slot = slots[s];
        const leadingTone = leadingToneOf(slot);
        const noise = rng.child(`slot:${s}`);
        costs.push([]);
        back.push([]);
        candidates.forEach((voicing, c) => {
            const own = voicingCost(voicing, slot, leadingTone) + noise.next() * 0.4;
            if (s === 0 || layers[s - 1].length === 0) {
                costs[s][c] = own;
                back[s][c] = -1;
                return;
            }
            let best = Number.POSITIVE_INFINITY;
            let from = 0;
            layers[s - 1].forEach((previous, p) => {
                const total = costs[s - 1][p] + transitionCost(previous, voicing, slots[s - 1], slot, leadingToneOf(slots[s - 1]),
                    slots[s - 1].harmony.key.pitchClasses[0]);
                if (total < best) {
                    best = total;
                    from = p;
                }
            });
            costs[s][c] = best + own;
            back[s][c] = from;
        });
    });

    // Walk back from the cheapest last voicing.
    const voicings: Voicing[] = new Array(slots.length);
    let index = costs[slots.length - 1].reduce((best, cost, c, all) => (cost < all[best] ? c : best), 0);
    for (let s = slots.length - 1; s >= 0; s--) {
        voicings[s] = layers[s][index] ?? voicings[s + 1] ?? [];
        index = back[s][index] ?? 0;
    }
    return voicings;
}
