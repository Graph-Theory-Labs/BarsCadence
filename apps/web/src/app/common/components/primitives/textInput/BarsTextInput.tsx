'use strict';

import styles from './BarsTextInput.module.css';

import React, { Fragment, ReactNode, useEffect, useState } from 'react';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import FormControl from '@mui/material/FormControl';
import { InputBaseComponentProps } from '@mui/material/InputBase';
import { BarsTooltip } from '../tooltip/BarsTooltip';
import InfoCircleSymbol from '../../../../../assets/icons/InfoCircleSymbol.svg';

export interface BarsTextInputProps {
    label : string;
    secondaryLabel? : string;
    hideSecondaryLabel? : boolean;
    placeholder? : string;
    error? : boolean;
    style? : React.CSSProperties;
    className? : string;
    type? : string;
    tooltip? : string;
    inputProps?: InputBaseComponentProps;
    helperText? : string | ReactNode;
    value? : string;
    onChange? : (event : React.ChangeEvent<HTMLInputElement>) => void;
    onKeyDown? : (event : React.KeyboardEvent<HTMLInputElement>) => void;
}

export function BarsTextInput(props : BarsTextInputProps) {
    const type = props.type || 'text';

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
            <TextField
                placeholder={ props.placeholder }
                fullWidth
                spellCheck={ false }
                autoCorrect='off'
                autoCapitalize='off'
                inputProps={ props.inputProps }
                onChange={ props.onChange }
                onKeyDown={ props.onKeyDown }
                className={ (props.error) ? [styles.textInputField, styles.errorModifier].join(' ') : styles.textInputField }
                type={ type }
                value={ props.value }
                InputProps={ {
                    disableUnderline: true
                }}
                variant="filled" />
                { !props.hideSecondaryLabel && (
                    <Typography
                        className={ (props.error) ?
                            [styles.barsText, styles.errorHelperText].join(' ') :
                            [styles.barsText, styles.helperText].join(' ') }>
                        {props.helperText }
                    </Typography>
                )}
        </FormControl>
    );
}