'use strict';

import { BaseDuration } from "../models/Duration";
import { ChordProgressionModel, SongFrameworkMetadataModel } from "../models";

export interface GetNewProgressionRequest {

    numberOfChords : number;

    progressionName : string;

    numberOfMeasures : number;

    /** The song's meter, e.g. "6/8"; the generator fills whole bars of it. */
    timeSignature? : string;

    /** Beats in a bar, counted in quarters. Kept for clients that send no timeSignature. */
    beatsPerMeasure : number;

    tonic : string;

    musicalScale : string;

    durationSpread : BaseDuration[][];

    preExistingChordProgressionModel : ChordProgressionModel | null;

    songFrameworkMetadata : SongFrameworkMetadataModel;

}

export interface GetNewProgressionResponse {

    chordProgressionModel : ChordProgressionModel;

}