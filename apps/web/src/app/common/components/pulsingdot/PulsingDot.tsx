'use strict';

import styles from './PulsingDot.module.css';

import React from 'react';
import { useEditorLayout } from '../../../routes/editor/layout/EditorLayout';

export interface PulsingDotProps {
    onClick?: () => void;
    className?: string;
}

/** The dot that offers a product tour; a layout without tours shows none. */
export function PulsingDot(props: PulsingDotProps) {
    const { productTours } = useEditorLayout();
    if (!productTours) {
        return null;
    }

    const classes = [styles.dotContainer];
    if (props.className) {
        classes.push(props.className);
    }

    return (
    <div className={ classes.join(' ') } onClick={ props.onClick }>
        <div className={ styles.dot }></div>
    </div>
    );
}