'use strict';

import styles from './ChordConfigurator.module.css';

import { ChordModel, ChordProgressionModel, ChordUtils, InstrumentModel, NoteComparator } from '@barscadence/barsdatamodels';
import React, { Fragment, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ChordPanelContext, EMPTY_CHORD_MODEL } from './ChordPanelContext';
import { ObjectUtils } from '../../../../utils/ObjectUtils';
import { Chord, ChordType } from '@tonaljs/tonal';
import { Scale as TonalScaleUtils } from '@tonaljs/tonal';
import Scrollbar from 'react-scrollbars-custom';
import { useEditorStore } from '../../../editor/state/EditorState';
import { ProgressionMidiUtils } from './ProgressionMidiUtils';
import BarsMediaPlayer from '../../../../mediaplayer/BarsMediaPlayer';

export interface ChordConfiguratorProps {
    scaleNotes : string[];
    chordProgressionModel : ChordProgressionModel;
    selectedTonicNote : string;
    selectedScale : string;
    selectedInstrument : string;
    setChordProgressionModel : React.Dispatch<React.SetStateAction<ChordProgressionModel>>;
    areScaleAndTonicSynced : boolean;
}

function getCssClassesForDataCell(scaleNotes : string[], cellNote : string, areScaleAndTonicSynced : boolean) {
    if (NoteComparator.isSubset([cellNote], scaleNotes) && areScaleAndTonicSynced) {
        return [styles.chordDataCell, styles.candidate].join(' ');
    }

    return styles.chordDataCell;
}

function getCssClassesForTypeCell(scaleNotes : string[], areScaleAndTonicSynced : boolean) {
    if (areScaleAndTonicSynced) {
        return [styles.chordDataCell, styles.chordTypeCell, styles.candidate].join(' ');
    }

    return [styles.chordDataCell, styles.chordTypeCell].join(' ');
}

