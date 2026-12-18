'use strict';

import { IntentOptions, MelodyTechnique, MusicIntent } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { centerOf, Gamut } from "../pitch/register";
import { PitchSpace } from "../pitch/space";
import { doubleOctaves } from "../pitch/double";
import { legatoFactor, velocityFor } from "../rhythm/articulate";
import { answerBars, closingBars } from "../melody/phrasing";
import { Timeline } from "../timeline/Timeline";
import { EIGHTH_TICKS } from "../time/Ticks";
import { BuildContext, Technique } from "./Technique";

const REGISTER_OFFSET: Record<string, number> = { low: -9, mid: 0, high: 9 };

/** The longest a response runs, in bars: a call of two bars gets an answer of two at most. */
const LONGEST_BARS = 2;

/**
 * A riff's rhythm, in eighths from the start of its gap, and its shape, in
 * steps through the chord's tones from its first note. One is chosen for
 * the block and played in every gap, as a horn section answers with the
 * same figure each time.
 */
const RIFFS: { eighths: number[]; shape: number[] }[] = [
    { eighths: [0, 1, 2], shape: [0, 1, 2] },
    { eighths: [0, 2, 3], shape: [0, -1, 0] },
    { eighths: [1, 2], shape: [1, 0] },
    { eighths: [0, 1, 3], shape: [2, 1, 0] },
    { eighths: [0, 3], shape: [0, 2] },
    { eighths: [0, 1, 2, 3], shape: [0, 1, 0, -1] },
];

/** The narrowest band an echo is placed in, in semitones: eleven holds one of every pitch class. */
const ECHO_BAND_SPAN = 11;

/** A stretch of the block the call leaves open. */
interface Gap {
    start: number;
    end: number;
}

/**
 * A part that answers the melody: it plays where the lines already in the
 * section leave a gap, a beat or more with no note starting, and is silent
 * while they sing.
 *
 * - Echo: what the call just sang, repeated into the gap after it, its
 *   rhythm kept and its contour moved onto the chord under the answer, as a
 *   choir answers a leader.
 * - Riff: one short figure of its own, chosen for the block, played into
 *   every gap and moved onto its chord, as a horn section punches between a
 *   singer's lines.
 *
 * Trading halves (the default), the melody leaves it the second half of
 * each phrase, singing only the call, and it answers there. Answering
 * phrase ends, it plays only in the gaps the melody leaves that reach a
 * phrase's closing bar; answering every gap, in all of them. With no lines to
 * answer it answers an implied call: the second half of every other bar.
 */
export const response: Technique = {
    id: MelodyTechnique.RESPONSE,
    intentType: MusicIntent.LEAD,
    order: 2,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const { timeline } = context;
        const gamut = context.gamut!;
        const center = Math.min(gamut.high - 6, Math.max(gamut.low + 6, centerOf(gamut) + 2 + (REGISTER_OFFSET[String(options.register)] ?? 0)));
        const band: Gamut = { low: Math.max(gamut.low, center - 8), high: Math.min(gamut.high, center + 8) };
        const call = topLine(context.occupancy.leadNotes(0, timeline.lengthTicks, context.instrument.instrumentId));
        const answers = options.answers === "gaps" || options.answers === "phrases" ? options.answers : "halves";
        const gaps = gapsIn(call, context, answers);

        const echo = options.style === "echo";
        const riff = RIFFS[rng.child("riff").int(RIFFS.length)];
        const events: NoteEvent[] = [];
        let previous: number | null = null;
        for (const gap of gaps) {
            const answer: NoteEvent[] = echo && call.length > 0 ? echoInto(gap, call, gamut, timeline, previous) : riffInto(gap, riff, band, timeline, previous);
            if (answer.length > 0) {
                previous = answer[answer.length - 1].pitch;
            }
            events.push(...answer);
        }

        const factor = legatoFactor(options.legato);
        const played = events.map((event, i) => ({
            ...event,
            durationTicks: Math.max(1, Math.round(event.durationTicks * factor)),
            velocity: velocityFor(timeline.stepAt(event.tick)?.metricWeight ?? 0.25, options.dynamics, i === 0 || events[i - 1].tick + events[i - 1].durationTicks < event.tick ? 1 : 0.9),
        }));
        return doubleOctaves(played, options.double, gamut);
    },
};

