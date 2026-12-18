'use strict';

import styles from './BarsSlider.module.css';

import FormControl from '@mui/material/FormControl';
import Slider from '@mui/material/Slider';
import React, { ReactNode } from 'react';
import Typography from '@mui/material/Typography';
import InfoCircleSymbol from '../../../../../assets/icons/InfoCircleSymbol.svg';
import { BarsTooltip } from '../tooltip/BarsTooltip';

export interface BarsSliderProps {
    defaultValue?: number;
    step?: number;
    style?: React.CSSProperties;
    value?: number | number[];
    disabled?: boolean;
    min?: number;
    max?: number;
    label?: string;
    className?: string;
    formClassName?: string;
    secondaryLabel?: string;
    tooltip?: string;
    valueLabelDisplay?: 'on' | 'off' | 'auto' | undefined;
    onChange?: ((event: Event, value: number | number[], activeThumb: number) => void) | undefined;
    onChangeCommitted?: ((event: Event | React.SyntheticEvent<Element, Event>, value: number | number[]) => void) | undefined;
    valueLabelFormat?: ((value: number, index: number) => ReactNode) | undefined;
}

export function BarsSlider(props: BarsSliderProps) {

    return (
    <FormControl className={ [styles.sliderContainer, props.formClassName].join(' ') } style={ props.style }>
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
        <Slider
            className={props.className}
            defaultValue={props.defaultValue}
            disabled={props.disabled}
            aria-label={props.label}
            style={(props.disabled) ? { cursor: 'not-allowed' } : {}}
            step={props.step}
            value={props.value}
            onChange={props.onChange}
            onChangeCommitted={props.onChangeCommitted}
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
            valueLabelDisplay={ props.valueLabelDisplay || "auto" } />
    </FormControl>
    );
}