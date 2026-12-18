'use strict';

import styles from './ProgressionCreator.module.css';

import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ProgressionViewer } from './ProgressionViewer';
import { BarsEngine } from '../../../../clients/engine/BarsEngine';
import { useEditorStore } from '../../../editor/state/EditorState';
import { BaseInstrumentModel, ChordModel, ChordProgressionModel, DurationUtils, GetNewProgressionRequest, GetNewProgressionResponse, InstrumentModel, SongFrameworkMetadataModel } from '@barscadence/barsdatamodels';
import { BaseDuration } from '@barscadence/barsdatamodels';
import { Scale as TonalScaleUtils } from '@tonaljs/tonal';
import BarsMediaPlayer from '../../../../mediaplayer/BarsMediaPlayer';
import { BarsButton } from '../../../../common/components/primitives/button/BarsButton';
import MusicSparkSymbol from '../../../../../assets/icons/MusicSparkSymbol.svg';
import { ConfigSection } from '../primitives/ConfigSection';
import { BarsTextInput } from '../../../../common/components/primitives/textInput/BarsTextInput';
import { BarsSelect } from '../../../../common/components/primitives/select/BarsSelect';
import { ScaleUtils } from '../../../../utils/ScaleUtils';
import MenuItem from '@mui/material/MenuItem';
import { BarsDataSelect } from '../../../../common/components/primitives/dataselect/BarsDataSelect';
import { BarsNumberInput } from '../../../../common/components/primitives/numberInput/BarsNumberInput';
import { Scrollbar } from 'react-scrollbars-custom';
import { SelectChangeEvent } from '@mui/material/Select/SelectInput';
import { BarsButtonGroup } from '../../../../common/components/primitives/buttongroup/BarsButtonGroup';
import FullRewindSymbol from '../../../../../assets/icons/FullRewindSymbol.svg';
import PlaySymbol from '../../../../../assets/icons/PlaySymbol.svg';
import StopSymbol from '../../../../../assets/icons/StopSymbol.svg';
import LoopSymbol from '../../../../../assets/icons/LoopSymbol.svg';
import { BarsSlider } from '../../../../common/components/primitives/slider/BarsSlider';
import MuteActionSymbol from '../../../../../assets/icons/MuteActionSymbol.svg';
import UnmuteActionSymbol from '../../../../../assets/icons/UnmuteActionSymbol.svg';
import { MediaPlayerContext } from '../../../../mediaplayer/MediaPlayerContext';
import { ChordPanelContext, EMPTY_CHORD_MODEL } from './ChordPanelContext';
import { ChordConfigurator } from './ChordConfigurator';
import * as UUID from 'uuid';
import { ObjectUtils } from '../../../../utils/ObjectUtils';
import { ProgressionMidiUtils } from './ProgressionMidiUtils';
import { DecibelUtils } from '../../../../utils/DecibelUtils';
import { useHotkeys } from 'react-hotkeys-hook';

const MAX_NUMBER_OF_MEASURES = 8;
const INITIAL_VOLUME_IN_DECIBELS = 0;

const NAME_ERROR_MESSAGE = 'Please enter a name for this progression';

export interface ProgressionCreatorProps {
    closeModal: () => void;
}

function getEmptyChordProgressionModel(tonic : string, scale : string, chordCount : number) : ChordProgressionModel {
    const chordSequence : ChordModel[] = [];
    for (let i = 0; i < chordCount; i++) {
        chordSequence.push({
            chordType: '',
            duration: ['1'],
            rootNote: '',
            tonicNote: ''
        });
    }

    return {
        chordProgressionId: UUID.v4(),
        chordProgressionMetadata: {
            shortName: '',
            tonic,
            scale,
        },
        chordSequence
    }
}

