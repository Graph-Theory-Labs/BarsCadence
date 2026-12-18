'use strict';

import { NoteEvent } from "../score/Score";
import { Gamut } from "./register";

/** How much softer a doubling note is than the note it doubles: under it, not beside it. */
const DOUBLE_VELOCITY = 0.82;

/**
 * A line doubled in octaves, the way a section is made bigger without a
 * second part writing its own notes: strings over a brass line, a bass with
 * its octave, a synth stacked on itself. A doubling note that would fall
 * outside the instrument's range is left out rather than folded back, so
 * the doubling thins at the ends of the range instead of turning into a
 * different line. Anything but "up", "down" or "both" leaves the line alone.
 */
/**
 * The doubling that keeps the most of a line inside the gamut, an octave
 * up or down (up on a tie), for a line doubled wherever it has the room.
 */
export function roomiestDoubling(events: NoteEvent[], gamut: Gamut): "up" | "down" {
    const fits = (shift: number) => events.filter((event) => event.pitch + shift >= gamut.low && event.pitch + shift <= gamut.high).length;
    return fits(-12) > fits(12) ? "down" : "up";
}

export function doubleOctaves(events: NoteEvent[], mode: unknown, gamut: Gamut): NoteEvent[] {
    const shifts = mode === "up" ? [12] : mode === "down" ? [-12] : mode === "both" ? [12, -12] : [];
    if (shifts.length === 0) {
        return events;
    }

    const doubled: NoteEvent[] = [];
    for (const event of events) {
        doubled.push(event);
        for (const shift of shifts) {
            const pitch = event.pitch + shift;
            if (pitch >= gamut.low && pitch <= gamut.high) {
                doubled.push({ ...event, pitch, velocity: event.velocity * DOUBLE_VELOCITY });
            }
        }
    }
    return doubled.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
}
