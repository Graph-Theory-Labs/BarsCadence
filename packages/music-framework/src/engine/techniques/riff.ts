'use strict';

import { IntentOptions, MelodyTechnique, MusicIntent } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { buildLine } from "../melody/line";
import { doubleOctaves } from "../pitch/double";
import { clampLevel } from "../rhythm/onsets";
import { BuildContext, Technique } from "./Technique";

/**
 * A short figure repeated bar after bar, low in the instrument, leaning on
 * the root and fifth, with chromatic approaches and slides by grit.
 */
export const riff: Technique = {
    id: MelodyTechnique.RIFF,
    intentType: MusicIntent.LEAD,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const grit = clampLevel(options.grit, 5);
        return doubleOctaves(buildLine(context, rng, {
            centerOffset: -4,
            halfRange: 7,
            motif: {
                speed: options.speed as number,
                syncopation: options.syncopation as number,
                complexity: grit,
                repeatability: 9,
            },
            complexity: Math.min(10, 3 + grit),
            legato: options.legato,
            dynamics: options.dynamics,
            structuralBias: (pitchClass, harmony) => {
                const root = harmony.chord.rootPitchClass;
                if (pitchClass === root) {
                    return -1.5;
                }
                if (pitchClass === (root + 7) % 12) {
                    return -1;
                }
                return 0.5;
            },
            chromaticChance: 0.1 + 0.06 * grit,
            chordToneTarget: 0.7,
            candidates: 4,
        }), options.double, context.gamut!);
    },
};
