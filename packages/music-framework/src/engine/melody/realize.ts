'use strict';

import { Rng } from "../random/Rng";
import { Gamut } from "../pitch/register";
import { PitchSpace } from "../pitch/space";
import { clampLevel } from "../rhythm/onsets";
import { HarmonicContext } from "../timeline/Harmony";
import { Step } from "../timeline/Timeline";
import { arcTarget } from "./arc";
import { BarPlan } from "./motif";
import { Idiom, idiomCost, idiomPitchClasses, ornament } from "./idiom";

/** One note-to-be of the line, before it has a pitch. */
export interface MelodyOnset {
    step: Step;
    /** Index of the bar within the block. */
    bar: number;
    /** Position within the block, 0 to 1, for the arc. */
    position: number;
    /** Position within the onset's phrase, 0 to 1, for the phrase's own arc. */
    phrasePosition: number;
    /** Structural onsets get chord tones; the rest are filled in between them. */
    structural: boolean;
    /** The note a phrase lands on at its cadence: the chord's root or third. */
    landing: boolean;
}

export interface RealizeParams {
    band: Gamut;
    complexity: number;
    plans: BarPlan[];
    /** Extra cost per pitch class for structural tones; negative is a preference. */
    structuralBias?: (pitchClass: number, harmony: HarmonicContext) => number;
    /** A line to play against: its pitch at a tick, and how strongly to answer it (0 to 1). */
    against?: { pitchAt: (tick: number) => number | null; strength: number };
    /** The chance a two-semitone step in a fill gets a chromatic passing tone; by default complexity decides. */
    chromaticChance?: number;
    /** Which time round the section is; after the first, the notes between the chord tones are drawn afresh. */
    take?: number;
    /** The pitches other parts are sounding at a tick, for a chord tone to keep out of a semitone's clash with them. */
    soundingAt?: (tick: number) => number[];
    /** The language the line speaks (see Idiom); the key's scale when not given. */
    idiom?: Idiom;
}

/**
 * Extra cost for a chord tone a semitone (or a minor ninth) from a note
 * another part is sounding: the root sung against the accompaniment's
 * major seventh, the third against an added ninth a step below it.
 */
const CLASH_COST = 3;

/** Extra cost for a landing note by chord member: root, third, fifth, anything above. */
const LANDING_COST: number[] = [-4, -2.5, 1, 2];

/** How well two pitches sit together, by interval class: thirds and sixths best, seconds and sevenths worst. */
const INTERVAL_COST: number[] = [2, 4, 2, 0, 0, 1, 2, 0.5, 0, 0, 2, 4];

/**
 * Gives every onset a pitch in two passes. First the structural onsets get
 * chord tones, each chosen close to the last, pulled toward the block's
 * arc (and, when the block has several phrases, the phrase's own arc),
 * and, in a bar that repeats an earlier bar, toward the same shape moved
 * onto the new chord. A phrase lands on the chord's root or third, the
 * root most of all at the end of the block, and a bar that repeats the
 * motif over the same chord ends on a different note. Then the onsets between them are filled:
 * repeats and chord tones at low complexity, passing and neighbour tones in
 * the middle, chromatic steps and leaps at the top.
 */
export function realizePitches(onsets: MelodyOnset[], params: RealizeParams, rng: Rng): number[] {
    const pitches: (number | null)[] = onsets.map(() => null);
    const spaces = new Map<number, PitchSpace>();
    const spaceFor = (harmony: HarmonicContext): PitchSpace => {
        let space = spaces.get(harmony.index);
        if (!space) {
            space = new PitchSpace(idiomPitchClasses(params.idiom ?? "diatonic", harmony));
            spaces.set(harmony.index, space);
        }
        return space;
    };

    const shape = new ShapeMemory(onsets, pitches, params.plans);
    selectStructural(onsets, pitches, params, shape, rng.child("structural"));
    fillBetween(onsets, pitches, params, spaceFor, shape, rng.child(params.take ? `fill:${params.take}` : "fill"));

    const middle = params.band.low + Math.round((params.band.high - params.band.low) / 2);
    const line = pitches.map((pitch) => pitch ?? middle);
    if (params.idiom && params.idiom !== "diatonic") {
        ornament(params.idiom, onsets.map((onset) => ({ structural: onset.structural, landing: onset.landing, harmony: onset.step.harmony })),
            line, params.band, spaceFor, rng.child("idiom"));
    }
    return line;
}

