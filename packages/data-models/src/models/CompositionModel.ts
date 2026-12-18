'use strict';

import { BaseInstrumentModel } from "./instruments/InstrumentModel";
import { ChordProgressionModel } from "./ProgressionModel";
import { SongBlockModel } from "./SongBlockModel";
import { SongFrameworkModel } from "./SongFrameworkModel";

export interface CompositionModel {
    songFramework : SongFrameworkModel;
    songBlocks : SongBlockModel[];
    instruments : BaseInstrumentModel[];
    chordProgressions : ChordProgressionModel[];
}

export interface CompositionMetadataView {
    compositionId : string;
    compositionName : string;
    dateCreated :  string;
    dateLastEdited : string;
    compositionDescription : string;
}