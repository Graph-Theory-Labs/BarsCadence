'use strict';

import { NoteEvent } from "./Score";
import { Occupancy } from "../timeline/Occupancy";
import { Timeline } from "../timeline/Timeline";

export interface LineScoreParams {
    timeline: Timeline;
    occupancy: Occupancy;
    instrumentId: string;
    /** The share of notes on strong positions that should be chord tones. */
    chordToneTarget: number;
    /** The mean interval, in semitones, the line is meant to have. */
    meanIntervalTarget: number;
    /** A line this one answers, for a counter melody: its pitch at a tick. Moving the same way as it costs a little. */
    against?: (tick: number) => number | null;
}

export interface LineScore {
    total: number;
    clashes: number;
    chordToneRatio: number;
    meanInterval: number;
}

/**
 * How well a candidate line does what a line should: it stays out of
 * semitone clashes with what is already playing on the strong beats, it
 * lands on chord tones there, it moves about as much as asked, it does not
 * sit on one note, and it does not leap wildly. Lower is better.
 *
 * It is also judged as a phrase is: a leap turns back by step rather than
 * running on or leaping again; a note off the chord on a strong beat
 * resolves by step to one; each phrase of six notes or more climbs to one
 * peak, about three fifths of the way through, and does not strike it
 * over and over. A counter melody is also judged by how often it moves
 * the same way as the melody it answers. (A phrase's landing is a chord tone already, chosen so
 * when the line was realized; its last note may be a pickup into the
 * next phrase, which is rightly not.)
 */
export function scoreLine(events: NoteEvent[], params: LineScoreParams): LineScore {
    let clashes = 0;
    let strong = 0;
    let strongChordTones = 0;
    let intervalTotal = 0;
    let leaps = 0;
    let longestRun = 0;
    let run = 0;

    for (let i = 0; i < events.length; i++) {
        const event = events[i];
        const step = params.timeline.stepAt(event.tick);
        const isStrong = step !== undefined && step.metricWeight >= 0.5;

        if (isStrong) {
            strong++;
            if (step.harmony.chord.pitchClasses.includes(((event.pitch % 12) + 12) % 12)) {
                strongChordTones++;
            }
            for (const other of params.occupancy.soundingAt(event.tick, params.instrumentId)) {
                const interval = ((event.pitch - other) % 12 + 12) % 12;
                if (interval === 1 || interval === 11) {
                    clashes++;
                } else if (interval === 6) {
                    clashes += 0.25;
                }
            }
        }

        if (i > 0) {
            const distance = Math.abs(event.pitch - events[i - 1].pitch);
            intervalTotal += distance;
            if (distance > 9) {
                leaps++;
            }
            run = distance === 0 ? run + 1 : 0;
            longestRun = Math.max(longestRun, run);
        }
    }

    const chordToneRatio = strong > 0 ? strongChordTones / strong : 1;
    const meanInterval = events.length > 1 ? intervalTotal / (events.length - 1) : 0;
    const pitches = events.map((event) => event.pitch);
    const spread = events.length > 0 ? Math.max(...pitches) - Math.min(...pitches) : 0;

    let total = clashes * 3;
    total += phraseCost(events, params.timeline);
    if (params.against) {
        total += PARALLEL_MOTION * parallelMoves(events, params.against, params.timeline);
    }
    total += Math.max(0, params.chordToneTarget - chordToneRatio) * 10;
    total += Math.abs(meanInterval - params.meanIntervalTarget);
    total += leaps;
    total += Math.max(0, longestRun - 2);
    if (events.length > 4 && spread < 5) {
        total += 2;
    }

    return { total, clashes, chordToneRatio, meanInterval };
}

/** What the line's phrasing costs: unrecovered leaps, unresolved tension, a misplaced or hammered peak. */
function phraseCost(events: NoteEvent[], timeline: Timeline): number {
    // Notes starting together (a doubling) are one note of the line: its top.
    const line = [...new Map(events.map((event) => [event.tick, event])).values()]
        .map((event) => events.filter((other) => other.tick === event.tick).reduce((top, other) => (other.pitch > top.pitch ? other : top)))
        .sort((a, b) => a.tick - b.tick);
    const inChord = (event: NoteEvent) => timeline.harmonyAt(event.tick).chord.pitchClasses.includes(((event.pitch % 12) + 12) % 12);
    let cost = 0;

    line.forEach((event, i) => {
        const next = line[i + 1];
        if (!next) {
            return;
        }
        const leap = i > 0 ? event.pitch - line[i - 1].pitch : 0;
        const after = next.pitch - event.pitch;
        if (Math.abs(leap) >= LEAP && (Math.sign(after) === Math.sign(leap) || Math.abs(after) >= LEAP)) {
            cost += UNRECOVERED_LEAP;
        }
        const step = timeline.stepAt(event.tick);
        if (step && step.metricWeight >= 0.5 && !inChord(event) && (Math.abs(after) > 2 || !inChord(next))) {
            cost += UNRESOLVED_TENSION;
        }
    });

    const { barTicks } = timeline.meter;
    for (const phrase of timeline.phrases) {
        const start = phrase.startBar * barTicks;
        const end = start + phrase.length * barTicks;
        const notes = line.filter((event) => event.tick >= start && event.tick < end);
        if (notes.length < PEAK_MIN_NOTES) {
            continue;
        }
        const top = Math.max(...notes.map((event) => event.pitch));
        const peak = notes.find((event) => event.pitch === top)!;
        cost += PEAK_PLACEMENT * Math.abs((peak.tick - start) / (end - start) - PEAK_AT);
        cost += HAMMERED_PEAK * Math.max(0, notes.filter((event) => event.pitch === top).length - 2);
    }
    return cost;
}

/** On the beats, how often the line moves the same way as the line it answers. */
function parallelMoves(events: NoteEvent[], against: (tick: number) => number | null, timeline: Timeline): number {
    let moves = 0;
    let previous: { pitch: number; other: number } | null = null;
    for (const event of events) {
        const other = against(event.tick);
        if ((timeline.stepAt(event.tick)?.metricWeight ?? 0) < 0.5 || other === null) {
            continue;
        }
        if (previous && other !== previous.other && event.pitch !== previous.pitch
            && Math.sign(event.pitch - previous.pitch) === Math.sign(other - previous.other)) {
            moves++;
        }
        previous = { pitch: event.pitch, other };
    }
    return moves;
}

/** What a counter melody's move in the same direction as its melody costs. */
const PARALLEL_MOTION = 1;

/** A leap, in semitones: a fourth or more. */
const LEAP = 5;

/** Where in a phrase its peak belongs, and the fewest notes a phrase needs to be judged for one. */
const PEAK_AT = 0.62;
const PEAK_MIN_NOTES = 6;

/** What each fault of phrasing costs, in the units of the scorer's other terms (a clash costs 3). */
const UNRECOVERED_LEAP = 1.2;
const UNRESOLVED_TENSION = 1;
const PEAK_PLACEMENT = 3;
const HAMMERED_PEAK = 0.5;

/** The candidate with the lowest score; the first of any that tie. */
export function pickBest<T>(candidates: T[], score: (candidate: T) => number): T {
    let best = candidates[0];
    let bestScore = Number.POSITIVE_INFINITY;
    for (const candidate of candidates) {
        const value = score(candidate);
        if (value < bestScore) {
            best = candidate;
            bestScore = value;
        }
    }
    return best;
}
