'use strict';

import { InstrumentModel } from "@barscadence/barsdatamodels";
import { Note } from "@tonaljs/tonal";
import { EngineInputError } from "../errors";

/** The pitches an instrument can play, as MIDI note numbers, inclusive. */
export interface Gamut {
    low: number;
    high: number;
}

export function gamutOf(instrument: InstrumentModel): Gamut {
    const low = Note.midi(instrument.gamutDefinition.lowerBound);
    const high = Note.midi(instrument.gamutDefinition.upperBound);
    if (low === null || high === null || low > high) {
        throw new EngineInputError(`instrument ${instrument.instrumentId} has an unusable gamut `
            + `${instrument.gamutDefinition.lowerBound}-${instrument.gamutDefinition.upperBound}`);
    }
    return { low, high };
}

export function centerOf(gamut: Gamut): number {
    return Math.round((gamut.low + gamut.high) / 2);
}

export function clampToGamut(pitch: number, gamut: Gamut): number {
    if (pitch < gamut.low) {
        return pitch + 12 * Math.ceil((gamut.low - pitch) / 12);
    }
    if (pitch > gamut.high) {
        return pitch - 12 * Math.ceil((pitch - gamut.high) / 12);
    }
    return pitch;
}

/** Every pitch of a pitch class inside [low, high], ascending. */
export function pitchesOfClass(pitchClass: number, low: number, high: number): number[] {
    const pitches: number[] = [];
    const first = low + ((pitchClass - low) % 12 + 12) % 12;
    for (let pitch = first; pitch <= high; pitch += 12) {
        pitches.push(pitch);
    }
    return pitches;
}

import { Occupancy } from "../timeline/Occupancy";

export interface BandPlan {
    band: Gamut;
    center: number;
}

/**
 * Where a line should sit: around the center asked for, unless another
 * melodic part is already sitting there, in which case an octave's worth
 * of room is made above or below, whichever the gamut allows. Another
 * part's place is the mean of its notes, which for a line that climbs an
 * arc sits a few semitones under its band's center, so two lines count as
 * crowded within CROWDED semitones. With no free place, the line takes the
 * one farthest from the others.
 */
export function planBand(gamut: Gamut, preferredCenter: number, halfRange: number, occupancy: Occupancy,
    instrumentId: string, startTick: number, endTick: number): BandPlan {
    const lowest = gamut.low + halfRange;
    const highest = gamut.high - halfRange;
    const place = (candidate: number) => Math.min(highest, Math.max(lowest, candidate));
    const center = place(preferredCenter);

    const neighbours = occupancy.melodicCenters(startTick, endTick, instrumentId);
    const distance = (candidate: number) => Math.min(...neighbours.map((other) => Math.abs(other - candidate)));
    let chosen = center;
    if (neighbours.length > 0 && distance(center) < CROWDED) {
        const options = [center, place(center + 7), place(center - 7)];
        chosen = options.find((candidate) => distance(candidate) >= CROWDED)
            ?? options.reduce((best, candidate) => (distance(candidate) > distance(best) ? candidate : best));
    }

    return {
        center: chosen,
        band: { low: Math.max(gamut.low, chosen - halfRange), high: Math.min(gamut.high, chosen + halfRange) },
    };
}

/** Semitones between a line's center and another part's mean inside which the two are crowded. */
const CROWDED = 7;
