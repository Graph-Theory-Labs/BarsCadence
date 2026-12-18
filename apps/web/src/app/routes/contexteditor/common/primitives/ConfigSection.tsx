'use strict';

import styles from './ConfigSection.module.css';

import React, { CSSProperties } from 'react';

export interface ConfigSectionProps {
    title: string;
    children?: React.ReactNode;
    style?: React.CSSProperties;
    bodyGapSize?: number;
    secondaryHeaderAction?: React.ReactNode;
    headerAction?: React.ReactNode;
    bodySidePadding?: number;
    className?: string;
    direction?: 'row' | 'column';
    bodyClassName?: string;
    paddingBottom?: number;
}

export const ConfigSection = React.memo((props: ConfigSectionProps) => {
    const bodyGapSize = props.bodyGapSize ?? 20;
    const bodySidePadding = props.bodySidePadding ?? 20;
    const paddingBottom = props.paddingBottom ?? 0;

    const direction = props.direction ?? 'column';

    return (
    <div
        className={ [styles.configSectionContainer, props.className].join(' ') }
        style={ props.style }>
        <div className={ styles.configSectionHeaderContainer }>
            <div
                className={ [styles.barsText, styles.configSectionHeader].join(' ') }>
                { props.title }
            </div>
            <div className={ styles.actionContainer }>
                { props.secondaryHeaderAction }
                { props.headerAction }
            </div>
        </div>
        <div
            className={ [styles.configSectionBody, props.bodyClassName, styles[direction]].join(' ') }
            style={{ gap: bodyGapSize, paddingLeft: bodySidePadding, paddingRight: bodySidePadding, paddingBottom }}>
            { props.children }
        </div>
    </div>
    );
});
