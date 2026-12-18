'use strict';

import { IntentOptions, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { PPQ } from "../time/Ticks";
import { centerOf } from "../pitch/register";
import { voiceChord, widened } from "../pitch/voicing";
import { gapDurations, velocityFor } from "../rhythm/articulate";
import { closingBars } from "../melody/phrasing";
import { clampLevel, pickBarOnsets } from "../rhythm/onsets";
import { HarmonicContext } from "../timeline/Harmony";
import { landingStep } from "../timeline/Meter";
import { BuildContext, Technique } from "./Technique";

const REGISTER_OFFSET: Record<string, number> = { low: -9, mid: 0, high: 9 };

/**
 * The chords in a rhythm: one bar's pattern of hits chosen by density and
 * syncopation and repeated, plus a hit wherever the chord changes. Each
 * chord is close-voiced and led from the one before with as little
 * movement as possible, in the register asked for.
 *
 * Each letter of the section's form gets its own pattern: A as asked, a B
 * or C a step busier or sparser and a little more syncopated, so the
 * comping changes where the tune does and comes back with it.
 *
 * The last bar of each phrase is marked, as the melody's cadence is: the
 * pattern up to the landing beat and then the chord held; or, from
 * syncopation 5 up and when another phrase follows in the block, a push:
 * the next phrase's first chord an eighth early, tied over the bar line.
 */
export const chords: Technique = {
    id: RhythmTechnique.CHORDS,
    intentType: MusicIntent.RHYTHM,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const { meter } = context.timeline;
        const gamut = context.gamut!;
        const offset = REGISTER_OFFSET[String(options.register)] ?? 0;
        const center = Math.min(gamut.high - 9, Math.max(gamut.low + 10, centerOf(gamut) + offset));
        const band = { low: Math.max(gamut.low, center - 10), high: Math.min(gamut.high, center + 9) };

        // A pattern for each letter of the section's form: A's as asked, the others a step or two busier or
        // sparser and a little more syncopated, so a B phrase is comped differently and a return to A sounds like one.
        const density = clampLevel(options.density, 5);
        const syncopation = clampLevel(options.syncopation, 3);
        // Each contrasting letter takes the next shift in a seeded order, so a B and a C are comped differently too.
        const shiftRng = rng.child("contrast");
        const shifts = [-2, -1, 1, 2].filter((shift) => density + shift >= 1 && density + shift <= 10);
        for (let i = shifts.length - 1; i > 0; i--) {
            const j = shiftRng.int(i + 1);
            [shifts[i], shifts[j]] = [shifts[j], shifts[i]];
        }
        const patterns = new Map<string, Set<number>>();
        const patternFor = (letter: string): Set<number> => {
            let pattern = patterns.get(letter);
            if (!pattern) {
                const index = Number(letter);
                const shift = Number.isFinite(index) && index > 0 ? shifts[(index - 1) % shifts.length] : 0;
                pattern = new Set(pickBarOnsets(meter, shift === 0
                    ? { density, syncopation, anchorDownbeat: true }
                    : { density: density + shift, syncopation: Math.min(10, syncopation + 1 + ((index - 1) % 2)), anchorDownbeat: true },
                shift === 0 ? rng.child("pattern") : rng.child(`pattern:${letter}`)));
                patterns.set(letter, pattern);
            }
            return pattern;
        };

        const { timeline } = context;
        const steps = timeline.stepsBetween(context.startTick, context.endTick);
        if (steps.length === 0) {
            return [];
        }
        const firstBar = steps[0].bar;
        const closing = closingBars(timeline, firstBar, steps[steps.length - 1].bar - firstBar + 1);
        const landing = landingStep(meter);
        const pushes = syncopation >= 5;
        const eighthSteps = Math.max(1, Math.round(PPQ / 2 / meter.stepTicks));

        // Each hit, the chord it sounds, and the latest it may ring to.
        const hits: { tick: number; harmony: HarmonicContext; limit: number }[] = [];
        let pushedInto = -1;
        for (const step of steps) {
            const onPattern = patternFor(timeline.phraseAt(step.bar).letter).has(step.stepInBar) || step.isChordStart;
            if (step.bar === pushedInto && step.stepInBar === 0) {
                continue; // Tied over from the push.
            }
            if (!closing.has(step.bar)) {
                if (onPattern) {
                    hits.push({ tick: step.tick, harmony: step.harmony, limit: step.harmony.endTick });
                }
                continue;
            }
            const barEnd = step.tick + (meter.stepsPerBar - step.stepInBar) * meter.stepTicks;
            const next = barEnd < context.endTick ? timeline.harmonyAt(barEnd) : null;
            if (pushes && next) {
                const pushStep = meter.stepsPerBar - eighthSteps;
                if (step.stepInBar === pushStep) {
                    hits.push({ tick: step.tick, harmony: next, limit: next.endTick });
                    pushedInto = step.bar + 1;
                } else if (step.stepInBar < pushStep && onPattern) {
                    hits.push({ tick: step.tick, harmony: step.harmony, limit: step.harmony.endTick });
                }
                continue;
            }
            // Held: the pattern up to the landing beat, a hit there, and nothing after but a change of chord.
            if (step.stepInBar < landing ? onPattern : step.stepInBar === landing || step.isChordStart) {
                hits.push({ tick: step.tick, harmony: step.harmony, limit: step.harmony.endTick });
            }
        }

        const durations = gapDurations(
            hits.map((hit) => hit.tick),
            hits.map((hit) => Math.min(hit.limit, context.endTick)),
            options.legato);

        const events: NoteEvent[] = [];
        let voicing: number[] | null = null;
        let harmonyIndex = -1;
        hits.forEach((hit, i) => {
            if (hit.harmony.index !== harmonyIndex) {
                voicing = voiceChord(hit.harmony.chord.pitchClasses, voicing, band, gamut);
                harmonyIndex = hit.harmony.index;
            }
            const velocity = velocityFor(timeline.stepAt(hit.tick)?.metricWeight ?? 0.25, options.dynamics);
            // A chorus of a song arranged by its energy reaches down to the root.
            const sounding = context.arrangement?.widen ? widened(voicing!, hit.harmony.chord.rootPitchClass, gamut) : voicing!;
            for (const pitch of sounding) {
                events.push({ tick: hit.tick, durationTicks: durations[i], pitch, velocity });
            }
        });

        return events;
    },
};
