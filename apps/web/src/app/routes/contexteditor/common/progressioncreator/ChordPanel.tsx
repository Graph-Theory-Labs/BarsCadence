'use strict';

import styles from './ChordPanel.module.css';

import { ChordModel, InstrumentModel, NoteComparator } from '@barscadence/barsdatamodels';
import { Chord as ToneChordUtils } from "@tonaljs/tonal";

import React, { Fragment, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ChordPanelContext, EMPTY_CHORD_MODEL } from './ChordPanelContext';
import { BarsButton } from '../../../../common/components/primitives/button/BarsButton';
import { BarsButtonGroup } from '../../../../common/components/primitives/buttongroup/BarsButtonGroup';
import RedoSparkArrowSymbol from '../../../../../assets/icons/RedoSparkArrowSymbol.svg';
import PlaySymbol from '../../../../../assets/icons/PlaySymbol.svg';
import DeleteTrashCanSymbol from '../../../../../assets/icons/DeleteTrashCanSymbol.svg';
import { useEditorStore } from '../../../editor/state/EditorState';
import { ObjectUtils } from '../../../../utils/ObjectUtils';
import { ProgressionMidiUtils } from './ProgressionMidiUtils';
import BarsMediaPlayer from '../../../../mediaplayer/BarsMediaPlayer';

export interface ChordPanelProps {
    index : number;
    numberOfBeats : number;
    startingGrid : number;
    endingGrid : number;
    totalNumberOfChords : number;
    totalNumberOfMeasures : number;
    chordModel : ChordModel | null;
    columnWidthInPixels : number;
    scaleNotes : string[];
    selectedInstrument : string;
    increaseStartingGridPosition : (index : number) => void;
    decreaseStartingGridPosition : (index : number) => void;
    increaseEndingGridPosition : (index : number) => void;
    decreaseEndingGridPosition : (index : number) => void;
    regenerateChord : (index : number) => Promise<void>;
}

