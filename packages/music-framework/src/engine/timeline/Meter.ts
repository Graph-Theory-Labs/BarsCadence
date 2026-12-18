'use strict';

import { EngineInputError } from "../errors";
import { EIGHTH_TICKS, PPQ, SIXTEENTH_TICKS, WHOLE_TICKS } from "../time/Ticks";

/** The bar: how long it is, how it divides, and how strong each position in it is. */
export interface Meter {
    /** As written, e.g. "6/8". */
    signature: string;
    beatsPerBar: number;
    beatUnit: number;
    /** The written beat: a quarter in 3/4, an eighth in 6/8. */
    beatTicks: number;
    barTicks: number;
    /** The engine's grid: one step per sixteenth note. */
    stepTicks: number;
    stepsPerBeat: number;
    stepsPerBar: number;
    /**
     * Where the felt beats start, in steps from the bar line. In 3/4 or 4/4
     * that is every written beat; in 6/8 and 12/8 the eighths go in threes,
     * and in 7/8 or 5/8 in twos with a three at the end.
     */
    pulses: number[];
}

export function parseTimeSignature(timeSignature: string): Meter {
    const parts = timeSignature.split("/").map(Number);
    const [beatsPerBar, beatUnit] = parts;
    if (parts.length !== 2 || !Number.isInteger(beatsPerBar) || beatsPerBar < 1
        || ![1, 2, 4, 8, 16].includes(beatUnit)) {
        throw new EngineInputError(`unsupported time signature ${timeSignature}`);
    }

    const beatTicks = WHOLE_TICKS / beatUnit;
    const stepTicks = Math.min(SIXTEENTH_TICKS, beatTicks);
    const stepsPerBeat = beatTicks / stepTicks;
    return {
        signature: `${beatsPerBar}/${beatUnit}`,
        beatsPerBar,
        beatUnit,
        beatTicks,
        barTicks: beatTicks * beatsPerBar,
        stepTicks,
        stepsPerBeat,
        stepsPerBar: stepsPerBeat * beatsPerBar,
        pulses: pulsesOf(beatsPerBar, beatUnit, stepsPerBeat),
    };
}

/** Eighth-note meters are felt in groups; every other meter in its written beats. */
function pulsesOf(beatsPerBar: number, beatUnit: number, stepsPerBeat: number): number[] {
    if (beatUnit !== 8 || beatsPerBar <= 3) {
        return Array.from({ length: beatsPerBar }, (_, beat) => beat * stepsPerBeat);
    }
    const groups = beatsPerBar % 3 === 0
        ? Array<number>(beatsPerBar / 3).fill(3)
        : [...Array<number>(Math.floor(beatsPerBar / 2) - 1).fill(2), beatsPerBar % 2 === 0 ? 2 : 3];
    const pulses: number[] = [];
    let eighth = 0;
    for (const group of groups) {
        pulses.push(eighth * stepsPerBeat);
        eighth += group;
    }
    return pulses;
}

/**
 * How strong a grid position is, from the downbeat at 1 down to a lone
 * sixteenth at 0.1: the downbeat, then the pulse that halves the bar (beat
 * three of 4/4, the second pulse of 6/8, beat four of 5/4 felt as 3+2),
 * then the other pulses, then the eighths between them, then sixteenths.
 * Techniques weight onsets, accents and structural tones by this, which is
 * what makes them sit in the meter rather than across it.
 */
export function metricWeight(meter: Meter, stepInBar: number): number {
    const pulse = meter.pulses.indexOf(stepInBar);
    if (pulse === 0) {
        return 1;
    }
    if (pulse > 0) {
        return pulse === strongPulse(meter.pulses.length) ? 0.75 : 0.5;
    }
    if ((stepInBar * meter.stepTicks) % EIGHTH_TICKS === 0) {
        return 0.25;
    }
    return 0.1;
}

/**
 * Where a phrase lands in its closing bar: the strongest pulse after the
 * downbeat, the later one on a tie (beat 3 in 4/4 and 3/4, the second
 * group in 6/8), or 0 in a bar of one pulse.
 */
export function landingStep(meter: Meter): number {
    let landing = 0;
    let best = -1;
    for (const pulse of meter.pulses.slice(1)) {
        const weight = metricWeight(meter, pulse);
        if (weight >= best) {
            best = weight;
            landing = pulse;
        }
    }
    return landing;
}

/** The pulse after the downbeat that carries the bar's second accent, if the bar has one. */
function strongPulse(pulseCount: number): number {
    if (pulseCount === 2 || pulseCount >= 4) {
        return Math.ceil(pulseCount / 2);
    }
    return -1;
}

export function ticksPerQuarter(): number {
    return PPQ;
}
