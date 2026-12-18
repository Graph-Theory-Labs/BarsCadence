'use strict';

import { CompositionModel, ExportTarget } from '@barscadence/barsdatamodels';
import { BarsEngine, midiBytes } from './BarsEngine';
import FileClient from '../browser/FileClient';

/**
 * Renders part of the composition as a .mid file and saves it. The engine
 * renders the model again; that is the music the player got as long as the
 * engine is the version that rendered it, so a difference is reported
 * rather than hidden.
 */
export async function exportMidiToFile(compositionModel : CompositionModel, target : ExportTarget,
    fileName : string, heardEngineVersion : string) : Promise<void> {
    const response = await BarsEngine.exportMidiFile({ compositionModel, target });

    if (heardEngineVersion && response.engineVersion !== heardEngineVersion) {
        console.warn(`The engine changed since this composition was played `
            + `(${heardEngineVersion} then, ${response.engineVersion} now); the export may differ from what was heard.`);
    }

    FileClient.saveFile(fileName, midiBytes(response.midiData));
}
