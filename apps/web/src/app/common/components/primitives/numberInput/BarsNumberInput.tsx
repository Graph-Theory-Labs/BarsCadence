'use strict';

import styles from './BarsNumberInput.module.css';

import React, { CSSProperties, ReactNode, useEffect, useRef, useState } from 'react';
import FormControl from '@mui/material/FormControl';
import Typography from '@mui/material/Typography';
import { BarsTooltip } from '../tooltip/BarsTooltip';
import TextField from '@mui/material/TextField';
import InfoCircleSymbol from '../../../../../assets/icons/InfoCircleSymbol.svg';
import SubtractSymbol from '../../../../../assets/icons/SubtractSymbol.svg';
import PlusSymbol from '../../../../../assets/icons/PlusSymbol.svg';

export interface BarsNumberInputProps {
    label : string;
    secondaryLabel? : string;
    placeholder? : number;
    error? : boolean;
    style? : React.CSSProperties;
    className? : string;
    min? : number;
    max? : number;
    tooltip? : string;
    helperText? : string | ReactNode;
    value? : number;
    onChange? : (input : number) => void;
}

export function BarsNumberInput(props: BarsNumberInputProps) {

    const [value, setValue] = useState<number>(props.value || 0);
    const maxValue = props.max || 999;
    const minValue = props.min || 0;

    useEffect(() => {
        if (props.value === value) {
            return;
        }

        const minimum = props.min || 0;
        const max = props.max || 999;
        setValue(Math.min(Math.max(props.value || 0, minimum), max));
    }, [props.value]);

    const increaseValue = () => {
        if (props.max && value >= props.max) {
            return;
        }
    
        const newValue = value + 1;
        setValue(newValue);
        props.onChange?.(newValue);
    }

    const decreaseValue = () => {
        if (props.min && value <= props.min) {
            return;
        }

        const newValue = value - 1;
        setValue(value - 1);
        props.onChange?.(newValue);
    }

    const handleInputChange = (event : React.ChangeEvent<HTMLInputElement>) => {
        const onlyNumbers = event.target.value.replace(/[^0-9]/g, '');

        if (onlyNumbers === '') {
            const minimum = props.min || 0;
            setValue(minimum);
            props.onChange?.(minimum);
            return;
        }

        const newValue = parseInt(onlyNumbers);

        if (props.min && newValue < props.min) {
            return;
        }

        if (props.max && newValue > props.max) {
            return;
        }

        setValue(newValue);
        props.onChange?.(newValue);
    }


    return (
    <FormControl className={ styles.textInputBlock } style={ props.style }>
        <Typography
            className={ [styles.barsText, styles.inputLabel].join(' ') }>
            {props.label}
            { props.secondaryLabel && (
                <span className={ styles.secondaryText }>({props.secondaryLabel})</span>
            )}
            { props.tooltip && (
                <BarsTooltip
                    placement='top'
                    classes={{
                        popper: styles.infoCirclePopper,
                    }}
                    title={ props.tooltip }>
                    <span className={ styles.infoCircleContainer }>
                        <InfoCircleSymbol />
                    </span>
                </BarsTooltip>
            )}
        </Typography>
        <div className={ styles.numberInputContainer }>
            <span
                onClick={ decreaseValue }
                className={ (value <= minValue) ? [styles.controlButton, styles.subtractButton, styles.disabledButton].join(' ') : [styles.controlButton, styles.subtractButton].join(' ') }>
                <SubtractSymbol />
            </span>
            <TextField
                placeholder={ props.placeholder?.toString() }
                fullWidth
                spellCheck={ false }
                autoCorrect='off'
                autoCapitalize='off'
                inputProps={{
                    inputMode: 'numeric',
                    pattern: '[0-9]*'
                }}
                onChange={ handleInputChange }
                className={ (props.error) ? [styles.textInputField, styles.errorModifier].join(' ') : styles.textInputField }
                type='text'
                value={ value }
                InputProps={ {
                    disableUnderline: true
                }}
                variant="filled" />
            <span
                onClick={ increaseValue }
                className={ (value >= maxValue) ? [styles.controlButton, styles.addButton, styles.disabledButton].join(' ') : [styles.controlButton, styles.addButton].join(' ') }>
                <PlusSymbol />
            </span>
        </div>
        <Typography
            className={ (props.error) ?
                [styles.barsText, styles.errorHelperText].join(' ') :
                [styles.barsText, styles.helperText].join(' ') }>
            {props.helperText }
        </Typography>
    </FormControl>)
}
