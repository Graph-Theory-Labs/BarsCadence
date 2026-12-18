'use strict';

import React, { useContext, useMemo } from 'react';
import { EditorAction } from '../../../common/components/actions/EditorAction';
import { useEditorStore } from '../state/EditorState';
import { FrameworkSelectionContext } from '../frameworkeditor/FrameworkSelectionContext';
import { SectionOrganizerContext } from '../frameworkeditor/common/sectionorganizer/SectionOrganizerContext';
import BarsMediaPlayer from '../../../mediaplayer/BarsMediaPlayer';
import PencilSymbol from '../../../../assets/icons/PencilSymbol.svg';
import PlusSymbol from '../../../../assets/icons/PlusSymbol.svg';
import DeleteTrashCanSymbol from '../../../../assets/icons/DeleteTrashCanSymbol.svg';
import MoveRightArrowsSymbol from '../../../../assets/icons/MoveRightArrowsSymbol.svg';
import UnlinkSymbol from '../../../../assets/icons/UnlinkSymbol.svg';

/** What can be done to a section itself, wherever it appears in the arrangement or whether it does at all. */
export function useSectionActions(songBlockId : string) :
    { edit : EditorAction, addToArrangement : EditorAction, remove : EditorAction } {
    const { setSelectedSongBlockIds, setSelectedInstrumentIds, setSelectedIntentIds } = useContext(FrameworkSelectionContext);
    const deleteSongBlockById = useEditorStore(state => state.deleteSongBlockById);
    const songBlockIds = useEditorStore(state => state.songFramework.songBlockIds);
    const setSongBlockIds = useEditorStore(state => state.setSongBlockIds);

    return useMemo(() => ({
        edit: {
            id: 'editSection',
            label: 'Edit',
            icon: <PencilSymbol />,
            // selecting the section alone is what opens its settings
            run: () => {
                setSelectedSongBlockIds([songBlockId]);
                setSelectedIntentIds([]);
                setSelectedInstrumentIds([]);
            },
        },
        addToArrangement: {
            id: 'addSectionToArrangement',
            label: 'Add to Arrangement',
            icon: <PlusSymbol />,
            run: () => setSongBlockIds([...songBlockIds, songBlockId]),
        },
        remove: {
            id: 'deleteSection',
            label: 'Delete Section',
            icon: <DeleteTrashCanSymbol />,
            destructive: true,
            run: () => deleteSongBlockById(songBlockId),
        },
    }), [songBlockId, songBlockIds, setSongBlockIds, deleteSongBlockById,
        setSelectedSongBlockIds, setSelectedIntentIds, setSelectedInstrumentIds]);
}

/** What can be done to the section at one place in the arrangement. */
export function useArrangedSectionActions(arrangementIndex : number) :
    { reorder : EditorAction, removeFromArrangement : EditorAction } {
    const { setIsSectionOrganizerVisible } = useContext(SectionOrganizerContext);
    const songBlockIds = useEditorStore(state => state.songFramework.songBlockIds);
    const setSongBlockIds = useEditorStore(state => state.setSongBlockIds);

    return useMemo(() => ({
        reorder: {
            id: 'reorderSections',
            label: 'Reorder',
            icon: <MoveRightArrowsSymbol />,
            run: () => setIsSectionOrganizerVisible(true),
        },
        removeFromArrangement: {
            id: 'removeSectionFromArrangement',
            label: 'Remove',
            icon: <UnlinkSymbol />,
            destructive: true,
            run: () => {
                BarsMediaPlayer.pause();

                const newSongBlockIds = [...songBlockIds];
                newSongBlockIds.splice(arrangementIndex, 1);
                setSongBlockIds(newSongBlockIds);
            },
        },
    }), [arrangementIndex, songBlockIds, setSongBlockIds, setIsSectionOrganizerVisible]);
}
