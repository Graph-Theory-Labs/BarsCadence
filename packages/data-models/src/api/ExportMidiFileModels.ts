'use strict';

import { CompositionModel } from "../models";

/** What part of the composition to export. */
export type ExportTarget =
    | { kind : "COMPOSITION" }
    | { kind : "SECTION"; sectionIds : string[] }
    | { kind : "INTENT"; intentId : string };

export interface ExportMidiFileRequest {
    /** The whole model; the engine renders it afresh and emits the target. */
    compositionModel : CompositionModel;

    target : ExportTarget;

    /**
     * How tracks are named: by instrument short name for a DAW (the default),
     * or by instrument id for the client, which plays the file itself for an
     * audio export.
     */
    trackNames? : 'SHORT_NAME' | 'ID';
}

export interface ExportMidiFileResponse {
    /** The target as a .mid file, base64. Tracks are named as the request asked, by short name unless it said otherwise. */
    midiData : string;

    engineVersion : string;
}
