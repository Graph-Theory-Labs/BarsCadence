'use strict';

import { IntentOptions, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { pitchesOfClass } from "../pitch/register";
import { gapDurations, velocityFor } from "../rhythm/articulate";
import { clampLevel } from "../rhythm/onsets";
import { closingBars } from "../melody/phrasing";
import { HarmonicContext } from "../timeline/Harmony";
import { Step } from "../timeline/Timeline";
import { PPQ } from "../time/Ticks";
import { BuildContext, Technique } from "./Technique";

type Style = "roots" | "root-fifth" | "walking" | "driving";

/** The style a contrasting phrase (B, C) plays: a step busier, or the same style with more motion. */
const BUSIER: Record<Style, Style> = { "roots": "root-fifth", "root-fifth": "walking", "walking": "walking", "driving": "driving" };

/**
 * The bottom of the band. The root lands on every chord change; between
 * changes the style decides: roots on the strong beats, root and fifth
 * alternating, a walking line through the chord tones, or the root on
 * every eighth. With drums present and lock on, the hits follow the kick.
 *
 * It follows the section's form: a B or C phrase plays one style busier
 * (roots become root and fifth, root and fifth a walk; a walk or a driving
 * line keeps its style with more approaches and octave jumps), and where a
 * phrase closes with another to follow, its last beat leads into the next
 * phrase's root by a semitone, a two-note chromatic run from complexity 5
 * or in a walk.
 * Complexity adds octave jumps and chromatic approaches into the next
 * chord's root.
 */
export const bassLine: Technique = {
    id: RhythmTechnique.BASS_LINE,
    intentType: MusicIntent.RHYTHM,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const { timeline } = context;
        const { meter } = timeline;
        const gamut = context.gamut!;
        const band = { low: gamut.low, high: Math.min(gamut.high, gamut.low + 19) };
        const style = (["roots", "root-fifth", "walking", "driving"].includes(String(options.style))
            ? options.style : "roots") as Style;
        const complexity = clampLevel(options.complexity, 3);
        const lockToKick = options.lockToKick !== "off";

        const steps = timeline.stepsBetween(context.startTick, context.endTick);
        // Kicks may sit a few ticks off the grid once humanized; lock to the step each one belongs to.
        const kickTicks = lockToKick && context.occupancy.hasDrums()
            ? new Set(context.occupancy.kickOnsets(context.startTick, context.endTick)
                .map((tick) => Math.round(tick / meter.stepTicks) * meter.stepTicks))
            : null;

        // Where a phrase closes with another after it in the block: its last beat, and the eighth before it
        // for a run, lead into the next phrase's first root.
        const firstBar = steps.length > 0 ? steps[0].bar : 0;
        const closing = steps.length > 0 ? closingBars(timeline, firstBar, steps[steps.length - 1].bar - firstBar + 1) : new Set<number>();
        const lastPulse = meter.pulses[meter.pulses.length - 1];
        const eighth = Math.max(1, Math.round(PPQ / 2 / meter.stepTicks));
        // The lead-in owns the end of its bar: nothing else sounds between its first note and the next phrase but a
        // change of chord, and both its notes lead to the same root.
        type LeadIn = { next: HarmonicContext; target: number | null };
        const leadIns = new Map<number, { plan: LeadIn; run: boolean }>();
        const leadInWindows: { start: number; end: number }[] = [];
        for (const bar of closing) {
            const barEnd = (bar + 1) * meter.barTicks;
            if (barEnd >= context.endTick || lastPulse === 0) {
                continue;
            }
            const plan: LeadIn = { next: timeline.harmonyAt(barEnd), target: null };
            const lastBeat = bar * meter.barTicks + lastPulse * meter.stepTicks;
            leadIns.set(lastBeat, { plan, run: false });
            let start = lastBeat;
            if (complexity >= 5 || style === "walking") {
                start = lastBeat - eighth * meter.stepTicks;
                leadIns.set(start, { plan, run: true });
            }
            leadInWindows.push({ start, end: barEnd });
        }
        const insideLeadIn = (tick: number) => leadInWindows.some((window) => tick > window.start && tick < window.end);
        const letterOf = (step: Step) => timeline.phraseAt(step.bar).letter;
        const styleOf = (step: Step): Style => (letterOf(step) === "0" ? style : BUSIER[style]);
        const complexityOf = (step: Step): number => (letterOf(step) === "0" || BUSIER[style] !== style ? complexity : Math.min(10, complexity + 2));

        const onsets = steps.filter((step) => {
            if (step.isChordStart || leadIns.has(step.tick)) {
                return true;
            }
            if (insideLeadIn(step.tick)) {
                return false;
            }
            if (kickTicks) {
                return kickTicks.has(step.tick);
            }
            switch (styleOf(step)) {
                case "roots": return step.isBeat && step.metricWeight >= 0.75;
                case "root-fifth":
                case "walking": return step.isBeat;
                case "driving": return step.isEighth;
            }
        });
        if (onsets.length === 0) {
            return [];
        }

        const durations = gapDurations(
            onsets.map((step) => step.tick),
            onsets.map((step) => Math.min(step.harmony.endTick, context.endTick)),
            options.legato);

        const events: NoteEvent[] = [];
        let previous: number | null = null;
        let indexInChord = 0;

        onsets.forEach((step, i) => {
            const harmony = step.harmony;
            const next = timeline.harmonies[harmony.index + 1];
            const nextOnset = onsets[i + 1];
            const isLastBeforeChange = nextOnset !== undefined && nextOnset.harmony.index !== harmony.index
                && next !== undefined && next.chord.rootPitchClass !== harmony.chord.rootPitchClass;
            if (i === 0 || onsets[i - 1].harmony.index !== harmony.index) {
                indexInChord = 0;
            }

            const leadIn = leadIns.get(step.tick);
            const stepStyle = styleOf(step);
            const stepComplexity = complexityOf(step);
            let pitch: number;
            if (leadIn && previous !== null && !step.isChordStart) {
                // A semitone from the next root, or, for the run's first note, two: from the side the line is on,
                // unless that side leaves the band.
                const target = leadIn.plan.target ?? nearest(leadIn.plan.next.chord.rootPitchClass, previous, band);
                leadIn.plan.target = target;
                const reach = leadIn.run ? 2 : 1;
                let side = previous < target ? -1 : 1;
                if (target + side * reach < band.low || target + side * reach > band.high) {
                    side = -side;
                }
                pitch = target + side * reach;
            } else if (step.isChordStart || indexInChord === 0) {
                pitch = nearest(harmony.chord.rootPitchClass, previous, band);
            } else if (isLastBeforeChange && (stepStyle === "walking" || rng.next() < 0.1 * stepComplexity)) {
                pitch = approach(next!, previous!, band, rng, stepComplexity);
            } else {
                pitch = toneFor(stepStyle, harmony, indexInChord, previous!, band, rng, stepComplexity);
            }

            events.push({
                tick: step.tick,
                durationTicks: durations[i],
                pitch,
                velocity: velocityFor(step.metricWeight, options.dynamics, 0.95),
            });
            previous = pitch;
            indexInChord++;
        });

        return events;
    },
};

