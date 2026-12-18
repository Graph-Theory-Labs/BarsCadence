'use strict';

import styles from './DrumProfileBuilder.module.css';

import { BarsButton } from '../../../../../common/components/primitives/button/BarsButton';
import { useEditorStore } from '../../../../editor/state/EditorState';

import React, { useCallback, useState } from 'react';
import { completeDrumKitMap, DRUM_KIT_COMPONENTS, DrumKitComponent, DrumKitMap } from '@barscadence/barsdatamodels';
import { BarsTextInput } from '../../../../../common/components/primitives/textInput/BarsTextInput';
import Typography from '@mui/material/Typography';
import { BarsCheckbox } from '../../../../../common/components/primitives/checkbox/BarsCheckbox';
import Scrollbar from 'react-scrollbars-custom';
import { CellTextInput } from './CellTextInput';

export interface DrumProfileBuilderProps {
    closeModal : () => void;
    drumKitId : string;
}

function isNumberDuplicated(drumKit : DrumKitMap, midiNoteNumber : number) : number {
    for (const drumKitComponent of DRUM_KIT_COMPONENTS) {
        if (drumKit[drumKitComponent].midiNoteNumber === midiNoteNumber) {
            return drumKitComponent;
        }
    }

    return -1;
}

export function DrumProfileBuilder(props: DrumProfileBuilderProps) {
    const getDrumKitMapById = useEditorStore(state => state.getDrumKitMapById);
    const updateDrumKitMapById = useEditorStore(state => state.updateDrumKitMapById);

    // A map saved before a component existed gets the missing rows filled in.
    const [drumKit, setDrumKit] = useState<DrumKitMap>(completeDrumKitMap(getDrumKitMapById(props.drumKitId) as DrumKitMap));
    const [drumKitMapName, setDrumKitMapName] = useState<string>(drumKit.drumKitMapName);
    const [drumKitNameErrorMessage, setDrumKitNameErrorMessage] = useState<string>('');
    const [drumKitErrors, setDrumKitErrors] = useState<string[]>([]);

    const onEditComplete = useCallback(() => {
        if (drumKitNameErrorMessage.length > 0) {
            return;
        }

        updateDrumKitMapById(props.drumKitId, drumKit);
        props.closeModal();
    }, [drumKit, drumKitNameErrorMessage]);

    const onNameChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.value.length === 0) {
            setDrumKitNameErrorMessage('Name is required');
        } else {
            setDrumKitNameErrorMessage('');
        }

        setDrumKitMapName(event.target.value);
        setDrumKit({
            ...drumKit,
            drumKitMapName: event.target.value
        });
    }, [drumKit]);

    const onKitPieceEnabledChange = useCallback((index : number, event: React.ChangeEvent<HTMLInputElement>) => {
        const drumKitComponent = index as DrumKitComponent;

        setDrumKit({
            ...drumKit,
            [drumKitComponent]: {
                ...drumKit[drumKitComponent],
                isEnabled: event.target.checked
            }
        });
    }, [drumKit]);

    const onMidiNoteNumberChange = useCallback((index : number, value : string) => {
        const drumKitComponent = index as DrumKitComponent;
        const duplicateNumberCheck = isNumberDuplicated(drumKit, parseInt(value));

        if (value.length === 0) {
            setDrumKitErrors([...drumKitErrors, index.toString()]);
            return;
        } else if (parseInt(value) < 0 || parseInt(value) > 127) {
            setDrumKitErrors([...drumKitErrors, index.toString()]);
        } else if (duplicateNumberCheck !== -1) {
            setDrumKitErrors([...drumKitErrors, index.toString(), duplicateNumberCheck.toString()]);
        } else {
            setDrumKitErrors(drumKitErrors.filter((error) => error !== index.toString()));
        }

        setDrumKit(prevDrumKit => {
            return {
                ...prevDrumKit,
                [drumKitComponent]: {
                    ...prevDrumKit[drumKitComponent],
                    midiNoteNumber: parseInt(value)
                }
            };
        });
    }, [drumKit, drumKitErrors]);

    return (
    <div className={ styles.drumProfileBuilderContainer }>
        <div className={ styles.drumProfileBuilderHeader }>
            Edit Profile
        </div>
        <div className={ styles.drumProfileBuilderBody }>
            <BarsTextInput
                label='Name'
                value={ drumKitMapName }
                helperText={ drumKitNameErrorMessage }
                error={ drumKitNameErrorMessage.length > 0 }
                onChange={ onNameChange } />
            <div className={ styles.drumProfileFieldsContainer }>
                <Typography className={ styles.drumKitFieldsHeader }>Mechanics</Typography>
                <div className={ styles.drumKitFieldsTable }>
                    <div className={ styles.drumKitFieldsTableHeader }>
                        <div
                            className={ styles.tableHeaderCell }
                            style={{ flex: 2, borderRight: '1px solid var(--color-neutral-775)', borderLeft: '1px solid transparent' }}></div>
                        <div
                            className={ styles.tableHeaderCell }
                            style={{ flex: 2, borderRight: '1px solid var(--color-neutral-775)' }}>MIDI</div>
                        <div
                            className={ [styles.tableHeaderCell, styles.drumKitFieldLeftAligned].join(' ') }
                            style={{ flex: 6 }}>Instrument</div>
                    </div>
                    <div className={ styles.drumKitFieldBody }>
                        <Scrollbar
                            style={{ width: '100%'}}>
                            { DRUM_KIT_COMPONENTS.map((component, index) => {
                                return (
                                <div
                                    className={ (DRUM_KIT_COMPONENTS.length === index + 1) ? styles.drumKitFieldRow : [styles.drumKitFieldRow, styles.drumKitFieldRowBorderBottom].join(' ') }
                                    key={ 'drumkit_row_' + index }>
                                    <div
                                        className={ [styles.drumKitFieldCell, styles.drumKitFieldNumeral].join(' ') }
                                        style={{ flex: 1, borderRight: '1px solid var(--color-neutral-775)' }}>
                                        { index + 1 }
                                    </div>
                                    <div
                                        className={ styles.drumKitFieldCell }
                                        style={{ flex: 1, borderRight: '1px solid var(--color-neutral-775)' }}>
                                        <BarsCheckbox
                                            onChange={ (event) => onKitPieceEnabledChange(component, event) }
                                            checked={ drumKit[component].isEnabled }
                                         />
                                    </div>
                                    <div
                                        className={ styles.drumKitFieldCell }
                                        style={{ flex: 2, borderRight: '1px solid var(--color-neutral-775)' }}>
                                        <CellTextInput
                                            onChange={ (value) => onMidiNoteNumberChange(component, value) }
                                            hasError={ drumKitErrors.includes(component.toString()) }
                                            value={ drumKit[component].midiNoteNumber.toString() }
                                            />
                                    </div>
                                    <div
                                        className={ [styles.drumKitFieldCell, styles.drumKitFieldLeftAligned].join(' ') }
                                        style={{ flex: 6 }}>
                                        { drumKit[component].kitComponentShortName }
                                    </div>
                                </div>
                                );
                            }) }
                        </Scrollbar>
                    </div>
                </div>
            </div>
        </div>
        <div className={ styles.drumProfileBuilderFooter }>
            <BarsButton
                level='secondary'
                label='Cancel'
                className={ styles.builderFooterButton }
                size='medium'
                onClick={ props.closeModal } />
            <BarsButton
                level='primary'
                disabled={ drumKitNameErrorMessage.length > 0 || drumKitErrors.length > 0 }
                label='Save'
                className={ styles.builderFooterButton }
                size='medium'
                onClick={ onEditComplete } />
        </div>
    </div>
    );
}

