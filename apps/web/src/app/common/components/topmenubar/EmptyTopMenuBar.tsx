'use strict';

import styles from './TopMenuBar.module.css';

import React from 'react';
import HeaderLogo from './HeaderLogo.svg';

export interface EmptyTopMenuBarProps {

}

export function EmptyTopMenuBar(props: EmptyTopMenuBarProps) {

    return (
    <div className={ styles.topMenuContainer }>
        <div className={ styles.draggingZoneSection }>
        </div>
        <div className={ styles.absoluteCenterSection}>
            <div className={ styles.absoluteCenterSectionInner }>
                <div className={ styles.headerLogoContainer }>
                    <HeaderLogo />
                </div>
            </div>
        </div>
    </div>
    );
}