/** The call as one line: its top note wherever notes start together. */
function topLine(notes: NoteEvent[]): NoteEvent[] {
    const byTick = new Map<number, NoteEvent>();
    for (const note of notes) {
        const known = byTick.get(note.tick);
        if (!known || note.pitch > known.pitch) {
            byTick.set(note.tick, note);
        }
    }
    return [...byTick.values()].sort((a, b) => a.tick - b.tick);
}

/**
 * Where the call leaves room, inside the block: every run of a beat or more
 * with no note of the call starting, cut to two bars, beginning on the
 * eighth after the call's last onset so the answer never starts with it.
 * Answering phrase ends keeps only the runs reaching a phrase's closing
 * bar. With no call at all, the second half of every other bar.
 */
function gapsIn(call: NoteEvent[], context: BuildContext, answers: "halves" | "phrases" | "gaps"): Gap[] {
    const { timeline } = context;
    const { meter } = timeline;
    const firstBar = Math.floor(context.startTick / meter.barTicks);
    const barCount = Math.ceil((context.endTick - context.startTick) / meter.barTicks) + 1;
    if (call.filter((note) => note.tick >= context.startTick && note.tick < context.endTick).length === 0) {
        const gaps: Gap[] = [];
        for (let bar = firstBar + 1; bar < firstBar + barCount; bar += 2) {
            const start = Math.max(context.startTick, bar * meter.barTicks + Math.floor(meter.barTicks / 2 / EIGHTH_TICKS) * EIGHTH_TICKS);
            const end = Math.min(context.endTick, (bar + 1) * meter.barTicks);
            if (end - start >= EIGHTH_TICKS * 2) {
                gaps.push({ start, end });
            }
        }
        return gaps;
    }

    if (answers === "halves") {
        // The bars the melody leaves, run by run.
        const traded = [...answerBars(timeline, [{ startTick: context.startTick, endTick: context.endTick }])].sort((a, b) => a - b);
        const gaps: Gap[] = [];
        for (const bar of traded) {
            const last = gaps[gaps.length - 1];
            if (last && last.end === bar * meter.barTicks) {
                last.end += meter.barTicks;
            } else {
                gaps.push({ start: bar * meter.barTicks, end: (bar + 1) * meter.barTicks });
            }
        }
        return gaps;
    }

    const onsets = call.map((note) => note.tick);
    const closing = closingBars(timeline, firstBar, barCount);
    const gaps: Gap[] = [];
    const boundaries = [context.startTick, ...onsets.filter((tick) => tick > context.startTick && tick < context.endTick), context.endTick];
    for (let i = 0; i + 1 < boundaries.length; i++) {
        // After a call note, the answer waits an eighth; at the block's start it waits for nothing.
        const after = i === 0 && !onsets.includes(context.startTick) ? boundaries[i] : boundaries[i] + EIGHTH_TICKS;
        const start = Math.ceil(after / EIGHTH_TICKS) * EIGHTH_TICKS;
        const end = Math.min(boundaries[i + 1], start + LONGEST_BARS * meter.barTicks);
        if (end - start < meter.beatTicks) {
            continue;
        }
        const bars = [Math.floor(start / meter.barTicks), Math.floor((end - 1) / meter.barTicks)];
        if (answers === "phrases" && !bars.some((bar) => closing.has(bar)) && !timeline.phraseEndsAt(Math.ceil(end / meter.barTicks) * meter.barTicks)) {
            continue;
        }
        gaps.push({ start, end });
    }
    return gaps;
}

function spaceAt(timeline: Timeline, tick: number): PitchSpace {
    const harmony = timeline.harmonyAt(tick);
    return new PitchSpace(harmony.key.pitchClasses.concat(harmony.chord.pitchClasses));
}

/** The chord tone nearest a pitch inside the band. */
function nearestChordTone(timeline: Timeline, tick: number, pitch: number, band: Gamut): number {
    return new PitchSpace(timeline.harmonyAt(tick).chord.pitchClasses).nearest(pitch, band.low, band.high);
}

