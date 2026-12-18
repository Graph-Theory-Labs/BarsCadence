'use strict';

import styles from './GridRuler.module.css';

import { MeasureElement } from './MeasureElement';
import { useEditorStore } from '../../../routes/editor/state/EditorState';
import React, { Fragment, useCallback, useContext, useMemo, useRef } from 'react';
import { GridSizeContext } from '../../../routes/editor/frameworkeditor/GridSizeContext';
import { TrackHeadContext } from '../../../routes/editor/frameworkeditor/common/trackhead/TrackHeadContext';
import BarsMediaPlayer from '../../../mediaplayer/BarsMediaPlayer';
import { EmptyMeasureElement } from './EmptyMeasureElement';
import { useTempoMap } from '../../../routes/editor/state/UseTempoMap';
import { useEditorLayout } from '../../../routes/editor/layout/EditorLayout';
import { rulerSeekBeat } from './RulerSeek';

/** How far a finger moves along the ruler before it is scrubbing it rather than tapping it. */
const SCRUB_THRESHOLD_IN_PIXELS = 10;

export interface GridRulerProps {
    numberOfMeasures : number;
    startingMeasureNumber : number;
    noDragging? : boolean;
    empty?: boolean;
}

/**
 * A section's bar numbers and beat lines, which seek where they are pressed.
 * A finger also scrubs them: dragged along the ruler, or the chord bar above
 * it, which make one band to press, the playhead and the song follow it from
 * beat to beat. A tap there seeks to the nearest bar, a finger being too
 * broad to choose a beat without seeing it move.
 */
export function GridRuler(props : GridRulerProps) {
    const { beatWidthInPixels } = useContext(GridSizeContext);
    const { snap, input } = useEditorLayout();
    const { seekToTimestamp } = useContext(TrackHeadContext);
    const tempoMap = useTempoMap();
    const timeSignature : string = useEditorStore(state => state.songFramework.songFrameworkMetadata.timeSignature);
    const beatsPerMeasure = parseInt(timeSignature.split('/')[0]);

    let measureContainers = useMemo(() => {
        if (props.empty) {
            const tempMeasureContainers : JSX.Element[] = [];

            for (let i = 0; i < props.numberOfMeasures; i++) {    
                tempMeasureContainers.push(
                    <EmptyMeasureElement
                        key={ `measure_${i}` }
                        index={ i }
                        subdivisions={ beatsPerMeasure } />
                );
            }

            return tempMeasureContainers;

        }

        const tempMeasureContainers : JSX.Element[] = [];
        for (let i = 0; i < props.numberOfMeasures; i++) {    
            tempMeasureContainers.push(
                <MeasureElement
                    key={ `measure_${i}` }
                    subdivisions={ beatsPerMeasure }
                    displayMeasureNumber={ props.startingMeasureNumber + i + 1 }
                    measureNumber={ i + 1 } />
            );
        }

        return tempMeasureContainers;
    }, [props.numberOfMeasures, props.startingMeasureNumber, beatsPerMeasure]);
    

    /** The beat of the song a press this far along the ruler asks for, snapped as asked. */
    const beatAt = useCallback((xInPixels : number, beatSnap : 'none' | 'beat' | 'bar') : number => rulerSeekBeat({
        xInPixels,
        beatWidthInPixels,
        startingMeasureNumber: props.startingMeasureNumber,
        numberOfMeasures: props.numberOfMeasures,
        beatsPerMeasure,
        snap: beatSnap,
    }), [beatWidthInPixels, props.startingMeasureNumber, props.numberOfMeasures, beatsPerMeasure]);

    const seekToBeat = useCallback((beats : number) => {
        // Rounded up: a bar line's time is seldom a whole millisecond, and the one before it is still the bar before.
        const milliseconds = Math.ceil(tempoMap.msAtBeat(beats));

        BarsMediaPlayer.seekToTimestamp(milliseconds);
        seekToTimestamp(milliseconds);
    }, [tempoMap, seekToTimestamp]);

    /** A finger on the ruler: where it went down, and the beat it has scrubbed to, once it is scrubbing. */
    const scrubRef = useRef<{ x : number, y : number, beat : number | null } | null>(null);
    /** Whether the finger last on the ruler scrubbed it, so the click it may send after has seeked already. */
    const scrubbedRef = useRef<boolean>(false);

    const onRulerClick = useCallback((event : React.MouseEvent<HTMLDivElement>) => {
        if (scrubbedRef.current) {
            return;
        }
        seekToBeat(beatAt(event.clientX - event.currentTarget.getBoundingClientRect().left, snap === 'bar' ? 'bar' : 'none'));
    }, [beatAt, seekToBeat, snap]);

    const onScrubDown = useCallback((event : React.PointerEvent<HTMLDivElement>) => {
        scrubbedRef.current = false;
        if (input !== 'coarse' || !event.isPrimary || event.button !== 0) {
            return;
        }
        scrubRef.current = { x: event.clientX, y: event.clientY, beat: null };
    }, [input]);

    const onScrubMove = useCallback((event : React.PointerEvent<HTMLDivElement>) => {
        const scrub = scrubRef.current;
        if (!scrub) {
            return;
        }
        if (scrub.beat === null) {
            // along the ruler, past a tap's slip; a finger going up or down is left to scroll the lanes
            const across = Math.abs(event.clientX - scrub.x);
            if (across <= SCRUB_THRESHOLD_IN_PIXELS || across < Math.abs(event.clientY - scrub.y)) {
                return;
            }
            scrubbedRef.current = true;
            try {
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch (error) {
                // a pointer the browser no longer knows of; the events still come to the ruler
            }
        }
        const beat = beatAt(event.clientX - event.currentTarget.getBoundingClientRect().left, 'beat');
        if (beat !== scrub.beat) {
            scrub.beat = beat;
            seekToBeat(beat);
        }
    }, [beatAt, seekToBeat]);

    const onScrubEnd = useCallback(() => {
        scrubRef.current = null;
    }, []);

    const totalBeats = props.numberOfMeasures * beatsPerMeasure;

    return (
    <Fragment>
        {(!props.empty &&
            <div
                onClick={ onRulerClick }
                onPointerDown={ onScrubDown }
                onPointerMove={ onScrubMove }
                onPointerUp={ onScrubEnd }
                onPointerCancel={ onScrubEnd }
                className={ [styles.gridRuler, styles.seekable].join(' ') }
                style={ {
                    gridTemplateColumns: `repeat(${totalBeats}, ${beatWidthInPixels}px)`,
                    cursor: !props.noDragging ? 'col-resize' : 'default',
                } }>
                {measureContainers}
            </div>
        )}
        {(props.empty &&
            <div
                className={styles.gridRuler}
                style={ {
                    gridTemplateColumns: `repeat(${totalBeats}, ${beatWidthInPixels}px)`,
                    cursor: !props.noDragging ? 'col-resize' : 'default',
                } }>
                {measureContainers}
            </div>
        )}
    </Fragment>
    );
}
