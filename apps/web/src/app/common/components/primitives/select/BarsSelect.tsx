'use strict';

import styles from './BarsSelect.module.css';

import React, { ReactNode, useCallback } from 'react';
import FormControl from '@mui/material/FormControl';
import Typography from '@mui/material/Typography';
import Select, { SelectChangeEvent } from '@mui/material/Select';
import DownChevronSymbol from '../../../../../assets/icons/DownChevronSymbol.svg';
import SvgIcon from '@mui/material/SvgIcon';
import { BarsTooltip } from '../tooltip/BarsTooltip';
import InfoCircleSymbol from '../../../../../assets/icons/InfoCircleSymbol.svg';

export interface BarsSelectProps {
    style? : React.CSSProperties;
    label? : string;
    secondaryLabel? : string;
    disabled? : boolean;
    placeholder? : string;
    value? : string;
    error? : boolean;
    helperText? : string;
    children? : ReactNode;
    tooltip? : string;
    hideHelper? : boolean;
    onChange? : ((event: SelectChangeEvent<string>, child: ReactNode) => void) | undefined;
    /** What the closed select shows for the chosen value, when it should be shorter than the option's text. */
    renderValue? : (value : string) => ReactNode;
    onOpen? : ((event: React.SyntheticEvent) => void) | undefined;
    onClose? : ((event: React.SyntheticEvent) => void) | undefined;
    classes?: {
        select?: string;
        icon?: string;
        root?: string;
    };
}

function DownwardChevronIcon(props : any) {
    return (
        <SvgIcon {...props}>
            <DownChevronSymbol />
        </SvgIcon>
    );
}

export function BarsSelect(props: BarsSelectProps) {
    const {  } = props;

    const onOpen = useCallback((event : React.SyntheticEvent) => {
        if (props.onOpen) {
            props.onOpen(event);
        }
    }, [props.onOpen]);

    const onClose = useCallback((event : React.SyntheticEvent) => {
        if (props.onClose) {
            props.onClose(event);
        }
    }, [props.onClose]);

    return (
    <FormControl className={ styles.selectFieldBlock } style={ props.style }>
        { props.label && (
            <Typography
                className={ [styles.barsText, styles.selectLabel].join(' ') }>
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
        )}
        <Select
            className={ styles.barsSelectInput }
            value={props.value || '' }
            fullWidth
            spellCheck={ false }
            disabled={ props.disabled }
            autoCorrect='off'
            autoCapitalize='off'
            inputProps={{
                placeholder: props.placeholder,
            }}
            disableUnderline
            variant="filled"
            onOpen={ onOpen }
            onClose={ onClose }
            classes={{
                select: [styles.barsSelectInputSelector, props.classes?.select].join(' '),
                icon: [styles.barsSelectInputIcon, props.classes?.icon].join(' '),
                root: [styles.barsSelectInputRoot, props.classes?.root].join(' '),
            }}
            IconComponent={ DownwardChevronIcon }
            renderValue={ props.renderValue }
            onChange={props.onChange}>
            { props.children }
        </Select>
        { !props.hideHelper && (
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