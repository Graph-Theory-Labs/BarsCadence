'use strict';

import { IntentOptions, MelodyTechnique, MusicIntent } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { buildLine, halfRangeFrom, idiomFromOptions, motifFromOptions, ornamentsFromOptions } from "../melody/line";
import { ornamentLine } from "../melody/ornaments";
import { doubleOctaves, roomiestDoubling } from "../pitch/double";
import { BuildContext, Technique } from "./Technique";

/**
 * A line in phrases. The block is planned as phrases with a form (AA'BA',
 * ABAC), each bar of a phrase a repeat or variation of its motif and the
 * last a cadence; the notes on the beats and at chord
 * changes are chord tones chosen for smooth motion and the block's arc;
 * the notes between are filled according to complexity. Several
 * realizations are tried and the one that best avoids clashes with what
 * is already playing, lands on the chords, and moves as asked is kept.
 */
export const melody: Technique = {
    id: MelodyTechnique.MELODY,
    intentType: MusicIntent.LEAD,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const plain = buildLine(context, rng, {
            centerOffset: 4,
            halfRange: halfRangeFrom(options.range),
            motif: motifFromOptions(options),
            complexity: options.complexity as number,
            legato: options.legato,
            dynamics: options.dynamics,
            chordToneTarget: 0.8,
            candidates: 10,
            publishPhrases: true,
            theme: context.theme,
            idiom: idiomFromOptions(options),
            leaveToAnswer: context.answeredBy,
        });
        const line = ornamentLine(plain, ornamentsFromOptions(options), context.timeline, context.gamut!, rng.child("ornaments"));
        // At the song's peak a single melody is doubled, an octave up or down, wherever more of it fits.
        const single = (options.double ?? "off") === "off";
        const double = context.arrangement?.climax && single ? roomiestDoubling(line, context.gamut!) : options.double;
        return doubleOctaves(line, double, context.gamut!);
    },
};
