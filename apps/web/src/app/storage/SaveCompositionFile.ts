'use strict';

import FileClient from '../clients/browser/FileClient';
import { LocalCompositions } from './LocalCompositions';
import { COMPOSITION_FILE_EXTENSION, compositionToFile } from './CompositionFile';

/** Downloads a stored composition as a song file, named for the song, and records that it was saved. */
export function saveCompositionFile(compositionId : string) : void {
    LocalCompositions.flush();
    const entry = LocalCompositions.get(compositionId);
    if (!entry) {
        return;
    }
    const name = entry.composition.songFramework.songFrameworkShortName || 'Untitled';
    const bytes = new TextEncoder().encode(compositionToFile(entry.composition));
    FileClient.saveFile(name, bytes, { extension: COMPOSITION_FILE_EXTENSION, type: 'application/json' });
    LocalCompositions.markSavedToFile(compositionId);
}
