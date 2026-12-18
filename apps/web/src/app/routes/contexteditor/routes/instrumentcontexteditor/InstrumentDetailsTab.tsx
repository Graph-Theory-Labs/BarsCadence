'use strict';

import styles from './InstrumentDetailsTab.module.css';

import { BaseInstrumentModel, DrumKitInstrumentModel, GENERAL_MIDI_DRUM_MAP, InstrumentModel, InstrumentType } from '@barscadence/barsdatamodels';
import React, { Fragment, ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { MidiUtils } from '../../../../utils/MidiUtils';
import { useEditorStore } from '../../../editor/state/EditorState';
import { ObjectUtils } from '../../../../utils/ObjectUtils';
import BarsMediaPlayer from '../../../../mediaplayer/BarsMediaPlayer';
import { DRUM_KIT_SOUNDS, INSTRUMENT_SOUNDS } from '../../../../mediaplayer/synths/SynthPresets';
import { ConfigSection } from '../../common/primitives/ConfigSection';
import { BarsTextInput } from '../../../../common/components/primitives/textInput/BarsTextInput';
import { BarsSelect } from '../../../../common/components/primitives/select/BarsSelect';
import MenuItem from '@mui/material/MenuItem';
import { SelectChangeEvent } from '@mui/material/Select';
import { BarsRangeSlider } from '../../../../common/components/primitives/rangeslider/BarsRangeSlider';
import { BarsDataSelect, BarsDataSelectGroup, BarsDataSelectItem } from '../../../../common/components/primitives/dataselect/BarsDataSelect';
import PlusSymbol from '../../../../../assets/icons/PlusSymbol.svg';
import { BarsTooltip } from '../../../../common/components/primitives/tooltip/BarsTooltip';
import VerticalSliderAdjustmentSymbol from '../../../../../assets/icons/VerticalSliderAdjustmentSymbol.svg';
import CopyBoxSymbol from '../../../../../assets/icons/CopyBoxSymbol.svg';
import * as UUID from 'uuid';
import { BaseSynth } from '../../../../mediaplayer/synths/BaseSynth';
import Modal from '@mui/material/Modal';
import Box from '@mui/material/Box';
import { DrumProfileBuilder } from './drumkit/DrumProfileBuilder';
import TonejsPlayer from '../../../../mediaplayer/TonejsPlayer';

export interface InstrumentDetailsTabProps {
    instrumentModel : BaseInstrumentModel;
};

const DRUM_KIT_DATA : BarsDataSelectGroup = {
    "label": "Standard Profiles",
    "items": [
        {
            "value": "GENERAL_MIDI",
            "label": "Default (General MIDI)"
        },
        {
            "value": "SUPERIOR_DRUMMER_3",
            "label": "Superior Drummer"
        }
    ]
};

export function InstrumentDetailsTab(props : InstrumentDetailsTabProps) {
    const updateInstrumentById = useEditorStore(state => state.updateInstrumentById);
    const getDrumKitMapById = useEditorStore(state => state.getDrumKitMapById);
    const addDrumKitMap = useEditorStore(state => state.addDrumKitMap);


    const [instrumentName, setInstrumentName] = useState<string>(props.instrumentModel.instrumentShortName);
    const [instrumentNameErrorMessage, setInstrumentNameErrorMessage] = useState<string>('');

    const drumKitMaps = useEditorStore(state => state.songFramework.drumKitMaps);

    let initialInstrumentPack = '';
    const samplerDeviceId = (props.instrumentModel as InstrumentModel).uiData?.samplerDeviceOptions.samplerDeviceId;
    if (samplerDeviceId && samplerDeviceId.length > 0) {
        initialInstrumentPack = (props.instrumentModel as InstrumentModel).uiData?.samplerDeviceOptions.samplerDeviceId || '';
    } else {
        initialInstrumentPack = (props.instrumentModel as InstrumentModel).uiData?.samplerDeviceOptions.synthDeviceId || '';
    }

    const [selectedInstrument, setSelectedInstrument] = useState<string>(initialInstrumentPack);

    const [lowPitchValue, setLowPitchValue] = useState<number>(MidiUtils.getMidiNoteNumber(
        (props.instrumentModel as InstrumentModel).gamutDefinition?.lowerBound || 'C-1'));

    const [highPitchValue, setHighPitchValue] = useState<number>(MidiUtils.getMidiNoteNumber(
        (props.instrumentModel as InstrumentModel).gamutDefinition?.upperBound || 'G9'));

    const [selectedDrumProfile, setSelectedDrumProfile] = useState<string>((props.instrumentModel as DrumKitInstrumentModel).drumKitMapId || 'GENERAL_MIDI');
    const [isEditDrumKitMapModalOpen, setIsEditDrumKitMapModalOpen] = useState<boolean>(false);

    useEffect(() => {
        setInstrumentName(props.instrumentModel.instrumentShortName);

        let instrumentPack = '';
        const samplerDeviceId = props.instrumentModel.uiData.samplerDeviceOptions.samplerDeviceId;
        if (samplerDeviceId && samplerDeviceId.length > 0) {
            instrumentPack = props.instrumentModel.uiData.samplerDeviceOptions.samplerDeviceId || '';
        } else {
            instrumentPack = props.instrumentModel.uiData.samplerDeviceOptions.synthDeviceId || '';
        }

        setSelectedInstrument(instrumentPack);

        // drum kits do not have gamuts
        if (props.instrumentModel.instrumentType === InstrumentType.INSTRUMENT) {
            setLowPitchValue(MidiUtils.getMidiNoteNumber((props.instrumentModel as InstrumentModel).gamutDefinition.lowerBound));
            setHighPitchValue(MidiUtils.getMidiNoteNumber((props.instrumentModel as InstrumentModel).gamutDefinition.upperBound));
        }
    }, [props.instrumentModel.instrumentId]);

    /**
     * This effect is used to listen for when an instrument is terminated. Instrument termination
     * is involved in the renaming of an instrument. When an instrument is renamed, the old instrument
     * is terminated and a new instrument is created with the new name.
     */
    useEffect(() => {
        const onInstrumentTerminatedListener = async (event : any, playerId : string, instrumentId : string) => {
            if (instrumentId !== props.instrumentModel?.instrumentId) {
                return;
            }

            await MidiUtils.createVirtualInstrument(props.instrumentModel);
        }

        const removeListener = BarsMediaPlayer.onInstrumentTerminated(onInstrumentTerminatedListener);

        return () => {
            removeListener();
        }
    }, [props.instrumentModel.instrumentId]);

    const onInstrumentNameChange = (event : React.ChangeEvent<HTMLInputElement>) => {
        if (!event.target.value) {
            setInstrumentName(event.target.value);
            setInstrumentNameErrorMessage('Instrument Name is Required');
            return;
        }

        setInstrumentName(event.target.value);
        setInstrumentNameErrorMessage('');

        const instrumentModelUpdate : InstrumentModel = ObjectUtils.deepCopy(props.instrumentModel);
        instrumentModelUpdate.instrumentShortName = event.target.value;
        updateInstrumentById(instrumentModelUpdate);
    }

    const onSelectedInstrumentChange = useCallback(async (event: SelectChangeEvent<string>, child: ReactNode) => {
        setSelectedInstrument(event.target.value);

        const instrumentModelUpdate : InstrumentModel = ObjectUtils.deepCopy(props.instrumentModel);
        if (!instrumentModelUpdate.uiData) {
            instrumentModelUpdate.uiData = {
                samplerDeviceOptions: {
                    samplerDeviceId: '',
                    synthDeviceId:  '',
                    deviceName: '',
                    volumePercentage: BaseSynth.INITIAL_VOLUME_PERCENTAGE
                },
            }
        }

        if (event.target.value.startsWith('local:')) {
            instrumentModelUpdate.uiData.samplerDeviceOptions.synthDeviceId = event.target.value;
            instrumentModelUpdate.uiData.samplerDeviceOptions.samplerDeviceId = '';
        } else {
            instrumentModelUpdate.uiData.samplerDeviceOptions.samplerDeviceId = event.target.value;
            instrumentModelUpdate.uiData.samplerDeviceOptions.synthDeviceId = '';
        }

        BarsMediaPlayer.pause();

        await MidiUtils.deleteVirtualInstrument(props.instrumentModel);
        await MidiUtils.createVirtualInstrument(instrumentModelUpdate);
        updateInstrumentById(instrumentModelUpdate);
    }, [props.instrumentModel]);

    const onPitchRangeChange = useCallback((event: Event | React.SyntheticEvent<Element, Event>, value: number | number[]) => {
        const inputArray = value as number[];
        setLowPitchValue(inputArray[0]);
        setHighPitchValue(inputArray[1]);
    }, []);

    const onPitchRangeChangeCommitted = useCallback((event: Event | React.SyntheticEvent<Element, Event>, value: number | number[]) => {
        const inputArray = value as number[];

        setLowPitchValue(inputArray[0]);
        setHighPitchValue(inputArray[1]);

        // a press let go where it started, as a finger's tap on a thumb is, changes nothing, and leaves nothing to undo
        const gamut = (props.instrumentModel as InstrumentModel).gamutDefinition;
        if (gamut && MidiUtils.getMidiNoteNumber(gamut.lowerBound) === inputArray[0]
            && MidiUtils.getMidiNoteNumber(gamut.upperBound) === inputArray[1]) {
            return;
        }

        const instrumentModelUpdate : InstrumentModel = ObjectUtils.deepCopy(props.instrumentModel);
        instrumentModelUpdate.gamutDefinition.lowerBound = MidiUtils.getNoteName(inputArray[0]);
        instrumentModelUpdate.gamutDefinition.upperBound = MidiUtils.getNoteName(inputArray[1]);
        updateInstrumentById(instrumentModelUpdate);
    }, [props.instrumentModel]);

    const onDrumProfileChange = useCallback((event: SelectChangeEvent<string>, child: ReactNode) => {
        setSelectedDrumProfile(event.target.value);
        const instrumentModelUpdate : DrumKitInstrumentModel = ObjectUtils.deepCopy(props.instrumentModel);
        instrumentModelUpdate.drumKitMapId = event.target.value;
        updateInstrumentById(instrumentModelUpdate);
        setTimeout(() => {
            TonejsPlayer.syncCompositionModel();
        }, 50);
    }, [props.instrumentModel]);

    const onCreateNewProfile = useCallback((event: React.MouseEvent) => {
        const newDrumKitMap = ObjectUtils.deepCopy(GENERAL_MIDI_DRUM_MAP);
        newDrumKitMap.drumKitMapName = 'New Profile';
        const newDrumKitId = UUID.v4();
        newDrumKitMap.drumKitMapId = newDrumKitId;
        addDrumKitMap(UUID.v4(), newDrumKitMap);
    }, []);

    const onEditDrumKitMap = useCallback((event: React.MouseEvent) => {
        setIsEditDrumKitMapModalOpen(true);
    }, []);

    const closeDrumProfileBuilderModal = useCallback(() => {
        setIsEditDrumKitMapModalOpen(false);
        setTimeout(() => {
            TonejsPlayer.syncCompositionModel();
        }, 50);
    }, []);

    const drumKitProfiles : BarsDataSelectGroup[] = useMemo(() => {
        const standardProfiles = [...DRUM_KIT_DATA.items];

        const profiles : BarsDataSelectGroup[] = [
            {
                label: 'Standard Profiles',
                items: standardProfiles
            }
        ];

        if (!drumKitMaps) {
            return profiles;
        }

        const customProfiles : BarsDataSelectGroup = {
            label: 'Custom Profiles',
            items: []
        };

        Object.keys(drumKitMaps).forEach((drumKitId, index) => {
            if (drumKitId === 'GENERAL_MIDI' || drumKitId === 'SUPERIOR_DRUMMER_3') {
                return;
            }

            const drumKitMap = getDrumKitMapById(drumKitId);
            if (!drumKitMap) {
                return;
            }

            const profile : BarsDataSelectItem = {
                value: drumKitId,
                label: drumKitMap.drumKitMapName,
                action: (
                    <BarsTooltip title="Edit Profile" placement='top'>
                        <span className={ styles.profileAction } onClick={ onEditDrumKitMap }>
                            <VerticalSliderAdjustmentSymbol />
                        </span>
                    </BarsTooltip>
                )
            };

            customProfiles.items.push(profile);
        });

        if (customProfiles.items.length > 0) {
            profiles.push(customProfiles);
        }
        
        return profiles;
    }, [drumKitMaps]);

    return (
    <Fragment>
        <ConfigSection title="Instrument Details" bodyGapSize={6}>
            <BarsTextInput
                label="Instrument Name"
                type='text'
                tooltip="The name of the instrument. It is also used as the track name in exported MIDI files."
                style={{ paddingBottom: '14px' }}
                value={ instrumentName }
                onChange={ onInstrumentNameChange }
                helperText={ instrumentNameErrorMessage }
                error={ instrumentNameErrorMessage.length > 0 }
                />
        </ConfigSection>
        <ConfigSection title="Instrument Mechanics"> 
            { (props.instrumentModel.instrumentType === InstrumentType.INSTRUMENT && INSTRUMENT_SOUNDS.some(option => option.value === selectedInstrument)) && (
            <Fragment>
                <BarsRangeSlider
                    label={ 'Pitch Range'}
                    tooltip='The range between the lowest note this instrument can play, and the highest note this instrument can play.'
                    value={ [lowPitchValue, highPitchValue] }
                    min={ 0 }
                    max={ 127 }
                    style={{ paddingBottom: '0px' }}
                    onChange={ onPitchRangeChange }
                    onChangeCommitted={ onPitchRangeChangeCommitted }
                    valueLabelFormat={ (value : number) => {
                        return MidiUtils.getNoteName(value);
                    }}
                    labelToNumber={ (label : string) => {
                        return MidiUtils.getMidiNoteNumber(label);
                    }}
                    numberToLabel={ (value : number) => {
                        return MidiUtils.getNoteName(value);
                    }}
                    />
                <BarsSelect
                    value={ selectedInstrument }
                    onChange={onSelectedInstrumentChange}
                    tooltip="The instrument sounds that will be used during audio playback."
                    label="Instrument Sound Pack">
                    { INSTRUMENT_SOUNDS.map((instrumentOption, index) => (
                        <MenuItem disableRipple={true} key={index} value={instrumentOption.value}>
                            {instrumentOption.label}
                        </MenuItem>
                    ))}
                </BarsSelect>
            </Fragment>
            )}
            { (props.instrumentModel.instrumentType === InstrumentType.DRUM_KIT && DRUM_KIT_SOUNDS.some(option => option.value === selectedInstrument)) && (
            <Fragment>
                <BarsDataSelect
                    value={ selectedDrumProfile }
                    onChange={ onDrumProfileChange }
                    tooltip="The drum MIDI mapping used for exported MIDI files."
                    error={ false }
                    hideSecondaryLabel={ true }
                    items={ drumKitProfiles }
                    primaryActionIcon={ 
                        <BarsTooltip
                            title="Create Profile">
                            <PlusSymbol />
                        </BarsTooltip>
                    }
                    onPrimaryActionClick={ onCreateNewProfile }
                    label="MIDI Profile" />
                <BarsSelect
                    value={ selectedInstrument }
                    onChange={onSelectedInstrumentChange}
                    tooltip="The style of drum kit that will be used during audio playback."
                    label="Drum Kit Sound Pack">
                    { DRUM_KIT_SOUNDS.map((instrumentOption, index) => (
                        <MenuItem disableRipple={true} key={index} value={instrumentOption.value}>
                            {instrumentOption.label}
                        </MenuItem>
                    ))}
                </BarsSelect>
            </Fragment>
            )}
        </ConfigSection>
        <Modal
            classes={{
                'root': styles.modalBackdrop,
            }}
            open={ isEditDrumKitMapModalOpen }>
            <Box className={ [styles.modal, styles.drumProfileBuilderModal].join(' ') }>
                <DrumProfileBuilder
                    drumKitId={ selectedDrumProfile }
                    closeModal={ closeDrumProfileBuilderModal }/>
            </Box>
        </Modal>
    </Fragment>
    );
}