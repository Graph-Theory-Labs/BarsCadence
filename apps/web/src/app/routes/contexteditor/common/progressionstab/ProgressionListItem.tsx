'use strict';

import styles from './ProgressionListItem.module.css';

import React, { Fragment, useMemo, useState } from 'react';
import { NameUtils } from '../../../../utils/NameUtils';
import { ChordProgressionModel } from '@barscadence/barsdatamodels';
import { Chord as ChordUtils } from "@tonaljs/tonal";
import { Scale as ScaleUtils } from '@tonaljs/tonal';
import { useContextMenu } from 'react-contexify';
import { ActionContextMenu } from '../../../../common/components/actions/ActionContextMenu';
import { useProgressionActions } from '../../../editor/actions/UseProgressionActions';
import { BarsButtonGroup } from '../../../../common/components/primitives/buttongroup/BarsButtonGroup';
import { BarsButton } from '../../../../common/components/primitives/button/BarsButton';
import PlusSymbol from '../../../../../assets/icons/PlusSymbol.svg';
import DeleteTrashCanSymbol from '../../../../../assets/icons/DeleteTrashCanSymbol.svg';

export interface ProgressionListItemProps {
    chordProgression : ChordProgressionModel;
    index :  number;
    isLast : boolean;
}

export function ProgressionListItem(props : ProgressionListItemProps) {
    const MENU_ID = 'progressionListItemmenu_' + props.chordProgression.chordProgressionId;

    const { show } = useContextMenu({
        id: MENU_ID,
    });

    const [isActive, setIsActive] = useState(false);

    const progressionActions = useProgressionActions(props.chordProgression.chordProgressionId);
    const progressionName = props.chordProgression.chordProgressionMetadata.shortName;

    const displayMenu = (event : React.MouseEvent) => {
        show({
            event,
        });
    }

    const displayProgressions : string[]= useMemo(() => {
        const displayProgressions : string[] = [];

        for (let i = 0; i < props.chordProgression.chordSequence.length; i++) {
            if (i === 4) {
                break;
            }

            let chordDisplayName = props.chordProgression.chordSequence[i].tonicNote + ' ' + props.chordProgression.chordSequence[i].chordType;
            if (props.chordProgression.chordSequence[i].rootNote && props.chordProgression.chordSequence[i].rootNote != '') {
                chordDisplayName += '/' + props.chordProgression.chordSequence[i].rootNote;
            }

            displayProgressions.push(chordDisplayName);
        }

        if (props.chordProgression.chordSequence.length >= 5) {
            displayProgressions.push('...');
        }

        return displayProgressions;
    }, [props.chordProgression.chordSequence]);

    return (
    <div
        key={ "listItem_" + props.chordProgression.chordProgressionId }
        onContextMenu={displayMenu}
        style={(props.isLast) ? { borderBottom: 'none' } : { }}
        className={ isActive ? [styles.progressionListItem, styles.active].join(' ') : styles.progressionListItem }>
        <p className={ [styles.barsText, styles.progressionName].join(' ') }>
            { props.chordProgression.chordProgressionMetadata.shortName }
        </p>
        <div className={ styles.chordContainer }>
        { displayProgressions.map((chordName, index) => {
        return (
            <span key={ "chord_" + index } className={[styles.barsText, styles.chordTag].join(' ')}>
                { chordName }
            </span>
        )})}
        </div>
        <BarsButtonGroup className={ styles.progressionListItemOptions }>
            <BarsButton 
                level="secondary"
                size="small"
                onClick={ (event) => {
                    progressionActions.addToSelectedSection.run();
                }}
                ariaLabel={ `Add ${ progressionName } to this section` }
                iconLeft={<PlusSymbol />}
            />
            <BarsButton 
                level="secondary"
                size="small"
                onClick={ (event) => {
                    progressionActions.remove.run();
                }}
                ariaLabel={ `Delete ${ progressionName }` }
                iconLeft={<DeleteTrashCanSymbol />}
            />
        </BarsButtonGroup>
        <ActionContextMenu
            id={ MENU_ID }
            onVisibilityChange={ setIsActive }
            actions={ [progressionActions.addToSelectedSection, progressionActions.remove] } />
    </div>
    );
}
