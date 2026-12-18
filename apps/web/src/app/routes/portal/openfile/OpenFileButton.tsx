'use strict';

import styles from './OpenFileButton.module.css';

import React, { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarsButton } from '../../../common/components/primitives/button/BarsButton';
import { LocalCompositions } from '../../../storage/LocalCompositions';
import { compositionFromFile, CompositionFileError, COMPOSITION_FILE_EXTENSION } from '../../../storage/CompositionFile';

export interface OpenFileButtonProps {
    style? : React.CSSProperties;
}

/**
 * Opens a song saved to a file: it becomes a new composition in this
 * browser and opens in the editor. A file that is not a song says so under
 * the button.
 */
export function OpenFileButton(props : OpenFileButtonProps) {
    const navigate = useNavigate();
    const input = useRef<HTMLInputElement>(null);
    const [error, setError] = useState<string>('');

    const openFile = useCallback(async (event : React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) {
            return;
        }
        try {
            const composition = compositionFromFile(await file.text());
            const stored = LocalCompositions.add(composition);
            navigate('/app/editor/' + stored.compositionId);
        } catch (caught) {
            setError(caught instanceof CompositionFileError ? caught.message : 'This file could not be opened.');
        }
    }, [navigate]);

    return (
    <div className={ styles.openFile } style={ props.style }>
        <input
            ref={ input }
            type='file'
            accept={ COMPOSITION_FILE_EXTENSION + ',.json,application/json' }
            className={ styles.fileInput }
            onChange={ openFile } />
        <BarsButton
            level='secondary'
            size='medium'
            style={ { width: '100%' } }
            tooltip='Open a song saved to a file'
            tooltipPlacement='bottom'
            onClick={ () => { setError(''); input.current?.click(); } }
            label='Open File' />
        { error && (
            <div className={ [styles.barsText, styles.regularText, styles.error].join(' ') }>{ error }</div>
        )}
    </div>
    );
}