export const ChordPanel = (props : ChordPanelProps) => {
    const { selectedIndex, setSelectedIndex, updateChordProgressionModel } = useContext(ChordPanelContext);
    const getInstrumentById = useEditorStore(state => state.getInstrumentById);

    const containerRef = useRef<HTMLDivElement>(null);
    const leftHandleRef = useRef<HTMLDivElement>(null);
    const rightHandleRef = useRef<HTMLDivElement>(null);

    const leftPositionInPixelsRef = useRef<number>(0);
    const rightPositionInPixelsRef = useRef<number>(0);

    const [isRegeneratingChord, setIsRegeneratingChord] = useState(false);

    useEffect(() => {
        updatePositions();
    }, [leftHandleRef.current, rightHandleRef.current]);

    useEffect(() => {
        updatePositions();
    }, [props.startingGrid, props.endingGrid]);

    const updatePositions = useCallback(() => {
        if (leftHandleRef.current && rightHandleRef.current) {
            leftPositionInPixelsRef.current = leftHandleRef.current.getBoundingClientRect().left;
            rightPositionInPixelsRef.current = rightHandleRef.current.getBoundingClientRect().left;
        }
    }, [leftHandleRef.current, rightHandleRef.current]);

    const onResizeDrag = (event : React.MouseEvent, isLeftDrag : boolean) => {
        event.preventDefault();
        setSelectedIndex(props.index);

        document.body.classList.add(styles.dragging);

        document.onmousemove = (event : MouseEvent) => {
            requestAnimationFrame(() => {
                handleDragTick(event, isLeftDrag);
            });
        };

        document.onmouseup = (event : MouseEvent) => {
            onDragUp(event);
        };
    }

    const handleDragTick = (event : MouseEvent, isLeftDrag : boolean) => {
        event.preventDefault();

        let dragOffset = event.clientX;
        if (isLeftDrag) {
            dragOffset -= leftPositionInPixelsRef.current;
        } else {
            dragOffset -= rightPositionInPixelsRef.current;
        }

        if (dragOffset > props.columnWidthInPixels) {
            if (isLeftDrag) {
                if (event.clientX > rightPositionInPixelsRef.current || event.clientX < leftPositionInPixelsRef.current) {
                    return;
                }

                leftPositionInPixelsRef.current += props.columnWidthInPixels;
                rightPositionInPixelsRef.current += props.columnWidthInPixels;
                props.increaseStartingGridPosition(props.index);
            } else {
                if ((event.clientX > rightPositionInPixelsRef.current && event.movementX <= 0) ||
                    (event.clientX < rightPositionInPixelsRef.current && event.movementX >= 0)) {
                    return;
                }

                rightPositionInPixelsRef.current += props.columnWidthInPixels;
                leftPositionInPixelsRef.current += props.columnWidthInPixels;
                props.increaseEndingGridPosition(props.index);
            }
        } else if (dragOffset < (props.columnWidthInPixels * -1)) {
            if (isLeftDrag) {
                
                if (event.clientX < leftPositionInPixelsRef.current && event.movementX >= 0) {
                    return;
                }

                leftPositionInPixelsRef.current -= props.columnWidthInPixels;
                rightPositionInPixelsRef.current -= props.columnWidthInPixels;
                props.decreaseStartingGridPosition(props.index);
            } else {
                if ((event.clientX < rightPositionInPixelsRef.current && event.movementX >= 0) ||
                    (event.clientX > rightPositionInPixelsRef.current && event.movementX <= 0) ||
                    props.endingGrid - props.startingGrid <= 1) {
                    return;
                }

                // in a right and left position being near zero while the container itself is actually in the hundreds.
                // this bug probably also exists when the left handle. I suspect this has to do with how I'm updating the
                // element positions in the updatePositions method and react's state batching.
                rightPositionInPixelsRef.current -= props.columnWidthInPixels;
                leftPositionInPixelsRef.current -= props.columnWidthInPixels;
                props.decreaseEndingGridPosition(props.index);
            }
        }        
    }

    const onDragUp = useCallback((event : MouseEvent) => {
        event.preventDefault();

        document.body.classList.remove(styles.dragging);
        document.onmouseup = null;
        document.onmousemove = null;
        updatePositions();
    }, []);

    let chordDisplayName : string = useMemo(() => {
        if (!props.chordModel || props.chordModel.chordType.length === 0 || props.chordModel.tonicNote.length === 0) {
            return '';
        }

        let chordName = NoteComparator.getRelativeNoteName(props.chordModel?.tonicNote as string, props.scaleNotes) + ' ' + props.chordModel?.chordType;
        if (props.chordModel?.rootNote && props.chordModel?.rootNote !== '') {
            chordName += `/${props.chordModel?.rootNote}`;
        }

        return chordName;
    }, [props.chordModel, props.scaleNotes]);

    const onDeleteClick = useCallback(async () => {
        await BarsMediaPlayer.stopPlaybackOfMidiContent();
        updateChordProgressionModel(props.index, null);
    }, [props.index]);

    const playSelectedChord = useCallback(async () => {
        const instrumentModel = getInstrumentById(props.selectedInstrument);
        if (!props.chordModel || !instrumentModel) {
            return;
        }

        if (instrumentModel && props.chordModel?.chordType.length > 0) {
            const midiFile = ProgressionMidiUtils.getChordAsLocalMidiFile(instrumentModel as InstrumentModel, [props.chordModel], ['1']);

            const instrumentTrackMapping = {
                [props.selectedInstrument]: 0,
            }

            await BarsMediaPlayer.stopPlaybackOfMidiContent();
            await BarsMediaPlayer.seekToTimestamp(0);
            await BarsMediaPlayer.loadMidiContent(instrumentTrackMapping, midiFile, 120, false, false);
            await BarsMediaPlayer.playMidiContent(instrumentTrackMapping, midiFile, 120, false, false);
        }
    }, [props.chordModel, props.selectedInstrument]);

    const regenerateChord = useCallback(async () => {
        setIsRegeneratingChord(true);
        await props.regenerateChord(props.index);
        setIsRegeneratingChord(false);
    }, [props.index, props.regenerateChord]);

    const hasValidChordModel = props.chordModel && (props.chordModel.chordType.length > 0);

    /*
    <BarsButton
        level='secondary'
        className={ styles.buttonSizeRestrictor }
        tooltip='Regenerate chord'
        disabled={ isRegeneratingChord }
        onClick={ regenerateChord }
        tooltipPlacement='top'
        iconLeft={ <RedoSparkArrowSymbol />} />*/

    return (
    <div className={ (!hasValidChordModel) ? [styles.blockElementContainer, styles.empty].join(' ') : styles.blockElementContainer }
        onClick={ () => { setSelectedIndex(prev => { return props.index; }) } }
        ref={ containerRef } 
        style={ { gridColumnStart: props.startingGrid, gridColumnEnd: props.endingGrid } }>
        <div className={ (selectedIndex === props.index) ? styles.selectedOverlay : [styles.selectedOverlay, styles.hiddenOverlay].join(' ') }>
            <BarsButtonGroup>
                <BarsButton
                    level='secondary'
                    className={ styles.buttonSizeRestrictor }
                    tooltip='Play chord'
                    tooltipPlacement='top'
                    onClick={ playSelectedChord }
                    iconLeft={ <PlaySymbol />} />
                <BarsButton
                    level='secondary'
                    className={ styles.buttonSizeRestrictor }
                    onClick={ onDeleteClick }
                    tooltip='Delete chord'
                    tooltipPlacement='top'
                    iconLeft={ <DeleteTrashCanSymbol />} />
            </BarsButtonGroup>
        </div>
        <div className={ (selectedIndex === props.index) ? [styles.intentContainer, styles.selected].join(' ') : styles.intentContainer }>
            <div
                className={ styles.handleElementContainer }
                ref={ leftHandleRef }
                onMouseDown={ (event) => { onResizeDrag(event, true) }}>
                <div
                    className={ styles.handleElement } />
            </div>
            <div
                className={ styles.intentContentsContainer }>
                { (hasValidChordModel) && (
                    <div className={ [styles.intentTypeDisplayContainer, styles.barsText].join(' ') }>
                        { chordDisplayName }
                    </div>
                )}
                { (!hasValidChordModel) && (
                    <Fragment>
                        <div className={ styles.placeholderGridBlockBackground } />
                        <div className={ [styles.intentTypeDisplayContainer, styles.barsText].join(' ') }>
                            No chord
                        </div>
                    </Fragment>
                )}
            </div>
            <div
                className={ styles.handleElementContainer }
                ref={ rightHandleRef }
                onMouseDown={ (event) => { onResizeDrag(event, false) }} >
                <div
                    className={ styles.handleElement } />
            </div>
        </div>
    </div>
    );
};
