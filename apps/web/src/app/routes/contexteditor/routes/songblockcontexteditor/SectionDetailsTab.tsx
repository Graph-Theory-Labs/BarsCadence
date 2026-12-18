'use strict';


import { Feel, FEEL_OPTIONS, HARMONY_OPTIONS, HarmonyStyle, SECTION_FORMS, SECTION_TYPE_LABELS, SectionType, SongBlockModel } from '@barscadence/barsdatamodels';
import BarsMediaPlayer from '../../../../mediaplayer/BarsMediaPlayer';
import MenuItem from '@mui/material/MenuItem';
import { SelectChangeEvent } from '@mui/material/Select';
import { BarsSelect } from '../../../../common/components/primitives/select/BarsSelect';
import React, { Fragment, useCallback, useEffect } from 'react';
import { ObjectUtils } from '../../../../utils/ObjectUtils';
import { useEditorStore } from '../../../editor/state/EditorState';
import { ProgressionsTab } from '../../common/progressionstab/ProgressionsTab';
import { ConfigSection } from '../../common/primitives/ConfigSection';
import { BarsTextInput } from '../../../../common/components/primitives/textInput/BarsTextInput';
import { BarsButton } from '../../../../common/components/primitives/button/BarsButton';

/** The select value that means "no override". */
const SONG_FEEL = 'song';

/** The select value that means the section reads its chords as the song does. */
const SONG_HARMONY = 'song';

/** The select value that lets the engine choose the section's form. */
const AUTO_FORM = 'auto';

const MIN_BPM = 40;
const MAX_BPM = 180;

/** Key changes a section can take, in semitones: the song's key, or up or down to an octave. */
const TRANSPOSE_OPTIONS : { value : number; label : string }[] = [
    { value: 0, label: "Song's key" },
    ...[1, 2, 3, 4, 5, 7, 12].map((semitones) => ({ value: semitones, label: `Up ${intervalName(semitones)} (+${semitones})` })),
    ...[1, 2, 3, 5, 7, 12].map((semitones) => ({ value: -semitones, label: `Down ${intervalName(semitones)} (−${semitones})` })),
];

function intervalName(semitones : number) : string {
    return ({ 1: 'a half step', 2: 'a whole step', 3: 'a minor third', 4: 'a major third', 5: 'a fourth', 7: 'a fifth', 12: 'an octave' } as { [n : number] : string })[semitones];
}

export interface SectionDetailsTabProps {
    songBlockModel: SongBlockModel;
};

