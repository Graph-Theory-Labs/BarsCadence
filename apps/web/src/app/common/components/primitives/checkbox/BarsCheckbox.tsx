'use strict';

import styles from './BarsCheckbox.module.css';

import CheckedIcon from './CheckedIcon.svg';
import SmallCheckedIcon from './SmallCheckedIcon.svg';
import UncheckedIcon from './UncheckedIcon.svg';
import HoverUncheckedIcon from './HoverUncheckedIcon.svg';
import DisabledIcon from './DisabledIcon.svg';

import React, { Fragment, useState } from 'react';
import Checkbox from '@mui/material/Checkbox';

export interface BarsCheckboxProps {

    size? : 'small' | 'medium';
    color? : 'primary' | 'secondary';
    checked? : boolean;
    onChange? : (event : React.ChangeEvent<HTMLInputElement>) => void;
    defaultChecked? : boolean;
    disabled? : boolean;
    label? : string;
    error? : boolean;
    className? : string;
}

export function BarsCheckbox(props: BarsCheckboxProps) {
    const [hover, setHover] = useState(false);

    const size = props.size || 'medium';
    const color = props.color || 'primary';

    let className = [styles.barsCheckbox, props.className].join(' ');

    if (props.error) {
        className = [className, styles.errorModifier].join(' ');
    }

    return (
    <Checkbox 
        classes={{
            root: styles.barsCheckbox,
        }}
        onMouseEnter={ () => { setHover(true); } }
        onMouseLeave={ () => { setHover(false); } }
        size={ size }
        checkedIcon={ props.disabled ? <DisabledIcon /> : ((size === 'small') ? <SmallCheckedIcon /> : <CheckedIcon />)}
        icon={ props.disabled ? <DisabledIcon /> : ((hover) ? <HoverUncheckedIcon /> : <UncheckedIcon />) }
        color={ color }
        checked={ props.checked }
        onChange={ props.onChange }
        className={ className }
        tabIndex={0}
        defaultChecked={ props.defaultChecked }
        disabled={ props.disabled }
        disableRipple={ true }
        inputProps={ { 'aria-label': props.label } }
    />
    );
}