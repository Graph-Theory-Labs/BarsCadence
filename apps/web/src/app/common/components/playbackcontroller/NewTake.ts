'use strict';

import { InternalEditorStore } from '../../../routes/editor/state/EditorState';
import { EditorLayout } from '../../../routes/editor/layout/EditorLayout';

/** How long the message stays once the new take is ready, so its Undo is there while the take is first heard. */
export const NEW_TAKE_MESSAGE_MS = 4000;

export const NEW_TAKE_MESSAGE = 'New take of every part';

/** The parts of the editor's store that make up the song; a change to the song is a change to one of them. */
export type SongParts = Pick<InternalEditorStore, 'songFramework' | 'songBlocks' | 'chordProgressions' | 'instruments'>;

export function songPartsOf(state : SongParts) : SongParts {
    return {
        songFramework: state.songFramework,
        songBlocks: state.songBlocks,
        chordProgressions: state.chordProgressions,
        instruments: state.instruments,
    };
}

/**
 * Whether the song is still as a new take left it, so that the editor's
 * undo would undo the take and nothing else. The store gives a part a new
 * object whenever anything in it changes, so a part that is not the one the
 * take left has been changed since: by an edit, or by an undo, the take's
 * own included.
 */
export function isAsTakeLeftIt(take : SongParts, now : SongParts) : boolean {
    return take.songFramework === now.songFramework
        && take.songBlocks === now.songBlocks
        && take.chordProgressions === now.chordProgressions
        && take.instruments === now.instruments;
}

/**
 * Whether a new take, or the undo of one, plays on once it is rendered:
 * where the layout's button is New take, a song that was playing when it
 * was tapped plays on into it, rather than stopping until play is pressed.
 */
export function playsOnAfterReseed(reseed : EditorLayout['reseed'], wasPlaying : boolean) : boolean {
    return reseed === 'newTake' && wasPlaying;
}
