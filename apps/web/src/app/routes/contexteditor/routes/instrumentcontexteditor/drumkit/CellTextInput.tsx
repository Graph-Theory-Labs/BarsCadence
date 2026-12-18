'use strict';

import styles from './CellTextInput.module.css';

import React, { useCallback, useState } from 'react';

export interface CellTextInputProps {
    value : string;
    onChange? : (value : string) => void;
    onEditComplete? : () => void;
    onEditCancel? : () => void;
    hasError? : boolean;
}

const LOWEST_VALID_MIDI_NUMBER = 0;
const HIGHEST_VALID_MIDI_NUMBER = 127;

export function CellTextInput(props: CellTextInputProps) {
    const [value, setValue] = useState<string>(props.value);

    const onLocalChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.value.length === 0) {
            setValue(event.target.value);
            props.onChange?.(event.target.value);
            return;
        }

        if (!/\D/.test(event.target.value)) {
            const numericValue = parseInt(event.target.value);
            if (numericValue >= LOWEST_VALID_MIDI_NUMBER && numericValue <= HIGHEST_VALID_MIDI_NUMBER) {
                setValue(event.target.value);
                props.onChange?.(event.target.value);
            }
        }
    }, []);

    return (
        <div className={styles.cellTextInput}>
            <input
                className={(props.hasError) ? [styles.cellTextInputInput, styles.inputError].join(' ') : styles.cellTextInputInput } 
                type="text"
                value={ value }
                onChange={ onLocalChange }
            />
        </div>
    );
}