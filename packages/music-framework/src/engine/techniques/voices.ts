'use strict';

import { IntentOptions, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { centerOf } from "../pitch/register";
import { PitchSpace } from "../pitch/space";
import { ChoraleSlot, voiceChorale, voiceRanges } from "../pitch/counterpoint";
import { legatoFactor, velocityFor } from "../rhythm/articulate";
import { clampLevel } from "../rhythm/onsets";
import { closingBars } from "../melody/phrasing";
import { metricWeight } from "../timeline/Meter";
import { EIGHTH_TICKS } from "../time/Ticks";
import { BuildContext, Technique } from "./Technique";

const REGISTER_OFFSET: Record<string, number> = { low: -7, mid: 0, high: 7 };

/** Motion from which a chord held a bar or more is re-voiced at every bar, and from which at every half bar too. */
const REVOICE_BARS = 4;
const REVOICE_HALVES = 6;

/** Motion from which thirds are filled with passing tones, and from which a voice may be suspended into the next chord. */
const PASSING_FROM = 4;
const SUSPEND_FROM = 7;

/** A note as a voice sings it, before legato: its voice, pitch, and span. */
interface Sung {
    voice: number;
    pitch: number;
    start: number;
    end: number;
    /** A passing tone or a suspension's resolution: sung a little softer. */
    light: boolean;
}

/**
 * Three or four voices, each its own line, led by the rules of
 * counterpoint (see voiceChorale): no parallel fifths or octaves, the
 * leading tone rising and a seventh falling, the outer voices in contrary
 * motion where they can, common tones held, and at a phrase's close the
 * top voice on the root.
 *
 * Motion sets how much the voices do between the chords. Low, a chorale:
 * every voice changes with the chord and holds. From 4 a chord held a bar
 * or more is re-voiced each bar (each half bar from 6), some voice moving
 * each time, and a voice moving a third passes through the step between
 * on the last eighth before the change. From 7 an upper voice falling by
 * step into a chord where its old note clashes holds that note into the
 * chord and resolves it half way, a suspension.
 */
export const voices: Technique = {
    id: RhythmTechnique.VOICES,
    intentType: MusicIntent.RHYTHM,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const { timeline } = context;
        const { meter } = timeline;
        const gamut = context.gamut!;
        const count: 3 | 4 = options.voices === "3" ? 3 : 4;
        const motion = clampLevel(options.motion, 3);
        const center = centerOf(gamut) + (REGISTER_OFFSET[String(options.register)] ?? 0);
        const ranges = voiceRanges(count, center, gamut);

        // The chords under the block, each held a bar or more cut at its bars (or half bars) when the voices are to move.
        const closing = closingBars(timeline, Math.floor(context.startTick / meter.barTicks),
            Math.ceil((context.endTick - context.startTick) / meter.barTicks) + 1);
        const half = meter.pulses.find((pulse) => metricWeight(meter, pulse) === 0.75);
        const spans: { start: number; end: number; slot: ChoraleSlot }[] = [];
        for (const harmony of timeline.harmonies) {
            const start = Math.max(harmony.startTick, context.startTick);
            const end = Math.min(harmony.endTick, context.endTick);
            if (end <= start) {
                continue;
            }
            const cuts = new Set<number>([start]);
            for (let bar = Math.ceil(start / meter.barTicks) * meter.barTicks; bar < end; bar += meter.barTicks) {
                if (motion >= REVOICE_BARS && bar > start && end - start >= meter.barTicks) {
                    cuts.add(bar);
                }
                const middle = bar + (half ?? 0) * meter.stepTicks;
                if (motion >= REVOICE_HALVES && half !== undefined && middle > start && middle < end) {
                    cuts.add(middle);
                }
            }
            const points = [...cuts].sort((a, b) => a - b);
            points.forEach((at, i) => {
                const until = points[i + 1] ?? end;
                const lastBar = Math.floor((until - 1) / meter.barTicks);
                spans.push({ start: at, end: until, slot: {
                    harmony,
                    cadence: closing.has(lastBar) && until === end && timeline.phraseEndsAt(Math.ceil(until / meter.barTicks) * meter.barTicks),
                    continues: i > 0,
                } });
            });
        }
        if (spans.length === 0) {
            return [];
        }
        const chorale = voiceChorale(spans.map((span) => span.slot), ranges, gamut, rng.child("chorale"));

        // Each voice's notes: a common tone held on, a changed one sung afresh.
        const sung: Sung[] = [];
        for (let voice = 0; voice < count; voice++) {
            spans.forEach((span, s) => {
                const pitch = chorale[s][voice];
                if (pitch === undefined) {
                    return;
                }
                const held = [...sung].reverse().find((note) => note.voice === voice);
                if (held && held.pitch === pitch && held.end === span.start) {
                    held.end = span.end;
                } else {
                    sung.push({ voice, pitch, start: span.start, end: span.end, light: false });
                }
            });
        }

        const figures = rng.child("figures");
        const byVoice = (voice: number) => sung.filter((note) => note.voice === voice).sort((a, b) => a.start - b.start);
        for (let voice = 0; voice < count; voice++) {
            const line = byVoice(voice);
            line.slice(0, -1).forEach((note, i) => {
                const next = line[i + 1];
                if (next.start !== note.end) {
                    return;
                }
                const leap = next.pitch - note.pitch;
                const roll = figures.child(`${voice}:${note.start}`).next();
                const harmony = timeline.harmonyAt(note.start);
                const space = new PitchSpace(harmony.key.pitchClasses.concat(harmony.chord.pitchClasses));
                const upper = voice > 0;
                const clashes = !timeline.harmonyAt(next.start).chord.pitchClasses.includes(note.pitch % 12);
                // A suspension: an upper voice keeps its note into the next chord, where it clashes, and falls to its own half way.
                if (motion >= SUSPEND_FROM && upper && (leap === -1 || leap === -2) && clashes && next.end - next.start >= 2 * EIGHTH_TICKS
                    && roll < (motion - 6) / 6) {
                    const resolve = next.start + Math.round((next.end - next.start) / 2 / EIGHTH_TICKS) * EIGHTH_TICKS;
                    note.end = resolve;
                    next.start = resolve;
                    next.light = true;
                    return;
                }
                // A passing tone: a voice moving a third passes through the step between on the last eighth.
                if (motion >= PASSING_FROM && Math.abs(leap) >= 3 && Math.abs(leap) <= 4 && note.end - note.start >= 2 * EIGHTH_TICKS
                    && roll < (motion - 3) / 7) {
                    const passing = space.step(note.pitch, leap > 0 ? 1 : -1);
                    if (passing !== next.pitch && Math.sign(passing - note.pitch) === Math.sign(leap)) {
                        const at = note.end - EIGHTH_TICKS;
                        sung.push({ voice, pitch: passing, start: at, end: note.end, light: true });
                        note.end = at;
                    }
                }
            });
        }

        const factor = legatoFactor(options.legato);
        return sung
            .filter((note) => note.end > note.start)
            .sort((a, b) => a.start - b.start || a.pitch - b.pitch)
            .map((note) => {
                const weight = timeline.stepAt(note.start)?.metricWeight ?? 0.25;
                // The top voice sings a little over the others, as a line the ear follows.
                const scale = (note.light ? 0.8 : 1) * (note.voice === count - 1 ? 1 : 0.9);
                return { tick: note.start, durationTicks: Math.max(1, Math.round((note.end - note.start) * factor)), pitch: note.pitch,
                    velocity: velocityFor(weight, options.dynamics, scale) };
            });
    },
};
