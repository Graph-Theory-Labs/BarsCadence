'use strict';

import { Duration } from "@barscadence/barsdatamodels";
import { EngineInputError } from "../errors";

/**
 * The engine measures time in ticks at 480 per quarter note. That divides
 * evenly into sixteenths (120), eighth triplets (160), sixteenth triplets
 * (80) and thirty-seconds (60), so every subdivision the engine uses is an
 * integer and no rounding happens before the file is written.
 */
export const PPQ = 480;
export const WHOLE_TICKS = PPQ * 4;
export const EIGHTH_TICKS = PPQ / 2;
export const SIXTEENTH_TICKS = PPQ / 4;

/** Ticks that model durations written in the legacy 128-per-quarter tick unit used. */
const LEGACY_PPQ = 128;

export function eighthNotesToTicks(eighthNotes: number): number {
    return Math.round(eighthNotes * EIGHTH_TICKS);
}

/** The ticks in one duration token of the composition model, such as "4", "d8", "8t" or "T64". */
export function durationToTicks(duration: Duration): number {
    if (duration.startsWith("T")) {
        const legacyTicks = Number(duration.slice(1));
        if (!Number.isFinite(legacyTicks)) {
            throw new EngineInputError(`bad duration ${duration}`);
        }
        return Math.round(legacyTicks * PPQ / LEGACY_PPQ);
    }

    let text: string = duration;
    let multiplier = 1;
    if (text.startsWith("dd")) {
        multiplier = 1.75;
        text = text.slice(2);
    } else if (text.startsWith("d")) {
        multiplier = 1.5;
        text = text.slice(1);
    }
    if (text.endsWith("t")) {
        multiplier *= 2 / 3;
        text = text.slice(0, -1);
    }

    const base = Number(text);
    if (![1, 2, 4, 8, 16, 32, 64].includes(base)) {
        throw new EngineInputError(`bad duration ${duration}`);
    }

    return Math.round(WHOLE_TICKS / base * multiplier);
}

export function durationsToTicks(durations: Duration[] | Duration): number {
    const list = Array.isArray(durations) ? durations : [durations];
    let total = 0;
    for (const duration of list) {
        total += durationToTicks(duration);
    }
    return total;
}
