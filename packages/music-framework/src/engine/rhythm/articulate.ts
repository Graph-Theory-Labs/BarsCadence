'use strict';

import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { Meter } from "../timeline/Meter";
import { clampLevel } from "./onsets";

/** How long a note rings for a legato level: from a quarter of the gap to the whole of it. */
export function legatoFactor(legato: unknown): number {
    return 0.25 + 0.75 * ((clampLevel(legato, 7) - 1) / 9);
}

/**
 * Each onset lasts until the next one, scaled by legato, and never past the
 * limit given for it (the chord's end, the block's end).
 */
export function gapDurations(onsetTicks: number[], limits: number[], legato: unknown): number[] {
    const factor = legatoFactor(legato);
    return onsetTicks.map((tick, i) => {
        const next = i + 1 < onsetTicks.length ? onsetTicks[i + 1] : limits[i];
        const gap = Math.min(next, limits[i]) - tick;
        return Math.max(1, Math.round(gap * factor));
    });
}

/**
 * Velocity from where the note sits in the bar. Dynamics sets how far the
 * strong and weak positions are apart; at one they are nearly level.
 */
export function velocityFor(metricWeight: number, dynamics: unknown, scale: number = 1): number {
    const range = 0.5 * (clampLevel(dynamics, 5) / 10);
    const velocity = (0.8 + range * (metricWeight - 0.5)) * scale;
    return Math.max(0.05, Math.min(1, velocity));
}

import { Feel } from "@barscadence/barsdatamodels";

/**
 * Pushes the offbeat eighths late: to the triplet position for swing, a
 * little past it for shuffle. Notes are shortened so they still end where
 * they did. A note that humanizing nudged a few ticks off the offbeat is
 * still an offbeat and moves with it. Applied to every part of the song
 * at once, after everything has been generated on the grid. Only meters
 * counted in quarters swing.
 */
export function applyFeel(events: NoteEvent[], meter: Meter, feel: Feel): NoteEvent[] {
    // Swing is a quarter-note meter's idea; 6/8 and 12/8 already go in threes.
    if (feel === "straight" || meter.beatUnit !== 4) {
        return events;
    }
    const shift = Math.round(meter.beatTicks * (feel === "swing" ? 1 / 6 : 0.2));
    const offbeat = (meter.stepsPerBeat / 2) * meter.stepTicks;
    const tolerance = meter.stepTicks / 4;

    return events.map((event) => {
        const position = ((event.tick % meter.beatTicks) + meter.beatTicks) % meter.beatTicks;
        if (Math.abs(position - offbeat) > tolerance) {
            return event;
        }
        return {
            ...event,
            tick: event.tick + shift,
            durationTicks: Math.max(1, event.durationTicks - shift),
        };
    });
}

/**
 * Small seeded wobble in timing and loudness. Downbeats keep their time so
 * the bar line stays where it is.
 */
export function humanize(events: NoteEvent[], meter: Meter, rng: Rng, tickJitter: number = 6,
    velocityJitter: number = 0.05): NoteEvent[] {
    return events.map((event) => {
        const onBarLine = event.tick % meter.barTicks === 0;
        const tick = onBarLine ? event.tick : Math.max(0, event.tick + Math.round(rng.range(-tickJitter, tickJitter)));
        const velocity = Math.max(0.05, Math.min(1, event.velocity + rng.range(-velocityJitter, velocityJitter)));
        return { ...event, tick, velocity };
    });
}
