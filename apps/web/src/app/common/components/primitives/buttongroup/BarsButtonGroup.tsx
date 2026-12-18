'use strict';

import { BarsButton, BarsButtonProps } from '../button/BarsButton';
import styles from './BarsButtonGroup.module.css';

import React, { Children, Fragment, PropsWithChildren, ReactElement } from 'react';

export interface BarsButtonGroupProps extends PropsWithChildren<BarsButtonProps> {
    className?: string;

    /** Its buttons; one can be left out on a condition, as in any other element. */
    children?: React.ReactNode;
}

export function BarsButtonGroup(props: BarsButtonGroupProps) {
    const classNames = [styles.barsButtonGroup];

    if (props.className) {
        classNames.push(props.className);
    }

    return (
        <div className={ classNames.join(' ') }>
            { props.children }
        </div>
    );
}
