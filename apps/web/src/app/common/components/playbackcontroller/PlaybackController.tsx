'use strict';

import styles from './PlaybackController.module.css';

import { useEditorStore, useTemporalStore } from '../../../routes/editor/state/EditorState';
import React, { Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StyledNumber } from './StyledNumber';
import { BarsEngine, midiBytes } from '../../../clients/engine/BarsEngine';
import { LocalCompositions } from '../../../storage/LocalCompositions';
import { HashingUtils, RenderCompositionResponse } from '@barscadence/barsdatamodels';
import { TrackHeadContext } from '../../../routes/editor/frameworkeditor/common/trackhead/TrackHeadContext';
import { useLatestRef } from '../../../routes/contexteditor/common/UseLatestRef';
import { BarsButton } from '../primitives/button/BarsButton';
import GenerateMusicIcon from '../../../../assets/icons/GenerateMusicIcon.svg';
import { BarsButtonGroup } from '../primitives/buttongroup/BarsButtonGroup';
import RewindControlSymbol from '../../../../assets/icons/RewindControlSymbol.svg';
import FastForwardControlSymbol from '../../../../assets/icons/FastForwardControlSymbol.svg';
import FullRewindSymbol from '../../../../assets/icons/FullRewindSymbol.svg';
import PlaySymbol from '../../../../assets/icons/PlaySymbol.svg';
import LoopSymbol from '../../../../assets/icons/LoopSymbol.svg';
import StopSymbol from '../../../../assets/icons/StopSymbol.svg';
import { useHotkeys } from 'react-hotkeys-hook';
import BarsMediaPlayer from '../../../mediaplayer/BarsMediaPlayer';
import { DecibelUtils } from '../../../utils/DecibelUtils';
import { BarsSlider } from '../primitives/slider/BarsSlider';
import MuteActionSymbol from '../../../../assets/icons/MuteActionSymbol.svg';
import UnmuteActionSymbol from '../../../../assets/icons/UnmuteActionSymbol.svg';
import { WindowSizeContext } from '../../../launch/WindowSizeContext';
import { useEditorLayout } from '../../../routes/editor/layout/EditorLayout';
import { useWakeLock } from '../../../utils/UseWakeLock';
import { MediaPlayerContext } from '../../../mediaplayer/MediaPlayerContext';
import TonejsPlayer from '../../../mediaplayer/TonejsPlayer';
import Joyride, { Callback, Step } from 'react-joyride';
import { BarsProductTooltip } from '../producttour/BarsProductTour';
import { PulsingDot } from '../pulsingdot/PulsingDot';
import { TutorialContext } from '../../../tutorials/TutorialContext';
import { IntentStateContext } from '../../../routes/editor/frameworkeditor/IntentStateContext';
import { useTempoMap } from '../../../routes/editor/state/UseTempoMap';
import { RenderedSong, SongRenderer } from './SongRenderer';
import { BarsSnackbar } from '../primitives/snackbar/BarsSnackbar';
import { NEW_TAKE_MESSAGE, playsOnAfterReseed } from './NewTake';
import { useNewTakeMessage } from './UseNewTakeMessage';
import { InspectorContext } from '../../../routes/editor/frameworkeditor/InspectorContext';

export interface PlaybackControllerProps {
}

const INITIAL_VOLUME_IN_DECIBELS = 0;

type PlaybackStatus = 'idle' | 'rendering' | 'ready' | 'playing' | 'paused';

/** How long the song must sit unchanged before it is rendered in the background, so a play starts at once. */
const IDLE_RENDER_MS = 2000;


