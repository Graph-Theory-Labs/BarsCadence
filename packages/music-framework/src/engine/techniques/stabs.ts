'use strict';

import { IntentOptions, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { closingBars } from "../melody/phrasing";
import { doubleOctaves } from "../pitch/double";
import { centerOf } from "../pitch/register";
import { voiceChord, widened } from "../pitch/voicing";
import { Rng } from "../random/Rng";
import { gapDurations, velocityFor } from "../rhythm/articulate";
import { clampLevel, pickBarOnsets } from "../rhythm/onsets";
import { NoteEvent } from "../score/Score";
import { HarmonicContext } from "../timeline/Harmony";
import { landingStep } from "../timeline/Meter";
import { BuildContext, Technique } from "./Technique";

const REGISTER_OFFSET: Record<string, number> = { low: -9, mid: 0, high: 9 };

/** A stab is an accent: it hits harder than the beat it sits on would ask for. */
const STAB_ACCENT = 1.12;

/**
 * Short hits on one figure, played by the whole section at once: brass,
 * strings and a bass hitting together is what makes a band sound like one
 * instrument, and it is the difference between an orchestra playing along
 * with a track and an orchestra driving it.
 *
 * The first stabs part of a section works out the figure, bar by bar from
 * density and syncopation and changing with the letters of the section's
 * form, and publishes the ticks it hits. Every stabs part after it hits
 * those same ticks rather than a figure of its own, so they land together
 * however long their blocks are and wherever they start; a part set to its
 * own figure opts out. Each hit is the chord, its root and octave, or its
 * root alone, so a bass can hit with the brass. In a phrase's closing bar
 * the last hit is held rather than cut, as a band lets the final one ring.
 */
export const stabs: Technique = {
    id: RhythmTechnique.STABS,
    intentType: MusicIntent.RHYTHM,
    // After the parts that keep time, so a stab figure is published before the lines that answer it are built.
    order: 1,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const { timeline } = context;
        const { meter } = timeline;
        const gamut = context.gamut!;
        const offset = REGISTER_OFFSET[String(options.register)] ?? 0;
        const center = Math.min(gamut.high - 9, Math.max(gamut.low + 10, centerOf(gamut) + offset));
        const band = { low: Math.max(gamut.low, center - 10), high: Math.min(gamut.high, center + 9) };

        const steps = timeline.stepsBetween(context.startTick, context.endTick);
        if (steps.length === 0) {
            return [];
        }
        const locked = options.lock !== "off" ? context.occupancy.stabTicks(context.startTick, context.endTick) : [];
        const ticks = locked.length > 0 ? locked : ownFigure(context, options, rng);
        if (ticks.length === 0) {
            return [];
        }
        if (options.lock !== "off") {
            context.occupancy.addStabs(ticks);
        }

        const firstBar = steps[0].bar;
        const closing = closingBars(timeline, firstBar, steps[steps.length - 1].bar - firstBar + 1);
        const landing = landingStep(meter) * meter.stepTicks;
        const hits = ticks.map((tick) => ({ tick, harmony: timeline.harmonyAt(tick) }));

        // A hit that closes a phrase rings to the end of its bar, however short legato cuts the others.
        const ringsTo = (tick: number, next: number | undefined): number | null => {
            const barStart = Math.floor((tick - context.startTick) / meter.barTicks) * meter.barTicks + context.startTick;
            const bar = Math.floor((tick - context.startTick) / meter.barTicks) + firstBar;
            const barEnd = Math.min(barStart + meter.barTicks, context.endTick);
            const rings = closing.has(bar) && tick - barStart >= landing && (next === undefined || next >= barStart + meter.barTicks);
            return rings ? barEnd : null;
        };

        const rings = hits.map((hit, i) => ringsTo(hit.tick, hits[i + 1]?.tick));
        const durations = gapDurations(
            hits.map((hit) => hit.tick),
            hits.map((hit, i) => Math.min(hits[i + 1]?.tick ?? context.endTick, context.endTick)),
            options.legato)
            .map((duration, i) => (rings[i] !== null ? Math.max(1, rings[i]! - hits[i].tick) : duration));

        const events: NoteEvent[] = [];
        let voicing: number[] | null = null;
        let harmonyIndex = -1;
        hits.forEach((hit, i) => {
            if (hit.harmony.index !== harmonyIndex) {
                voicing = voiceChord(hit.harmony.chord.pitchClasses, voicing, band, gamut);
                harmonyIndex = hit.harmony.index;
            }
            const metricWeight = timeline.stepAt(hit.tick)?.metricWeight ?? 0.25;
            const velocity = Math.min(1, velocityFor(metricWeight, options.dynamics) * STAB_ACCENT);
            const chord = context.arrangement?.widen && options.voicing === "chord"
                ? widened(voicing!, hit.harmony.chord.rootPitchClass, gamut) : voicing!;
            for (const pitch of pitchesOf(String(options.voicing), hit.harmony, chord, band)) {
                events.push({ tick: hit.tick, durationTicks: durations[i], pitch, velocity });
            }
        });

        return doubleOctaves(events, options.double, gamut);
    },
};

/** What one hit sounds: the whole chord, its root and octave, or its root alone. */
function pitchesOf(voicing: string, harmony: HarmonicContext, chord: number[], band: { low: number; high: number }): number[] {
    if (voicing === "chord") {
        return chord;
    }
    const root = band.low + (((harmony.chord.rootPitchClass - band.low) % 12) + 12) % 12;
    return voicing === "octaves" && root + 12 <= band.high ? [root, root + 12] : [root];
}

/** The figure this part works out for itself: one per letter of the section's form, laid over every bar it plays. */
function ownFigure(context: BuildContext, options: IntentOptions, rng: Rng): number[] {
    const { timeline } = context;
    const { meter } = timeline;
    const density = clampLevel(options.density, 4);
    const syncopation = clampLevel(options.syncopation, 7);
    const figures = new Map<string, number[]>();
    const figureFor = (letter: string): number[] => {
        let figure = figures.get(letter);
        if (!figure) {
            figure = pickBarOnsets(meter, { density, syncopation, anchorDownbeat: false },
                rng.child(`figure:${letter}`));
            figures.set(letter, figure);
        }
        return figure;
    };

    return timeline.stepsBetween(context.startTick, context.endTick)
        .filter((step) => figureFor(timeline.phraseAt(step.bar).letter).includes(step.stepInBar))
        .map((step) => step.tick);
}
