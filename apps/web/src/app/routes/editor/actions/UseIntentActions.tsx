'use strict';

import React, { useContext, useMemo } from 'react';
import { EditorAction } from '../../../common/components/actions/EditorAction';
import { useEditorStore } from '../state/EditorState';
import { FrameworkSelectionContext } from '../frameworkeditor/FrameworkSelectionContext';
import DeleteTrashCanSymbol from '../../../../assets/icons/DeleteTrashCanSymbol.svg';
import XSymbol from '../../../../assets/icons/XSymbol.svg';

/** What can be done to one intent block. */
export function useIntentBlockActions(songBlockId : string, intentBlockId : string) : { remove : EditorAction } {
    const deleteIntentBlockById = useEditorStore(state => state.deleteIntentBlockById);

    return useMemo(() => ({
        remove: {
            id: 'deleteIntent',
            label: 'Delete Intent',
            icon: <DeleteTrashCanSymbol />,
            destructive: true,
            run: () => deleteIntentBlockById(songBlockId, intentBlockId),
        },
    }), [deleteIntentBlockById, songBlockId, intentBlockId]);
}

/** What can be done to the intent blocks selected in a section; nothing applies while none are. */
export function useSelectedIntentActions(songBlockId : string) : { removeSelected : EditorAction, clearSelection : EditorAction } {
    const { selectedIntentIds, setSelectedIntentIds } = useContext(FrameworkSelectionContext);
    const deleteIntentBlocksByIds = useEditorStore(state => state.deleteIntentBlocksByIds);
    const noneSelected = selectedIntentIds.length === 0;

    return useMemo(() => ({
        removeSelected: {
            id: 'deleteSelectedIntents',
            label: `Delete Selected (${selectedIntentIds.length})`,
            icon: <DeleteTrashCanSymbol />,
            destructive: true,
            hidden: noneSelected,
            run: () => {
                deleteIntentBlocksByIds(songBlockId, selectedIntentIds);
                setSelectedIntentIds([]);
            },
        },
        clearSelection: {
            id: 'clearIntentSelection',
            label: 'Clear Selection',
            icon: <XSymbol />,
            hidden: noneSelected,
            run: () => setSelectedIntentIds([]),
        },
    }), [songBlockId, selectedIntentIds, noneSelected, deleteIntentBlocksByIds, setSelectedIntentIds]);
}
