'use strict';

import styles from './TopMenuBar.module.css';

import React, { useContext } from 'react';
import { Breadcrumbs } from '../breadcrumbs/Breadcrumbs';
import { BreadcrumbsContext } from '../breadcrumbs/BreadcrumbsContext';
import HeaderLogo from './HeaderLogo.svg';
import { WindowSizeContext } from '../../../launch/WindowSizeContext';

export const TopMenuBar = React.memo(() => {
    const { compositionDisplayName, showLogo } = useContext(BreadcrumbsContext);
    const { windowSize } = useContext(WindowSizeContext);

    return (
    <div className={ styles.topMenuContainer }>
        <div className={ styles.leftMenuSection }>
            <div className={ styles.innerLeftMenuSection }>
                <Breadcrumbs />
                {(compositionDisplayName && !windowSize.includes("SMALL")) && (
                    <div className={ [styles.barsText, styles.compositionDisplayName].join(' ') }>
                        { compositionDisplayName }
                    </div>
                )}
            </div>
        </div>
        <div className={ styles.draggingZoneSection }>
        </div>
        <div className={ styles.rightMenuSection } id='topMenuActions'>
        </div>
        <div className={ styles.absoluteCenterSection}>
            <div className={ styles.absoluteCenterSectionInner }>
                <div className={ styles.headerLogoContainer } style={ (showLogo) ? { opacity: 1 } : { opacity: 0 } }>
                    <HeaderLogo />
                </div>
            </div>
        </div>
    </div>
    );
});
