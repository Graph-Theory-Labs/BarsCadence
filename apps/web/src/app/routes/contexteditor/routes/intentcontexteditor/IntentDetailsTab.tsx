'use strict';

import { BaseInstrumentModel, BaseIntentBlockModel, defaultIntentOptions, defaultTechniqueFor,
    InstrumentType, MusicIntent, newIntentSeed, SongBlockModel } from '@barscadence/barsdatamodels';
import React, { Fragment, ReactNode, useCallback } from 'react';
import MenuItem from '@mui/material/MenuItem';
import { SelectChangeEvent } from '@mui/material/Select/SelectInput';
import { useEditorStore } from '../../../editor/state/EditorState';
import { ObjectUtils } from '../../../../utils/ObjectUtils';
import { ConfigSection } from '../../common/primitives/ConfigSection';
import { BarsSelect } from '../../../../common/components/primitives/select/BarsSelect';
import { BarsButton } from '../../../../common/components/primitives/button/BarsButton';
import ArrowReloadHorizontal2 from '../../../../../assets/icons/ArrowReloadHorizontal2.svg';
import { TechniqueDetailsForm } from './detailforms/TechniqueDetailsForm';

const MUSIC_INTENT_OPTIONS = [
    { value: MusicIntent.LEAD, label: 'Melody' },
    { value: MusicIntent.RHYTHM, label: 'Rhythm' },
];

const DRUM_KIT_INTENT_OPTIONS = [
    { value: MusicIntent.DRUM_KIT, label: 'Drum Kit' },
];

export interface IntentDetailsTabProps {
    intentBlockModel : BaseIntentBlockModel;
    songBlockModel : SongBlockModel;
    instrumentModel : BaseInstrumentModel;
}

export function IntentDetailsTab(props : IntentDetailsTabProps) {
    const updateIntentBlockById = useEditorStore(state => state.updateIntentBlockById);

    const isDrumKit = props.instrumentModel.instrumentType === InstrumentType.DRUM_KIT;
    const intentTypeOptions = isDrumKit ? DRUM_KIT_INTENT_OPTIONS : MUSIC_INTENT_OPTIONS;

    const onIntentTypeChange = useCallback((event : SelectChangeEvent<string>, _child : ReactNode) => {
        const intentType = event.target.value as MusicIntent;
        if (intentType === props.intentBlockModel.type) {
            return;
        }
        // A new type means a new technique; the seed carries over so the block keeps its identity.
        const technique = defaultTechniqueFor(intentType);
        const updated : BaseIntentBlockModel = ObjectUtils.deepCopy(props.intentBlockModel);
        updated.type = intentType;
        updated.algorithmType = technique.id;
        updated.algorithmOptions = defaultIntentOptions(technique.id, props.intentBlockModel.algorithmOptions.seed);
        updateIntentBlockById(props.songBlockModel.songBlockId, updated);
    }, [props.intentBlockModel, props.songBlockModel, updateIntentBlockById]);

    /**
     * A new take: the same block, technique and settings with a fresh seed,
     * so the next play renders it differently and nothing else changes.
     */
    const newTake = useCallback(() => {
        const updated : BaseIntentBlockModel = ObjectUtils.deepCopy(props.intentBlockModel);
        updated.algorithmOptions = { ...updated.algorithmOptions, seed: newIntentSeed() };
        updateIntentBlockById(props.songBlockModel.songBlockId, updated);
    }, [props.intentBlockModel, props.songBlockModel, updateIntentBlockById]);

    return (
    <Fragment>
        <ConfigSection
            title="Intent Details"
            bodyGapSize={ 6 }
            headerAction={
                <BarsButton
                    size="small"
                    level="secondary"
                    tooltip="New take: keep the settings, change the notes"
                    tooltipPlacement="top"
                    onClick={ newTake }
                    iconLeft={ <ArrowReloadHorizontal2 /> } />
            }>
            <BarsSelect
                value={ props.intentBlockModel.type }
                onChange={ onIntentTypeChange }
                label="Intent Type">
                { intentTypeOptions.map((intentType) => (
                    <MenuItem disableRipple={ true } key={ intentType.value } value={ intentType.value }>
                        { intentType.label }
                    </MenuItem>
                )) }
            </BarsSelect>
        </ConfigSection>
        <TechniqueDetailsForm
            intentBlockModel={ props.intentBlockModel }
            songBlockModel={ props.songBlockModel } />
    </Fragment>
    );
}
