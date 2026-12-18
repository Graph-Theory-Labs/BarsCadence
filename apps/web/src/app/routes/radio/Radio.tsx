'use strict';

import styles from './Radio.module.css';

import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MenuItem from '@mui/material/MenuItem';
import { SelectChangeEvent } from '@mui/material/Select';
import { BarsButton } from '../../common/components/primitives/button/BarsButton';
import { BarsButtonGroup } from '../../common/components/primitives/buttongroup/BarsButtonGroup';
import { BarsSelect } from '../../common/components/primitives/select/BarsSelect';
import { BreadcrumbsContext } from '../../common/components/breadcrumbs/BreadcrumbsContext';
import { LocalCompositions } from '../../storage/LocalCompositions';
import { TEMPLATE_CATALOGUE } from '../portal/newcomposition/TemplateCatalogue';
import { iconFor } from '../portal/newcomposition/TemplateIcons';
import { RadioMode, RadioPlayer, RadioState, RadioTemplate } from './RadioPlayer';
import { EVERY_STATION } from './RadioStation';
import PlaySymbol from '../../../assets/icons/PlaySymbol.svg';
import StopSymbol from '../../../assets/icons/StopSymbol.svg';
import FastForwardControlSymbol from '../../../assets/icons/FastForwardControlSymbol.svg';
import PencilSymbol from '../../../assets/icons/PencilSymbol.svg';
import RadioMusicSymbol from '../../../assets/icons/RadioMusicSymbol.svg';

/** Every template but the empty one, which has nothing to play. */
const STATIONS : RadioTemplate[] = TEMPLATE_CATALOGUE
    .filter((entry) => entry.id !== 'new')
    .map((entry) => ({ id: entry.id, name: entry.name }));

