'use strict';

import styles from './SongBlockContextEditor.module.css';

import React, { Fragment, useCallback, useContext, useLayoutEffect } from 'react';
import { useEditorStore } from '../../../editor/state/EditorState';
import { SongBlockModel } from '@barscadence/barsdatamodels';
import { SectionDetailsTab } from './SectionDetailsTab';
import { FrameworkSelectionContext } from '../../../editor/frameworkeditor/FrameworkSelectionContext';
import { ConfigSection } from '../../common/primitives/ConfigSection';
import { useNavigate } from 'react-router-dom';
import { ExportActions } from '../../common/export/ExportActions';

export function SongBlockContextEditor() {
    const { selectedSongBlockIds, setSelectedSongBlockIds } = useContext(FrameworkSelectionContext);

    const getSongBlockById = useEditorStore(state => state.getSongBlockById);
    const songBlockModel : SongBlockModel = getSongBlockById(selectedSongBlockIds[0] as string) as SongBlockModel;


    // this is to cover the scenario where the user deletes the selected section
    // while the section context editor is open
    useLayoutEffect(() => {
        if (!songBlockModel) {
            setSelectedSongBlockIds([]);
        }
    }, [songBlockModel]);

    return (
    <Fragment>
        {( songBlockModel ) && (
        <Fragment>
            <SectionDetailsTab songBlockModel={ songBlockModel } />
            <ConfigSection
                title="Export"
                paddingBottom={ 0 }
                headerAction={
                    <ExportActions target={ { kind: 'SECTION', sectionIds: [songBlockModel.songBlockId] } } fileName={ songBlockModel.songBlockShortName } />
                }>
            </ConfigSection>
        </Fragment>
        )}
    </Fragment>
    );
}
