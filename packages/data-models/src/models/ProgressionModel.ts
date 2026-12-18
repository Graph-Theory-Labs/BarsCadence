'use strict';

import { BaseDuration } from "./Duration";

export interface ChordProgressionModel {

    chordProgressionId : string;

    chordSequence : ChordModel[];

    chordProgressionMetadata : ChordProgressionMetadataModel;
}

export interface ChordProgressionMetadataModel {

    tonic : string;

    scale : string;

    shortName : string;
}

export interface ChordModel {
    chordType : string;

    duration : BaseDuration[];

    rootNote : string | null;

    tonicNote : string;
}

export interface ExpandedChordModel extends ChordModel {

    progressionId : string;

    progressionIndex : number;
}
