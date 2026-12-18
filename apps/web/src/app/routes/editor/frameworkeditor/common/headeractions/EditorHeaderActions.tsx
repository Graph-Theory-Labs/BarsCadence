'use strict';

import styles from './EditorHeaderActions.module.css';

import React from 'react';
import { createPortal } from 'react-dom';
import { useTemporalStore } from '../../../state/EditorState';
import UndoSymbol from '../../../../../../assets/icons/UndoSymbol.svg';

/** The header's slot for a screen's own actions; TopMenuBar leaves it empty. */
export const HEADER_ACTIONS_ID = 'topMenuActions';

/**
 * Undo as a button in the header, for input with no keyboard to press
 * cmd+Z on. It undoes what the shortcut undoes: the editor's store keeps one
 * history, whichever way a change was made.
 */
export function EditorHeaderActions() {
    const undo = useTemporalStore((state) => state.undo);
    const canUndo = useTemporalStore((state) => state.pastStates.length > 0);
    const slot = document.getElementById(HEADER_ACTIONS_ID);

    if (!slot) {
        return null;
    }

    return createPortal(
        <button
            type='button'
            className={ styles.headerButton }
            aria-label='Undo'
            disabled={ !canUndo }
            onClick={ () => undo() }>
            <UndoSymbol />
        </button>,
        slot);
}
