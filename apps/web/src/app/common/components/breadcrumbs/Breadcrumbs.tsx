'use strict';

import styles from './Breadcrumbs.module.css';

import React, { useCallback, useContext } from 'react';
import { useNavigate } from "react-router-dom";
import { BreadcrumbsContext } from './BreadcrumbsContext';
import { BarsButton } from '../primitives/button/BarsButton';
import LeftArrowSymbol from '../../../../assets/icons/LeftArrowSymbol.svg';
import { isOnCoverEntry } from '../../../utils/UseCloseOnBack';

/** The back button. Work is saved in this browser as it changes, so leaving never loses it. */
export function Breadcrumbs() {
    const { setBreadcrumbsCompositionId, setCompositionDisplayName, setBreadcrumbsSongBlockId,
        setSongBlockDisplayName, setBackPath, setBackPathLabel, backPath, backPathLabel, showBackNavigation, coverBack } = useContext(BreadcrumbsContext);
    const navigate = useNavigate();

    const handleBackButtonClick = useCallback(() => {
        // over a screen of its own, such as Arrange on a phone, it closes that one, as going back does
        if (coverBack) {
            coverBack.close();
            return;
        }
        if (!backPath) {
            return;
        }
        // left from over the sheet or Arrange on a phone, the portal takes the place of their entry in the
        // history, so going back from it returns to the song, as it would had they been closed first
        navigate(backPath, { replace: isOnCoverEntry() });
        setBreadcrumbsCompositionId('');
        setCompositionDisplayName('');
        setBreadcrumbsSongBlockId('');
        setSongBlockDisplayName('');
        setBackPath('');
        setBackPathLabel('');
    }, [backPath, coverBack]);

    return (
        <div className={ styles.breadcrumbs }>
            { (backPath && backPathLabel && showBackNavigation) && (
                <BarsButton 
                    size='small'
                    level='secondary'
                    className={ styles.backButton }
                    onClick={ handleBackButtonClick }
                    tooltip={ coverBack ? coverBack.label : backPathLabel }
                    iconLeft={ <LeftArrowSymbol /> } />
            )}
        </div>
    );
}
