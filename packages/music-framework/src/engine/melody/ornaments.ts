'use strict';

import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { Gamut } from "../pitch/register";
import { PitchSpace } from "../pitch/space";
import { Timeline } from "../timeline/Timeline";

/**
 * How a line decorates its notes, written as notes so a file exported to a
 * DAW carries them too.
 *
 * - none: the notes as the line chose them.
 * - classical: a long note on a beat trilled with the note above, ending
 *   on the note; a note of a beat or so turned (above, the note, below,
 *   the note); a shorter note on a strong beat given a mordent (the note,
 *   the one below, the note).
 * - folk: a quick flick from the note above into a note on a beat, and a
 *   repeated note cut, a grace from above splitting it from the one
 *   before, as a fiddle or whistle does.
 * - slides: a note on a beat after a rest slid into from a semitone below,
 *   and a long note that ends a phrase falling away by semitones, as a
 *   guitar or a singer does.
 */
export type Ornaments = "none" | "classical" | "folk" | "slides";

export const ORNAMENTS: Ornaments[] = ["none", "classical", "folk", "slides"];

/** Ticks (at 480 a quarter) of a grace note, and of each note of a trill, turn or mordent. */
const GRACE_TICKS = 40;
const FIGURE_TICKS = 60;

/** How often each figure is played where it could be. */
const CHANCE = {
    trill: 0.45,
    turn: 0.3,
    mordent: 0.25,
    flick: 0.3,
    cut: 0.7,
    slide: 0.6,
    fall: 0.5,
};

/** A grace note is this much softer than the note it leads into. */
const GRACE_VELOCITY = 0.75;

/**
 * The line with its ornaments. A figure lives inside its note's own time:
 * a trill, turn or mordent divides the note, and a grace note, slide or
 * cut takes its time from the end of the note before, never from the
 * beat. Neighbors are steps in the key and the chord under the note, and
 * a figure that would leave the instrument's range is not played. The
 * notes of a chord (several at one tick) are left alone.
 */
export function ornamentLine(events: NoteEvent[], style: Ornaments, timeline: Timeline, gamut: Gamut, rng: Rng): NoteEvent[] {
    if (style === "none" || events.length === 0) {
        return events;
    }
    const { beatTicks } = timeline.meter;
    const inRange = (pitch: number) => pitch >= gamut.low && pitch <= gamut.high;
    const spaceAt = (tick: number) => {
        const harmony = timeline.harmonyAt(tick);
        return new PitchSpace(harmony.key.pitchClasses.concat(harmony.chord.pitchClasses));
    };
    const chordTicks = new Set(events.filter((event, i) => events.some((other, j) => j !== i && other.tick === event.tick)).map((event) => event.tick));

    const out: NoteEvent[] = [];
    events.forEach((note, i) => {
        const previous = out[out.length - 1];
        const roll = rng.child(i);
        const onBeat = note.tick % beatTicks === 0;
        const step = timeline.stepAt(note.tick);
        const strong = (step?.metricWeight ?? 0) >= 0.75;
        if (chordTicks.has(note.tick)) {
            out.push(note);
            return;
        }
        const space = spaceAt(note.tick);
        const above = space.step(note.pitch, 1);
        const below = space.step(note.pitch, -1);
        // Room before the note: the gap after the note before it, or the note before it shortened to make one.
        const graceRoom = (ticks: number) => previous === undefined
            ? false
            : previous.tick + GRACE_TICKS <= note.tick - ticks;
        const takeGrace = (pitches: number[]) => {
            const start = note.tick - GRACE_TICKS * pitches.length;
            if (previous.tick + previous.durationTicks > start) {
                previous.durationTicks = Math.max(1, start - previous.tick);
            }
            pitches.forEach((pitch, k) => out.push({ tick: start + k * GRACE_TICKS, durationTicks: GRACE_TICKS, pitch,
                velocity: note.velocity * GRACE_VELOCITY }));
        };
        const divide = (pitches: number[], ticks: number) => {
            pitches.forEach((pitch, k) => out.push({ tick: note.tick + k * ticks, durationTicks: ticks, pitch,
                velocity: k === 0 ? note.velocity : note.velocity * GRACE_VELOCITY }));
            const used = pitches.length * ticks;
            out.push({ ...note, tick: note.tick + used, durationTicks: note.durationTicks - used, velocity: note.velocity * GRACE_VELOCITY });
        };

        switch (style) {
            case "classical": {
                if (onBeat && note.durationTicks >= 2 * beatTicks && inRange(above) && roll.next() < CHANCE.trill) {
                    // A trill over the note's first two thirds, starting on the note, then the note held.
                    const count = Math.floor((note.durationTicks * 2 / 3) / FIGURE_TICKS / 2) * 2;
                    divide(Array.from({ length: count }, (_, k) => (k % 2 === 0 ? note.pitch : above)), FIGURE_TICKS);
                    return;
                }
                if (onBeat && note.durationTicks >= beatTicks && note.durationTicks > 5 * FIGURE_TICKS && inRange(above) && inRange(below)
                    && roll.next() < CHANCE.turn) {
                    divide([above, note.pitch, below], FIGURE_TICKS);
                    return;
                }
                if (strong && note.durationTicks > 3 * FIGURE_TICKS && inRange(below) && roll.next() < CHANCE.mordent) {
                    divide([note.pitch, below], FIGURE_TICKS / 1.5);
                    return;
                }
                break;
            }
            case "folk": {
                const repeated = previous !== undefined && previous.pitch === note.pitch;
                if (repeated && inRange(above) && graceRoom(GRACE_TICKS) && roll.next() < CHANCE.cut) {
                    takeGrace([above]);
                } else if (onBeat && !repeated && inRange(above) && graceRoom(GRACE_TICKS) && roll.next() < CHANCE.flick) {
                    takeGrace([above]);
                }
                break;
            }
            case "slides": {
                const afterRest = previous !== undefined && previous.tick + previous.durationTicks < note.tick;
                if (onBeat && afterRest && inRange(note.pitch - 1) && graceRoom(GRACE_TICKS) && roll.next() < CHANCE.slide) {
                    takeGrace([note.pitch - 1]);
                }
                const phraseEnd = timeline.phraseEndsAt(Math.ceil((note.tick + note.durationTicks) / timeline.meter.barTicks) * timeline.meter.barTicks);
                if (note.durationTicks >= 1.5 * beatTicks && phraseEnd && inRange(note.pitch - 3) && roll.child("fall").next() < CHANCE.fall) {
                    // The note held for three quarters of its length, then falling away a semitone at a time.
                    const held = Math.round(note.durationTicks * 0.75);
                    out.push({ ...note, durationTicks: held });
                    for (let k = 1; k <= 3; k++) {
                        out.push({ tick: note.tick + held + (k - 1) * FIGURE_TICKS, durationTicks: FIGURE_TICKS, pitch: note.pitch - k,
                            velocity: note.velocity * Math.pow(GRACE_VELOCITY, k) });
                    }
                    return;
                }
                break;
            }
        }
        out.push(note);
    });
    return out.filter((event) => event.durationTicks > 0).sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
}
