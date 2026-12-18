'use strict';

import styles from './ProgressionViewer.module.css';

import React, { Dispatch, SetStateAction, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ChordPanel } from './ChordPanel';
import { ChordProgressionModel } from '@barscadence/barsdatamodels';
import { MeasureElement } from '../../../../common/components/ruler/MeasureElement';

export interface ProgressionViewerProps {
    numberOfChords : number;
    numberOfMeasures : number;
    numberOfBeatsPerMeasure : number;
    maxNumberOfMeasures : number;
    maxNumberOfChords : number;
    chordProgressionModel : ChordProgressionModel | null;
    chordWidths : number[];
    scaleNotes : string[];
    selectedInstrument : string;
    setChordWidths : Dispatch<SetStateAction<number[]>>;
    regenerateChord: (index : number) => Promise<void>;
}

export function ProgressionViewer(props : ProgressionViewerProps) {
    const panelViewerElementRef = React.useRef<HTMLDivElement>(null);
    const [columnWidthInPixels, setColumnWidthInPixels] = React.useState(-1);

    const totalBeats = props.numberOfBeatsPerMeasure * props.numberOfMeasures;

    let measureContainers = useMemo(() => {
        const containers = [];
        for (let i = 0; i < props.numberOfMeasures; i++) {
            containers.push(
                <MeasureElement
                    key={ `measure_${i}` }
                    subdivisions={ props.numberOfBeatsPerMeasure }
                    displayMeasureNumber={ i + 1 }
                    measureNumber={ i + 1 } />
            );
        }

        return containers;
    }, [props.numberOfMeasures]);

    const resizeChords = (numberOfBeatsPerMeasure : number, numberOfMeasures : number) => {
        props.setChordWidths((panelWidths) => {
            const clonedPanelWidths = Array(panelWidths.length).fill(0);
            for (let i = 0; i < props.maxNumberOfChords; i++) {
                if (i < props.numberOfChords) {
                    clonedPanelWidths[i] = panelWidths[i] || props.numberOfBeatsPerMeasure;
                } else {
                    clonedPanelWidths[i] = 0;
                }
            }

            const totalBeatSum = clonedPanelWidths.reduce((a, b) => a + b, 0);
            const localTotalBeats = numberOfBeatsPerMeasure * numberOfMeasures;

            if (totalBeatSum < localTotalBeats) {
                const difference = localTotalBeats - totalBeatSum;
                clonedPanelWidths[props.numberOfChords - 1] += difference;
            } else if (totalBeatSum > localTotalBeats) {
                if (clonedPanelWidths[props.numberOfChords - 1] === props.numberOfBeatsPerMeasure * 2) {
                    clonedPanelWidths[props.numberOfChords - 1] = props.numberOfBeatsPerMeasure;
                } else {
                    let difference = totalBeatSum - localTotalBeats;
                    while (difference > 0) {
                        for (let i = 0; i < props.numberOfChords; i++) {
                            if (difference === 0) {
                                break;
                            }

                            if (clonedPanelWidths[i] - 1 < 1) {
                                continue;
                            }

                            clonedPanelWidths[i] -= 1;
                            difference -= 1;
                        }
                    }
                }
            }

            return clonedPanelWidths;
        });
    }

    useLayoutEffect(() => {
        if (panelViewerElementRef.current) {
            setColumnWidthInPixels(panelViewerElementRef.current.offsetWidth / totalBeats);
        }

        resizeChords(props.numberOfBeatsPerMeasure, props.numberOfMeasures);
    }, [props.numberOfMeasures, props.numberOfBeatsPerMeasure]);

    useLayoutEffect(() => {
        const clonedPanelWidths = [...props.chordWidths];
        for (let i = 0; i < props.numberOfChords; i++) {
            if (clonedPanelWidths[i] === 0) {
                clonedPanelWidths[i] = props.numberOfBeatsPerMeasure;
            }
        }

        props.setChordWidths(clonedPanelWidths);

        resizeChords(props.numberOfBeatsPerMeasure, props.numberOfMeasures);
    }, [props.numberOfChords, props.numberOfBeatsPerMeasure]);

    const increaseStartingGridPosition = useCallback((index : number) => {
        const previousIndex = index - 1;
        if (previousIndex < 0) {
            return;
        } else if (props.chordWidths[index] - 1 < 1) {
            return;
        }

        props.chordWidths[index] -= 1;
        props.chordWidths[index - 1] += 1;
        props.setChordWidths([...props.chordWidths]);
    }, [props.chordWidths]);

    const increaseEndingGridPosition = useCallback((index : number) => {
        const nextIndex = index + 1;
        if (nextIndex >= props.numberOfChords) {
            return;
        } else if (props.chordWidths[nextIndex] - 1 < 1) {
            return;
        }

        props.chordWidths[index] += 1;
        props.chordWidths[index + 1] -= 1;
        props.setChordWidths([...props.chordWidths]);
    }, [props.chordWidths]);

    const decreaseEndingGridPosition = useCallback((index : number) => {
        const nextIndex = index + 1;
        if (nextIndex >= props.numberOfChords) {
            return;
        }

        if (props.chordWidths[index] - 1 < 1) {
            return;
        }

        props.chordWidths[index] -= 1;
        props.chordWidths[index + 1] += 1;
        props.setChordWidths([...props.chordWidths]);
    }, [props.chordWidths]);

    const decreaseStartingGridPosition = useCallback((index : number) => {
        const previousIndex = index - 1;
        if (previousIndex < 0) {
            return;
        } else if (props.chordWidths[previousIndex] - 1 < 1) {
            return;
        }

        props.chordWidths[index] += 1;
        props.chordWidths[index - 1] -= 1;
        props.setChordWidths([...props.chordWidths]);
    }, [props.chordWidths]);

    let draggablePanels = useMemo(() => {
        let runningColumnStartSum = 0;
        const panels = [];
        for (let i = 0; i < props.numberOfChords; i++) {

            panels.push(
                <ChordPanel
                    key={`panel_${i}`}
                    index={i}
                    regenerateChord={ props.regenerateChord }
                    startingGrid={ runningColumnStartSum + 1 }
                    endingGrid={ props.chordWidths[i] + runningColumnStartSum + 1 }
                    totalNumberOfMeasures={ props.numberOfMeasures }
                    columnWidthInPixels={ columnWidthInPixels }
                    scaleNotes={ props.scaleNotes }
                    chordModel={ props.chordProgressionModel?.chordSequence[i] || null }
                    totalNumberOfChords={ props.numberOfChords }
                    selectedInstrument={ props.selectedInstrument }
                    increaseStartingGridPosition={ increaseStartingGridPosition }
                    decreaseStartingGridPosition={ decreaseStartingGridPosition }
                    decreaseEndingGridPosition={ decreaseEndingGridPosition }
                    increaseEndingGridPosition={ increaseEndingGridPosition }
                    numberOfBeats={ props.numberOfBeatsPerMeasure } />
            );

            runningColumnStartSum += props.chordWidths[i];
        }

        return panels;
    }, [props.numberOfChords, props.chordWidths, props.numberOfMeasures,
        props.numberOfBeatsPerMeasure, props.chordProgressionModel, columnWidthInPixels,
        props.selectedInstrument, props.scaleNotes, increaseStartingGridPosition,
        decreaseStartingGridPosition, decreaseEndingGridPosition,
        increaseEndingGridPosition]);
    
    return (
    <div ref={ panelViewerElementRef }
        className={ styles.progressionViewbox }
        style={ { gridTemplateColumns: `repeat(${totalBeats}, calc(100% / ${totalBeats}))` } }>
        <div 
            className={ styles.measureBar}
            style={ { gridColumnStart: 1, gridColumnEnd: totalBeats + 1 } }>
            { measureContainers }
        </div>
        { draggablePanels }
    </div>
    );
}