/**
 * The call's last notes, as many as fit, sung again from the gap's start
 * in the call's own register (as far as the instrument goes):
 * the first on the chord tone nearest where it was (or where the last
 * answer ended), the rest the same distance from it as they were, each on
 * the nearest step of the key and chord under it.
 */
function echoInto(gap: Gap, call: NoteEvent[], gamut: Gamut, timeline: Timeline, previous: number | null): NoteEvent[] {
    const length = gap.end - gap.start;
    const source = call.filter((note) => note.tick < gap.start && note.tick >= gap.start - length - EIGHTH_TICKS);
    if (source.length === 0) {
        return [];
    }
    // The echo sings where the call sang, as far as the instrument allows.
    const pitches = source.map((note) => note.pitch);
    const band = { low: Math.max(gamut.low, Math.min(...pitches) - 2), high: Math.min(gamut.high, Math.max(...pitches) + 2) };
    if (band.low > band.high) {
        return [];
    }
    // A call at the edge of the instrument leaves a band of a few semitones, which may hold no tone of the chord
    // under the answer; the nearest one is then outside the instrument. Widened to an octave less a semitone,
    // away from the edge, the band holds every pitch class, as far as the instrument has them.
    const short = ECHO_BAND_SPAN - (band.high - band.low);
    if (short > 0) {
        const up = Math.min(gamut.high - band.high, short);
        band.high += up;
        band.low = Math.max(gamut.low, band.low - (short - up));
    }
    const shift = gap.start - source[0].tick;
    const anchor = nearestChordTone(timeline, gap.start, previous ?? source[0].pitch, band);
    const notes: NoteEvent[] = [];
    for (const note of source) {
        const tick = note.tick + shift;
        if (tick >= gap.end) {
            break;
        }
        const wanted = anchor + (note.pitch - source[0].pitch);
        const pitch = notes.length === 0 ? anchor : spaceAt(timeline, tick).nearest(wanted, band.low, band.high);
        notes.push({ tick, durationTicks: Math.min(note.durationTicks, gap.end - tick), pitch, velocity: note.velocity });
    }
    return notes;
}

/**
 * The block's riff in a gap, once a bar: its eighths that fit, on the
 * chord's tones, stepping by its shape from a first tone near the last
 * answer.
 */
function riffInto(gap: Gap, riff: { eighths: number[]; shape: number[] }, band: Gamut, timeline: Timeline, previous: number | null): NoteEvent[] {
    const notes: NoteEvent[] = [];
    const { barTicks } = timeline.meter;
    for (let from = gap.start; from < gap.end; from += barTicks) {
        notes.push(...riffOnce({ start: from, end: Math.min(gap.end, from + barTicks) }, riff, band, timeline, notes.length > 0 ? notes[0].pitch : previous));
    }
    return notes;
}

function riffOnce(gap: Gap, riff: { eighths: number[]; shape: number[] }, band: Gamut, timeline: Timeline, previous: number | null): NoteEvent[] {
    const notes: NoteEvent[] = [];
    const start = nearestChordTone(timeline, gap.start, previous ?? Math.round((band.low + band.high) / 2 + 3), band);
    riff.eighths.forEach((eighth, k) => {
        const tick = gap.start + eighth * EIGHTH_TICKS;
        if (tick >= gap.end) {
            return;
        }
        const tones = new PitchSpace(timeline.harmonyAt(tick).chord.pitchClasses);
        let pitch = tones.nearest(start, band.low, band.high);
        const steps = riff.shape[k] ?? 0;
        for (let s = 0; s < Math.abs(steps); s++) {
            const next = tones.step(pitch, steps > 0 ? 1 : -1);
            if (next >= band.low && next <= band.high) {
                pitch = next;
            }
        }
        const nextTick = riff.eighths[k + 1] !== undefined ? gap.start + riff.eighths[k + 1] * EIGHTH_TICKS : gap.end;
        notes.push({ tick, durationTicks: Math.max(1, Math.min(nextTick, gap.end) - tick), pitch, velocity: 0.8 });
    });
    return notes;
}
