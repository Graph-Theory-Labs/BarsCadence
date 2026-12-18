'use strict';

import styles from './PlaceholderGridBlock.module.css';

import * as React from 'react';
import PlusSymbol from '../../../../assets/icons/PlusSymbol.svg';

export interface PlaceholderGridBlockProps {
    startingColumn : number;
    endingColumn : number;
    isVisible : boolean;
    /**
     * A preview of the block a click would add, following the mouse over a lane; or a hint, drawn faintly and
     * held still in an empty bar, of the block a tap there adds, since a finger has no hover to bring a preview up.
     */
    look? : 'preview' | 'hint';
}

export function PlaceholderGridBlock(props: PlaceholderGridBlockProps) {
    const isHint = props.look === 'hint';
    const isCollapsed = props.startingColumn === props.endingColumn;

    return (
    <div
        style={{
            gridColumnStart: props.startingColumn + 1,
            gridColumnEnd: props.endingColumn + 1,
            visibility: (isCollapsed || !props.isVisible) ? 'hidden' : 'visible',
            // left to the stylesheet otherwise, which takes a hint away while the sheet is up
            opacity: isCollapsed ? 0 : undefined
        }}
        className={ isHint ? [styles.placeholderGridBlock, styles.hint].join(' ') : styles.placeholderGridBlock }>
        <div className={ styles.placeholderGridBlockContainer }>
            { !isHint && <div className={ styles.placeholderGridBlockHandle } /> }
            <div className={ styles.placeholderGridBlockContent }>
                { !isHint && <div className={ styles.placeholderGridBlockBackground } /> }
                {(props.endingColumn - props.startingColumn > 1 && !(props.endingColumn === -1 && props.startingColumn === -1)) &&
                    <PlusSymbol />
                }
            </div>
            { !isHint && <div className={ styles.placeholderGridBlockHandle } /> }
        </div>
    </div>
    );
}
