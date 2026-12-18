'use strict';

import React, { useContext, useMemo } from 'react';
import { EditorAction } from '../../../common/components/actions/EditorAction';
import { useEditorStore } from '../state/EditorState';
import { FrameworkSelectionContext } from '../frameworkeditor/FrameworkSelectionContext';
import BarsMediaPlayer from '../../../mediaplayer/BarsMediaPlayer';
import PencilSymbol from '../../../../assets/icons/PencilSymbol.svg';
import DeleteTrashCanSymbol from '../../../../assets/icons/DeleteTrashCanSymbol.svg';
import MuteActionSymbol from '../../../../assets/icons/MuteActionSymbol.svg';
import UnmuteActionSymbol from '../../../../assets/icons/UnmuteActionSymbol.svg';

/** "Mute" for one instrument, "Mute Selected (3)" for several. */
function forSelection(label : string, selectedCount : number) : string {
    if (selectedCount === 1) {
        return label;
    } else if (selectedCount > 1) {
        return `${label} Selected (${selectedCount})`;
    }
    return '';
}

/**
 * What can be done to an instrument, and with it to every instrument
 * selected alongside it. `isMuted` is the instrument's own state as the
 * player last reported it; `edit` opens its settings, which is up to where it
 * is listed.
 */
export function useInstrumentActions(instrumentId : string, isMuted : boolean, edit : () => void) :
    { edit : EditorAction, toggleMute : EditorAction, remove : EditorAction } {
    const { selectedInstrumentIds, setSelectedInstrumentIds, setSelectedIntentIds } = useContext(FrameworkSelectionContext);
    const deleteInstrumentsById = useEditorStore(state => state.deleteInstrumentsById);
    const selectedCount = selectedInstrumentIds.length;

    return useMemo(() => ({
        edit: {
            id: 'editInstrument',
            label: forSelection('Edit', selectedCount),
            icon: <PencilSymbol />,
            hidden: selectedCount !== 1,
            run: edit,
        },
        toggleMute: {
            id: 'toggleInstrumentMute',
            label: forSelection(isMuted ? 'Unmute' : 'Mute', selectedCount),
            icon: isMuted ? <UnmuteActionSymbol /> : <MuteActionSymbol />,
            run: () => {
                if (selectedInstrumentIds.length === 0) {
                    return;
                } else if (selectedInstrumentIds.length === 1) {
                    BarsMediaPlayer.toggleMute(instrumentId);
                    return;
                }

                for (const selectedInstrumentId of selectedInstrumentIds) {
                    BarsMediaPlayer.toggleMute(selectedInstrumentId);
                }
            },
        },
        remove: {
            id: 'deleteInstrument',
            label: forSelection('Delete', selectedCount),
            icon: <DeleteTrashCanSymbol />,
            destructive: true,
            run: () => {
                // stop every playback thread before the instruments go
                BarsMediaPlayer.stopPlaybackOfMidiContent();
                deleteInstrumentsById(selectedInstrumentIds);
                setSelectedInstrumentIds([]);
                setSelectedIntentIds([]);
            },
        },
    }), [instrumentId, isMuted, edit, selectedCount, selectedInstrumentIds, deleteInstrumentsById,
        setSelectedInstrumentIds, setSelectedIntentIds]);
}
