'use strict';

import styles from './ProgressionSkeletonBar.module.css';

import React, { useCallback, useContext, useEffect, useMemo, } from 'react';
import { SongBlockModel, ChordProgressionModel } from '@barscadence/barsdatamodels';
import { useEditorStore } from '../../state/EditorState';
import { DndContext, DragEndEvent, DragStartEvent, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy } from '@dnd-kit/sortable';
import { restrictToHorizontalAxis } from '@dnd-kit/modifiers';
import { GridSizeContext } from '../../frameworkeditor/GridSizeContext';
import { ProgressionDraggingContext } from './ProgressionDraggingContext';
import { ProgressionBarElement } from './ProgressionBarElement';
import { FrameworkSelectionContext } from '../../frameworkeditor/FrameworkSelectionContext';

export interface ProgressionSkeletonBarProps {
    songBlockModel: SongBlockModel;
    index : number;
    startingMeasure : number;
    numberOfMeasures : number;
    backgroundRef : React.RefObject<HTMLDivElement>;
}

export function ProgressionSkeletonBar(props : ProgressionSkeletonBarProps) {
    const { beatWidthInPixels } = useContext(GridSizeContext);

    const timeSignature : string = useEditorStore(state => state.songFramework.songFrameworkMetadata.timeSignature);
    const beatsPerMeasure = parseInt(timeSignature.split('/')[0]);

    const getChordProgressionById = useEditorStore(state => state.getChordProgressionById);
    // Subscribed so the bar redraws when a progression's chords change, as they do on a change of meter.
    const chordProgressions = useEditorStore(state => state.chordProgressions);
    const setProgressionModelIdsForSongBlock = useEditorStore(state => state.setProgressionModelIdsForSongBlock);
    const { setSkeletonBarIndex } = useContext(ProgressionDraggingContext);
    const { selectedSongBlockIds, setSelectedSongBlockIds, setSelectedInstrumentIds, setSelectedIntentIds } = useContext(FrameworkSelectionContext);

    let chordProgressionModels : ChordProgressionModel[] = useMemo(() => {
        return props.songBlockModel.progressionIds.map((progressionId, index) => {
            return getChordProgressionById(progressionId) as ChordProgressionModel;
        });
    }, [getChordProgressionById, chordProgressions, props.songBlockModel.progressionIds]);

    const taggedIds = useMemo(() => {
        const tempTaggedIds : string[] = [];
        for (let i = 0; i < chordProgressionModels.length; i++) {
            tempTaggedIds.push(chordProgressionModels[i].chordProgressionId + '_' + i);
        }

        return tempTaggedIds;
    }, [chordProgressionModels]);

    const mouseSensor = useSensor(MouseSensor, {
        // Require the mouse to move by 10 pixels before activating
        activationConstraint: {
            distance: 10,
        },
        });
    const touchSensor = useSensor(TouchSensor, {
        // Press delay of 250ms, with tolerance of 5px of movement
        activationConstraint: {
            delay: 250,
            tolerance: 5,
        },
    });

    const sensors = useSensors(mouseSensor, touchSensor);

    /**
     * handle the drag end event for the instrument list, which triggers
     * re-ordering of instruments in the editor
     */
    const handleDragEnd = useCallback((event : DragEndEvent) => {
        const {active, over} = event;

        if (!over || active.id === over.id) {
            return;
        }

        const oldIndex = parseInt((active.id as string).split('_')[1]);
        const newIndex = parseInt((over.id as string).split('_')[1]);

        const newProgressionIdOrdering = arrayMove(props.songBlockModel.progressionIds, oldIndex, newIndex);
        setProgressionModelIdsForSongBlock(props.songBlockModel.songBlockId, newProgressionIdOrdering);
        setSkeletonBarIndex(-1);
    }, [setProgressionModelIdsForSongBlock, setSkeletonBarIndex, props.songBlockModel.songBlockId, props.songBlockModel.progressionIds]);

    const handleDragStart = useCallback((event : DragStartEvent) => {
        if (!selectedSongBlockIds.includes(props.songBlockModel.songBlockId)) {
            setSelectedSongBlockIds([props.songBlockModel.songBlockId]);
            setSelectedIntentIds([]);
            setSelectedInstrumentIds([]);
        }

        setSkeletonBarIndex(props.index);
    }, [props.index, setSkeletonBarIndex, selectedSongBlockIds, setSelectedSongBlockIds,
        props.songBlockModel.songBlockId, setSelectedIntentIds, setSelectedInstrumentIds]);

    const onProgressionClick = useCallback((event : React.MouseEvent) => {
        if (!selectedSongBlockIds.includes(props.songBlockModel.songBlockId)) {
            setSelectedSongBlockIds([props.songBlockModel.songBlockId]);
            setSelectedIntentIds([]);
            setSelectedInstrumentIds([]);
        }
    }, [props.songBlockModel.songBlockId, selectedSongBlockIds, setSelectedSongBlockIds,
        setSelectedIntentIds, setSelectedInstrumentIds]);

    const totalBeats = props.numberOfMeasures * beatsPerMeasure;

    return (
    <DndContext
        collisionDetection={closestCenter}
        modifiers={[restrictToHorizontalAxis]}
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}>
        <div
            className={styles.skeletonBar}
            onClick={ onProgressionClick }
            style={ {
                gridTemplateColumns: `repeat(${totalBeats}, ${beatWidthInPixels}px)`
            } }>
            <SortableContext items={ taggedIds } strategy={rectSortingStrategy}>
                { chordProgressionModels.map((progressionModel, index) => {
                    return (
                        <ProgressionBarElement
                            key={ [props.songBlockModel.songBlockId, progressionModel.chordProgressionId, index].join('_') }
                            definedWidth={ true }
                            showHoverRemove={ true }
                            index = { index }
                            isTutorialEligible={ index === 0 && props.startingMeasure === 0 }
                            backgroundRef={ props.backgroundRef }
                            songBlockModel={ props.songBlockModel }
                            chordProgressionModel={progressionModel} />
                    );
                }) }
            </SortableContext>
        </div>
    </DndContext>
    );
}
