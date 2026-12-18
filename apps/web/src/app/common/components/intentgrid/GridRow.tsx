'use strict';

import styles from './GridRow.module.css';

import React, { useContext, useState, useRef, useEffect, useCallback, RefObject, useMemo } from 'react';
import { GridBlock } from './GridBlock';
import * as UUID from 'uuid';
import { SongBlockModel, BaseInstrumentModel, BaseIntentBlockModel, MusicIntent, DurationUtils, InstrumentType, defaultIntentOptions, defaultTechniqueFor, newIntentSeed } from '@barscadence/barsdatamodels';
import { useEditorStore } from '../../../routes/editor/state/EditorState';
import { BaseDuration } from '@barscadence/barsdatamodels';
import { GridSizeContext } from '../../../routes/editor/frameworkeditor/GridSizeContext';
import { Scrollbar } from 'react-scrollbars-custom';
import { FrameworkSelectionContext } from '../../../routes/editor/frameworkeditor/FrameworkSelectionContext';
import { PlaceholderGridBlock } from './PlaceholderGridBlock';
import { InstrumentTrackContext } from '../../../routes/editor/blockeditor/BlockEditorContext';
import { IntentDraggingContext } from '../../../routes/editor/blockeditor/IntentDraggingContext';
import throttle from 'lodash/throttle';
import { InspectorContext } from '../../../routes/editor/frameworkeditor/InspectorContext';
import { useEditorLayout } from '../../../routes/editor/layout/EditorLayout';
import { emptyBars } from './EmptyBars';


export interface GridRowProps {
    songBlockModelId : string;
    instrumentModelId : string;
    totalBeatsInProgressions : number;
    totalBeatsInSongBlock : number;
    rowIndex : number;
    scrollerRef : RefObject<Scrollbar>;
    startingMeasure : number;
    /** Whether this row is in the one section a focused layout shows. */
    isFocused : boolean;
}

export interface IntentPosition {
    intentBlockId : string;
    intentBlockModel : BaseIntentBlockModel;
    leftPosition : number;
    rightPosition : number;
}

