'use strict';

import styles from './BarsRangeSlider.module.css';

import React, { ReactNode, useEffect, useState } from 'react';
import Typography from '@mui/material/Typography';
import InfoCircleSymbol from '../../../../../assets/icons/InfoCircleSymbol.svg';
import TextField from '@mui/material/TextField';
import Slider from '@mui/material/Slider';
import { BarsTooltip } from '../tooltip/BarsTooltip';

export interface BarsRangeSlider {
    defaultValue?: number;
    step?: number;
    style?: React.CSSProperties;
    value?: number[];
    min?: number;
    max?: number;
    label?: string;
    className?: string;
    secondaryLabel?: string;
    tooltip?: string;
    onChange?: ((event: Event, value: number | number[], activeThumb: number) => void) | undefined;
    onChangeCommitted?: ((event: Event | React.SyntheticEvent<Element, Event>, value: number | number[]) => void) | undefined;
    valueLabelFormat?: ((value: number, index: number) => ReactNode) | undefined;
    labelToNumber?: ((value: string) => number) | undefined;
    numberToLabel?: ((value: number) => string) | undefined;
}

export function BarsRangeSlider(props : BarsRangeSlider) {
    const [lowValue, setLowValue] = useState<number>((props.value && props.value.length === 2) ? props.value[0] : (props.min || 0));
    const [highValue, setHighValue] = useState<number>((props.value && props.value.length === 2) ? props.value[1] : (props.max || 100));

    const [lowTextValue, setLowTextValue] = useState<string>((props.numberToLabel) ? props.numberToLabel(lowValue) : lowValue.toString());
    const [highTextValue, setHighTextValue] = useState<string>((props.numberToLabel) ? props.numberToLabel(highValue) : highValue.toString());

    const [committedLowValue, setCommittedLowValue] = useState<number>(lowValue);
    const [committedHighValue, setCommittedHighValue] = useState<number>(highValue);

    useEffect(() => {
        if (props.value && props.value.length === 2) {
            setLowValue(props.value[0]);
            setHighValue(props.value[1]);

            setLowTextValue((props.numberToLabel) ? props.numberToLabel(props.value[0]) : props.value[0].toString());
            setHighTextValue((props.numberToLabel) ? props.numberToLabel(props.value[1]) : props.value[1].toString());
        }
    }, [props.value]);

    const onLowTextChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const value = event.target.value;

        setLowTextValue(value);

        if (value === '') {
            return;
        }

        const convertedValue = (props.labelToNumber) ? props.labelToNumber(value) : Number(value);

        if (isNaN(convertedValue as any)) {
            return;
        }

        const inputNumber = Number(convertedValue);

        if (inputNumber >= (props.min || 0) && inputNumber < highValue) {
            setLowValue(inputNumber);
            setCommittedLowValue(inputNumber);

            props.onChangeCommitted && props.onChangeCommitted(event, [inputNumber, highValue]);
        }
    }

    const onHighTextChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const value = event.target.value;

        setHighTextValue(value);

        if (value === '') {
            return;
        }

        const convertedValue = (props.labelToNumber) ? props.labelToNumber(value) : Number(value);

        if (isNaN(convertedValue as any)) {
            return;
        }

        const inputNumber = Number(convertedValue);

        if (inputNumber > lowValue && inputNumber <= (props.max || 100)) {
            setHighValue(inputNumber);
            setCommittedHighValue(inputNumber);

            props.onChangeCommitted && props.onChangeCommitted(event, [lowValue, inputNumber]);
        }
    }

    const onSliderChange = (event: Event, value: number | number[], activeThumb: number) => {
        const valueArray = value as number[];

        if (valueArray[0] < (props.min || 0) || valueArray[1] > (props.max || 100)) {
            return;
        } else if (valueArray[0] >= valueArray[1] || valueArray[1] <= valueArray[0]) {
            return;
        }

        setLowValue(valueArray[0]);
        setHighValue(valueArray[1]);

        setLowTextValue((props.numberToLabel) ? props.numberToLabel(valueArray[0]) : valueArray[0].toString());
        setHighTextValue((props.numberToLabel) ? props.numberToLabel(valueArray[1]) : valueArray[1].toString());

        if (props.onChange) {
            props.onChange(event, value, activeThumb);
        }
    }

    const onSliderChangeCommitted = (event: Event | React.SyntheticEvent<Element, Event>, value: number | number[]) => {
        const valueArray = value as number[];
        setCommittedLowValue(valueArray[0]);
        setCommittedHighValue(valueArray[1]);

        setLowTextValue((props.numberToLabel) ? props.numberToLabel(valueArray[0]) : valueArray[0].toString());
        setHighTextValue((props.numberToLabel) ? props.numberToLabel(valueArray[1]) : valueArray[1].toString());

        if (props.onChangeCommitted) {
            props.onChangeCommitted(event, value);
        }
    }

    return (
    <div className={ styles.barsRangeSliderContainer } style={ props.style }>
        <Typography
            className={ [styles.barsText, styles.sliderLabel].join(' ') }>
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
        <div className={ styles.barsRangeSlider }>
            <TextField
                spellCheck={ false }
                autoCorrect='off'
                style={{ 'width': '40px', minWidth: '40px' }}
                autoCapitalize='off'
                className={ styles.textInputField }
                value={ lowTextValue }
                InputProps={ {
                    disableUnderline: true
                }}
                onChange={ onLowTextChange }
                variant="filled" />
            <Slider
                className={props.className}
                defaultValue={props.defaultValue}
                step={props.step}
                value={[lowValue, highValue]}
                onChange={onSliderChange}
                onChangeCommitted={onSliderChangeCommitted}
                min={props.min}
                valueLabelFormat={props.valueLabelFormat}
                max={props.max}
                classes={{
                    root: styles.slider,
                    track: styles.track,
                    rail: styles.rail,
                    thumb: styles.thumb,
                    active: styles.active,
                    focusVisible: styles.focusVisible,
                    valueLabel: styles.valueLabel,
                }}
                valueLabelDisplay="off" />
            <TextField
                spellCheck={ false }
                autoCorrect='off'
                style={{ 'width': '40px', minWidth: '40px' }}
                autoCapitalize='off'
                className={ styles.textInputField }
                onChange={ onHighTextChange }
                value={ highTextValue }
                InputProps={ {
                    disableUnderline: true
                }}
                variant="filled" />
        </div>
    </div>
    );

}