/** Minutes and seconds, as a player's clock shows them. */
function clock(ms : number) : string {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * The radio: music written for as long as it is left on, in one of two
 * ways. As songs, each is one of the templates given a new take, a nearby
 * key and a nudged tempo, rendered here in the browser as the song before
 * it plays. As one endless song, a template is played on in parts: its
 * chorus comes back each time, and its verses, key and tempo keep moving.
 * A song, or the part of the endless one that is playing, is gone once it
 * ends unless it is kept, which saves it as a composition and opens it in
 * the editor.
 */
export function Radio() {
    const navigate = useNavigate();
    const { setBackPath, setBackPathLabel, setShowBackNavigation } = useContext(BreadcrumbsContext);

    const playerRef = useRef<RadioPlayer | null>(null);
    const [state, setState] = useState<RadioState>({
        status: 'off', station: EVERY_STATION, mode: 'songs', song: null, part: null, positionMs: 0, durationMs: 0, failed: false,
    });

    useEffect(() => {
        setShowBackNavigation(true);
        setBackPath('/app/portal');
        setBackPathLabel('Back to Portal');
    }, []);

    useEffect(() => {
        const player = new RadioPlayer(STATIONS, EVERY_STATION);
        playerRef.current = player;
        setState(player.getState());
        const unsubscribe = player.subscribe(setState);
        return () => {
            unsubscribe();
            player.dispose();
            playerRef.current = null;
        };
    }, []);

    const isPlaying = state.status === 'playing';
    const isTuning = state.status === 'tuning';

    const onPlayClick = useCallback(() => {
        const player = playerRef.current;
        if (!player) {
            return;
        }
        if (player.getState().status === 'playing') {
            player.pause();
        } else {
            player.play();
        }
    }, []);

    const onSkipClick = useCallback(() => {
        playerRef.current?.skip();
    }, []);

    const onModeClick = useCallback((mode : RadioMode) => {
        playerRef.current?.setMode(mode);
    }, []);

    const onStationChange = useCallback((event : SelectChangeEvent<string>) => {
        playerRef.current?.tune(event.target.value);
    }, []);

    /** Saves the song as a composition and opens it; the radio stops as the editor takes the player. */
    const onKeepClick = useCallback(() => {
        const song = playerRef.current?.getState().song;
        if (!song) {
            return;
        }
        const kept = LocalCompositions.add(structuredClone(song.composition));
        navigate('/app/editor/' + kept.compositionId);
    }, [navigate]);

    const song = state.song;
    const part = state.part;
    const isEndless = state.mode === 'endless';
    const metadata = song?.composition.songFramework.songFrameworkMetadata;
    const title = part ? part.title : song ? song.composition.songFramework.songFrameworkShortName : 'Radio';
    const details = useMemo(() => {
        if (state.failed) {
            return 'That song could not be played. Press play to try another.';
        }
        if (!metadata || isEndless !== (part !== null)) {
            if (isTuning) {
                return isEndless ? 'Starting a song with no end…' : 'Writing the first song…';
            }
            return isEndless ? 'One song that never ends, and never plays the same bar twice.' : 'Songs nobody has heard before, written as you listen.';
        }
        return part
            ? `Part ${part.number} · ${part.tonic} ${metadata.scale} · ${part.bpm} bpm · ${metadata.timeSignature}`
            : `${metadata.tonicNote} ${metadata.scale} · ${metadata.bpm} bpm · ${metadata.timeSignature}`;
    }, [metadata, part, isEndless, isTuning, state.failed]);

    // A song's bar fills over the song. An endless song has no length to fill: its bar fills over each part.
    const progress = part
        ? Math.min(1, Math.max(0, (state.positionMs - part.startMs) / Math.max(1, part.endMs - part.startMs)))
        : state.durationMs > 0 ? Math.min(1, state.positionMs / state.durationMs) : 0;

    return (
    <div className={ styles.radioContainer }>
        <BarsButtonGroup className={ styles.modes }>
            <BarsButton level='secondary' size='small' style={ { flex: 1 } } depressed={ !isEndless } ariaLabel='Play songs, one after another'
                label='Songs' onClick={ () => onModeClick('songs') } />
            <BarsButton level='secondary' size='small' style={ { flex: 1 } } depressed={ isEndless } ariaLabel='Play one song that never ends'
                label='Endless' onClick={ () => onModeClick('endless') } />
        </BarsButtonGroup>

        <div className={ styles.nowPlaying }>
            <div className={ [styles.cover, isPlaying ? styles.coverPlaying : ''].join(' ') } aria-hidden='true'>
                { song ? iconFor(song.templateId) : <RadioMusicSymbol /> }
            </div>
            <div className={ styles.textSection } aria-live='polite'>
                <div className={ [styles.barsText, styles.largeText, styles.mediumWeightText].join(' ') }>{ title }</div>
                <div className={ [styles.barsText, styles.regularText, styles.regularWeightText, styles.details].join(' ') }
                    role={ state.failed ? 'alert' : undefined }>
                    { details }
                </div>
            </div>
        </div>

        <div className={ styles.progressRow }>
            <span className={ [styles.barsText, styles.xsmallText, styles.time].join(' ') }>{ clock(state.positionMs) }</span>
            <div className={ styles.progressTrack } role='progressbar' aria-label={ part ? 'Progress through this part' : 'Song progress' }
                aria-valuemin={ 0 } aria-valuemax={ 100 } aria-valuenow={ Math.round(progress * 100) }>
                <div className={ styles.progressFill } style={ { transform: `scaleX(${progress})` } }></div>
            </div>
            <span className={ [styles.barsText, styles.xsmallText, styles.time].join(' ') }>{ part ? '∞' : clock(state.durationMs) }</span>
        </div>

        <div className={ styles.transport }>
            <BarsButton
                level='primary'
                size='medium'
                style={ { flex: 2 } }
                disabled={ isTuning }
                iconLeft={ isPlaying ? <StopSymbol /> : <PlaySymbol /> }
                label={ isTuning ? 'Writing…' : isPlaying ? 'Pause' : 'Play' }
                onClick={ onPlayClick } />
            <BarsButton
                level='secondary'
                size='medium'
                style={ { flex: 1 } }
                disabled={ isTuning || state.status === 'off' }
                iconLeft={ <FastForwardControlSymbol /> }
                label={ isEndless ? 'New song' : 'Skip' }
                onClick={ onSkipClick } />
        </div>

        <BarsSelect value={ state.station } onChange={ onStationChange } label='Station' hideHelper={ true }>
            <MenuItem disableRipple={ true } value={ EVERY_STATION }>Everything</MenuItem>
            { STATIONS.map((station) => (
                <MenuItem disableRipple={ true } key={ station.id } value={ station.id }>{ station.name }</MenuItem>
            )) }
        </BarsSelect>

        <BarsButton
            level='secondary'
            size='medium'
            style={ { width: '100%' } }
            disabled={ !song }
            iconLeft={ <PencilSymbol /> }
            label={ isEndless ? 'Keep this part and edit it' : 'Keep this song and edit it' }
            onClick={ onKeepClick } />
    </div>
    );
}
