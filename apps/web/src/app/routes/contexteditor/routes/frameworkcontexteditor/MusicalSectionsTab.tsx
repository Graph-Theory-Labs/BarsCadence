'use strict';

import styles from './MusicalSectionsTab.module.css';

import { SongBlockModel, SectionType } from '@barscadence/barsdatamodels';
import React, { Fragment, useState } from 'react';
import * as UUID from 'uuid';
import { NameUtils } from '../../../../utils/NameUtils';
import { useEditorStore } from '../../../editor/state/EditorState';
import { MusicalSectionItem } from './MusicalSectionItem';
import { ConfigSection } from '../../common/primitives/ConfigSection';
import PlusSymbol from '../../../../../assets/icons/PlusSymbol.svg';
import { BarsButton } from '../../../../common/components/primitives/button/BarsButton';

export interface MusicalSectionsTabProps {
    songBlockModels: SongBlockModel[];
}

export function MusicalSectionsTab(props : MusicalSectionsTabProps) {
    const addSongBlock = useEditorStore(state => state.addSongBlock);

    const onAddSongBlockClick = (event : React.MouseEvent) => {
        const uuid = UUID.v4();
        const songBlockModel : SongBlockModel = {
            songBlockId: uuid,
            songBlockShortName: NameUtils.getUniqueName("Section"),
            sectionType: SectionType.OTHER,
            progressionIds: [],
            instrumentTracks: {
            },
        };
    
        addSongBlock(songBlockModel);
    };

    return (
    <ConfigSection
        headerAction={
            <BarsButton
                level='secondary'
                size='small'
                tooltip='Add Section'
                iconLeft={<PlusSymbol />} 
                onClick={ onAddSongBlockClick } />
        }
        bodySidePadding={ 0 }
        title="Sections">
        <div className={ styles.musicalSectionList }>
            { props.songBlockModels.map((songBlockModel, index) => (
                <MusicalSectionItem
                    songBlockModel={songBlockModel}
                    index={index}
                    isLast={index === props.songBlockModels.length - 1}
                    key={index} />
            ))}
        </div>
    </ConfigSection>
    );
}