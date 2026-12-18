'use strict';

import React, { useContext, useMemo } from 'react';
import { EditorAction } from '../../../common/components/actions/EditorAction';
import { useEditorStore } from '../state/EditorState';
import { FrameworkSelectionContext } from '../frameworkeditor/FrameworkSelectionContext';
import UnlinkSymbol from '../../../../assets/icons/UnlinkSymbol.svg';

/** What can be done to a chord progression in the song's list of them. */
export function useProgressionActions(chordProgressionId : string) :
    { addToSelectedSection : EditorAction, remove : EditorAction } {
    const { selectedSongBlockIds } = useContext(FrameworkSelectionContext);
    const getSongBlockById = useEditorStore(state => state.getSongBlockById);
    const setProgressionModelIdsForSongBlock = useEditorStore(state => state.setProgressionModelIdsForSongBlock);
    const deleteChordProgressionById = useEditorStore(state => state.deleteChordProgressionById);

    return useMemo(() => ({
        addToSelectedSection: {
            id: 'addProgressionToSection',
            label: 'Add to Section',
            run: () => {
                const selectedSongBlock = getSongBlockById(selectedSongBlockIds[0]);
                if (!selectedSongBlock) {
                    return;
                }

                setProgressionModelIdsForSongBlock(selectedSongBlock.songBlockId,
                    [...selectedSongBlock.progressionIds, chordProgressionId]);
            },
        },
        remove: {
            id: 'deleteProgression',
            label: 'Delete Progression',
            destructive: true,
            run: () => deleteChordProgressionById(chordProgressionId),
        },
    }), [chordProgressionId, selectedSongBlockIds, getSongBlockById, setProgressionModelIdsForSongBlock,
        deleteChordProgressionById]);
}

/** What can be done to a progression where it sits in one section. */
export function useSectionProgressionActions(songBlockId : string, chordProgressionId : string, index : number) :
    { removeFromSection : EditorAction } {
    const removeProgressionModelFromSongBlock = useEditorStore(state => state.removeProgressionModelFromSongBlock);

    return useMemo(() => ({
        removeFromSection: {
            id: 'removeProgressionFromSection',
            label: 'Remove',
            icon: <UnlinkSymbol />,
            destructive: true,
            run: () => removeProgressionModelFromSongBlock(songBlockId, chordProgressionId, index),
        },
    }), [songBlockId, chordProgressionId, index, removeProgressionModelFromSongBlock]);
}
