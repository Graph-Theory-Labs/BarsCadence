'use strict';


import React, { ChangeEvent, Fragment, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../../../editor/state/EditorState';
import { ScaleUtils } from '../../../../utils/ScaleUtils';
import { MusicalSectionsTab } from './MusicalSectionsTab';
import { ProgressionsTab } from '../../common/progressionstab/ProgressionsTab';
import { debounce } from '../../../../utils/UseDebounce';
import BarsMediaPlayer from '../../../../mediaplayer/BarsMediaPlayer';
import { ConfigSection } from '../../common/primitives/ConfigSection';
import { BarsSelect } from '../../../../common/components/primitives/select/BarsSelect';
import { SelectChangeEvent } from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import { BarsTextInput } from '../../../../common/components/primitives/textInput/BarsTextInput';
import { ObjectUtils } from '../../../../utils/ObjectUtils';
import { useStateRef } from '../../common/UseStateRef';
import { BarsDataSelect } from '../../../../common/components/primitives/dataselect/BarsDataSelect';
import { DEFAULT_EXPRESSION, DEFAULT_FEEL, DEFAULT_HARMONY, Feel, FEEL_OPTIONS, HARMONY_OPTIONS, HarmonyStyle, SongFrameworkModel, SongThemes, THEMES_OPTIONS, DEFAULT_THEMES, SongArrangement, ARRANGEMENT_OPTIONS, DEFAULT_ARRANGEMENT, TIME_SIGNATURE_OPTIONS } from '@barscadence/barsdatamodels';
import { BarsSlider } from '../../../../common/components/primitives/slider/BarsSlider';
import { BreadcrumbsContext } from '../../../../common/components/breadcrumbs/BreadcrumbsContext';

const MIN_BPM = 40;
const MAX_BPM = 180;

function isValidBpm(bpm : number) : boolean {
    return Number.isFinite(bpm) && bpm >= MIN_BPM && bpm <= MAX_BPM;
}

export function CompositionDetailsTab() {
    const { setCompositionDisplayName } = useContext(BreadcrumbsContext);
    const songFramework = useEditorStore(state => state.songFramework);
    const updateMetadata = useEditorStore(state => state.updateMetadata);
    const changeTimeSignature = useEditorStore(state => state.changeTimeSignature);
    const updateSongFramework = useEditorStore(state => state.updateSongFramework);
    const songBlockModels = useEditorStore(state => state.songBlocks);

    const [selectedScale, setSelectedScale, selectedScaleRef] = useStateRef<string>(songFramework.songFrameworkMetadata.scale);
    const [selectedScaleErrorMessage, setSelectedScaleErrorMessage] = useState<string>('');

    const [selectedTonicNote, setSelectedTonicNote, selectedTonicRef] = useStateRef<string>(songFramework.songFrameworkMetadata.tonicNote);
    const [selectedTonicNoteErrorMessage, setSelectedTonicNoteErrorMessage] = useState<string>('');

    const [selectedBpm, setSelectedBpm, selectedBpmRef] = useStateRef<number>(songFramework.songFrameworkMetadata.bpm);
    const [selectedBpmErrorMessage, setSelectedBpmErrorMessage] = useState<string>('');

    // Follows the slider while it moves; the song takes the value when it is let go.
    const [expression, setExpression] = useState<number>(songFramework.songFrameworkMetadata.expression ?? DEFAULT_EXPRESSION);
    useEffect(() => {
        setExpression(songFramework.songFrameworkMetadata.expression ?? DEFAULT_EXPRESSION);
    }, [songFramework.songFrameworkMetadata.expression]);

    const [compositionName, setCompositionName] = useState<string>(songFramework.songFrameworkShortName) || '';
    const [compostionNameError, setCompositionNameError] = useState<string>('');

    const [compositionDesription, setCompositionDescription] = useState<string>(songFramework.songDescription || '');
    const [compositionDescriptionError, setCompositionDescriptionError] = useState<string>('');

    // Debounced once, so it reads the latest values through refs and sends only the fields it owns;
    // the rest of the metadata (feel, meter) may have changed since.
    const updateMetadataHandler = () => {
        const bpm = selectedBpmRef.current;
        if (!isValidBpm(bpm)) {
            return;
        }

        updateMetadata({ bpm, tonicNote: selectedTonicRef.current, scale: selectedScaleRef.current });
        BarsMediaPlayer.pause();
        BarsMediaPlayer.setBpm(bpm);
    }

    const debouncedUpdateMetadataRef = useRef(debounce(updateMetadataHandler, 500));

    /** The feel is the whole song's: every part's offbeats move together on the next play. */
    const onFeelChange = useCallback((event: SelectChangeEvent<string>, _child: ReactNode) => {
        updateMetadata({ feel: event.target.value as Feel });
        BarsMediaPlayer.pause();
    }, [updateMetadata]);

    /** How the band reads the written chords, in every section that does not set its own. */
    const onHarmonyChange = useCallback((event: SelectChangeEvent<string>, _child: ReactNode) => {
        updateMetadata({ harmony: event.target.value as HarmonyStyle });
        BarsMediaPlayer.pause();
    }, [updateMetadata]);

    /** Whether the song's melodies share its hook and verse theme, and develop them on repeats. */
    const onThemesChange = useCallback((event: SelectChangeEvent<string>, _child: ReactNode) => {
        updateMetadata({ themes: event.target.value as SongThemes });
        BarsMediaPlayer.pause();
    }, [updateMetadata]);

    /** Whether the song's energy shapes how busy, how high and how wide each section plays. */
    const onArrangementChange = useCallback((event: SelectChangeEvent<string>, _child: ReactNode) => {
        updateMetadata({ arrangement: event.target.value as SongArrangement });
        BarsMediaPlayer.pause();
    }, [updateMetadata]);

    /** How much the band shapes its loudness across the song; the next play hears it. */
    const onExpressionCommitted = useCallback((_event : Event | React.SyntheticEvent, value : number | number[]) => {
        // a press let go where it started, as a finger's tap on the thumb is, changes nothing: nothing to undo,
        // and the song plays on
        if (value === (songFramework.songFrameworkMetadata.expression ?? DEFAULT_EXPRESSION)) {
            return;
        }
        updateMetadata({ expression: value as number });
        BarsMediaPlayer.pause();
    }, [updateMetadata, songFramework.songFrameworkMetadata.expression]);

    /** A new meter moves the song bar for bar; undo puts it back. */
    const onTimeSignatureChange = useCallback((event: SelectChangeEvent<string>, _child: ReactNode) => {
        changeTimeSignature(event.target.value);
        BarsMediaPlayer.pause();
    }, [changeTimeSignature]);

    const onTonicNoteChange = useCallback((event: SelectChangeEvent<string>, child: ReactNode) => {
        const tonicNote = event.target.value;
        setSelectedTonicNote(tonicNote);
        debouncedUpdateMetadataRef.current();
    }, [setSelectedTonicNote]);

    const onScaleChange = useCallback((event: SelectChangeEvent<string>, child: ReactNode) => {
        const scale = event.target.value;
        setSelectedScale(scale);
        debouncedUpdateMetadataRef.current();
    }, [setSelectedScale]);

    const onBpmChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
        if (event.target.value === undefined) {
            return;
        }

        let inputNumber = Number(event.target.value);

        if (inputNumber < MIN_BPM) {
            setSelectedBpmErrorMessage(`BPM must be at least ${MIN_BPM}`);
        } else if (inputNumber > MAX_BPM) {
            setSelectedBpmErrorMessage(`BPM must be at most ${MAX_BPM}`);
        } else {
            setSelectedBpmErrorMessage('');
        }

        setSelectedBpm(inputNumber);
        debouncedUpdateMetadataRef.current();
    }, [setSelectedBpm, setSelectedBpmErrorMessage]);

    const onCompositionNameChange = useCallback((event : React.ChangeEvent<HTMLInputElement>) => {
        const newName = event.target.value;

        if (!newName) {
            setCompositionNameError('Name cannot be empty');
            setCompositionName(newName);
            return;
        }

        setCompositionNameError('');
        setCompositionName(newName);
        setCompositionDisplayName(newName);

        const songFrameworkUpdate : SongFrameworkModel = ObjectUtils.deepCopy(songFramework);
        songFrameworkUpdate.songFrameworkShortName = newName;

        updateSongFramework(songFrameworkUpdate);
    }, [songFramework]);


    const onCompositionDescriptionChange = useCallback((event : React.ChangeEvent<HTMLInputElement>) => {
        const newDescription = event.target.value;

        setCompositionDescription(newDescription);

        const songFrameworkUpdate : SongFrameworkModel = ObjectUtils.deepCopy(songFramework);
        songFrameworkUpdate.songDescription = newDescription || '';

        updateSongFramework(songFrameworkUpdate);
    }, [songFramework]);


    return (
    <Fragment>
        <ConfigSection title="Composition Details" bodyGapSize={ 6 }>
            <BarsTextInput
                placeholder='Composition Name'
                value={ compositionName }
                helperText={ compostionNameError }
                error={ compostionNameError.length > 0 }
                onChange={ onCompositionNameChange }
                label='Name' />
            <BarsTextInput
                placeholder='Composition Description'
                value={ compositionDesription }
                helperText={ compositionDescriptionError }
                error={ compositionDescriptionError.length > 0 }
                onChange={ onCompositionDescriptionChange }
                label='Description' />
        </ConfigSection>
        <ConfigSection title="Configuration" bodyGapSize={ 6 }>
            <BarsTextInput
                label="BPM"
                type='number'
                secondaryLabel='Quarter notes per minute'
                value={ selectedBpm.toString() }
                onChange={ onBpmChange }
                helperText={ selectedBpmErrorMessage }
                error={ selectedBpmErrorMessage.length > 0 }
                />
            <BarsSelect
                helperText={ selectedTonicNoteErrorMessage }
                value={ selectedTonicNote }
                onChange={onTonicNoteChange}
                error={ selectedTonicNoteErrorMessage.length > 0 }
                label="Default Tonic Note">
                {ScaleUtils.getTonicNotes().map((tonicNoteOption, index) => (
                    <MenuItem disableRipple={true} key={index} value={tonicNoteOption.value}>
                        {tonicNoteOption.label}
                    </MenuItem>
                ))}
            </BarsSelect>
            <BarsDataSelect
                helperText={ selectedScaleErrorMessage }
                value={ selectedScale }
                onChange={onScaleChange}
                style={{ paddingBottom: '6px' }}
                error={ selectedScaleErrorMessage.length > 0 }
                items={ ScaleUtils.getScaleItems() }
                label="Default Scale" />
            <BarsSelect
                value={ songFramework.songFrameworkMetadata.timeSignature }
                onChange={ onTimeSignatureChange }
                tooltip="How the bars divide. The tempo counts quarter notes. Changing it moves the song bar for bar: chords and blocks keep their bars and land on the new beats, and undo puts it back."
                label="Time Signature">
                { TIME_SIGNATURE_OPTIONS.map((option) => (
                    <MenuItem disableRipple={ true } key={ option.value } value={ option.value }>
                        { option.label } · { option.description }
                    </MenuItem>
                )) }
            </BarsSelect>
            <BarsSelect
                value={ songFramework.songFrameworkMetadata.feel ?? DEFAULT_FEEL }
                onChange={ onFeelChange }
                tooltip="How every part places its offbeats: even, swung toward triplets, or a heavier shuffle."
                label="Feel">
                { FEEL_OPTIONS.map((option) => (
                    <MenuItem disableRipple={ true } key={ option.value } value={ option.value }>
                        { option.label }
                    </MenuItem>
                )) }
            </BarsSelect>
            <BarsSelect
                value={ songFramework.songFrameworkMetadata.harmony ?? DEFAULT_HARMONY }
                onChange={ onHarmonyChange }
                tooltip="How the band reads the chords you wrote. Color adds sevenths and ninths. Passing chords also leads into chords with a dominant or diminished chord and suspends dominants before they resolve. Jazz reads them as a jazz band would, with ii–V's and tritone substitutes. Every part hears the same chords; the chord bar still shows them as written."
                label="Harmony">
                { HARMONY_OPTIONS.map((option) => (
                    <MenuItem disableRipple={ true } key={ option.value } value={ option.value }>
                        { option.label }
                    </MenuItem>
                )) }
            </BarsSelect>
            <BarsSelect
                value={ songFramework.songFrameworkMetadata.themes ?? DEFAULT_THEMES }
                onChange={ onThemesChange }
                tooltip="Whether the melodies share material across the song. Shared makes the first chorus melody's opening the song's hook and the first verse melody's its verse theme: other choruses and verses state them, the intro and outro play the hook at half speed, a bridge breaks it into fragments and a breakdown turns it upside down. Developed also sings a section differently each time it comes round, and lifts the last chorus. A melody set to its own theme keeps its own."
                label="Themes">
                { THEMES_OPTIONS.map((option) => (
                    <MenuItem disableRipple={ true } key={ option.value } value={ option.value }>
                        { option.label }
                    </MenuItem>
                )) }
            </BarsSelect>
            <BarsSelect
                value={ songFramework.songFrameworkMetadata.arrangement ?? DEFAULT_ARRANGEMENT }
                onChange={ onArrangementChange }
                tooltip="Whether the song's energy shapes its arrangement. Following it, every block plays a step busier in a chorus and a step sparer in an intro, breakdown or outro; melodies sit lower in the quiet sections; the choruses' chords reach down to the root; and the last of several choruses is the peak, busier again, higher, its melody doubled an octave."
                label="Arrangement">
                { ARRANGEMENT_OPTIONS.map((option) => (
                    <MenuItem disableRipple={ true } key={ option.value } value={ option.value }>
                        { option.label }
                    </MenuItem>
                )) }
            </BarsSelect>
            <BarsSlider
                label="Expression"
                tooltip="How much the band shapes its loudness: choruses played harder than verses, the last bars before a chorus building into it, each phrase swelling and settling, the accompaniment easing under the melody. 0 plays everything at one level. It is written into exported MIDI as note velocities."
                min={ 0 }
                max={ 10 }
                step={ 1 }
                value={ expression }
                onChange={ (_event, value) => setExpression(value as number) }
                onChangeCommitted={ onExpressionCommitted } />
        </ConfigSection>
        <MusicalSectionsTab songBlockModels={ songBlockModels } />
        <ProgressionsTab songBlockModel={ null } />
    </Fragment>
    );
}