/** Remembers each bar's realized pitches so a repeat can reproduce its shape from a new anchor. */
class ShapeMemory {
    public constructor(private onsets: MelodyOnset[], private pitches: (number | null)[], private plans: BarPlan[]) {
    }

    /** The pitch a repeat "wants" at an onset, from the bar it follows, or null when there is nothing to follow. */
    public desiredAt(index: number): number | null {
        const onset = this.onsets[index];
        const plan = this.plans[onset.bar];
        if (plan?.theme) {
            return this.themeAt(index);
        }
        if (!plan || plan.shapeFrom === null || this.echoAt(index) !== null) {
            return null;
        }
        const indexInBar = this.indexInBar(index);
        const reference = this.barOnsets(plan.shapeFrom);
        const current = this.barOnsets(onset.bar);
        if (indexInBar === 0 || reference.length <= indexInBar || current.length === 0) {
            return null;
        }
        const referenceAnchor = this.pitches[reference[0]];
        const referencePitch = this.pitches[reference[indexInBar]];
        const currentAnchor = this.pitches[current[0]];
        if (referenceAnchor === null || referencePitch === null || currentAnchor === null) {
            return null;
        }
        const relative = referencePitch - referenceAnchor;
        return currentAnchor + (plan.mirror ? -relative : relative);
    }

    /** Whether the onset is in a bar stating a song theme. */
    public statesTheme(index: number): boolean {
        return this.plans[this.onsets[index].bar]?.theme !== undefined;
    }

    /**
     * The pitch a bar stating a song theme wants at an onset: the theme's
     * contour, from wherever its first note was placed. The first note is
     * free, and so is an onset the theme does not have (a chord change).
     */
    private themeAt(index: number): number | null {
        const onset = this.onsets[index];
        const plan = this.plans[onset.bar];
        const offset = offsetAt(plan, onset.step.stepInBar);
        if (!plan.theme || offset === null) {
            return null;
        }
        const startPlan = this.plans[plan.theme.start];
        const anchor = this.barOnsets(plan.theme.start).find((i) => offsetAt(startPlan, this.onsets[i].step.stepInBar) !== null);
        if (anchor === undefined || anchor === index || this.pitches[anchor] === null) {
            return null;
        }
        return this.pitches[anchor]! + offset - offsetAt(startPlan, this.onsets[anchor].step.stepInBar)!;
    }

    /**
     * The pitch to steer away from at the last note of a bar that repeats
     * the motif over the same chord as the bar it repeats, so the two do
     * not end alike; null anywhere else.
     */
    public echoAt(index: number): number | null {
        const onset = this.onsets[index];
        const plan = this.plans[onset.bar];
        if (!plan || plan.kind !== "repeat" || plan.shapeFrom === null) {
            return null;
        }
        const current = this.barOnsets(onset.bar);
        const reference = this.barOnsets(plan.shapeFrom);
        const indexInBar = current.indexOf(index);
        if (indexInBar === 0 || indexInBar !== current.length - 1 || reference.length !== current.length) {
            return null;
        }
        const chordOf = (i: number) => this.onsets[i].step.harmony.chord.pitchClasses.join(",");
        if (chordOf(current[0]) !== chordOf(reference[0]) || chordOf(index) !== chordOf(reference[indexInBar])) {
            return null;
        }
        return this.pitches[reference[indexInBar]];
    }

    private barOnsets(bar: number): number[] {
        const indices: number[] = [];
        this.onsets.forEach((onset, i) => {
            if (onset.bar === bar) {
                indices.push(i);
            }
        });
        return indices;
    }

    private indexInBar(index: number): number {
        return this.barOnsets(this.onsets[index].bar).indexOf(index);
    }
}

/** A theme bar's offset at a step of the bar, or null where the theme has no onset. */
function offsetAt(plan: BarPlan | undefined, stepInBar: number): number | null {
    if (!plan?.theme) {
        return null;
    }
    const i = plan.onsets.indexOf(stepInBar);
    return i >= 0 && i < plan.theme.offsets.length ? plan.theme.offsets[i] : null;
}

