'use strict';

import styles from './InspectorSheet.module.css';

import React, { useContext } from 'react';
import { FrameworkSelectionContext } from '../../FrameworkSelectionContext';
import { useIntentBlockActions } from '../../../actions/UseIntentActions';
import { useInstrumentActions } from '../../../actions/UseInstrumentActions';
import { EditorAction } from '../../../../../common/components/actions/EditorAction';
import { InstrumentTrackContext } from '../../../blockeditor/BlockEditorContext';

const NO_EDIT = () => {};

/** An action at the sheet's foot, and whether running it leaves nothing for the sheet to show. */
interface SheetAction {
    action : EditorAction;
    closesSheet : boolean;
}

/**
 * What the right-click menu offers for the block or track the sheet shows,
 * as a row at its foot: the same actions the desktop's menus run, where a
 * finger can reach them. Deleting closes the sheet, since what it showed is
 * gone; muting leaves it up, to be heard and perhaps undone.
 */
export function SelectionActions(props : { onDone : () => void }) {
    const { selectedSongBlockIds, selectedIntentIds, selectedInstrumentIds } = useContext(FrameworkSelectionContext);
    const { mutedInstrumentIds } = useContext(InstrumentTrackContext);
    const instrumentId = selectedInstrumentIds[0] ?? '';
    const intentActions = useIntentBlockActions(selectedSongBlockIds[0] ?? '', selectedIntentIds[0] ?? '');
    const instrumentActions = useInstrumentActions(instrumentId, mutedInstrumentIds.includes(instrumentId), NO_EDIT);

    let actions : SheetAction[] = [];
    if (selectedIntentIds.length === 1) {
        actions = [{ action: intentActions.remove, closesSheet: true }];
    } else if (selectedInstrumentIds.length === 1) {
        actions = [
            { action: instrumentActions.toggleMute, closesSheet: false },
            { action: { ...instrumentActions.remove, label: 'Delete Track' }, closesSheet: true },
        ];
    }

    if (actions.length === 0) {
        return null;
    }

    return (
    <div className={ styles.selectionActions }>
        { actions.map(({ action, closesSheet }) => (
            <button
                type='button'
                key={ action.id }
                className={ [styles.selectionAction, action.destructive ? styles.destructive : ''].join(' ') }
                onClick={ () => {
                    action.run();
                    if (closesSheet) {
                        props.onDone();
                    }
                }}>
                { action.icon }
                { action.label }
            </button>
        ))}
    </div>
    );
}
