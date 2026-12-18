'use strict';

import { CompositionModel } from "../models";

export interface RenderCompositionRequest {
    compositionModel : CompositionModel;
}

export interface RenderCompositionResponse {
    /** The whole composition as a .mid file, base64. Tracks are named by instrument id. */
    midiData : string;

    /** Instrument id to the index of its track in the file. */
    instrumentTracks : { [instrumentId: string]: number };

    /** A preview of each intent's notes, keyed by intent id. */
    renderedSvgs : { [intentId: string]: string };

    /**
     * The engine that rendered this. Rendering is a pure function of the
     * composition and the engine, so an export from the same version is the
     * piece that was heard.
     */
    engineVersion : string;
}