function selectStructural(onsets: MelodyOnset[], pitches: (number | null)[], params: RealizeParams,
    shape: ShapeMemory, rng: Rng): void {
    const { band } = params;
    const temperature = 0.6 + 0.25 * clampLevel(params.complexity, 5);
    let previous: number | null = null;
    let previousAgainst: number | null = null;
    const phraseCount = params.plans.reduce((count, plan) => Math.max(count, plan.phrase + 1), 1);
    const lastPhrase = params.plans.length > 0 ? params.plans[params.plans.length - 1].phrase : 0;

    onsets.forEach((onset, i) => {
        if (!onset.structural) {
            return;
        }
        const blockTarget = arcTarget(onset.position, band.low, band.high);
        const target = phraseCount > 1
            ? (blockTarget + arcTarget(onset.phrasePosition, band.low, band.high)) / 2
            : blockTarget;
        const desired = shape.desiredAt(i);
        const echo = shape.echoAt(i);
        const finalLanding = onset.landing && params.plans[onset.bar]?.phrase === lastPhrase;
        const against = params.against ? params.against.pitchAt(onset.step.tick) : null;
        const sounding = params.soundingAt ? params.soundingAt(onset.step.tick).map((pitch) => ((pitch % 12) + 12) % 12) : [];
        const againstMotion = against !== null && previousAgainst !== null ? Math.sign(against - previousAgainst) : 0;
        const candidates: number[] = [];
        const weights: number[] = [];

        onset.step.harmony.chord.pitchClasses.forEach((pitchClass, member) => {
            for (const pitch of pitchesOfClassIn(pitchClass, band)) {
                let cost = Math.abs(pitch - target) * 0.35;
                if (previous !== null) {
                    const distance = Math.abs(pitch - previous);
                    cost += distance + (distance > 7 ? 3 : 0) + (distance === 0 ? 2 : 0);
                }
                if (desired !== null) {
                    // A song theme holds its contour harder than a repeated bar, or it would not be heard as the theme.
                    cost += Math.abs(pitch - desired) * (shape.statesTheme(i) ? 1.6 : 0.9);
                }
                if (echo !== null && pitch === echo) {
                    cost += 4;
                }
                if (onset.landing) {
                    cost += LANDING_COST[Math.min(member, LANDING_COST.length - 1)] * (finalLanding ? 2 : 1);
                }
                if (sounding.some((other) => (pitchClass - other + 12) % 12 === 1 || (other - pitchClass + 12) % 12 === 1)) {
                    cost += CLASH_COST;
                }
                if (params.idiom) {
                    cost += idiomCost(params.idiom, pitchClass, onset.step.harmony);
                }
                if (params.structuralBias) {
                    cost += params.structuralBias(pitchClass, onset.step.harmony);
                }
                if (against !== null && params.against) {
                    const strength = params.against.strength;
                    cost += strength * INTERVAL_COST[((pitch - against) % 12 + 12) % 12];
                    // Contrary motion: when the other line went up, prefer going down, and the reverse.
                    if (previous !== null && againstMotion !== 0 && Math.sign(pitch - previous) === againstMotion) {
                        cost += strength * 1.5;
                    }
                }
                candidates.push(pitch);
                weights.push(Math.exp(-cost / temperature));
            }
        });
        if (against !== null) {
            previousAgainst = against;
        }

        const pitch = candidates.length > 0 ? candidates[rng.weighted(weights)] : Math.round(target);
        pitches[i] = pitch;
        previous = pitch;
    });
}

function fillBetween(onsets: MelodyOnset[], pitches: (number | null)[], params: RealizeParams,
    spaceFor: (harmony: HarmonicContext) => PitchSpace, shape: ShapeMemory, rng: Rng): void {
    const { band } = params;
    const complexity = clampLevel(params.complexity, 5);
    const structuralIndices = onsets.map((onset, i) => (onset.structural ? i : -1)).filter((i) => i >= 0);

    // Gaps: before the first structural tone, between each pair, and after the last.
    const gaps: { from: number | null; to: number | null; indices: number[] }[] = [];
    let cursor = 0;
    for (const structural of structuralIndices) {
        const indices: number[] = [];
        for (let i = cursor; i < structural; i++) {
            indices.push(i);
        }
        gaps.push({ from: cursor === 0 ? null : cursor - 1, to: structural, indices });
        cursor = structural + 1;
    }
    const trailing: number[] = [];
    for (let i = cursor; i < onsets.length; i++) {
        trailing.push(i);
    }
    gaps.push({ from: cursor === 0 ? null : cursor - 1, to: null, indices: trailing });

    for (const gap of gaps) {
        if (gap.indices.length === 0) {
            continue;
        }
        const fromPitch = gap.from !== null ? pitches[gap.from] : null;
        const toPitch = gap.to !== null ? pitches[gap.to] : null;
        const anchor = fromPitch ?? toPitch ?? Math.round((band.low + band.high) / 2);
        const goal = toPitch ?? fromPitch ?? anchor;

        const chromaticChance = params.chromaticChance ?? (complexity >= 7 ? 0.25 : 0);
        const path = fillPath(anchor, goal, gap.indices.length, spaceFor(onsets[gap.indices[0]].step.harmony),
            band, complexity, rng, fromPitch === null, chromaticChance);
        gap.indices.forEach((index, k) => {
            const space = spaceFor(onsets[index].step.harmony);
            const desired = shape.desiredAt(index);
            const raw = desired !== null ? desired : path[k];
            let pitch = space.nearest(raw, band.low, band.high);
            if (pitch === shape.echoAt(index)) {
                pitch = clampInto(space.step(pitch, goal >= pitch ? 1 : -1), band);
            }
            pitches[index] = pitch;
        });
    }
}

