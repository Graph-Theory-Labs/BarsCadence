'use strict';

import { IntentOptions, MelodyTechnique, MusicIntent } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { buildLine, halfRangeFrom, idiomFromOptions, motifFromOptions, ornamentsFromOptions } from "../melody/line";
import { ornamentLine } from "../melody/ornaments";
import { clampLevel } from "../rhythm/onsets";
import { BuildContext, Technique } from "./Technique";

/**
 * A second line against whatever melody is already playing in the same
 * span. It takes the melody's phrases, restating where the melody
 * restates; in each bar its hits lean toward the melody's rests; its
 * structural tones prefer thirds and sixths against the melody's notes
 * and move the opposite way; and when independent enough, it answers the
 * melody's cadences, moving while the melody holds its landing note.
 * Independence sets how strongly it does all of that. With no melody to
 * answer, it is a melody.
 */
export const counterMelody: Technique = {
    id: MelodyTechnique.COUNTER_MELODY,
    intentType: MusicIntent.LEAD,
    order: 1,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const { meter } = context.timeline;
        const independence = (clampLevel(options.independence, 7) - 1) / 9;
        const target = context.occupancy.leadNotes(context.startTick, context.endTick, context.instrument.instrumentId);

        // The melody's hits bar by bar, so each bar answers the rhythm actually over it.
        const firstBar = context.timeline.stepAt(context.startTick)?.bar ?? 0;
        const targetSteps = new Map<number, Set<number>>();
        for (const note of target) {
            const step = context.timeline.stepAt(note.tick);
            if (step) {
                const bar = step.bar - firstBar;
                targetSteps.set(bar, (targetSteps.get(bar) ?? new Set<number>()).add(step.stepInBar));
            }
        }
        const melodyHitsDownbeats = target.length > 0 && Array.from(targetSteps.values()).some((steps) => steps.has(0));
        const answers = target.length > 0 && independence >= 0.5;
        const pitchAt = (tick: number): number | null => {
            const sounding = target.find((note) => note.tick <= tick && tick < note.tick + note.durationTicks);
            if (sounding) {
                return sounding.pitch;
            }
            const before = target.filter((note) => note.tick <= tick);
            return before.length > 0 ? before[before.length - 1].pitch : null;
        };

        const line = buildLine(context, rng, {
            centerOffset: 4,
            halfRange: halfRangeFrom(options.range),
            motif: {
                ...motifFromOptions(options, { repeatability: 6 }),
                weightFor: target.length > 0
                    ? (step, bar) => (targetSteps.get(bar)?.has(step) ? 1 - 0.95 * independence : 1 + independence)
                    : undefined,
                // A very independent line may rest where the melody starts its bar.
                anchorDownbeat: !(melodyHitsDownbeats && answers),
                cadence: answers ? "answer" : "land",
            },
            complexity: options.complexity as number,
            legato: options.legato,
            dynamics: options.dynamics,
            against: target.length > 0 ? { pitchAt, strength: independence } : undefined,
            // A counter melody never takes up a theme; it only develops with its section.
            theme: context.theme ? { take: context.theme.take, soar: context.theme.soar } : null,
            chordToneTarget: 0.75,
            candidates: 12,
            includeChordStarts: !answers,
            followPhrases: true,
            idiom: idiomFromOptions(options),
        });
        return ornamentLine(line, ornamentsFromOptions(options), context.timeline, context.gamut!, rng.child("ornaments"));
    },
};
