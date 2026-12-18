'use strict';

import styles from './IntentContextEditor.module.css';

import React, { Fragment, useCallback, useContext, useEffect, useLayoutEffect } from 'react';
import { useEditorStore } from '../../../editor/state/EditorState';
import { BaseInstrumentModel, BaseIntentBlockModel, SongBlockModel } from '@barscadence/barsdatamodels';
import { FrameworkSelectionContext } from '../../../editor/frameworkeditor/FrameworkSelectionContext';
import { IntentDetailsTab } from './IntentDetailsTab';
import { useHotkeys } from 'react-hotkeys-hook';
import { ConfigSection } from '../../common/primitives/ConfigSection';
import { useNavigate } from 'react-router-dom';
import { ExportActions } from '../../common/export/ExportActions';

export function IntentContextEditor() {
    const { selectedIntentIds, selectedSongBlockIds, setSelectedIntentIds, setSelectedInstrumentIds } = useContext(FrameworkSelectionContext);

    const getSongBlockById = useEditorStore(state => state.getSongBlockById);
    const getIntentBlockById = useEditorStore(state => state.getIntentBlockById);
    const deleteIntentBlockById = useEditorStore(state => state.deleteIntentBlockById);
    const getInstrumentIdFromIntentBlockId = useEditorStore(state => state.getInstrumentIdFromIntentBlockId);
    const getInstrumentById = useEditorStore(state => state.getInstrumentById);


    let songBlockModel : SongBlockModel = getSongBlockById(selectedSongBlockIds[0] as string) as SongBlockModel;
    let intentBlockModel : BaseIntentBlockModel = getIntentBlockById(selectedSongBlockIds[0] as string,
        selectedIntentIds[0] as string) as BaseIntentBlockModel;

    const instrumentId = getInstrumentIdFromIntentBlockId(selectedSongBlockIds[0] as string, selectedIntentIds[0] as string);
    const instrumentModel = getInstrumentById(instrumentId as string) as BaseInstrumentModel;

    useLayoutEffect(() => {
        if (!intentBlockModel || !songBlockModel || !instrumentModel) {
            setSelectedIntentIds([]);
            setSelectedInstrumentIds([]);
        }
    }, [intentBlockModel, songBlockModel, instrumentModel]);

    const deleteIntentBlock = useCallback(() => {
        setSelectedIntentIds([]);
        deleteIntentBlockById(songBlockModel.songBlockId, intentBlockModel.intentBlockId);
    }, [setSelectedIntentIds, deleteIntentBlockById, songBlockModel, intentBlockModel]);

    useHotkeys(['backspace', 'delete'], () => {
        deleteIntentBlock();
    });

    return (
    <Fragment>
        { (intentBlockModel && songBlockModel && instrumentModel) && (
        <Fragment>
            <IntentDetailsTab intentBlockModel={ intentBlockModel } songBlockModel={ songBlockModel } instrumentModel={ instrumentModel } />
            <ConfigSection
                title="Export"
                paddingBottom={ 0 }
                headerAction={
                    <ExportActions target={ { kind: 'INTENT', intentId: intentBlockModel.intentBlockId } } fileName={ instrumentModel.instrumentShortName + '_' + intentBlockModel.type } />
                }>
            </ConfigSection>
        </Fragment>)}
    </Fragment>
    );
}
