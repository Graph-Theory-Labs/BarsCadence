'use strict';

import styles from './BarsButton.module.css';

import React, { Fragment, ReactElement } from 'react';
import { BarsTooltip } from '../tooltip/BarsTooltip';
export interface BarsButtonProps {
    onClick?: (event : React.MouseEvent) => void;
    label?: string | ReactElement<any, any>;
    size?: 'small' | 'medium';
    level?: 'primary' | 'secondary' | 'danger';
    disabled?: boolean;
    iconLeft?: ReactElement<any, any>;
    iconRight?: ReactElement<any, any>;
    className?: string;
    style?: React.CSSProperties;
    tooltip?: string;
    elementDirection? : 'horizontal' | 'vertical';
    type?: 'button' | 'submit' | 'reset';
    depressed?: boolean;
    /** What the button does, for a button that shows only an icon; its tooltip, where it has one, otherwise. */
    ariaLabel?: string;
    ariaControls?: string;
    ariaHasPopup?: boolean;
    ariaExpanded?: boolean;
    tooltipPlacement?: 'top' | 'bottom' | 'left' | 'right';
    id?: string;
    focusOnKeyDown?: boolean;
}

export function BarsButton(props: BarsButtonProps) {
    const size = styles[props.size || 'medium'];
    const level = styles[props.level || 'primary'];
    const elementDirection = styles[props.elementDirection || 'horizontal'];
    const buttonType = props.type || 'button';

    const className = [];
    className.push(styles.barsButton);

    if (props.depressed) {
        className.push(styles.depressed);
    }

    className.push(level);
    className.push(size);

    if (props.className) {
        className.push(props.className);
    }

    // Named here rather than by MUI's tooltip, which names its child with the title only where the child
    // passes no aria-label of its own, and this one always passes one, if only as undefined.
    const button = (
        <button
            id={ props.id }
            disabled={ props.disabled }
            style={ props.style }
            className={ className.join(' ') }
            tabIndex={ 0 }
            aria-label={ props.ariaLabel ?? props.tooltip }
            aria-controls={ props.ariaControls }
            aria-haspopup={ props.ariaHasPopup }
            aria-expanded={ props.ariaExpanded }
            type={ buttonType }
            onClick={ props.onClick }>
            <span className={ [styles.buttonContents, elementDirection].join(' ') }>
                { (!!props.iconLeft) && 
                    <span className={ [styles.iconLeft, styles.buttonIcon].join(' ') }>
                        { props.iconLeft }
                </span> }
                { (!!props.label) &&
                    <span className={ [styles.barsText, styles.regularFontWeight, styles.regularText, styles.buttonText].join(' ')  }>
                        { props.label }
                    </span>
                }
                { (!!props.iconRight) && 
                    <span className={ [styles.iconRight, styles.buttonIcon].join(' ') }>
                        { props.iconRight }
                </span> }
            </span>
        </button>
    );

    return (
    <Fragment>
        { (props.tooltip && !props.disabled) && (
            <BarsTooltip
                placement={ props.tooltipPlacement || undefined }
                title={ props.tooltip }>
                { button }
            </BarsTooltip>
        )}
        { (!props.tooltip || (props.tooltip && props.disabled)) && (
            button
        )}
    </Fragment>
    );
}