export function ChordConfigurator(props: ChordConfiguratorProps) {
    const { selectedIndex } = useContext(ChordPanelContext);
    const getInstrumentById = useEditorStore(state => state.getInstrumentById);

    const [selectedChordTonic, setSelectedChordTonic] = useState<string>(props.chordProgressionModel.chordSequence[selectedIndex].tonicNote);
    const [selectedChordType, setSelectedChordType] = useState<string>(props.chordProgressionModel.chordSequence[selectedIndex].chordType);

    useEffect(() => {
        setSelectedChordTonic(props.chordProgressionModel?.chordSequence[selectedIndex].tonicNote);
        setSelectedChordType(props.chordProgressionModel?.chordSequence[selectedIndex].chordType);
    }, [props.chordProgressionModel?.chordSequence[selectedIndex]]);

    const scale = useMemo(() => {
        return TonalScaleUtils.get(props.selectedTonicNote + ' ' + props.selectedScale);
    }, [props.selectedTonicNote, props.selectedScale]);
    
    const localChordNotesPool = useMemo(() => {
        return ChordUtils.rotateScale(scale.notes, selectedChordTonic);
    }, [scale.notes, selectedChordTonic]);

    const availableChords = useMemo(() => {
        return ChordUtils.getAvailableChordsFromScale(localChordNotesPool);
    }, [localChordNotesPool]);

    const chordRows = useMemo(() => {
        const rows : ReturnType<typeof ChordType.all>[] = [];
        for (let i = 0; i < availableChords.length; i++) {
            if (i % 5 === 0) {
                rows.push([] as ReturnType<typeof ChordType.all>);
            }

            rows[rows.length - 1].push(availableChords[i]);
        }

        if (!rows.length) {
            rows.push([] as ReturnType<typeof ChordType.all>);
        }

        if (rows[rows.length - 1].length < 5) {
            const lastRow = rows[rows.length - 1];
            for (let i = lastRow.length; i < 5; i++) {
                lastRow.push({
                    name: '',
                    intervals: [],
                    aliases: [],
                    chroma: '',
                    setNum: 0,
                    quality: 'Unknown',
                    empty: true,
                    normalized: '',
                });
            }
        }

        return rows;
    }, [availableChords]);
    
    useEffect(() => {
        if (!props.chordProgressionModel) {
            return;
        }

        setSelectedChordTonic(props.chordProgressionModel.chordSequence[selectedIndex].tonicNote);
        setSelectedChordType(props.chordProgressionModel.chordSequence[selectedIndex].chordType);
    }, [selectedIndex]);

    useEffect(() => {
        if (!props.chordProgressionModel) {
            return;
        }

        setSelectedChordTonic(props.chordProgressionModel.chordSequence[selectedIndex].tonicNote);
        setSelectedChordType(props.chordProgressionModel.chordSequence[selectedIndex].chordType);
    }, [props.chordProgressionModel.chordSequence[selectedIndex].tonicNote,
        props.chordProgressionModel.chordSequence[selectedIndex].chordType]);

    useEffect(() => {
        if (!selectedChordTonic.length || !selectedChordType.length) {
            return;
        }

        let hasCurrentlySelectedChord = false;
        availableChords.forEach(chordType => {
            if (chordType.aliases.includes(selectedChordType)) {
                hasCurrentlySelectedChord = true;
            }
        });

        if (!hasCurrentlySelectedChord) {
            setChordType('');
        }
    }, [selectedChordTonic, selectedChordType]);

    const setChordTonicNote = (tonicNote : string) => {
        const relativeNoteName = NoteComparator.getRelativeNoteName(tonicNote, props.scaleNotes);
        setSelectedChordTonic(prev => relativeNoteName);

        const newChordProgressionModel = ObjectUtils.deepCopy(props.chordProgressionModel);
        newChordProgressionModel.chordSequence[selectedIndex].tonicNote = relativeNoteName;

        props.setChordProgressionModel(newChordProgressionModel);
    }

    const setChordType = (chordType : string) => {
        setSelectedChordType(chordType);

        playSelectedChord(selectedChordTonic, chordType);

        const newChordProgressionModel = ObjectUtils.deepCopy(props.chordProgressionModel);
        newChordProgressionModel.chordSequence[selectedIndex].chordType = chordType;

        props.setChordProgressionModel(newChordProgressionModel);
    }

    const playSelectedChord = useCallback(async (tonic : string, chordType : string) => {
        const instrumentModel = getInstrumentById(props.selectedInstrument);
        if (instrumentModel && chordType.length > 0) {
            const tempChordModel : ChordModel = ObjectUtils.deepCopy(EMPTY_CHORD_MODEL);
            tempChordModel.chordType = chordType;
            tempChordModel.tonicNote = tonic;
            const midiFile = ProgressionMidiUtils.getChordAsLocalMidiFile(instrumentModel as InstrumentModel, [tempChordModel], ['1']);

            const instrumentTrackMapping = {
                [props.selectedInstrument]: 0,
            }

            await BarsMediaPlayer.stopPlaybackOfMidiContent(); 
            await BarsMediaPlayer.seekToTimestamp(0);           
            await BarsMediaPlayer.loadMidiContent(instrumentTrackMapping, midiFile, 120, false, false);
            await BarsMediaPlayer.playMidiContent(instrumentTrackMapping, midiFile, 120, false, false);
        }
    }, [props.selectedInstrument, getInstrumentById]);

    const getTonicNoteDataCell = (note : string) => {
        const relativeNoteName = NoteComparator.getRelativeNoteName(note, props.scaleNotes);

        const element = (
        <td
            className={
                (selectedChordTonic === relativeNoteName) ? [getCssClassesForDataCell(props.scaleNotes, relativeNoteName, props.areScaleAndTonicSynced), styles.selectedCell].join(' ')
                : getCssClassesForDataCell(props.scaleNotes, relativeNoteName, props.areScaleAndTonicSynced) }
            onClick={ () => setChordTonicNote(relativeNoteName) }>
            <span className={ styles.buttonContent }>
                { relativeNoteName }
            </span>
        </td>);

        return element;

    }

    return (
    <Fragment>
        <div className={ styles.chordTonicContainer }>
            <span className={ styles.chordContainerTitle }>
                Chord Tonic
            </span>
            <table className={ styles.chordDataTable }>
                <tbody className={ styles.tableBody }>
                <tr className={ styles.chordDataRow }>
                    { getTonicNoteDataCell('C') }
                    { getTonicNoteDataCell('C#') }
                    { getTonicNoteDataCell('D') }
                </tr>
                <tr className={ styles.chordDataRow }>
                    { getTonicNoteDataCell('D#') }
                    { getTonicNoteDataCell('E') }
                    { getTonicNoteDataCell('F') }
                </tr>
                <tr className={ styles.chordDataRow }>
                    { getTonicNoteDataCell('F#') }
                    { getTonicNoteDataCell('G') }
                    { getTonicNoteDataCell('G#') }
                </tr>
                <tr className={ styles.chordDataRow }>
                    { getTonicNoteDataCell('A') }
                    { getTonicNoteDataCell('A#') }
                    { getTonicNoteDataCell('B') }
                </tr>
                </tbody>
            </table>
        </div>
        <div className={ styles.chordTypeContainer }>
            <span className={ styles.chordContainerTitle }>
                Chord Type
            </span>
            <div className={ styles.chordContainer }>
            <Scrollbar>
            <table className={ styles.chordDataTable }>
                <tbody className={ styles.tableBody }>
                { chordRows.map((row, rowIndex) => {
                    const cells = row.map((chordType, cellIndex) => {
                        if (chordType.empty) {
                            return (
                                <td
                                    className={ [styles.chordDataCell, styles.chordTypeCell, styles.dataCellNoOp].join(' ') }
                                    key={`cell_${rowIndex}_${cellIndex}`}>
                                    <span className={ styles.buttonContent }>
                                    </span>
                                </td>
                            );
                        }

                        return (
                        <td
                            key={`cell_${rowIndex}_${cellIndex}`}
                            className={
                                ((selectedChordType.length > 0) && chordType.aliases.includes(selectedChordType)) ?
                                    [getCssClassesForTypeCell(props.scaleNotes, props.areScaleAndTonicSynced), styles.selectedCell].join(' ')
                                    : getCssClassesForTypeCell(props.scaleNotes, props.areScaleAndTonicSynced) }
                            onClick={ () => setChordType(chordType.aliases[0]) }>
                            <span className={ styles.buttonContent }>
                                {chordType.aliases[0]}
                            </span>
                        </td>
                        );
                    });


                    return (
                    <tr className={ styles.chordDataRow } key={`row_${row}_${rowIndex}`}>
                        { cells }
                    </tr>
                    );
                })}
                </tbody>
            </table>
            </Scrollbar>
        </div>
    </div>
    </Fragment>
    );
}