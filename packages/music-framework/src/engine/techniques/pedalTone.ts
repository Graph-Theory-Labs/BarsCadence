'use strict';

import { IntentOptions, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { centerOf, pitchesOfClass } from "../pitch/register";
import { gapDurations, velocityFor } from "../rhythm/articulate";
import { BuildContext, Technique } from "./Technique";

/**
 * One note under the changing chords: the key's tonic or fifth, or each
 * chord's root, held once per chord or struck in a pulse, in one octave or
 * alternating between two.
 */
export const pedalTone: Technique = {
    id: RhythmTechnique.PEDAL_TONE,
    intentType: MusicIntent.RHYTHM,

    build(context: BuildContext, options: IntentOptions, _rng: Rng): NoteEvent[] {
        const { timeline } = context;
        const { meter } = timeline;
        const gamut = context.gamut!;
        const low = options.register === "mid" ? Math.max(gamut.low, centerOf(gamut) - 7) : gamut.low;
        const band = { low, high: Math.min(gamut.high, low + 19) };
        const alternating = options.octave === "alternating";

        const steps = timeline.stepsBetween(context.startTick, context.endTick);
        const onsets = steps.filter((step) => {
            if (step.isChordStart) {
                return true;
            }
            switch (options.pulse) {
                case "held": return false;
                case "quarters": return step.isBeat;
                case "sixteenths": return true;
                default: return step.isEighth;
            }
        });
        if (onsets.length === 0) {
            return [];
        }

        const durations = gapDurations(
            onsets.map((step) => step.tick),
            onsets.map((step) => Math.min(step.harmony.endTick, context.endTick)),
            options.legato);

        return onsets.map((step, i) => {
            const { key, chord } = step.harmony;
            const pitchClass = options.source === "root" ? chord.rootPitchClass
                : options.source === "fifth" ? (key.pitchClasses[0] + 7) % 12
                : key.pitchClasses[0];
            const candidates = pitchesOfClass(pitchClass, band.low, band.high);
            const base = candidates[0] ?? band.low;
            const up = candidates[1];
            const pitch = alternating && up !== undefined && i % 2 === 1 ? up : base;
            return { tick: step.tick, durationTicks: durations[i], pitch, velocity: velocityFor(step.metricWeight, options.dynamics, 0.95) };
        });
    },
};