export function SectionDetailsTab(props : SectionDetailsTabProps) {
    const updateSongBlockModelById = useEditorStore(state => state.updateSongBlockById);

    const songBpm = useEditorStore(state => state.songFramework.songFrameworkMetadata.bpm);

    const [sectionName, setSectionName] = React.useState<string>(props.songBlockModel.songBlockShortName);
    const [sectionNameError, setSectionNameError] = React.useState<string>('');
    const [tempoText, setTempoText] = React.useState<string>(props.songBlockModel.bpm?.toString() ?? '');
    const [tempoError, setTempoError] = React.useState<string>('');
    const [endTempoText, setEndTempoText] = React.useState<string>(props.songBlockModel.bpmEnd?.toString() ?? '');
    const [endTempoError, setEndTempoError] = React.useState<string>('');

    // this is to reset the forms with the new song block model
    // in the case where the user was looking at a song block and then
    // separately navigated to another song block
    useEffect(() => {
        setSectionName(props.songBlockModel.songBlockShortName);
        setSectionNameError('');
        setTempoText(props.songBlockModel.bpm?.toString() ?? '');
        setTempoError('');
        setEndTempoText(props.songBlockModel.bpmEnd?.toString() ?? '');
        setEndTempoError('');
    }, [props.songBlockModel]);

    /** An empty field follows the song's tempo; a number in range becomes this section's own. */
    const onTempoChange = useCallback((event : React.ChangeEvent<HTMLInputElement>) => {
        const text = event.target.value;
        setTempoText(text);
        const songBlockModelUpdate : SongBlockModel = ObjectUtils.deepCopy(props.songBlockModel);
        if (text.trim() === '') {
            setTempoError('');
            delete songBlockModelUpdate.bpm;
        } else {
            const bpm = Number(text);
            if (!Number.isFinite(bpm) || bpm < MIN_BPM || bpm > MAX_BPM) {
                setTempoError(`Between ${MIN_BPM} and ${MAX_BPM}, or empty for the song's`);
                return;
            }
            setTempoError('');
            songBlockModelUpdate.bpm = bpm;
        }
        updateSongBlockModelById(songBlockModelUpdate);
        BarsMediaPlayer.pause();
    }, [props.songBlockModel, updateSongBlockModelById]);

    /** An empty field holds the tempo steady; a number makes the section glide to it by its last beat. */
    const onEndTempoChange = useCallback((event : React.ChangeEvent<HTMLInputElement>) => {
        const text = event.target.value;
        setEndTempoText(text);
        const songBlockModelUpdate : SongBlockModel = ObjectUtils.deepCopy(props.songBlockModel);
        if (text.trim() === '') {
            setEndTempoError('');
            delete songBlockModelUpdate.bpmEnd;
        } else {
            const bpm = Number(text);
            if (!Number.isFinite(bpm) || bpm < MIN_BPM || bpm > MAX_BPM) {
                setEndTempoError(`Between ${MIN_BPM} and ${MAX_BPM}, or empty to hold the tempo`);
                return;
            }
            setEndTempoError('');
            songBlockModelUpdate.bpmEnd = bpm;
        }
        updateSongBlockModelById(songBlockModelUpdate);
        BarsMediaPlayer.pause();
    }, [props.songBlockModel, updateSongBlockModelById]);

    /** 0 clears the override so the section is in the song's key again. */
    const onTransposeChange = useCallback((event : SelectChangeEvent<string>) => {
        const songBlockModelUpdate : SongBlockModel = ObjectUtils.deepCopy(props.songBlockModel);
        const semitones = Number(event.target.value);
        if (semitones === 0) {
            delete songBlockModelUpdate.transpose;
        } else {
            songBlockModelUpdate.transpose = semitones;
        }
        updateSongBlockModelById(songBlockModelUpdate);
        BarsMediaPlayer.pause();
    }, [props.songBlockModel, updateSongBlockModelById]);

    /** Auto clears the form so the engine chooses one; any other value fixes it. */
    const onFormChange = useCallback((event : SelectChangeEvent<string>) => {
        const songBlockModelUpdate : SongBlockModel = ObjectUtils.deepCopy(props.songBlockModel);
        if (event.target.value === AUTO_FORM) {
            delete songBlockModelUpdate.form;
        } else {
            songBlockModelUpdate.form = event.target.value;
        }
        updateSongBlockModelById(songBlockModelUpdate);
        BarsMediaPlayer.pause();
    }, [props.songBlockModel, updateSongBlockModelById]);

    /** Draws another Auto form for the section. */
    const onNewForm = useCallback(() => {
        const songBlockModelUpdate : SongBlockModel = ObjectUtils.deepCopy(props.songBlockModel);
        songBlockModelUpdate.formSeed = (props.songBlockModel.formSeed ?? 0) + 1;
        updateSongBlockModelById(songBlockModelUpdate);
        BarsMediaPlayer.pause();
    }, [props.songBlockModel, updateSongBlockModelById]);

    const onSectionNameChange = useCallback((event : React.ChangeEvent<HTMLInputElement>) => {
        const newName = event.target.value;

        if (!newName) {
            setSectionNameError('Name cannot be empty');
            setSectionName(newName);
            return;
        }

        setSectionNameError('');
        setSectionName(newName);

        const songBlockModelUpdate : SongBlockModel = ObjectUtils.deepCopy(props.songBlockModel);
        songBlockModelUpdate.songBlockShortName = newName;

        updateSongBlockModelById(songBlockModelUpdate);
    }, [setSectionNameError, setSectionName, props.songBlockModel, updateSongBlockModelById]);

    /** "song" clears the override so the section follows the song's feel again. */
    const onFeelChange = useCallback((event : SelectChangeEvent<string>) => {
        const songBlockModelUpdate : SongBlockModel = ObjectUtils.deepCopy(props.songBlockModel);
        if (event.target.value === SONG_FEEL) {
            delete songBlockModelUpdate.feel;
        } else {
            songBlockModelUpdate.feel = event.target.value as Feel;
        }
        updateSongBlockModelById(songBlockModelUpdate);
        BarsMediaPlayer.pause();
    }, [props.songBlockModel, updateSongBlockModelById]);

    /** "song" clears the override so the section reads its chords as the song does. */
    const onHarmonyChange = useCallback((event : SelectChangeEvent<string>) => {
        const songBlockModelUpdate : SongBlockModel = ObjectUtils.deepCopy(props.songBlockModel);
        if (event.target.value === SONG_HARMONY) {
            delete songBlockModelUpdate.harmony;
        } else {
            songBlockModelUpdate.harmony = event.target.value as HarmonyStyle;
        }
        updateSongBlockModelById(songBlockModelUpdate);
        BarsMediaPlayer.pause();
    }, [props.songBlockModel, updateSongBlockModelById]);

    const onSectionTypeChange = useCallback((event : SelectChangeEvent<string>) => {
        const songBlockModelUpdate : SongBlockModel = ObjectUtils.deepCopy(props.songBlockModel);
        songBlockModelUpdate.sectionType = event.target.value as SectionType;
        updateSongBlockModelById(songBlockModelUpdate);
        BarsMediaPlayer.pause();
    }, [props.songBlockModel, updateSongBlockModelById]);

    return (
    <Fragment>
        <ConfigSection title="Section Details" bodyGapSize={ 6 }>
            <BarsTextInput
                label="Name"
                value={ sectionName }
                error={ !!sectionNameError }
                helperText={ sectionNameError }
                style={{ paddingBottom: '8px' }}
                onChange={ onSectionNameChange } />
            <BarsSelect
                label="Type"
                tooltip="What this section is for in the song. An intro or breakdown opens without a crash, and a breakdown holds the kick back until halfway (except in metal). A chorus crashes on every phrase and lifts its melodies. A bridge changes beat. An outro fades and ends on one held chord."
                value={ props.songBlockModel.sectionType ?? SectionType.OTHER }
                onChange={ onSectionTypeChange }>
                { (Object.values(SectionType) as SectionType[]).map((type) => (
                    <MenuItem disableRipple={ true } key={ type } value={ type }>{ SECTION_TYPE_LABELS[type] }</MenuItem>
                )) }
            </BarsSelect>
            <BarsSelect
                label="Feel"
                tooltip="How this section places its offbeats. The song's feel unless set here, so a swung song can have a straight bridge."
                value={ props.songBlockModel.feel ?? SONG_FEEL }
                onChange={ onFeelChange }>
                <MenuItem disableRipple={ true } key={ SONG_FEEL } value={ SONG_FEEL }>Song's feel</MenuItem>
                { FEEL_OPTIONS.map((option) => (
                    <MenuItem disableRipple={ true } key={ option.value } value={ option.value }>{ option.label }</MenuItem>
                )) }
            </BarsSelect>
            <BarsSelect
                label="Harmony"
                tooltip="How this section reads its chords: as written, with color, with passing chords, or as a jazz band would. The song's harmony unless set here, so a plain verse can open into a jazzier bridge."
                value={ props.songBlockModel.harmony ?? SONG_HARMONY }
                onChange={ onHarmonyChange }>
                <MenuItem disableRipple={ true } key={ SONG_HARMONY } value={ SONG_HARMONY }>Song's harmony</MenuItem>
                { HARMONY_OPTIONS.map((option) => (
                    <MenuItem disableRipple={ true } key={ option.value } value={ option.value }>{ option.label }</MenuItem>
                )) }
            </BarsSelect>
            <BarsTextInput
                label="Tempo"
                type='number'
                secondaryLabel='Quarter notes per minute'
                placeholder={ `Song's (${songBpm})` }
                value={ tempoText }
                error={ tempoError.length > 0 }
                helperText={ tempoError }
                onChange={ onTempoChange } />
            <BarsTextInput
                label="Ends at"
                type='number'
                secondaryLabel='Tempo by the last beat'
                placeholder='Holds steady'
                value={ endTempoText }
                error={ endTempoError.length > 0 }
                helperText={ endTempoError }
                onChange={ onEndTempoChange } />
            <BarsSelect
                label="Key"
                tooltip="Moves this section's chords and melodies by an interval, like a last chorus up a whole step. The song's key unless set here."
                value={ String(props.songBlockModel.transpose ?? 0) }
                onChange={ onTransposeChange }>
                { TRANSPOSE_OPTIONS.map((option) => (
                    <MenuItem disableRipple={ true } key={ option.value } value={ String(option.value) }>{ option.label }</MenuItem>
                )) }
            </BarsSelect>
            <BarsSelect
                label="Form"
                tooltip="Which of the section's phrases play the same music. A phrase lasts as long as its chord progression, so a section that plays a four-bar progression four times has four phrases. The melody, counter melody, chords and arpeggios all follow the form. Auto picks one for the section; New form picks another."
                value={ props.songBlockModel.form ?? AUTO_FORM }
                renderValue={ (value) => (value === AUTO_FORM ? 'Auto' : value) }
                onChange={ onFormChange }>
                <MenuItem disableRipple={ true } key={ AUTO_FORM } value={ AUTO_FORM }>Auto</MenuItem>
                { SECTION_FORMS.map((option) => (
                    <MenuItem disableRipple={ true } key={ option.value } value={ option.value }>{ `${option.label}: ${option.description}` }</MenuItem>
                )) }
            </BarsSelect>
            { props.songBlockModel.form === undefined &&
                <BarsButton
                    level='secondary'
                    size='small'
                    label='New form'
                    tooltip='Pick another form for this section'
                    style={{ alignSelf: 'flex-start' }}
                    onClick={ onNewForm } /> }
        </ConfigSection>
        <ProgressionsTab songBlockModel={ props.songBlockModel } />
    </Fragment>
    );
}