/** The pitch of a class nearest the previous note inside the band, or the lowest when there is none. */
function nearest(pitchClass: number, previous: number | null, band: { low: number; high: number }): number {
    const candidates = pitchesOfClass(pitchClass, band.low, band.high);
    if (candidates.length === 0) {
        return band.low;
    }
    if (previous === null) {
        return candidates[0];
    }
    return candidates.reduce((best, pitch) => Math.abs(pitch - previous) < Math.abs(best - previous) ? pitch : best);
}

function toneFor(style: Style, harmony: HarmonicContext, indexInChord: number, previous: number,
    band: { low: number; high: number }, rng: Rng, complexity: number): number {
    const { rootPitchClass, pitchClasses } = harmony.chord;
    const fifth = (rootPitchClass + 7) % 12;
    const third = pitchClasses.length > 1 ? pitchClasses[1] : rootPitchClass;

    let pitchClass: number;
    switch (style) {
        case "root-fifth":
            pitchClass = indexInChord % 2 === 1 ? fifth : rootPitchClass;
            break;
        case "walking":
            pitchClass = [rootPitchClass, third, fifth, third][indexInChord % 4];
            break;
        default:
            pitchClass = rootPitchClass;
    }

    let pitch = nearest(pitchClass, previous, band);
    // An octave jump now and then, more often with complexity.
    if (rng.next() < 0.04 * complexity) {
        const up = pitch + 12 <= band.high;
        const down = pitch - 12 >= band.low;
        if (up && (!down || rng.next() < 0.5)) {
            pitch += 12;
        } else if (down) {
            pitch -= 12;
        }
    }
    return pitch;
}

/** A semitone below or above the next root, whichever is nearer the line, or the fifth of the next chord. */
function approach(next: HarmonicContext, previous: number, band: { low: number; high: number }, rng: Rng,
    complexity: number): number {
    const target = nearest(next.chord.rootPitchClass, previous, band);
    const chromatic = complexity >= 3 || rng.next() < 0.5;
    if (chromatic) {
        const below = target - 1;
        const above = target + 1;
        const pick = Math.abs(below - previous) <= Math.abs(above - previous) ? below : above;
        if (pick >= band.low && pick <= band.high) {
            return pick;
        }
    }
    return nearest((next.chord.rootPitchClass + 7) % 12, previous, band);
}
