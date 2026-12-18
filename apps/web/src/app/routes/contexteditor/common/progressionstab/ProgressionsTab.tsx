'use strict';

import styles from './ProgressionsTab.module.css';

import React, { Fragment } from 'react';
import { useEditorStore } from '../../../editor/state/EditorState';
import { ChordProgressionModel, SongBlockModel } from '@barscadence/barsdatamodels';
import { ProgressionCreator } from '../progressioncreator/ProgressionCreator';
import { ProgressionListItem } from './ProgressionListItem';
import BarsMediaPlayer from '../../../../mediaplayer/BarsMediaPlayer';
import { ConfigSection } from '../primitives/ConfigSection';
import { BarsButton } from '../../../../common/components/primitives/button/BarsButton';
import PlusSymbol from '../../../../../assets/icons/PlusSymbol.svg';
import Modal from '@mui/material/Modal';
import Box from '@mui/material/Box';

export interface ProgressionTabProps {
    songBlockModel : SongBlockModel | null | undefined;
}

export function ProgressionsTab(props : ProgressionTabProps) {
    const [isCreateNewProgressionModalOpen, setIsCreateNewProgressionModalOpen] = React.useState(false);

    const availableChordProgressions : ChordProgressionModel[] = useEditorStore(state => state.chordProgressions);

    const openCreateNewProgressionModal = (event : React.MouseEvent) => {
        setIsCreateNewProgressionModalOpen(true);
    };

    const closeModal = () => {
        setIsCreateNewProgressionModalOpen(false);
    }

    return (
    <ConfigSection
        headerAction={
            <BarsButton
                level='secondary'
                size='small'
                tooltip='Add Progression'
                iconLeft={<PlusSymbol />} 
                onClick={ openCreateNewProgressionModal } />
        }
        bodySidePadding={ 0 }
        title="Progressions">
        <Modal
            classes={{
                'root': styles.modalBackdrop,
            }}
            open={ isCreateNewProgressionModalOpen }>
            <Box className={ [styles.modal, styles.progressionCreatorModal].join(' ') }>
                <ProgressionCreator closeModal={ closeModal }/>
            </Box>
        </Modal>
        <div className={ styles.progressionList }>
            { availableChordProgressions.map((chordProgression, index) => (
                <ProgressionListItem
                    chordProgression={ chordProgression }
                    index={ index }
                    isLast={ index === availableChordProgressions.length - 1 }
                    key={ index } />
            ))}
        </div>
    </ConfigSection>
    );
}
