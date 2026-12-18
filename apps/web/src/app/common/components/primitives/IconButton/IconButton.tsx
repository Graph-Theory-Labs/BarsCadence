'use strict';

import styles from './IconButton.module.css';

import React, { ReactElement } from 'react';

export interface IconButtonProps {
    onClick?: () => void;
    size?: 'small' | 'medium';
    level?: 'primary' | 'secondary' | 'danger';
    disabled?: boolean;
    interactable?: boolean;
    icon?: ReactElement<any, any>;
    className?: string;
    style?: React.CSSProperties;
    tooltip?: string;
}

export function IconButton(props: IconButtonProps) {
    const size = styles[props.size || 'medium'];
    const level = styles[props.level || 'primary'];

    const className = [];
    if (props.className) {
        className.push(props.className);
    }

    className.push(styles.iconButton);
    className.push(level);
    className.push(size);

    return (
        <div className={ className.join(' ') }>
            { props.icon }
        </div>
    );
}