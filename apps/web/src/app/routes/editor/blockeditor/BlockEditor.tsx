'use strict';

import styles from './BlockEditor.module.css';

import React, { RefObject, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { GridRow } from '../../../common/components/intentgrid/GridRow';
import { GridRuler } from '../../../common/components/ruler/GridRuler';
import { useEditorStore } from '../state/EditorState';
import { BaseInstrumentModel, SongBlockModel} from '@barscadence/barsdatamodels';
import { BreadcrumbsContext } from '../../../common/components/breadcrumbs/BreadcrumbsContext';
import { ProgressionSkeletonBar } from './progressionskeletonbar/ProgressionSkeletonBar';
import { GridSizeContext } from '../frameworkeditor/GridSizeContext';
import { FrameworkSelectionContext } from '../frameworkeditor/FrameworkSelectionContext';
import Scrollbar from 'react-scrollbars-custom';
import { Typography } from '@mui/material';
import LeftChevronSymbol from '../../../../assets/icons/LeftChevronSymbol.svg';
import RightChevronSymbol from '../../../../assets/icons/RightChevronSymbol.svg';
import BarsMediaPlayer from '../../../mediaplayer/BarsMediaPlayer';
import { ProgressionDraggingContext } from './progressionskeletonbar/ProgressionDraggingContext';
import { useContextMenu } from 'react-contexify';
import { ActionContextMenu } from '../../../common/components/actions/ActionContextMenu';
import { useArrangedSectionActions, useSectionActions } from '../actions/UseSectionActions';
import { useSelectedIntentActions } from '../actions/UseIntentActions';
import { useEditorLayout } from '../layout/EditorLayout';
import { InspectorContext } from '../frameworkeditor/InspectorContext';
import { IntentDraggingContext } from './IntentDraggingContext';
import { SelectionBox } from './SelectionBox';
import { useHotkeys } from 'react-hotkeys-hook';

const RUBBER_BAND_SELECT_THRESHOLD = 0.6;

export interface BlockEditorProps {
    songBlockModelId : string;
    startingMeasureNumber : number;
    numberOfMeasuresInProgressions : number;
    totalBeatsInProgressions : number;
    beatsPerMeasure : number;
    beatNoteType : string;
    index: number;
    scrollerRef : RefObject<Scrollbar>;
    /** Whether this is the one section a focused layout shows; never, where every section is shown. */
    isFocused : boolean;
}

export const BlockEditor = React.memo(function BlockEditor(props : BlockEditorProps) {
    const MENU_ID = 'menu_sectionTitle_' + props.songBlockModelId + '_' + props.index;
    const GRID_MENU_ID = 'menu_grid_' + props.songBlockModelId + '_' + props.index;

    const { selectedSongBlockIds, selectedIntentIds, setSelectedSongBlockIds, setSelectedIntentIds, setSelectedInstrumentIds, isShiftPressed } = useContext(FrameworkSelectionContext);
    const { skeletonBarIndex } = useContext(ProgressionDraggingContext);
    const { beatWidthInPixels } = useContext(GridSizeContext);
    const [isSelectingEnabled, setIsSelectingEnabled] = useState<boolean>(true);
    const [ isRubberBandSelecting, setIsRubberBandSelecting ] = useState<boolean>(false);
    const blockGridViewRef = useRef<HTMLDivElement>(null);

    const { setBreadcrumbsSongBlockId, setSongBlockDisplayName, } = useContext(BreadcrumbsContext);

    const instrumentModels = useEditorStore(state => state.instruments);
    const songBlockIds = useEditorStore(state => state.songFramework.songBlockIds);
    const setSongBlockIds = useEditorStore(state => state.setSongBlockIds);
    const deleteIntentBlockById = useEditorStore(state => state.deleteIntentBlockById);
    const deleteIntentBlocksByIds = useEditorStore(state => state.deleteIntentBlocksByIds);
    const getSongBlockById = useEditorStore(state => state.getSongBlockById);
    const [isDragging, setIsDragging] = useState<boolean>(false);
    const backgroundMarkersRef = useRef<HTMLDivElement>(null);

    const songBlockModel : SongBlockModel = getSongBlockById(props.songBlockModelId) as SongBlockModel;

    const { gridEditing, input } = useEditorLayout();
    const { reveal } = useContext(InspectorContext);
    const sectionActions = useSectionActions(props.songBlockModelId);
    const arrangedSectionActions = useArrangedSectionActions(props.index);
    const selectedIntentActions = useSelectedIntentActions(props.songBlockModelId);

    // A section is drawn over exactly what it plays: its chords, or a few silent bars when it has none
    // yet. The framework editor numbers bars and places the next section by the same count.
    const actualTotalBeats = props.totalBeatsInProgressions;
    const numberOfMeasures = props.numberOfMeasuresInProgressions;

    const [isActive, setIsActive] = useState<boolean>(false);

    const { show } = useContextMenu({
        id: MENU_ID,
    });

    const contextMenu = useContextMenu({
        id: GRID_MENU_ID,
    });

    // delete all selected intents
    useHotkeys(['backspace', 'delete'], () => {
        deleteIntentBlocksByIds(props.songBlockModelId, selectedIntentIds);
    }, [selectedIntentIds, deleteIntentBlocksByIds, props.songBlockModelId]);

    // select all intents
    useHotkeys(['meta+a', 'ctrl+a'], () => {
        if (!selectedSongBlockIds.includes(songBlockModel.songBlockId)) {
            return;
        }

        const allIntentIds = Array.from(
            blockGridViewRef.current?.querySelectorAll('[data-intent-id]') || []
        ).map(el => el.getAttribute('data-intent-id')).filter(Boolean) as string[];
        setSelectedIntentIds(allIntentIds);
    }, [selectedIntentIds, selectedSongBlockIds, setSelectedIntentIds, songBlockModel.songBlockId]);

    useEffect(() => {
        if (songBlockModel) {
            setBreadcrumbsSongBlockId(songBlockModel.songBlockId);
            setSongBlockDisplayName(songBlockModel.songBlockShortName);
        }
    }, [songBlockModel, setBreadcrumbsSongBlockId, setSongBlockDisplayName]);

    // Disable selection box while dragging intents
    useEffect(() => {
        setIsSelectingEnabled(!isDragging);
    }, [isDragging]);

    const backgroundDividers : JSX.Element[] = useMemo(() => {
        const tempBackgroundDividers : JSX.Element[] = [];

        for (let i = 0; i < numberOfMeasures; i++) {
            if (i === 0) {
                tempBackgroundDividers.push(
                    <div key={ i } className={ styles.backgroundDivider }
                        style={{ borderLeft: '1px solid transparent'}} />
                );
            } else {
                tempBackgroundDividers.push(
                    <div key={ i } className={ styles.backgroundDivider } />
                );
            }
        }

        return tempBackgroundDividers;
    }, [numberOfMeasures]);

    /**
     * Simple shift to move the section left by one in the track grid.
     */
    const moveSectionLeft = useCallback(() => {
        BarsMediaPlayer.pause();

        const songBlockId = songBlockModel.songBlockId;
        const songBlockIndex = songBlockIds.indexOf(songBlockId);
        if (songBlockIndex === 0) {
            return;
        }

        const newSongBlockIds = [...songBlockIds];
        newSongBlockIds.splice(songBlockIndex, 1);
        newSongBlockIds.splice(songBlockIndex - 1, 0, songBlockId);


        setSongBlockIds(newSongBlockIds);
    }, [setSongBlockIds, songBlockIds, songBlockModel.songBlockId]);

    /**
     * Simple shift to move the section right by one in the track grid.
     */
    const moveSectionRight = useCallback(() => {
        BarsMediaPlayer.pause();

        const songBlockId = songBlockModel.songBlockId;
        const songBlockIndex = songBlockIds.indexOf(songBlockId);
        if (songBlockIndex === songBlockIds.length - 1) {
            return;
        }

        const newSongBlockIds = [...songBlockIds];
        newSongBlockIds.splice(songBlockIndex, 1);
        newSongBlockIds.splice(songBlockIndex + 1, 0, songBlockId);

        setSongBlockIds(newSongBlockIds);
    }, [setSongBlockIds, songBlockIds, songBlockModel.songBlockId]);

    /**
     * This is a for when the user right clicks on the upper header area where the section title is displayed and clicked "edit".
     * It'll route the context menu on the right to show the section editor.
     */
    const navigateToSectionEdit = useCallback((event? : React.MouseEvent<HTMLDivElement>) => {
        if (event && event.button !== 0) {
            return;
        }

        sectionActions.edit.run();
        reveal();
    }, [sectionActions.edit, reveal]);

    /**
     * What is this z-index bull shit?
     * because of how the various context stacks are setup, each section on the track is its own rendering context
     * this means that dragging an item from section onto an area of another section will result in the dragging item
     * being beneath the z-index layer of that other stack. This z-index logic is supposed to ensure that the stack being
     * interacted with is on a layer greater than the stacks to the left and right of the interacting section.
     */
    const isSelected = selectedSongBlockIds.includes(songBlockModel.songBlockId) && skeletonBarIndex === props.index;
    const style = {
        zIndex: isSelected ? 1 : 0
    }

    const displayMenu = useCallback((event : React.MouseEvent) => {
        if (!selectedSongBlockIds.includes(songBlockModel.songBlockId)) {
            setSelectedSongBlockIds([songBlockModel.songBlockId]);
            setSelectedIntentIds([]);
            setSelectedInstrumentIds([]);
        }

        show({
            event,
        });
    }, [show, songBlockModel.songBlockId, selectedSongBlockIds, setSelectedSongBlockIds, setSelectedIntentIds, setSelectedInstrumentIds]);


    const displayGridMenu = useCallback((event : React.MouseEvent) => {
        const isSectionSelected = selectedSongBlockIds.includes(songBlockModel.songBlockId);
        if (!isSectionSelected) {
            setSelectedSongBlockIds([songBlockModel.songBlockId]);
            setSelectedIntentIds([]);
            setSelectedInstrumentIds([]);
        }

        // Everything on the grid's menu acts on the selected blocks, so with none left selected it would open
        // empty: close whatever menu is open instead.
        if (!isSectionSelected || selectedIntentIds.length === 0) {
            contextMenu.hideAll();
            return;
        }

        contextMenu.show({
            event,
        });
    }, [contextMenu, songBlockModel.songBlockId, selectedSongBlockIds, selectedIntentIds, setSelectedSongBlockIds,
        setSelectedIntentIds, setSelectedInstrumentIds]);

    const checkIfSelected = useCallback((event : React.MouseEvent) => {
        if (event.button !== 0) {
            return;
        }

        if (!selectedSongBlockIds.includes(songBlockModel.songBlockId)) {
            setSelectedSongBlockIds([songBlockModel.songBlockId]);
            setSelectedIntentIds([]);
            setSelectedInstrumentIds([]);
        }
    }, [selectedSongBlockIds, setSelectedIntentIds, setSelectedSongBlockIds]);
    

    const handleSelectionEnd = useCallback((startPos: any, endPos: any, event: MouseEvent) => {
        if (!selectedSongBlockIds.includes(songBlockModel.songBlockId)) {
            return;
        }

        if (!blockGridViewRef.current) {
            return;
        }
    
        const intentCells = blockGridViewRef.current.querySelectorAll<HTMLElement>('[data-intent-id]');

        const selectedIntents: string[] = [];
    
        const gridRect = blockGridViewRef.current.getBoundingClientRect();
        const selectionLeft = Math.min(startPos.x, endPos.x);
        const selectionRight = Math.max(startPos.x, endPos.x);
        const selectionTop = Math.min(startPos.y, endPos.y);
        const selectionBottom = Math.max(startPos.y, endPos.y);
    
        intentCells.forEach(cell => {
            const rect = cell.getBoundingClientRect();
            const cellLeft = rect.left - gridRect.left;
            const cellRight = cellLeft + rect.width;
            const cellTop = rect.top - gridRect.top;
            const cellBottom = cellTop + rect.height;
    
            // Calculate intersection area
            const xOverlap = Math.max(0, Math.min(selectionRight, cellRight) - Math.max(selectionLeft, cellLeft));
            const yOverlap = Math.max(0, Math.min(selectionBottom, cellBottom) - Math.max(selectionTop, cellTop));
            const overlapArea = xOverlap * yOverlap;
    
            // Calculate cell area
            const cellArea = rect.width * rect.height;
    
            // Calculate percentage of cell that is covered
            const overlapPercentage = overlapArea / cellArea;
    
            // Only select if 90% or more is covered
            if (overlapPercentage >= RUBBER_BAND_SELECT_THRESHOLD) {
                const intentId = cell.getAttribute('data-intent-id');
                if (intentId) {
                    selectedIntents.push(intentId);
                }
            }
        });
    
        if (selectedIntents.length > 0) {
            setSelectedIntentIds(prev => {
                if (event.shiftKey) {
                    return Array.from(new Set([...prev, ...selectedIntents]));
                } else if (event.ctrlKey || event.metaKey) {
                    const newSelection = new Set(prev);
                    selectedIntents.forEach(id => {
                        if (newSelection.has(id)) {
                            newSelection.delete(id);
                        } else {
                            newSelection.add(id);
                        }
                    });
                    return Array.from(newSelection);
                }
                return selectedIntents;
            });
        }
    }, [setSelectedIntentIds, props.songBlockModelId, songBlockModel.songBlockId, selectedIntentIds, deleteIntentBlockById, selectedSongBlockIds]);

    

    return (
    <IntentDraggingContext.Provider value={{
        isDragging,
        setIsDragging,
        isSelectingEnabled,
        setIsSelectingEnabled,
        isRubberBandSelecting,
        setIsRubberBandSelecting,
        isGridBlockActive: selectedSongBlockIds.includes(songBlockModel.songBlockId),
    }}>
    <div
        className={ styles.sectionContainer }
        data-section-index={ props.index }
        onClick={ checkIfSelected }
        style={ style }>
        {(!selectedSongBlockIds.includes(songBlockModel.songBlockId)) && (
             <div className={ styles.sectionCover } />
        )}
        <div
            className={ styles.blockGridViewWidthSetter }
            style={{ width: (actualTotalBeats * beatWidthInPixels + 1) }}>
            <div className={ styles.utilityFloatingBar }>
                <div className={ styles.utilityFloatingBarWrapper }>
                    <div
                        className={ isActive ? [styles.utilityFloatingBarTitle, styles.active].join(' ') : styles.utilityFloatingBarTitle }
                        data-selectable
                        onClick={ navigateToSectionEdit }
                        onContextMenu={displayMenu}>
                        <Typography className={ [styles.barsText, styles.utilityFloatingBarText].join(' ') }>
                            { songBlockModel.songBlockShortName }
                        </Typography>
                        { (gridEditing && input === 'fine') && (
                            <div className={ styles.positioningControls }>
                                <span className={ styles.positionButton } onClick={ moveSectionLeft }>
                                    <LeftChevronSymbol />
                                </span>
                                <span className={ styles.positionButton } onClick={ moveSectionRight }>
                                    <RightChevronSymbol />
                                </span>
                            </div>
                        )}
                    </div>
                    <ProgressionSkeletonBar
                        index={ props.index }
                        numberOfMeasures={numberOfMeasures}
                        startingMeasure={ props.startingMeasureNumber }
                        backgroundRef={ backgroundMarkersRef }
                        songBlockModel={ songBlockModel }/>
                </div>
                <GridRuler
                    numberOfMeasures={numberOfMeasures}
                    startingMeasureNumber={ props.startingMeasureNumber} />
            </div>
            <div className={ styles.blockGridView } ref={blockGridViewRef} id={ GRID_MENU_ID } onContextMenu={displayGridMenu} data-lanes>
                <div
                    className={ styles.backgroundDividerContainer }
                    onClick={ navigateToSectionEdit }
                    style={{ width: beatWidthInPixels * props.beatsPerMeasure * numberOfMeasures }}>
                    { backgroundDividers }
                </div>
                <div
                    ref={ backgroundMarkersRef }
                    style={{
                        gridTemplateColumns: `repeat(auto-fill, ${beatWidthInPixels}px)`
                    }}
                    className={ styles.progressionMarkersContainer }>
                </div>
                <SelectionBox
                    containerRef={blockGridViewRef}
                    onSelectionEnd={handleSelectionEnd}
                    enabled={ isSelectingEnabled && input === 'fine' } />
                <div className={ styles.blockGridTracks }>
                    {(instrumentModels.map((instrumentModel : BaseInstrumentModel, index : number) => {
                        return (<GridRow
                            key={ songBlockModel.songBlockId + '_' + instrumentModel.instrumentId }
                            totalBeatsInProgressions={ props.totalBeatsInProgressions }
                            startingMeasure={ props.startingMeasureNumber }
                            totalBeatsInSongBlock={ actualTotalBeats }
                            songBlockModelId={ songBlockModel.songBlockId }
                            instrumentModelId={ instrumentModel.instrumentId }
                            rowIndex={ index }
                            scrollerRef={ props.scrollerRef }
                            isFocused={ props.isFocused }
                        />);
                    }))}
                </div>
            </div>
        </div>
        <ActionContextMenu
            id={ MENU_ID }
            onVisibilityChange={ setIsActive }
            actions={ [sectionActions.edit, arrangedSectionActions.reorder, arrangedSectionActions.removeFromArrangement] } />
        <ActionContextMenu
            id={ GRID_MENU_ID }
            onVisibilityChange={ setIsActive }
            actions={ [selectedIntentActions.removeSelected, selectedIntentActions.clearSelection] } />
    </div>
    </IntentDraggingContext.Provider>
    );
});