export const PlaybackController = (props: PlaybackControllerProps) => {
    const trackHead = useContext(TrackHeadContext);
    const { seekToTimestamp, seekByBeats } = trackHead;
    const tempoMap = useTempoMap();
    const tempoMapRef = useLatestRef(tempoMap);
    const { getTutorialStatus, setTutorialStatus } = useContext(TutorialContext);
    const { windowSize } = useContext(WindowSizeContext);
    const layout = useEditorLayout();
    // Docked along the bottom, the transport keeps play, loop and where the song is; volume is left to the device,
    // and moving by bars to the section rail.
    const isDocked = layout.transport === 'dock';
    // Where a layout shows one section at a time, choosing one is choosing what to play, so a song plays from the playhead.
    const playsFromPlayhead = layout.sections === 'focused';
    const { activePlayerId } = useContext(MediaPlayerContext);

    // we need this info to be able to compute the current beat and measure displayed
    // in the metrics box
    const beatsPerMinute = useEditorStore(state => state.songFramework.songFrameworkMetadata.bpm);
    const beatsPerMinuteRef = useLatestRef(beatsPerMinute);

    const timeSignature = useEditorStore(state => state.songFramework.songFrameworkMetadata.timeSignature);
    const timeSignatureRef = useLatestRef(timeSignature);

    const reseedAllIntents = useEditorStore(state => state.reseedAllIntents);
    const undo = useTemporalStore((state) => state.undo);
    // Labelled New take, the pink button plays on into the take and says what it changed, with an Undo.
    const isNewTake = layout.reseed === 'newTake';
    const newTakeMessage = useNewTakeMessage();
    // With the inspector's sheet up, the message stands on it, clear of the actions at its foot.
    const { isSheetOpen } = useContext(InspectorContext);

    // Any change to these can change the music; the background render watches them.
    const songFramework = useEditorStore(state => state.songFramework);
    const songBlocks = useEditorStore(state => state.songBlocks);
    const chordProgressions = useEditorStore(state => state.chordProgressions);
    const instruments = useEditorStore(state => state.instruments);

    const { setRenderedSvgs, setEngineVersion } = useContext(IntentStateContext);

    // intialize the displays for said metrics
    const [currentBeatCount, setCurrentBeatCount] = useState<number>(1);
    const [currentMeasureCount, setCurrentMeasureCount] = useState<number>(1);

    // basic state for managing initialization and visual entry
    const [fadeIn, setFadeIn] = useState<boolean>(false);

    /**
     * Where playback stands. One value in place of a song hash and a pair of
     * loaded flags: idle (nothing rendered for this song), rendering (a render
     * is in flight and the controls are disabled), ready (rendered; the next
     * play loads it), playing, and paused (loaded and stopped; resume picks up
     * where it left off). The rendered song lives in a ref, so a play that
     * follows a render reads it at once instead of waiting for React to commit.
     */
    const [status, setStatus] = useState<PlaybackStatus>('idle');
    const statusRef = useLatestRef(status);
    // The previews and engine version go to the editor's context from whichever render becomes the song.
    const onRenderedRef = useLatestRef((response : RenderCompositionResponse) => {
        setRenderedSvgs(response.renderedSvgs);
        setEngineVersion(response.engineVersion);
    });
    const rendererRef = useRef<SongRenderer | null>(null);
    if (!rendererRef.current) {
        rendererRef.current = new SongRenderer({
            currentModel: () => LocalCompositions.getActiveCompositionModel(),
            hashOf: (model) => HashingUtils.generateHashFromComposition(model),
            render: (compositionModel) => BarsEngine.renderComposition({ compositionModel }),
            decodeMidi: midiBytes,
            onRendered: (response) => onRenderedRef.current(response),
        });
    }
    const renderer = rendererRef.current;
    const isRendering = status === 'rendering';
    const isPlaying = status === 'playing';

    // Played in the foreground, the song keeps the screen on, and stops where it is when the screen goes off or
    // the page is left, rather than playing on unseen. The position is kept, so play carries on from there.
    const playsInForeground = layout.playback === 'foreground';
    useWakeLock(playsInForeground && isPlaying);
    // A new take that plays on does so only where it was asked for: with the editor left, or the screen gone off,
    // while it rendered, it stays stopped, as a song playing then would have been.
    const isMountedRef = useRef<boolean>(true);
    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);
    const mayPlayOn = useCallback(() => isMountedRef.current
        && (!playsInForeground || document.visibilityState === 'visible'), [playsInForeground]);
    useEffect(() => {
        if (!playsInForeground) {
            return;
        }
        const onVisibilityChange = async () => {
            if (document.visibilityState === 'hidden' && statusRef.current === 'playing') {
                await BarsMediaPlayer.pause();
                setStatus('paused');
            }
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => document.removeEventListener('visibilitychange', onVisibilityChange);
    }, [playsInForeground]);

    const [isLooping, setIsLooping] = useState<boolean>(false);
    const isLoopingRef = useLatestRef(isLooping);

    const [volumeLevel, setVolumeLevel] = useState<number>(DecibelUtils.logScaleDecibelToPercentage(INITIAL_VOLUME_IN_DECIBELS));
    const [stashedVolumeLevel, setStashedVolumeLevel] = useState(volumeLevel);
    const [isMuted, setIsMuted] = useState<boolean>(false);

    const [shouldShowGenerateTutorial, setShouldShowGenerateTutorial] = useState<boolean>(!getTutorialStatus('generateSongTutorial'));
    const [showTutorial, setShowTutorial] = useState(false);

    const joyrideState : Step[] = useMemo(() => [
        {
            target: '#generateMusicButton',
            title: 'Generate a Song',
            content: 'Clicking this button will generate a song. If you don\'t like the song, you can click it again to generate a new one.',
            disableBeacon: true,
            placement: 'bottom',
        },
        {
            target: '#generateMusicButton',
            title: 'Other Ways to Generate a Song',
            content: 'Changing the song, and then clicking play will also generate a new song.',
            disableBeacon: true,
            placement: 'bottom',
        }
    ], []);

    /**
     * effect for triggering simple full screen fadeIn animation
     */
    useEffect(() => {
        setTimeout(() => {
            setFadeIn(true);
        }, 200);

        BarsMediaPlayer.setVolume(volumeLevel);
    }, []);

    /**
     * This is the callback that is called when the midi player server sends a timestamp
     */
    /** Shows the bar and beat a moment in the song falls on. */
    const showCounterAt = useCallback((timestamp : number) => {
        const beatsPerMeasure = parseInt(timeSignatureRef.current.split('/')[0]);

        // Sections can run at their own tempos; the map says which beat a moment falls on.
        const totalBeats = Math.floor(tempoMapRef.current.beatAtMs(timestamp) + 1e-6);
        const measureCount = Math.floor(totalBeats / beatsPerMeasure);

        setCurrentBeatCount((totalBeats % beatsPerMeasure) + 1);
        setCurrentMeasureCount(measureCount + 1);
    }, [setCurrentBeatCount, setCurrentMeasureCount]);

    const onTimestampChanged = useCallback((event : any, playerId : string, timestamp: number) => {
        if (playerId !== "MAIN_EDITOR") {
            return;
        }
        showCounterAt(timestamp);
    }, [showCounterAt]);

    /**
     * This is the callback that is called when the midi player server sends a playback stopped event
     */
    const onPlaybackStopped = useCallback((event : string, playerId : string) => {
        if (playerId !== "MAIN_EDITOR") {
            return;
        }

        // The player rewinds itself at the end of the song, so it resumes from the top.
        setStatus((current) => current === 'playing' ? 'paused' : current);
    }, []);

    /**
     * This is the callback that is called when the midi player server sends a playback paused event
     */
    const onPlaybackPaused = useCallback((event : string, playerId : string, timestamp : number) => {
        if (playerId !== "MAIN_EDITOR") {
            return;
        }

        // Anything may pause the player, a settings change for one; the status follows it.
        setStatus((current) => current === 'playing' ? 'paused' : current);
    }, []);

    const onMuteChanged = useCallback((event : string, playerId : string, isMuted : boolean) => {
        setIsMuted(isMuted);
    }, []);

    const onVolumeChanged = useCallback((event : string, playerId : string, volume : number) => {
        setVolumeLevel(volume);
    }, []);

    /**
     * effect for setting up the listeners for the midi player server
     */
    useEffect(() => {
        const removeTimestampListener = BarsMediaPlayer.onTimestampChanged(onTimestampChanged);
        const removePlaybackStoppedListener = BarsMediaPlayer.onPlaybackStopped(onPlaybackStopped);
        const removePlaybackPausedListener = BarsMediaPlayer.onPlaybackPaused(onPlaybackPaused);
        const removeMuteChangedListener = BarsMediaPlayer.onMuteChanged(onMuteChanged);
        const removeVolumeChangedListener = BarsMediaPlayer.onVolumeChanged(onVolumeChanged);

        return () => {
            removeTimestampListener();
            removePlaybackStoppedListener();
            removePlaybackPausedListener();
            removeMuteChangedListener();
            removeVolumeChangedListener();
        }
    }, []);

    /**
     * Renders the composition as it stands (see SongRenderer: a rendered song
     * is reused and a render under way is shared). A render the user waits on
     * shows as rendering and disables the controls; a background one does
     * neither, and only moves an idle player to ready.
     */
    const renderSong = useCallback((background : boolean = false) : Promise<RenderedSong | null> => {
        const request = renderer.request();
        if (background) {
            return request.then((song) => {
                if (song && statusRef.current === 'idle') {
                    setStatus('ready');
                }
                // And the instruments, so the first play has nothing to wait for: a plucked part records its strings.
                if (song && TonejsPlayer.getIsInitialized()) {
                    BarsMediaPlayer.prepareMidiContent(song.instrumentTracks, song.midi).catch((error) => {
                        console.warn('Bars player: the instruments could not be prepared ahead of play', error);
                    });
                }
                return song;
            });
        }

        if (renderer.rendered?.hash === renderer.currentHash()) {
            return request;
        }
        setStatus('rendering');
        return request.then((song) => {
            setStatus(song ? 'ready' : 'idle');
            return song;
        });
    }, [renderer]);

    /**
     * Renders in the background once the song has sat unchanged for a moment,
     * so pressing play usually finds it ready. Names are not part of the
     * song's hash, so renaming renders nothing; and a song already rendered
     * or rendering is not asked for again.
     */
    useEffect(() => {
        const timer = setTimeout(() => {
            renderSong(true);
        }, IDLE_RENDER_MS);
        return () => clearTimeout(timer);
    }, [songFramework, songBlocks, chordProgressions, instruments, renderSong]);

    /**
     * Loads a rendered song into the player and starts it: from startAt, in
     * milliseconds, where given, and otherwise from the top.
     */
    const startSong = useCallback(async (song : RenderedSong, startAt? : number) : Promise<void> => {
        // Chrome only makes an audio context after the user has interacted with the page.
        if (!TonejsPlayer.getIsInitialized()) {
            await TonejsPlayer.initialize();
        }

        await BarsMediaPlayer.loadMidiContent(song.instrumentTracks, song.midi, beatsPerMinuteRef.current, isLoopingRef.current, true);
        // A newly rendered song starts from the top, playhead included, unless the layout plays from the playhead.
        const from = startAt ?? (playsFromPlayhead ? trackHead.getTimestamp() : 0);
        await BarsMediaPlayer.seekToTimestamp(from);
        seekToTimestamp(from);
        await BarsMediaPlayer.playMidiContent(song.instrumentTracks, song.midi, beatsPerMinuteRef.current, isLoopingRef.current, true);
        renderer.markLoaded(song);
        setStatus('playing');
    }, [renderer, seekToTimestamp, trackHead, playsFromPlayhead]);

    /** Stops whatever is playing and renders the composition again; the next play starts it. */
    const regenerateMidiData = useCallback(async () => {
        if (statusRef.current === 'rendering') {
            return;
        }

        if (TonejsPlayer.getIsInitialized()) {
            await BarsMediaPlayer.pause();
        }
        await renderSong();
    }, [renderSong]);

    /**
     * A play under way, from the press or the play-on that asked for it
     * until the song is playing, which on a phone builds the song's voices
     * first. Play shows stopped meanwhile, and one play at a time is let
     * start.
     */
    const startingRef = useRef<Promise<void> | null>(null);

    /**
     * Plays the composition as it stands, rendering it first unless a render
     * already has it: from startAt where given, and otherwise as startSong
     * starts a song. Asked again while a play is starting, it waits for that
     * one rather than starting the song a second time over it.
     */
    const playSong = useCallback(async (startAt? : number) : Promise<void> => {
        if (startingRef.current) {
            return startingRef.current;
        }
        const starting = (async () => {
            const song = await renderSong();
            if (!song) {
                return;
            }

            try {
                await startSong(song, startAt);
            } catch (error) {
                console.error(error);
                setStatus('ready');
            }
        })();
        startingRef.current = starting;
        try {
            await starting;
        } finally {
            if (startingRef.current === starting) {
                startingRef.current = null;
            }
        }
    }, [renderSong, startSong]);

    /**
     * Changes every part's seed, for a new take or the undo of one, and
     * renders the song as that leaves it. A song that was playing stops,
     * unless the layout's button is New take: then it plays on into the
     * result, from the playhead, once it is rendered. A play still starting,
     * as a take's play-on is while its voices are built, counts as playing:
     * it is let start, and then stopped for the render, rather than left to
     * play the song from before over the new one.
     */
    const reseedAndRender = useCallback(async (reseed : () => void) => {
        const playsOn = playsOnAfterReseed(layout.reseed, statusRef.current === 'playing' || startingRef.current !== null);
        reseed();
        await startingRef.current;
        await regenerateMidiData();
        if (playsOn && mayPlayOn()) {
            await playSong(trackHead.getTimestamp());
        }
    }, [layout.reseed, regenerateMidiData, mayPlayOn, playSong, trackHead]);

    /**
     * The Generate New Song button, or New take. Rendering is deterministic
     * per seed, so rendering the same composition again gives the same song;
     * every intent gets a fresh seed first, and the store writes through
     * before the composition is read back for the request. New take says so
     * from the tap until a while after the take is ready.
     */
    const generateNewSong = useCallback(async () => {
        if (statusRef.current === 'rendering') {
            return;
        }

        await reseedAndRender(() => {
            reseedAllIntents();
            if (isNewTake) {
                newTakeMessage.show();
            }
        });
        if (isNewTake) {
            newTakeMessage.settle();
        }
    }, [reseedAllIntents, reseedAndRender, isNewTake, newTakeMessage.show, newTakeMessage.settle]);

    /**
     * The message's Undo: the editor's undo, which puts every part's seed back
     * as it was, and the song rendered again, playing on as the take did.
     * Tapped while the take is still rendering, it only undoes; the take, once
     * rendered, plays on into the song as the undo left it.
     */
    const undoNewTake = useCallback(() => {
        newTakeMessage.close();
        if (statusRef.current === 'rendering') {
            undo();
            return;
        }

        reseedAndRender(undo);
    }, [newTakeMessage.close, undo, reseedAndRender]);

    /**
     * The play button. Playing pauses; paused resumes if the song loaded in
     * the player is still the one on screen; anything else starts from the
     * top, rendering first unless a background render already has it. While
     * a play is starting it does nothing.
     */
    const togglePlayMusic = useCallback(async () => {
        const current = statusRef.current;
        // a play already on its way, a take's play-on among them, is not started again
        if (current === 'rendering' || startingRef.current) {
            return;
        }

        if (current === 'playing') {
            await BarsMediaPlayer.pause();
            setStatus('paused');
            return;
        }

        if (current === 'paused' && renderer.isLoadedCurrent()) {
            await BarsMediaPlayer.resume();
            setStatus('playing');
            return;
        }

        await playSong();
    }, [renderer, playSong]);

    /**
     * Helper function that seeks to zero
     */
    const seekToStart = useCallback(() => {
        if (isRendering) {
            return;
        }

        BarsMediaPlayer.seekToTimestamp(0);
        seekToTimestamp(0);
        showCounterAt(0);
    }, [seekToTimestamp, showCounterAt, isRendering]);

    /**
     * helper function for seeking forward a measure
     */
    const seekForwardMeasure = useCallback(() => {
        if (isRendering) {
            return;
        }

        showCounterAt(seekByBeats(parseInt(timeSignatureRef.current.split('/')[0])));
    }, [seekByBeats, showCounterAt, isRendering]);

    /**
     * helper function for seeking backward a measure
     */
    const seekBackwardMeasure = useCallback(() => {
        if (isRendering) {
            return;
        }

        showCounterAt(seekByBeats(-parseInt(timeSignatureRef.current.split('/')[0])));
    }, [seekByBeats, showCounterAt, isRendering]);

    /**
     * helper function for toggling the looping behavior
     */
    const toggleLooping = useCallback(() => {
        const newLoopingValue = !isLooping;
        setIsLooping(newLoopingValue);
        BarsMediaPlayer.setIsLooping(newLoopingValue);
    }, [isLooping, setIsLooping]);

    /**
     * hotkey for toggling play/pause, uses space bar
     */
    useHotkeys('space', (event) => {
        event.preventDefault();

        if (activePlayerId !== 'MAIN_EDITOR') {
            return;
        }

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

    const handleVolumeChange = useCallback((event: any, newValue: number | number[]) => {
        BarsMediaPlayer.setVolume(newValue as number);
    }, []);

    const mutePlayer = useCallback(() => {
        setStashedVolumeLevel(volumeLevel);
        BarsMediaPlayer.setVolume(0);
    }, [setVolumeLevel, setStashedVolumeLevel, setIsMuted, volumeLevel]);

    const unmutePlayer = useCallback(() => {
        BarsMediaPlayer.setVolume(stashedVolumeLevel);
    }, [setVolumeLevel, stashedVolumeLevel, setStashedVolumeLevel, setIsMuted]);

    const handleTutorialCallback : Callback = useCallback((data) => {
        if (data.action === 'close') {
            setShowTutorial(false);
        } else if (data.action === 'next' && data.status === 'finished' && data.lifecycle === 'complete') {
            setShouldShowGenerateTutorial(false);
            setTutorialStatus('generateSongTutorial', true);
        }
    }, [shouldShowGenerateTutorial]);

    return (
    <Fragment>
        <div
            className={ [styles.playbackControllerContainer, isDocked ? styles.docked : '',
                activePlayerId !== 'MAIN_EDITOR' ? styles.disableInteractivity : ''].join(' ') }
            style={{ opacity: (fadeIn) ? ((activePlayerId !== 'MAIN_EDITOR') ? 0.3 : 1) : 0 }}>
            { !isDocked && (
                <div className={ ( windowSize !== 'EXTRA_SMALL') ? styles.volumeControlContainer : [styles.volumeControlContainer, styles.volumeControlContainerShrunk].join(' ') }>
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
                        onChange={handleVolumeChange} />
                    { windowSize !== 'EXTRA_SMALL' && (
                        <span className={ styles.volumePercentage }>
                            { Math.round(volumeLevel).toString() }%
                        </span>
                    )}
                </div>
            )}
            <BarsButtonGroup className={ styles.transportButtons }>
                { !isDocked && (
                    <BarsButton
                        level='secondary'
                        onClick={ seekBackwardMeasure }
                        className={ styles.buttonSizeRestrictor }
                        disabled={ isRendering }
                        tooltip='Rewind 1 Bar'
                        iconLeft={ <RewindControlSymbol />} />
                )}
                { !isDocked && (
                    <BarsButton
                        level='secondary'
                        onClick={ seekForwardMeasure }
                        className={ styles.buttonSizeRestrictor }
                        disabled={ isRendering }
                        tooltip='Fast Forward 1 Bar'
                        iconLeft={ <FastForwardControlSymbol />} />
                )}
                { !isDocked && (
                    <BarsButton
                        level={ 'secondary' }
                        onClick={ seekToStart }
                        className={ styles.buttonSizeRestrictor }
                        disabled={ isRendering }
                        tooltip='Rewind to Start'
                        iconLeft={ <FullRewindSymbol /> } />
                )}
                <BarsButton
                    level='secondary'
                    onClick={ togglePlayMusic }
                    className={ styles.buttonSizeRestrictor }
                    disabled={ isRendering }
                    depressed={ isPlaying }
                    tooltip='Play/Pause'
                    iconLeft={ (isPlaying) ? <StopSymbol /> : <PlaySymbol />} />
                <BarsButton
                    level='secondary'
                    onClick={ toggleLooping }
                    className={ styles.buttonSizeRestrictor }
                    disabled={ isRendering }
                    depressed={ isLooping }
                    tooltip='Loop'
                    iconLeft={ <LoopSymbol />} />
            </BarsButtonGroup>
            { (isDocked || !windowSize.includes('SMALL')) && (
                <div className={ styles.metricsSection }>
                    <div className={ styles.verticalNumberDisplay } style={{ flex: 1 }}>
                        <StyledNumber number={ currentMeasureCount } paddingAmount={3} />
                        <span className={ [styles.barsText, styles.displayText].join(' ') }>Bar</span>
                    </div>
                    <div className={ styles.verticalNumberDisplay } style={{ flex: 1 }}>
                        <StyledNumber number={ currentBeatCount }  paddingAmount={0} />
                        <span className={ [styles.barsText, styles.displayText].join(' ') }>Beat</span>
                    </div>
                </div>

            )}
            <div className={ styles.generateButtonContainer }>
                { /* New take says what it does under its icon, as the counter says what its numbers are. */ }
                <BarsButton
                    className={ [styles.buttonSizeRestrictor, isNewTake ? styles.newTakeButton : ''].join(' ') }
                    id='generateMusicButton'
                    size='medium'
                    level='primary'
                    tooltip={ isNewTake ? undefined : 'Generate New Song' }
                    label={ isNewTake ? 'New take' : undefined }
                    elementDirection={ isNewTake ? 'vertical' : 'horizontal' }
                    disabled={ isRendering }
                    onClick={ generateNewSong }
                    iconLeft={ <GenerateMusicIcon /> } />
                { shouldShowGenerateTutorial && (
                    <div className={ styles.tutorialContainer }>
                        <PulsingDot
                            onClick={ () => { setShowTutorial(true); } }
                            className={ styles.tutorialDot } />
                    </div>
                )}
            </div>
            { /* Its element, empty until a tour runs, would be one more item spaced along the dock. */ }
            { layout.productTours && (
                <Joyride
                    steps={joyrideState}
                    tooltipComponent={ BarsProductTooltip }
                    floaterProps={{
                        hideArrow: true,
                    }}
                    styles={{
                        options: {
                            zIndex: 9999,
                        }
                    }}
                    continuous={ true }
                    run={ showTutorial }
                    callback={ handleTutorialCallback }
                    disableScrollParentFix />
            )}
        </div>
        { isNewTake && (
            <BarsSnackbar
                open={ newTakeMessage.isOpen }
                message={ NEW_TAKE_MESSAGE }
                actionLabel='Undo'
                onAction={ undoNewTake }
                className={ [styles.newTakeMessage, isSheetOpen ? styles.overSheet : ''].join(' ') } />
        )}
    </Fragment>);
}