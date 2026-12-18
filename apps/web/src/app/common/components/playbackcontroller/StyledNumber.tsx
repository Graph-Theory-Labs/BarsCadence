'use strict';

import styles from './StyledNumber.module.css';

import React, { Fragment } from 'react';

export interface StyledNumberProps {
    number : number;
    paddingAmount : number;
}

export function StyledNumber(props: StyledNumberProps) {

    // Convert the number to a string and pad with leading zeros
    const paddedNumber = props.number.toString().padStart(props.paddingAmount, '0');

    // Split the string into an array of single-character strings
    const digits =  paddedNumber.split('');

    return (
        <div className={ [styles.barsText, styles.styledNumber].join(' ') }>
            <span className={ styles.zeroValue }>
                {digits.map((digit, i) =>
                <Fragment key={i}>
                    {(parseInt(digit) === 0 && i < digits.length - 1) && (digit + ' ')}  
                    {(parseInt(digit) > 0 || i == digits.length - 1) &&
                        <span
                            style={ (i !== digits.length - 1) ? { paddingRight: '8.41px'} : {} }
                            className={ styles.realValue }>
                            {digit}
                        </span>
                    }
                </Fragment>
                )}
            </span>
        </div>
    );
}