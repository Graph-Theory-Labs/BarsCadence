'use strict';

import styles from './MusicalSectionItem.module.css';

import React, { useState } from 'react';
import { SongBlockModel } from '@barscadence/barsdatamodels';
import { useContextMenu } from 'react-contexify';
import { ActionContextMenu } from '../../../../common/components/actions/ActionContextMenu';
import { useSectionActions } from '../../../editor/actions/UseSectionActions';
import { BarsButtonGroup } from '../../../../common/components/primitives/buttongroup/BarsButtonGroup';
import { BarsButton } from '../../../../common/components/primitives/button/BarsButton';
import PlusSymbol from '../../../../../assets/icons/PlusSymbol.svg';
import DeleteTrashCanSymbol from '../../../../../assets/icons/DeleteTrashCanSymbol.svg';
import PencilSymbol from '../../../../../assets/icons/PencilSymbol.svg';

export interface MusicalSectionItemProps {
    songBlockModel: SongBlockModel;
    index: number;
    isLast: boolean;
}

export function MusicalSectionItem(props : MusicalSectionItemProps) {
    const MENU_ID = 'sectionListItemMenu_' + props.songBlockModel.songBlockId + '_' + props.index;

    const { show } = useContextMenu({
        id: MENU_ID,
    });

    const [isActive, setIsActive] = useState(false);

    const sectionActions = useSectionActions(props.songBlockModel.songBlockId);
    const sectionName = props.songBlockModel.songBlockShortName;

    const displayMenu = (event : React.MouseEvent) => {
        show({
            event,
        });
    }


    return (
    <div
        className={ isActive ? [styles.blockContainer, styles.active].join(' ') : styles.blockContainer }
        style={(props.isLast) ? { borderBottom: 'none' } : { }}
        onContextMenu={displayMenu}>
        <p className={ [styles.barsText, styles.songBlockTitle].join(' ') }>
            { props.songBlockModel.songBlockShortName }
        </p>
        <BarsButtonGroup className={ styles.sectionListItemOptions }>
            <BarsButton 
                level="secondary"
                size="small"
                onClick={ (event) => {
                    sectionActions.addToArrangement.run();
                }}
                ariaLabel={ `Add ${ sectionName } to the arrangement` }
                iconLeft={<PlusSymbol />}
            />
            <BarsButton 
                level="secondary"
                size="small"
                onClick={ (event) => {
                    sectionActions.edit.run();
                }}
                ariaLabel={ `Edit ${ sectionName }` }
                iconLeft={<PencilSymbol />}
            />
            <BarsButton 
                level="secondary"
                size="small"
                onClick={ (event) => {
                    sectionActions.remove.run();
                }}
                ariaLabel={ `Delete ${ sectionName }` }
                iconLeft={<DeleteTrashCanSymbol />}
            />
        </BarsButtonGroup>
        <ActionContextMenu
            id={ MENU_ID }
            onVisibilityChange={ setIsActive }
            actions={ [
                { ...sectionActions.edit, label: 'Edit Section', icon: undefined },
                { ...sectionActions.remove, icon: undefined },
            ] } />
    </div>
    );
}