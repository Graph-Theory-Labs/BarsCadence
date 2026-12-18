'use strict';

import { Rng } from "../random/Rng";
import { BendEvent, NoteEvent } from "../score/Score";
import { PPQ } from "../time/Ticks";
import { Meter } from "../timeline/Meter";

/**
 * How a line bends its notes, which a player does with the string or the
 * breath rather than with new notes: written as MIDI pitch bend, so the
 * whole instrument bends together, as it does on a single line.
 *
 * - none: every note at its pitch.
 * - vibrato: a long note, once it has sounded a while, wavers a quarter
 *   of a semitone either way, easing in.
 * - bends: vibrato, and a note on a beat reached from below, bent up from
 *   a semitone under, the way a guitarist or singer scoops into it.
 */
export type Bends = "none" | "vibrato" | "bends";

export const BENDS: Bends[] = ["none", "vibrato", "bends"];

/** Vibrato: its rate in cycles a second, its depth in semitones either way, and how long it takes to ease in. */
const VIBRATO_HZ = 5.5;
const VIBRATO_DEPTH = 0.25;
const VIBRATO_EASE_SECONDS = 0.3;

/** A note wavers only once it is this long, and starts to only after this share of it has sounded. */
const VIBRATO_MIN_SECONDS = 0.4;
const VIBRATO_DELAY = 0.35;

/** Points a vibrato cycle is written in. */
const VIBRATO_POINTS = 8;

/** A scoop: how far under the note it starts, how long it takes to reach it, and how often a note gets one. */
const SCOOP_SEMITONES = 1;
const SCOOP_SECONDS = 0.09;
const SCOOP_POINTS = 6;
const SCOOP_CHANCE = 0.45;

/**
 * The pitch bend a line plays, in the line's own ticks: every bent note
 * returns to its pitch by its end, and nothing is written for a note left
 * alone. Notes starting together (an octave doubling) bend as one. Seconds
 * are counted at the section's tempo.
 */
export function bendsFor(events: NoteEvent[], style: Bends, meter: Meter, bpm: number, rng: Rng): BendEvent[] {
    if (style === "none" || events.length === 0) {
        return [];
    }
    const ticksPerSecond = (bpm / 60) * PPQ;
    const onsets = [...new Set(events.map((event) => event.tick))].sort((a, b) => a - b);
    const bends: BendEvent[] = [];

    onsets.forEach((tick, i) => {
        const notes = events.filter((event) => event.tick === tick);
        const top = notes.reduce((best, note) => (note.pitch > best.pitch ? note : best));
        const end = Math.min(tick + top.durationTicks, onsets[i + 1] ?? Number.POSITIVE_INFINITY);
        const length = end - tick;
        const before = i > 0 ? events.filter((event) => event.tick === onsets[i - 1]) : [];
        const fromBelow = before.length > 0 && Math.max(...before.map((note) => note.pitch)) < top.pitch;
        let bent = false;

        const scoopTicks = Math.round(SCOOP_SECONDS * ticksPerSecond);
        if (style === "bends" && tick % meter.beatTicks === 0 && fromBelow && length > 2 * scoopTicks
            && rng.child(`scoop:${i}`).next() < SCOOP_CHANCE) {
            for (let k = 0; k <= SCOOP_POINTS; k++) {
                bends.push({ tick: tick + Math.round(k * scoopTicks / SCOOP_POINTS), semitones: -SCOOP_SEMITONES * (1 - k / SCOOP_POINTS) });
            }
            bent = true;
        }

        const seconds = length / ticksPerSecond;
        if (seconds >= VIBRATO_MIN_SECONDS) {
            const start = tick + Math.max(Math.round(length * VIBRATO_DELAY), bent ? scoopTicks : 0);
            const period = ticksPerSecond / VIBRATO_HZ;
            const step = Math.max(1, Math.round(period / VIBRATO_POINTS));
            for (let at = start; at < end - step; at += step) {
                const eased = Math.min(1, (at - start) / (VIBRATO_EASE_SECONDS * ticksPerSecond));
                const semitones = VIBRATO_DEPTH * eased * Math.sin(2 * Math.PI * (at - start) / period);
                bends.push({ tick: at, semitones: Math.round(semitones * 1000) / 1000 });
            }
            bent = true;
        }

        // Back to the note's own pitch before the next one starts.
        if (bent) {
            bends.push({ tick: Math.max(tick, end - 1), semitones: 0 });
        }
    });
    return bends;
}