export function ProgressionCreator(props : ProgressionCreatorProps) {
    const songFramework = useEditorStore(state => state.songFramework);
    const addChordProgression = useEditorStore(state => state.addChordProgression);
    const songFrameworkMetadata : SongFrameworkMetadataModel = useEditorStore(state => state.songFramework.songFrameworkMetadata);
    const getInstrumentById = useEditorStore(state => state.getInstrumentById);


    const timeSignature = songFrameworkMetadata.timeSignature;
    const numberOfBeatsPerMeasure = useMemo(() => parseInt(timeSignature.split('/')[0]), [timeSignature]);
    // A chord's width counts the meter's written beats: quarters in 3/4, eighths in 6/8.
    const beatNoteType = useMemo(() => timeSignature.split('/')[1] as BaseDuration, [timeSignature]);
    const maxNumberOfChords = useMemo(() => MAX_NUMBER_OF_MEASURES * numberOfBeatsPerMeasure, [numberOfBeatsPerMeasure]);
    
    const [numberOfMeasures, setNumberOfMeasures] = useState<number>(4);
    const [numberOfChords, setNumberOfChords] = useState<number>(4);
    const [chordWidths, setChordWidths] = useState<number[]>(Array(maxNumberOfChords).fill(0));
    const [isPlayingMusic, setIsPlayingMusic] = useState<boolean>(false);
    const [isFetchingProgression, setIsFetchingProgression] = useState<boolean>(false);

    const [selectedTonicNote, setSelectedTonicNote] = useState<string>(songFramework.songFrameworkMetadata.tonicNote);
    const [selectedScale, setSelectedScale] = useState<string>(songFramework.songFrameworkMetadata.scale);
    const lastValidSelectedTonicNote = React.useRef<string>(songFramework.songFrameworkMetadata.tonicNote);
    const lastValidSelectedScale = React.useRef<string>(songFramework.songFrameworkMetadata.scale);

    const [generatedTonicNote, setGeneratedTonicNote] = useState<string>(songFramework.songFrameworkMetadata.tonicNote);
    const [generatedScale, setGeneratedScale] = useState<string>(songFramework.songFrameworkMetadata.scale);

    const [progressionName, setProgressionName] = useState<string>('');
    const [progressionNameError, setProgressionNameError] = useState<string>('');
    const [selectedIndex, setSelectedIndex] = React.useState(-1);
    const [volumeLevel, setVolumeLevel] = useState<number>(DecibelUtils.logScaleDecibelToPercentage(INITIAL_VOLUME_IN_DECIBELS));
    const [stashedVolumeLevel, setStashedVolumeLevel] = useState(volumeLevel);
    const [isMuted, setIsMuted] = useState<boolean>(false);
    const [isLooping, setIsLooping] = useState<boolean>(false);

    const [chordProgressionModel, setChordProgressionModel] = useState<ChordProgressionModel>(
        getEmptyChordProgressionModel(selectedTonicNote, selectedScale, numberOfChords));
    const instrumentModels : BaseInstrumentModel[] = useEditorStore(state => state.instruments);
    const [isChordProgressionDirty, setIsChordProgressionDirty] = useState<boolean>(false);

    const scaleDisplayNotes = useMemo(() => {
        return TonalScaleUtils.get(generatedTonicNote + ' ' + generatedScale).notes;
    }, [generatedTonicNote, generatedScale]);

    const instrumentOptions = useMemo(() => {
        const options = instrumentModels.map((instrumentModel) => {
            return {
                label: instrumentModel.instrumentShortName,
                value: instrumentModel.instrumentId
            }
        });

        if (options.length === 0) {
            options.push({
                label: 'No Instruments',
                value: 'NONE'
            });
        }

        return options;
    }, [instrumentModels]);

    const [selectedInstrument, setSelectedInstrument] = useState<string>(instrumentOptions[0].value);

    useLayoutEffect(() => {
        setSelectedIndex(-1);
    }, [numberOfChords]);

    useEffect(() => {
        for (let chordModel of chordProgressionModel.chordSequence) {
            if (chordModel.chordType === '') {
                setIsChordProgressionDirty(true);
                return;
            }
        }

        setIsChordProgressionDirty(false);
    }, [chordProgressionModel]);

    useEffect(() => {
        for (let i = 0; i < chordProgressionModel.chordSequence.length; i++) {
            const chordModel = chordProgressionModel.chordSequence[i];

            const chordDuration : BaseDuration[] = DurationUtils.simplify(Array(chordWidths[i]).fill(beatNoteType));

            if (!DurationUtils.isEqual(chordModel.duration, chordDuration)) {
                chordModel.duration = chordDuration;
            }
        }

        setChordProgressionModel(prevModel => {
            if (!prevModel) {
                return prevModel;
            }

            return {
                ...prevModel,
                chordSequence: chordProgressionModel.chordSequence
            }
        });
    }, [chordWidths]);

    useEffect(() => {
        BarsMediaPlayer.setPlayerId('PROGRESSION_CREATOR');
        const removePlaybackPausedListener = BarsMediaPlayer.onPlaybackPaused(onPlaybackPaused);
        const removePlaybackStoppedListener = BarsMediaPlayer.onPlaybackStopped(onPlaybackStopped);

        const syncVolumeLevel = async () => {
            const newVolumeLevel = await BarsMediaPlayer.getVolume();
            setVolumeLevel(newVolumeLevel);
        }

        syncVolumeLevel();

        return () => {
            removePlaybackPausedListener();
            removePlaybackStoppedListener();
            BarsMediaPlayer.setPlayerId('MAIN_EDITOR');
        }
    }, []);

    /**
     * hotkey for toggling play/pause, uses space bar
     */
    useHotkeys('space', (event) => {
        event.preventDefault();

        if (document.activeElement instanceof HTMLInputElement) {
            // Check if focus is on an input element or textarea
            const tagName = document.activeElement.tagName;
            if (tagName === "INPUT" || tagName === "TEXTAREA") {
            return;
            }
        }

        togglePlayMusic();
    }, {
        preventDefault: true,
    });

    const addToComposition = useCallback(() => {
        if (!chordProgressionModel) {
            return;
        }

        if (!chordProgressionModel.chordProgressionMetadata.shortName || chordProgressionModel.chordProgressionMetadata.shortName === '') {
            setProgressionNameError(NAME_ERROR_MESSAGE);
            return;
        }

        let hasEmptyChord : boolean = false;
        for (let chordModel of chordProgressionModel.chordSequence) {
            if (chordModel.chordType === '') {
                hasEmptyChord = true;
                break;
            }
        }

        if (hasEmptyChord) {
            return;
        }

        addChordProgression(chordProgressionModel);
        props.closeModal();
    }, [chordProgressionModel, addChordProgression]);

    const onPlaybackPaused = useCallback((event : string, playerId : string) => {
        if (playerId !== "PROGRESSION_CREATOR") {
            return;
        }

        setIsPlayingMusic(false);
    }, [setIsPlayingMusic]);


    const onPlaybackStopped = useCallback((event : string, playerId : string) => {
        if (playerId !== "PROGRESSION_CREATOR") {
            return;
        }

        setIsPlayingMusic(false);
    }, [setIsPlayingMusic]);

    const togglePlayMusic = useCallback(async (manualProgression? : ChordProgressionModel, manualInstrumentId? : string) => {
        const operationProgression = (manualProgression) ? manualProgression : chordProgressionModel;
 
        for (let i = 0; i < operationProgression.chordSequence.length; i++) {
            const chordModel = operationProgression.chordSequence[i];
            if (chordModel.chordType === '') {
                return;
            }
        }

        if (isPlayingMusic && !manualProgression) {
            setIsPlayingMusic(false);
            BarsMediaPlayer.stopPlaybackOfMidiContent();
            return;
        }

        const instrumentModel = getInstrumentById(selectedInstrument);

        const durations : BaseDuration[][] = [];

        for (let chordModel of operationProgression.chordSequence) {
            durations.push(chordModel.duration);
        }

        const midiFile = ProgressionMidiUtils.getChordAsLocalMidiFile(instrumentModel as InstrumentModel, operationProgression.chordSequence, durations);

        const instrumentTrackMapping = {
            [selectedInstrument]: 0,
        }
        await BarsMediaPlayer.seekToTimestamp(0);
        await BarsMediaPlayer.loadMidiContent(instrumentTrackMapping, midiFile, 120, isLooping, false);
        await BarsMediaPlayer.playMidiContent(instrumentTrackMapping, midiFile, 120, isLooping, false);
        setIsPlayingMusic(true);
    }, [chordProgressionModel, chordProgressionModel.chordSequence, isPlayingMusic, selectedInstrument, isLooping]);

    const generateChordProgression = useCallback(async (preExistingChordProgressionModel : ChordProgressionModel) => {
        const durationWidthInBeats : BaseDuration[][] = [];
        for (let chordWidth of chordWidths) {
            if (chordWidth === 0) {
                continue;
            }

            // Written the way the chords are stored everywhere else: a bar of 6/8 is a half and a quarter,
            // not six eighths. The generator copies these into the progression as they are.
            durationWidthInBeats.push(DurationUtils.simplify(Array(chordWidth).fill(beatNoteType)));
        }

        const getNewProgressionRequest : GetNewProgressionRequest = {
            numberOfMeasures: numberOfMeasures,
            numberOfChords: numberOfChords,
            musicalScale: selectedScale,
            tonic: selectedTonicNote,
            timeSignature: timeSignature,
            beatsPerMeasure: numberOfBeatsPerMeasure,
            durationSpread: durationWidthInBeats,
            progressionName: progressionName,
            preExistingChordProgressionModel: preExistingChordProgressionModel,
            songFrameworkMetadata: songFrameworkMetadata,
        };

        setIsFetchingProgression(true);
        const response : GetNewProgressionResponse = await BarsEngine.getNewProgression(getNewProgressionRequest);
        const newChordProgressionModel = response.chordProgressionModel;
        newChordProgressionModel.chordProgressionMetadata.shortName = progressionName;

        setChordProgressionModel(prevProgression => {
            return newChordProgressionModel;
        });
  
        setGeneratedTonicNote(selectedTonicNote);
        setGeneratedScale(selectedScale);

        await BarsMediaPlayer.stopPlaybackOfMidiContent();
        await BarsMediaPlayer.pause();

        await togglePlayMusic(newChordProgressionModel);

        lastValidSelectedScale.current = selectedScale;
        lastValidSelectedTonicNote.current = selectedTonicNote;
        setIsFetchingProgression(false);
    }, [numberOfMeasures, numberOfChords, chordWidths, progressionName,
        selectedScale, selectedTonicNote, songFrameworkMetadata, togglePlayMusic,
        numberOfBeatsPerMeasure]);

    const regenerateChord = useCallback(async (index : number) => {
        const clonedProgression = ObjectUtils.deepCopy(chordProgressionModel) as ChordProgressionModel;
        const emptyChordModel = ObjectUtils.deepCopy(EMPTY_CHORD_MODEL) as ChordModel;
        clonedProgression.chordSequence[index] = emptyChordModel;

        await generateChordProgression(clonedProgression);
    }, [chordProgressionModel]);

    const onInstrumentChange = useCallback((event : SelectChangeEvent<string>) => {
        const wasPlayingMusic = isPlayingMusic;
        if (wasPlayingMusic) {
            togglePlayMusic();
        }

        setSelectedInstrument(event.target.value);
    }, [isPlayingMusic, setSelectedInstrument]);

    const updateChordProgressionModel = useCallback((index : number, chordModel : ChordModel | null) => {
        setChordProgressionModel(prevModel => {
            if (!prevModel) {
                return prevModel;
            }

            let newChordModel : ChordModel | null = chordModel;
            if (chordModel === null) {
                newChordModel = ObjectUtils.deepCopy(EMPTY_CHORD_MODEL) as ChordModel;
            }

            const chordSequence = prevModel.chordSequence;
            chordSequence[index] = newChordModel as ChordModel;
            return {
                ...prevModel,
                chordSequence: chordSequence
            };
        })
    }, [chordWidths, setChordProgressionModel]);

    const onNameChange = useCallback((event : React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.value === '') {
            setProgressionNameError(NAME_ERROR_MESSAGE);
            setProgressionName(event.target.value);
            return;
        }

        setProgressionNameError('');
        setProgressionName(event.target.value);
        setChordProgressionModel(prevModel => {
            if (!prevModel) {
                return prevModel;
            }

            return {
                ...prevModel,
                chordProgressionMetadata: {
                    ...prevModel.chordProgressionMetadata,
                    shortName: event.target.value
                }
            }
        });
    }, [progressionName]);

    const toggleLooping = useCallback(() => {
        const newLoopingValue = !isLooping;
        setIsLooping(newLoopingValue);
        BarsMediaPlayer.setIsLooping(newLoopingValue);
    }, [isLooping]);

    const updateNumberOfChords = useCallback((newNumberOfChords : number) => {
        setNumberOfChords(newNumberOfChords);
        if (newNumberOfChords > chordProgressionModel.chordSequence.length) {
            const clonedChordProgressionModel = ObjectUtils.deepCopy(chordProgressionModel) as ChordProgressionModel;
            for (let i = chordProgressionModel.chordSequence.length; i < newNumberOfChords; i++) {
                clonedChordProgressionModel.chordSequence.push(ObjectUtils.deepCopy(EMPTY_CHORD_MODEL) as ChordModel);
            }

            setChordProgressionModel(clonedChordProgressionModel);
        } else {
            const clonedChordProgressionModel = ObjectUtils.deepCopy(chordProgressionModel) as ChordProgressionModel;
            clonedChordProgressionModel.chordSequence.splice(newNumberOfChords, chordProgressionModel.chordSequence.length - newNumberOfChords);
            setChordProgressionModel(clonedChordProgressionModel);
        }
    }, [chordProgressionModel]);

    const updateSelectedScale = useCallback((event : SelectChangeEvent<string>) => {
        setSelectedScale(event.target.value);
    }, []);

    const updateSelectedTonic = useCallback((event : SelectChangeEvent<string>) => {
        setSelectedTonicNote(event.target.value);
    }, []);

    const handleVolumeChange = useCallback((event: any, newValue: number | number[]) => {
        setVolumeLevel(newValue as number);
        BarsMediaPlayer.setVolume(newValue as number);
    }, [setVolumeLevel]);

    const mutePlayer = useCallback(() => {
        setStashedVolumeLevel(volumeLevel);
        setVolumeLevel(0);
        BarsMediaPlayer.setVolume(0);
        setIsMuted(true);
    }, [setVolumeLevel, setStashedVolumeLevel, setIsMuted, volumeLevel]);

    const unmutePlayer = useCallback(() => {
        setVolumeLevel(stashedVolumeLevel);
        BarsMediaPlayer.setVolume(stashedVolumeLevel);
        setIsMuted(false);
    }, [setVolumeLevel, stashedVolumeLevel, setStashedVolumeLevel, setIsMuted]);

    const seekToStart = useCallback(() => {
        if (isFetchingProgression) {
            return;
        }

        BarsMediaPlayer.seekToTimestamp(0);
    }, [isFetchingProgression]);

    const isDisabled = instrumentOptions[0].value === 'NONE' || chordProgressionModel === null;

    return (
    <ChordPanelContext.Provider value={ { selectedIndex, setSelectedIndex, updateChordProgressionModel } }>
    <div className={ styles.progressionCreatorContainer }>
        <div className={ styles.progressionCreatorHeader }>
            Progression Creator
        </div>
        <div className={ styles.progressionCreatorBody }>
            <div className={ styles.progressionCreatorLeftPane }>
                <div className={ styles.progressionViewerFormWrapper }>
                    <Scrollbar>
                        <ConfigSection title='Details' className={ styles.progressionFormSection } bodyGapSize={ 6 }>
                            <BarsTextInput
                                placeholder='Progression Name'
                                value={ progressionName }
                                helperText={ progressionNameError }
                                error={ progressionNameError.length > 0 }
                                onChange={ onNameChange }
                                label='Name' />
                            <BarsNumberInput
                                min={ Math.ceil(numberOfChords / numberOfBeatsPerMeasure) }
                                value={ numberOfMeasures }
                                max={ MAX_NUMBER_OF_MEASURES }
                                onChange={ setNumberOfMeasures }
                                label='Number of Measures' />
                            <BarsNumberInput
                                min={ 1 }
                                value={ numberOfChords }
                                max={ numberOfBeatsPerMeasure * numberOfMeasures }
                                onChange={ updateNumberOfChords }
                                label='Number of Chords' />
                        </ConfigSection>
                        <ConfigSection
                            title='Musical Performance'
                            className={ styles.progressionFormSection }
                            bodyGapSize={ 0 }
                            style={{ borderBottom: 'unset' }}>
                            <BarsSelect
                                value={ selectedTonicNote }
                                onChange={ updateSelectedTonic }
                                label="Key">
                                {ScaleUtils.getTonicNotes().map((tonicNoteOption, index) => (
                                    <MenuItem disableRipple={true} key={index} value={tonicNoteOption.value}>
                                        {tonicNoteOption.label}
                                    </MenuItem>
                                ))}
                            </BarsSelect>
                            <BarsDataSelect
                                value={ selectedScale }
                                onChange={ updateSelectedScale }
                                items={ ScaleUtils.getScaleItems() }
                                label="Default Scale" />
                        </ConfigSection>
                    </Scrollbar>
                </div>
                <div className={ styles.progressionFormGenerateSection }>
                    <BarsButton
                        level='primary'
                        label='Synthesize Chords'
                        size='medium'
                        disabled={ isFetchingProgression }
                        onClick={ () => { generateChordProgression(chordProgressionModel) } }
                        className={ styles.generateButton }
                        iconLeft={ <MusicSparkSymbol /> } />
                </div>
            </div>
            <div className={ styles.progressionCreatorRightPane }>
                <div className={ styles.progressionViewerTopSection }>
                    <ConfigSection
                        title={'Progression in ' + generatedTonicNote + ' ' + generatedScale }
                        style={{ paddingBottom: 20 }}
                        className={ styles.editorSection }>
                        <ProgressionViewer
                            numberOfMeasures={ numberOfMeasures }
                            numberOfChords={ numberOfChords }
                            numberOfBeatsPerMeasure={ numberOfBeatsPerMeasure }
                            maxNumberOfChords={ numberOfChords * numberOfMeasures }
                            maxNumberOfMeasures={ MAX_NUMBER_OF_MEASURES }
                            chordWidths={ chordWidths }
                            regenerateChord={ regenerateChord }
                            selectedInstrument={ selectedInstrument }
                            scaleNotes={ scaleDisplayNotes }
                            chordProgressionModel={ chordProgressionModel }
                            setChordWidths={ setChordWidths }
                            />
                    </ConfigSection>
                </div>
                <div className={ styles.progressionViewerEditorSection }>
                    <ConfigSection title='Chord Details'
                        className={ styles.editorSection }
                        style={{ height: '100%'}}
                        bodyClassName={ styles.controllerSectionBody }
                        direction='row'>
                        <div className={ styles.chordProgressionEditorContainer }>
                            { (selectedIndex !== -1) && (
                                <ChordConfigurator
                                    chordProgressionModel={ chordProgressionModel }
                                    setChordProgressionModel={ setChordProgressionModel }
                                    selectedTonicNote={ generatedTonicNote }
                                    selectedScale={ generatedScale }
                                    selectedInstrument={ selectedInstrument }
                                    areScaleAndTonicSynced={
                                        (selectedScale === lastValidSelectedScale.current) && 
                                        (selectedTonicNote === lastValidSelectedTonicNote.current) }
                                    scaleNotes={ scaleDisplayNotes } />
                            )}
                        </div>
                    </ConfigSection>
                </div>
                <div className={ styles.progressionViewerBottomSection }>
                    <ConfigSection
                        title='Output'
                        className={ styles.controllerSection }
                        bodyClassName={ styles.controllerSectionBody }
                        direction='row'>
                        <BarsSelect
                            value={ selectedInstrument }
                            disabled={ isDisabled }
                            hideHelper
                            classes={{
                                select: styles.instrumentSelect,
                            }}
                            onChange={ onInstrumentChange }>
                            { instrumentOptions.map((instrumentOption, index) => (
                                <MenuItem disableRipple={true} key={ index } value={ instrumentOption.value }>
                                    { instrumentOption.label }
                                </MenuItem>
                            ))}
                        </BarsSelect>
                        <BarsButtonGroup>
                            <BarsButton
                                level={ 'secondary' }
                                onClick={ seekToStart }
                                className={ styles.buttonSizeRestrictor }
                                disabled={ isDisabled || isFetchingProgression || isChordProgressionDirty }
                                tooltip='Rewind to Start'
                                iconLeft={ <FullRewindSymbol /> } />
                            <BarsButton
                                level='secondary'
                                onClick={ () => { togglePlayMusic(); } }
                                className={ styles.buttonSizeRestrictor }
                                disabled={ isDisabled || isFetchingProgression || isChordProgressionDirty }
                                depressed={ isPlayingMusic }
                                tooltip='Play/Stop'
                                iconLeft={ (isPlayingMusic) ? <StopSymbol /> : <PlaySymbol />} />
                            <BarsButton
                                level='secondary'
                                onClick={ toggleLooping }
                                className={ styles.buttonSizeRestrictor }
                                disabled={ isDisabled || isFetchingProgression || isChordProgressionDirty }
                                depressed={ isLooping }
                                tooltip='Loop'
                                iconLeft={ <LoopSymbol />} />
                        </BarsButtonGroup>
                        <div className={ styles.volumeControlContainer }>
                            <span
                                onClick={ (!isMuted) ? mutePlayer : unmutePlayer }
                                className={styles.volumeMuteButton}>
                                {(!isMuted) ? <MuteActionSymbol /> : <UnmuteActionSymbol />}
                            </span>
                            <BarsSlider
                                formClassName={ styles.volumeSlider }
                                value={volumeLevel}
                                valueLabelDisplay='off'
                                min={0}
                                max={100}
                                onChange={ handleVolumeChange } />
                                <span className={ styles.volumePercentage }>
                                    { Math.round(volumeLevel).toString() }%
                                </span>
                        </div>
                    </ConfigSection>
                </div>
            </div>
        </div>
        <div className={ styles.progressionCreatorFooter }>
            <BarsButton
                level='secondary'
                label='Cancel'
                className={ styles.progressionButton }
                size='medium'
                onClick={ props.closeModal } />
            <BarsButton
                level='primary'
                label='Save'
                className={ styles.progressionButton }
                disabled={ isChordProgressionDirty }
                size='medium'
                onClick={ addToComposition } />
        </div>
    </div>
    </ChordPanelContext.Provider>
    );
}
