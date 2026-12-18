'use strict';

import styles from './NoCompositions.module.css';

import React, { useCallback, useContext, useEffect } from 'react';
import { BarsButton } from '../../../common/components/primitives/button/BarsButton';
import PlusSymbol from '../../../../assets/icons/PlusSymbol.svg';
import RadioMusicSymbol from '../../../../assets/icons/RadioMusicSymbol.svg';
import DrumKitSymbol from '../../../../assets/icons/DrumKitSymbol.svg';
import { useNavigate } from 'react-router-dom';
import { BreadcrumbsContext } from '../../../common/components/breadcrumbs/BreadcrumbsContext';
import { OpenFileButton } from '../openfile/OpenFileButton';
import { chooseEditorLayout } from '../../editor/layout/EditorLayout';


export interface NoCompositionsProps {
}

/*
<BarsButton
    level='secondary'
    iconLeft={ <PlusSymbol /> }
    size='medium'
    label='Watch Tutorial'
    style={ { borderRadius: '100px' } } />
*/

export function NoCompositions(props: NoCompositionsProps) {
    const navigate = useNavigate();
    const { setBackPath, setBackPathLabel, setShowBackNavigation } = useContext(BreadcrumbsContext);

    useEffect(() => {
        setShowBackNavigation(false);
        setBackPath('');
        setBackPathLabel('');
    }, []);

    // The tutorial is the editor's product tours, which a phone's editor leaves out, so a phone is promised none.
    const offersTutorial = chooseEditorLayout().productTours;

    const handleCreateCompositionClick = useCallback(() => {
        navigate("/app/portal/selectnewcomposition", { state: { isFromNoComposition: true } });
    }, [navigate]);

    return (
    <div className={ styles.noCompositionsContainer }>
        <div className={ styles.topSection }>
            <DrumKitSymbol />
            <div className={ styles.textSection }>
                <div className={ [styles.barsText, styles.largeText, styles.mediumWeightText ].join(' ') }>Create Your First Composition</div>
                <div className={ [styles.barsText, styles.regularText, styles.regularWeightText, styles.noCompositionSubText].join(' ') }>
                    { offersTutorial
                        ? "Let's make music! Our tutorial guides you through your first creation."
                        : 'Pick a style and Bars writes the first draft; tap anything to change it.' }
                </div>
            </div>
        </div>
        <BarsButton
            level='primary'
            iconLeft={ <PlusSymbol /> }
            size='medium'
            onClick={ handleCreateCompositionClick }
            style={ { width: '100%' } }
            label='Create Composition' />
        <OpenFileButton style={ { width: '100%', marginTop: -26 } } />
        <BarsButton
            level='secondary'
            iconLeft={ <RadioMusicSymbol /> }
            size='medium'
            onClick={ () => navigate('/app/portal/radio') }
            style={ { width: '100%', marginTop: -26 } }
            label='Listen to the Radio' />
    </div>
    );
}