/**
 * The pitches for n fill notes running from one structural tone toward the
 * next. Low complexity leans on the chord: repeats and chord tones near the
 * start. Middle complexity walks the gap with passing tones and neighbours.
 * High complexity adds chromatic passing tones and an occasional leap that
 * steps back.
 */
function fillPath(from: number, to: number, count: number, space: PitchSpace, band: Gamut, complexity: number,
    rng: Rng, leadIn: boolean, chromaticChance: number): number[] {
    const path: number[] = [];
    const direction: 1 | -1 = to >= from ? 1 : -1;

    if (leadIn) {
        // Notes before the first structural tone approach it from a step or two away.
        let pitch = space.nearest(to - direction * 2, band.low, band.high);
        for (let k = 0; k < count; k++) {
            path.push(pitch);
            pitch = space.step(pitch, direction);
        }
        return path;
    }

    if (complexity <= 3) {
        let pitch = from;
        for (let k = 0; k < count; k++) {
            const roll = rng.next();
            if (roll < 0.5) {
                pitch = from;
            } else if (roll < 0.8) {
                pitch = space.step(from, rng.next() < 0.5 ? 1 : -1);
                pitch = space.step(pitch, pitch > from ? 1 : -1);
            } else {
                pitch = space.step(from, direction);
            }
            path.push(clampInto(pitch, band));
        }
        return path;
    }

    const passing = space.between(from, to);
    if (passing.length >= count) {
        // Evenly spaced passing tones through the gap.
        for (let k = 0; k < count; k++) {
            const index = Math.floor(((k + 1) * passing.length) / (count + 1));
            path.push(passing[Math.min(index, passing.length - 1)]);
        }
    } else {
        // Not enough room: neighbour motion first, then the passing tones.
        const extra = count - passing.length;
        let pitch = from;
        for (let k = 0; k < extra; k++) {
            const away: 1 | -1 = k % 2 === 0 ? (direction === 1 ? -1 : 1) : direction;
            pitch = k % 2 === 0 ? space.step(from, away) : from;
            path.push(clampInto(pitch, band));
        }
        path.push(...passing);
    }

    if (chromaticChance > 0) {
        for (let k = 0; k + 1 < path.length; k++) {
            if (Math.abs(path[k + 1] - path[k]) === 2 && rng.next() < chromaticChance) {
                path[k + 1] = path[k] + (path[k + 1] - path[k]) / 2; // a chromatic passing tone
            }
        }
    }
    if (complexity >= 8 && path.length >= 2 && rng.next() < 0.2) {
        const leap = clampInto(path[0] + direction * (rng.next() < 0.5 ? 4 : 5), band);
        path[0] = space.nearest(leap, band.low, band.high);
    }

    return path.map((pitch) => clampInto(pitch, band));
}

function pitchesOfClassIn(pitchClass: number, band: Gamut): number[] {
    const pitches: number[] = [];
    const first = band.low + ((pitchClass - band.low) % 12 + 12) % 12;
    for (let pitch = first; pitch <= band.high; pitch += 12) {
        pitches.push(pitch);
    }
    return pitches;
}

function clampInto(pitch: number, band: Gamut): number {
    if (pitch < band.low) {
        return pitch + 12 * Math.ceil((band.low - pitch) / 12);
    }
    if (pitch > band.high) {
        return pitch - 12 * Math.ceil((pitch - band.high) / 12);
    }
    return pitch;
}