export const GridRow = (props : GridRowProps) => {
    const { reveal, isSheetOpen, closeSheet } = useContext(InspectorContext);
    const { snap, input, gridEditing } = useEditorLayout();
    // A mouse previews where a click would add a block. A finger has no hover, and the mouse events a browser
    // makes up around a tap, or as the page moves under where the finger last was, would leave the preview
    // sitting on a lane; a tap adds the block itself.
    const showsHover = input === 'fine';
    const { beatWidthInPixels } = useContext(GridSizeContext);
    const { setSelectedIntentIds, setSelectedInstrumentIds, selectedSongBlockIds, setSelectedSongBlockIds } = useContext(FrameworkSelectionContext);
    const { mutedInstrumentIds } = useContext(InstrumentTrackContext);
    const isInstrumentMuted = useMemo(() => mutedInstrumentIds.includes(props.instrumentModelId), [mutedInstrumentIds, props.instrumentModelId]);
    const { isDragging, isSelectingEnabled, isRubberBandSelecting, isGridBlockActive } = useContext(IntentDraggingContext);
    // A finger is shown instead the block a tap adds, held still in each bar of a lane that nothing plays in: only
    // in the section on the screen, and only while it is selected, since until then a tap on its lanes selects it.
    const hintsEmptyBars = !showsHover && gridEditing && props.isFocused && isGridBlockActive;

    const gridRowElementRef = useRef<HTMLDivElement>(null);

    const getInstrumentById = useEditorStore(state => state.getInstrumentById);
    const getSongBlockById = useEditorStore(state => state.getSongBlockById);
    const instrumentModel = getInstrumentById(props.instrumentModelId) as BaseInstrumentModel;
    const songBlockModel = getSongBlockById(props.songBlockModelId) as SongBlockModel;
    const intentBlockModels : BaseIntentBlockModel[] = useEditorStore(state => state.getSongBlockById(
        songBlockModel.songBlockId)?.instrumentTracks[instrumentModel.instrumentId]) || [];

    const timeSignature = useEditorStore(state => state.songFramework.songFrameworkMetadata.timeSignature);
    const addIntentBlockToSongBlock = useEditorStore(state => state.addIntentBlockToSongBlock);
    const updateIntentBlockById = useEditorStore(state => state.updateIntentBlockById);

    const [showErrorCover, setShowErrorCover] = useState<boolean>(false);

    const [beatsPerMeasure, beatSize] = timeSignature.split('/');
    const multiplier = DurationUtils.divideDurationByBaseDuration(beatSize as BaseDuration, '8');
    const beatsInBar = parseInt(beatsPerMeasure);

    const [emptyGridBlockPosition, setEmptyGridBlockPosition] = useState<number[]>([-1, -1]);

    const emptyGridBlockEnabledRef = useRef<boolean>(false);

    useEffect(() => {
        if (props.totalBeatsInSongBlock > props.totalBeatsInProgressions) {
            setShowErrorCover(true);
        }
    }, [props.totalBeatsInProgressions, props.totalBeatsInSongBlock]);

    /**
     * This is used to restrict the boundaries of the intent blocks so that they cannot overlap,
     * these values are precomputed and passed to intent blocks.
     */
    const restrictedBoundaries : number[][] = useMemo(() => {
        const tempBoundaries : number[][] = [];

        for (let intentBlockModel of intentBlockModels) {
            tempBoundaries.push([intentBlockModel.startingEightNoteNumber,
                intentBlockModel.startingEightNoteNumber + intentBlockModel.durationInEightNotes]);
        }

        return tempBoundaries;
    }, [intentBlockModels]);

    /** The bars of this row that nothing plays in, where a tap adds a block a bar long. */
    const emptyBarIndexes : number[] = useMemo(() => {
        if (!hintsEmptyBars) {
            return [];
        }

        return emptyBars(restrictedBoundaries, beatsInBar * multiplier,
            Math.floor(props.totalBeatsInProgressions / beatsInBar));
    }, [hintsEmptyBars, restrictedBoundaries, beatsInBar, multiplier, props.totalBeatsInProgressions]);

    /**
     * This function is used to update the position of an intent block. It is called by the GridBlock
     * component when the user drags the block around or resizes the ends of the block.
     */
    const updateIntentBlock = useCallback((updatedIntentBlock : BaseIntentBlockModel) => {
        const maxAllowableBeatsInEightNotes = props.totalBeatsInProgressions * multiplier;

        for (let i = 0; i < intentBlockModels.length; i++) {
            if (intentBlockModels[i].intentBlockId === updatedIntentBlock.intentBlockId) {
                continue;
            }

            const collisionStartPos = intentBlockModels[i].startingEightNoteNumber;
            const collosionEndPos = intentBlockModels[i].startingEightNoteNumber +
                intentBlockModels[i].durationInEightNotes;
            const projectedEndPos = updatedIntentBlock.startingEightNoteNumber +
                updatedIntentBlock.durationInEightNotes;

            if ((collisionStartPos < updatedIntentBlock.startingEightNoteNumber)
                && (collosionEndPos > updatedIntentBlock.startingEightNoteNumber)) {
                throw new Error("Starting position overlaps with another block");
            } else if (projectedEndPos > intentBlockModels[i].startingEightNoteNumber
                && projectedEndPos < collosionEndPos) {
                throw new Error("End position overlaps with another block");
            } else if (collisionStartPos >= updatedIntentBlock.startingEightNoteNumber
                && collosionEndPos <= projectedEndPos) {
                throw new Error("Block overlaps with another block");
            } else if (updatedIntentBlock.startingEightNoteNumber < 0) {
                throw new Error("Block starts before the beginning of the song");
            }
        }
        
        for (let intentBlockModel of intentBlockModels) {
            if (intentBlockModel.intentBlockId !== updatedIntentBlock.intentBlockId) {
                continue;
            }

            const newPosition = updatedIntentBlock.startingEightNoteNumber + updatedIntentBlock.durationInEightNotes;
            const oldPosition = intentBlockModel.startingEightNoteNumber + intentBlockModel.durationInEightNotes;
            
            if (oldPosition < maxAllowableBeatsInEightNotes && newPosition > maxAllowableBeatsInEightNotes) {
                updatedIntentBlock.durationInEightNotes =
                    maxAllowableBeatsInEightNotes - updatedIntentBlock.startingEightNoteNumber;
            } else if (newPosition > maxAllowableBeatsInEightNotes && newPosition > oldPosition) {
                throw new Error("Block cannot be increased while not covered by a chord progression");
            }

            const updatedObject = Object.assign({}, intentBlockModel, updatedIntentBlock);
            updateIntentBlockById(songBlockModel.songBlockId, updatedObject);
        }
    }, [props.totalBeatsInProgressions, props.totalBeatsInSongBlock, intentBlockModels,
        props.songBlockModelId, multiplier, updateIntentBlockById]);

    /**
     * This function is used to probe the location of where a new intent block should be placed.
     */
    const probePlacementLocation : (event: React.MouseEvent) => number[] = useCallback((event : React.MouseEvent) => {
        if (event.target !== gridRowElementRef.current) {
            return [-1, -1];
        }

        const rect = (event.target as  HTMLDivElement).getBoundingClientRect();
        const x = event.clientX - rect.left;

        const numberOfBeats = Math.floor(x / beatWidthInPixels);

        let durationInEightNotes = parseInt(beatsPerMeasure) * multiplier;
        let minimumDurationInEightNotes = multiplier; // this is value represents how small an intent is allowed to be.
        const maxAllowableBeatsInEightNotes = props.totalBeatsInProgressions * multiplier;

        // compute the initial position of the block
        let initialPosition : number = Math.min(numberOfBeats * multiplier);
        const actualInitialPosition = initialPosition;

        if (initialPosition < 0) {
            initialPosition = 0;
        }

        if (snap === 'bar') {
            // at the start of the bar that was tapped
            initialPosition = Math.floor(numberOfBeats / beatsInBar) * beatsInBar * multiplier;
        } else {
            // center the block on the users mouse
            initialPosition -=  2 * Math.round(Math.floor(durationInEightNotes / 2) / 2);
        }
    
        // final correction on draft position
        initialPosition = Math.max(initialPosition, 0);
        initialPosition = Math.min(initialPosition, maxAllowableBeatsInEightNotes - durationInEightNotes);

        // all this code below is to make sure that we're adding it to a good spot
        for (let i = 0; i < intentBlockModels.length; i++) {
            const currentIntent = intentBlockModels[i];
            const nextIntent = intentBlockModels[i + 1];

            const currentIntentEndPosition =
                currentIntent.startingEightNoteNumber + currentIntent.durationInEightNotes;

            // if we're at the very first block, and that block is not starting at position 0
            if (i === 0 && currentIntent.startingEightNoteNumber > actualInitialPosition) {
                // this is a failure scenario where the mouse cursor is positioned either off screen
                // or in a place where there is a less than 1 beat space available to add a new block
                if (currentIntent.startingEightNoteNumber < minimumDurationInEightNotes) {
                    return [-1, -1];
                }

                // this will attempt to adjust the block relative to the left edge of the section border.
                if (currentIntent.startingEightNoteNumber <= initialPosition + durationInEightNotes) {
                    initialPosition = Math.max(currentIntent.startingEightNoteNumber - durationInEightNotes, 0);
                }

                // if our initial space is greater than what we're allowed to use
                if (currentIntent.startingEightNoteNumber < durationInEightNotes &&
                    currentIntent.startingEightNoteNumber >= minimumDurationInEightNotes) {
                    durationInEightNotes = Math.max(currentIntent.startingEightNoteNumber,
                        minimumDurationInEightNotes);
                }

                break;
            }

            // if we are inbetween two blocks when adding a new one
            if (nextIntent && currentIntentEndPosition <= actualInitialPosition && nextIntent.startingEightNoteNumber >= actualInitialPosition) {

                const availableDurationInEightNotes = nextIntent.startingEightNoteNumber - currentIntentEndPosition;
                // if there isn't enough space to add a new block
                if (availableDurationInEightNotes < minimumDurationInEightNotes) {
                    return [-1, -1];
                }

                // if our initial space is greater than what we're allowed to use
                if (availableDurationInEightNotes < durationInEightNotes) {
                    durationInEightNotes = availableDurationInEightNotes;
                }

                // if the spot assigned is close to the edge, but likely has enough space to fit the block.
                // the below will shift the block relative to the mouse cursor.
                if ((currentIntent.startingEightNoteNumber + currentIntent.durationInEightNotes) > initialPosition) {
                    initialPosition = currentIntent.startingEightNoteNumber + currentIntent.durationInEightNotes;
                }

                // if the final allocated spot is less than the width actually available
                if (initialPosition + durationInEightNotes > nextIntent.startingEightNoteNumber) {
                    initialPosition = nextIntent.startingEightNoteNumber - durationInEightNotes; 
                }

                break;
            }

            // if we are at the end of the list
            if (!nextIntent) {
                // this is only here to prevent a weird flicker that would occur when rapidly
                // mousing over the grid row.
                if (currentIntentEndPosition > actualInitialPosition) {
                    return [-1, -1];
                }

                // if we are at the end of the list and the new block being added is being added
                // too late into the track such that it spills over beyond what the chord progression
                // track length allows, reduce it's starting position to a valid position
                if (initialPosition + durationInEightNotes >= maxAllowableBeatsInEightNotes) {
                    initialPosition = maxAllowableBeatsInEightNotes - durationInEightNotes;
                }

                // if we are at the end of the list and the new block for whatever reason
                // starts before the last block ends
                if (currentIntentEndPosition > initialPosition) {
                    initialPosition = currentIntentEndPosition;
                }

                // if after applying the above two treatments, the block no longer fit's in its
                // allocated space, reduce the width of the block.
                if (durationInEightNotes + initialPosition >= maxAllowableBeatsInEightNotes) {
                    durationInEightNotes = maxAllowableBeatsInEightNotes - initialPosition;
                    break;
                }
            }
        }

        // this is to avoid situations like the above where all specified treatments are applied
        // and resulting width of the new intent is just too darn small.
        if (durationInEightNotes < minimumDurationInEightNotes) {
            return [-1, -1];
        }

        return [initialPosition, durationInEightNotes];
    }, [props.totalBeatsInProgressions, props.totalBeatsInSongBlock, props.songBlockModelId, instrumentModel,
        multiplier, timeSignature, beatWidthInPixels, intentBlockModels, snap]);

    /**
     * This function is used to add a new intent block to the song block.
     */
    const addGridBlock = useCallback((event : React.MouseEvent) => {
        if (isDragging) {
            return;
        }

        if (event.target !== gridRowElementRef.current) {
            return;
        }

        // A tap on the grid outside a sheet that is up is how a sheet is put away, so it does only that; with
        // the sheet down, the next tap adds a block.
        if (isSheetOpen) {
            closeSheet();
            return;
        }

        if (!selectedSongBlockIds.includes(props.songBlockModelId)) {
            setSelectedSongBlockIds([props.songBlockModelId]);
            return;
        }

        const [initialPosition, durationInEightNotes] = probePlacementLocation(event);

        if (initialPosition === -1 || durationInEightNotes === -1) {
            return;
        }

        let intentType : MusicIntent;
        if (instrumentModel.instrumentType === InstrumentType.INSTRUMENT) {
            intentType = MusicIntent.RHYTHM;
        } else if (instrumentModel.instrumentType === InstrumentType.DRUM_KIT) {
            intentType = MusicIntent.DRUM_KIT;
        } else {
            throw new Error('unknown instrument type');
        }

        // A new intent gets the first technique for its type and a seed of its own,
        // which is what makes it render the same way every time from now on.
        const technique = defaultTechniqueFor(intentType);
        const intentBlockModel : BaseIntentBlockModel = {
            intentBlockId: UUID.v4(),
            startingEightNoteNumber: initialPosition,
            durationInEightNotes: durationInEightNotes,
            type: intentType,
            algorithmType: technique.id,
            algorithmOptions: defaultIntentOptions(technique.id, newIntentSeed()),
        };

        addIntentBlockToSongBlock(props.songBlockModelId, instrumentModel.instrumentId,
            intentBlockModel);
        setSelectedIntentIds([intentBlockModel.intentBlockId]);
        setSelectedInstrumentIds([]);
        setEmptyGridBlockPosition([-1, -1]);
        // the new block's settings are what to choose next
        reveal();
    }, [props.songBlockModelId, instrumentModel, setSelectedInstrumentIds, setSelectedIntentIds, isDragging,
        addIntentBlockToSongBlock, setSelectedSongBlockIds, selectedSongBlockIds, probePlacementLocation, reveal,
        isSheetOpen, closeSheet]);

    /**
     * This function checks whether or not the user is hovering over the grid row and if so,
     * it will display a placeholder grid block to show the user where the new block will be placed.
     */
    const checkEmptyGridBlock = useCallback((event: React.MouseEvent) => {
        if (!emptyGridBlockEnabledRef.current) {
            return;
        }
    
        requestAnimationFrame(() => {
            if (!emptyGridBlockEnabledRef.current) {
                return;
            }
        
            if (event.target !== gridRowElementRef.current) {
                // Only update if the state is actually different
                setEmptyGridBlockPosition(prev => prev[0] !== -1 || prev[1] !== -1 ? [-1, -1] : prev);
                return;
            }
        
            const [initialPosition, durationInEightNotes] = probePlacementLocation(event);
            if (initialPosition === -1 || durationInEightNotes === -1) {
                setEmptyGridBlockPosition(prev => prev[0] !== -1 || prev[1] !== -1 ? [-1, -1] : prev);
                return;
            }
        
            const initialPositionAsColumns = initialPosition / multiplier;
            const durationInEightNotesAsColumns = durationInEightNotes / multiplier;
            const newPosition = [initialPositionAsColumns, durationInEightNotesAsColumns + initialPositionAsColumns];
        
            // avoid making unnecessary state changes
            if (emptyGridBlockPosition[0] === newPosition[0] && emptyGridBlockPosition[1] === newPosition[1]) {
                return;
            }

            // Only set state if the position changed
            setEmptyGridBlockPosition(prev => {
                if (prev[0] === newPosition[0] && prev[1] === newPosition[1]) {
                    return prev;
                }
                return newPosition;
            });
        });
    }, [probePlacementLocation, multiplier, emptyGridBlockPosition]);

    const onMouseLeave = useCallback(() => {
        if (emptyGridBlockEnabledRef.current) {
            setEmptyGridBlockPosition([-1, -1]);
            emptyGridBlockEnabledRef.current = false;
        }
    }, []);

    const onMouseEnter = useCallback(() => {
        if (!emptyGridBlockEnabledRef.current) {
            setEmptyGridBlockPosition([-1, -1]);
            emptyGridBlockEnabledRef.current = true;
        }
    }, []);

    return (
    <div
        ref={gridRowElementRef}
        className={styles.blockGrid}
        onClick={addGridBlock}
        onMouseEnter={ showsHover ? onMouseEnter : undefined }
        onMouseMove={ showsHover ? checkEmptyGridBlock : undefined }
        onMouseLeave={ showsHover ? onMouseLeave : undefined }
        style={{
            gridTemplateColumns: `repeat(auto-fill, ${beatWidthInPixels}px)`,
            opacity: isInstrumentMuted ? 0.3 : 1
        }}>
        { showErrorCover && (
            <div
                className={styles.errorCover }
                style={{
                    gridColumn: `${props.totalBeatsInProgressions + 1} / ${props.totalBeatsInSongBlock + 1}`
                }} />
        )}
        {/* before the blocks, so that whatever of a block reaches into an empty bar is drawn over its hint */}
        { emptyBarIndexes.map((bar : number) => (
            <PlaceholderGridBlock
                key={ 'emptyBar_' + bar }
                look='hint'
                isVisible={ !isDragging }
                startingColumn={ bar * beatsInBar }
                endingColumn={ (bar + 1) * beatsInBar } />
        ))}
        {( intentBlockModels.map((intentBlockModel : BaseIntentBlockModel, index : number) => {
            return (<GridBlock
                key={ intentBlockModel.intentBlockId }
                timeSignature={ timeSignature }
                startingSectionMeasure={ props.startingMeasure }
                songBlockModelId={ props.songBlockModelId }
                multiplier={ multiplier }
                sectionLengthInColumns={ props.totalBeatsInProgressions }
                intentBlockModelId={ intentBlockModel.intentBlockId }
                scrollerRef={ props.scrollerRef }
                index={ index }
                isTutorialEligible={ (index === 0 && props.startingMeasure === 0 && props.rowIndex === 0) }
                restrictedBoundaries={ restrictedBoundaries }
                attemptUpdateIntentBlock={ updateIntentBlock } />);
            }) 
        )}
        {((!isDragging && !isRubberBandSelecting && isGridBlockActive) && emptyGridBlockPosition[0] !== -1 && emptyGridBlockPosition[1] !== -1) && (
            <PlaceholderGridBlock
                startingColumn={ emptyGridBlockPosition[0] }
                isVisible={ true }
                endingColumn={ emptyGridBlockPosition[1] } />
        )}
    </div>
    );
}
