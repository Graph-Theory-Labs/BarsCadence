'use strict';

import { BaseIntentBlockModel, ChordProgressionModel, DurationUtils, SongBlockModel } from "@barscadence/barsdatamodels";

/** How long a section plays, in eighth notes: the length of its chords, which is all the engine renders. */
export function sectionLengthInEighths(songBlock : SongBlockModel, chordProgressions : ChordProgressionModel[]) : number {
    let eighths = 0;
    for (const progressionId of songBlock.progressionIds) {
        const progression = chordProgressions.find((candidate) => candidate.chordProgressionId === progressionId);
        for (const chord of progression?.chordSequence ?? []) {
            eighths += DurationUtils.divideDurationByBaseDuration(chord.duration, '8', true);
        }
    }
    return Math.round(eighths);
}

/**
 * The section's blocks cut to its length: a block that starts past the end
 * is dropped and one that runs past it ends there. A section with no chords
 * keeps its blocks, since it has no length to cut them to yet.
 */
export function fitIntentsToSection(instrumentTracks : SongBlockModel['instrumentTracks'], lengthInEighths : number)
    : SongBlockModel['instrumentTracks'] {
    if (lengthInEighths <= 0) {
        return instrumentTracks;
    }
    const fitted : SongBlockModel['instrumentTracks'] = {};
    for (const [instrumentId, intents] of Object.entries(instrumentTracks)) {
        fitted[instrumentId] = intents
            .filter((intent) => intent.startingEightNoteNumber < lengthInEighths)
            .map((intent) : BaseIntentBlockModel => intent.startingEightNoteNumber + intent.durationInEightNotes <= lengthInEighths
                ? intent
                : { ...intent, durationInEightNotes: lengthInEighths - intent.startingEightNoteNumber });
    }
    return fitted;
}
