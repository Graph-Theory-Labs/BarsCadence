'use strict';

import styles from './FrameworkEditor.module.css';

import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Route, Routes, useParams } from 'react-router-dom';
import { useEditorStore, useTemporalStore } from '../state/EditorState';
import { InstrumentTrackContext } from '../blockeditor/BlockEditorContext';
import { ContextEditorGateway } from '../../contexteditor/ContextEditorGateway';
import { InstrumentSidebar } from '../../../common/components/instrumentsidebar/InstrumentSidebar';
import { BlockEditor } from '../blockeditor/BlockEditor';
import { DurationUtils, EMPTY_SECTION_BARS, SongBlockModel } from '@barscadence/barsdatamodels';
import { FrameworkSelectionContext } from './FrameworkSelectionContext';
import { useHotkeys } from 'react-hotkeys-hook';
import { GridSizeContext } from './GridSizeContext';
import { editorLayoutAttributes, useEditorLayout } from '../layout/EditorLayout';
import { useFocusedSection } from './UseFocusedSection';
import { useCloseOnBack } from '../../../utils/UseCloseOnBack';
import { SectionRail } from './common/sectionrail/SectionRail';
import { InspectorContext, InspectorTab } from './InspectorContext';
import { InspectorSheet, SheetHeight } from './common/inspectorsheet/InspectorSheet';
import { SelectionActions } from './common/inspectorsheet/SelectionActions';
import { useSheetRoom } from './UseSheetRoom';
import { useSectionSwipe } from './UseSectionSwipe';
import { EditorHeaderActions } from './common/headeractions/EditorHeaderActions';
import { HotkeysEvent } from 'react-hotkeys-hook/dist/types';
import { useStateRef } from '../../contexteditor/common/UseStateRef';
import Scrollbar from 'react-scrollbars-custom';
import { BaseDuration } from '@barscadence/barsdatamodels';
import { EmptyBlockEditor } from '../blockeditor/EmptyBlockEditor';
import { TrackHeadContext, initialTrackHeadContext } from './common/trackhead/TrackHeadContext';
import { TrackHead } from './common/trackhead/TrackHead';
import { TrackHeadSpacer } from './common/trackhead/TrackHeadSpacer';
import { contextMenu } from 'react-contexify';
import { PlaybackController } from '../../../common/components/playbackcontroller/PlaybackController';
import { DocumentErrorContext, initialDocumentErrorContext } from '../../../common/components/errorsystem/DocumentErrorContext';
import { BreadcrumbsContext } from '../../../common/components/breadcrumbs/BreadcrumbsContext';
import BarsMediaPlayer from '../../../mediaplayer/BarsMediaPlayer';
import { ProgressionDraggingContext } from '../blockeditor/progressionskeletonbar/ProgressionDraggingContext';
import { SectionOrganizer } from './common/sectionorganizer/SectionOrganizer';
import { SectionOrganizerContext } from './common/sectionorganizer/SectionOrganizerContext';
import TonejsPlayer from '../../../mediaplayer/TonejsPlayer';

const NUMBER_OF_EMPTY_MEASURES = 50;

function sumMeasureArrayUpToIndex(array : number[][], index : number) : number {
    let sum = 0;

    for (let i = 0; i < index; i++) {
        sum += array[i][1];
    }

    return sum;
}

export const FrameworkEditor = React.memo(function FrameworkEditor() {
    const { setBackPath, setBackPathLabel, setBreadcrumbsCompositionId, setCompositionDisplayName } = useContext(BreadcrumbsContext);
    const { undo, redo } = useTemporalStore((state) => state);
    const layout = useEditorLayout();
    const [isShiftPressed, setIsShiftPressed] = useState(false);

    // this ref exists so that I can manually attach a scroll wheel event to the main body.
    // Kept from one render to the next, so a swipe on a phone can slide the lanes it holds.
    const mainBodyDivRef = useRef<HTMLDivElement>(null);
    const scrollbarRef = useRef<Scrollbar>(null);
    const gridViewRef = useRef<HTMLDivElement>(null);
    const editorRef = useRef<HTMLDivElement>(null);

    const getSongBlockById = useEditorStore(state => state.getSongBlockById);
    const getChordProgressionById = useEditorStore(state => state.getChordProgressionById);
    const chordProgressions = useEditorStore(state => state.chordProgressions);

    const instrumentModels = useEditorStore(state => state.instruments);
    const instrumentModelIds = useMemo(() => instrumentModels.map(item => item.instrumentId), [instrumentModels]);
    const registeredBlockIds : string[] = useEditorStore(state => state.songFramework.songBlockIds);
    const allSongBlocks : SongBlockModel[] = useEditorStore(state => state.songBlocks);

    let initialSelectedSongBlockId = [registeredBlockIds[0]];
    if (initialSelectedSongBlockId[0] === undefined) {
        initialSelectedSongBlockId = [];
    }

    const [selectedSongBlockIds, setSelectedSongBlockIds] = useState(initialSelectedSongBlockId);
    const [selectedIntentIds, setSelectedIntentIds] = useState([] as string[]);
    const [selectedInstrumentIds, setSelectedInstrumentIds] = useState([] as string[]);
    const [frameworkClassName, setFrameworkClassName] = useState(styles.editorWrapper);
    const [skeletonBarIndex, setSkeletonBarIndex] = useState<number>(-1);
    const [mutedInstrumentIds, setMutedInstrumentIds] = useState([] as string[]);
    const [isSectionOrganizerVisible, setIsSectionOrganizerVisible] = useState(false);
    
    // https://stackoverflow.com/questions/53845595/wrong-react-hooks-behaviour-with-event-listener
    // this is a work around to halt the scroll wheel from scrolling when the user is adjusting the beat width.
    const [beatWidthInPixels, setBeatWidthInPixels, beatWidthInPixelsRef] = useStateRef(layout.initialBeatWidthInPixels);
    const [isResizingBeatWidth, setIsResizingBeatWidth, isResizingBeatWidthRef] = useStateRef(false);

    // here I'm trying toc compute how many subdivisions will exist on the UI on a per block level.
    const timeSignature : string = useEditorStore(state => state.songFramework.songFrameworkMetadata.timeSignature);
    const beatsPerMeasure = parseInt(timeSignature.split('/')[0]);
    const beatNoteType = timeSignature.split('/')[1] as BaseDuration;

    const { compositionId = '' } = useParams();
    const compositionName = useEditorStore(state => state.songFramework.songFrameworkShortName);

    useHotkeys(['meta+z', 'ctrl+z'], () => {
        undo();
    }, {
        enableOnFormTags: true,
        enableOnContentEditable: true,
    });
    useHotkeys(['meta+shift+z', 'ctrl+shift+z'], () => {
        redo();
    }, {
        enableOnFormTags: true,
        enableOnContentEditable: true,
    });

    useHotkeys('shift', (event) => {
        event.preventDefault();

        if (event.type === 'keydown') {
            setIsShiftPressed(true);
        } else {
            setIsShiftPressed(false);
        }
    }, {
        preventDefault: true,
        keydown: true,
        keyup: true,
    }, [isShiftPressed]);

    // clear selection
    useHotkeys(['escape'], () => {      
        contextMenu.hideAll();
        setSelectedIntentIds([]);
        setSelectedInstrumentIds([]);

        if (registeredBlockIds.length > 0) {
            setSelectedSongBlockIds([registeredBlockIds[0]]); 
        } else {
            setSelectedSongBlockIds([]);
        }
    }, [setSelectedIntentIds, setSelectedInstrumentIds, registeredBlockIds,
        contextMenu, selectedIntentIds, selectedInstrumentIds]);
    
    // set the breadcrumbs
    useEffect(() => {
        setBackPath('/app/portal');
        setBackPathLabel("Back to Portal");
        setBreadcrumbsCompositionId(compositionId);
        setCompositionDisplayName(compositionName);
        TonejsPlayer.syncCompositionModel();
    }, []);

    // hot key group for resizing of beat width
    useHotkeys('alt+shift', useCallback((keyboardEvent: KeyboardEvent, hotkeysEvent: HotkeysEvent) => {
        if (keyboardEvent.type === 'keydown') {
            setIsResizingBeatWidth(true);
        } else if (keyboardEvent.type === 'keyup') {
            setIsResizingBeatWidth(false);
        }
    }, [setIsResizingBeatWidth]), { keydown: true, keyup: true, enabled: layout.zoom === 'free' });

    // callback for wheel events. I added this here instead of inside the use effect because
    // I wanted a more guaranteed way of being able to remove the event listener.
    const onWheelEvent = useCallback((event: WheelEvent) : any => {
        if (isResizingBeatWidthRef.current) {
            event.preventDefault();

            window.requestAnimationFrame(() => {
                if (event.deltaX < 0 && beatWidthInPixelsRef.current > 20) {
                    setBeatWidthInPixels(beatWidthInPixelsRef.current - 2);
                } else if (event.deltaX > 0) {
                    setBeatWidthInPixels(beatWidthInPixelsRef.current + 2);
                }
            });
        }
    }, [isResizingBeatWidth, beatWidthInPixels, setBeatWidthInPixels]);

    // init
    useEffect(() => {
        setTimeout(() => {
            setFrameworkClassName(frameworkClassName + " " + styles.show);
        }, 0);

        mainBodyDivRef.current?.addEventListener('wheel', onWheelEvent);

        BarsMediaPlayer.setPlayerId('MAIN_EDITOR');

        return (() => {
            mainBodyDivRef.current?.removeEventListener('wheel', onWheelEvent);
            BarsMediaPlayer.resetState();
        });
    }, []);

    // this is a fallback to ensure that at least one section is always slected
    useEffect(() => {
        if (selectedSongBlockIds.length === 0 && registeredBlockIds.length > 0) {
            setSelectedSongBlockIds([registeredBlockIds[0]]);
        }
    }, [selectedSongBlockIds, registeredBlockIds]);

    // get the total number of measures for this block
    // and store it. We'll use this later for dynamically configuring the measure numbers and width of stuff.
    // I'm not super happy with how heavy this operation is, but I'm not sure how else to do it.
    const accumulatedMeasureCounts : number[][] = useMemo(() => {
        const tempAccumulatedMeasureCounts : number[][] = [];

        for (let i = 0; i < registeredBlockIds.length; i++) {
            let accumulatedDurations : BaseDuration[] = [];

            const songBlockModel = getSongBlockById(registeredBlockIds[i]) as SongBlockModel;
    
            for (let j = 0; j < songBlockModel.progressionIds.length; j++) {
                const progression = getChordProgressionById(songBlockModel.progressionIds[j]);
                if (!progression) {
                    throw new Error(`Could not find progression with id ${songBlockModel.progressionIds[j]}`);
                }
    
                for (let k = 0; k < progression.chordSequence.length; k++) {
                    accumulatedDurations.push(...progression.chordSequence[k].duration);
                }
            }
    
            // A progression made in another meter can end partway through a beat; count the beat it reaches into.
            const totalBeats = Math.ceil(DurationUtils.divideDurationByBaseDuration(accumulatedDurations, beatNoteType, true));
            // A section with no chords plays as a few silent bars; count them so the bars after it line up.
            // Whole bars, as the engine plays it: chords that stop short of a bar line hold to it.
            const measures = totalBeats > 0 ? Math.ceil(totalBeats / beatsPerMeasure) : EMPTY_SECTION_BARS;
            tempAccumulatedMeasureCounts.push([measures * beatsPerMeasure, measures]);
        }

        return tempAccumulatedMeasureCounts;
    }, [allSongBlocks.flatMap(item => item.progressionIds), chordProgressions, beatsPerMeasure, beatNoteType]);

    const hideContextMenu = useCallback(() => { contextMenu.hideAll(); }, [contextMenu]);

    // A layout that shows one section at a time holds the grid to the section in focus.
    const sectionBeats = useMemo(() => accumulatedMeasureCounts.map(([beats]) => beats), [accumulatedMeasureCounts]);
    const sectionNames = useMemo(() => registeredBlockIds.map((songBlockId) =>
        getSongBlockById(songBlockId)?.songBlockShortName ?? ''), [registeredBlockIds, allSongBlocks]);
    const selectSection = useCallback((index : number) => {
        setSelectedSongBlockIds([registeredBlockIds[index]]);
        setSelectedIntentIds([]);
        setSelectedInstrumentIds([]);
    }, [registeredBlockIds]);
    const focusedSection = useFocusedSection({
        enabled: layout.sections === 'focused',
        fit: layout.zoom === 'fit',
        sectionIds: registeredBlockIds,
        sectionBeats,
        trackHeadWidthInPixels: layout.trackHeadWidthInPixels,
        beatWidthInPixels,
        setBeatWidthInPixels,
        scrollbarRef,
        gridViewRef,
        onFocus: selectSection,
    });

    // A docked inspector is always there; a sheet comes up when asked for, and closing it lets go of what it showed.
    const [isInspectorSheetOpen, setIsInspectorSheetOpen] = useState<boolean>(false);
    const [inspectorSheetHeight, setInspectorSheetHeight] = useState<SheetHeight>('half');
    const [requestedInspectorTab, setRequestedInspectorTab] = useState<InspectorContext['requestedTab']>(null);
    const revealInspector = useCallback((tab? : InspectorTab) => {
        setRequestedInspectorTab(tab ? { tab, at: Date.now() } : null);
        if (layout.inspector === 'sheet') {
            setIsInspectorSheetOpen(true);
        }
    }, [layout.inspector]);
    const closeInspectorSheet = useCallback(() => {
        setIsInspectorSheetOpen(false);
        // it comes up at half again, with the grid in view
        setInspectorSheetHeight('half');
        setRequestedInspectorTab(null);
        setSelectedIntentIds([]);
        setSelectedInstrumentIds([]);
    }, []);
    const inspector = useMemo(() => ({
        reveal: revealInspector,
        requestedTab: requestedInspectorTab,
        isSheetOpen: layout.inspector === 'sheet' && isInspectorSheetOpen,
        closeSheet: closeInspectorSheet,
    }), [revealInspector, requestedInspectorTab, layout.inspector, isInspectorSheetOpen, closeInspectorSheet]);
    // Arrange takes the whole screen, so the sheet goes down first rather than staying up over it.
    const arrangeSections = useCallback(() => {
        closeInspectorSheet();
        setIsSectionOrganizerVisible(true);
    }, [closeInspectorSheet]);
    // On a phone the sheet and Arrange cover the song as a screen of their own would, so going back closes
    // them, as it would in an app, rather than leaving the song. The header's back arrow closes only Arrange
    // (SectionOrganizer), which takes the whole screen under a title of its own. The sheet covers part of the
    // song's screen, under the header that is still the song's, and has its own close button, grabber and drag
    // down; on its side it is a panel beside the song. So from over it the arrow leaves the song, as it reads.
    const closeCovers = useCallback(() => {
        closeInspectorSheet();
        setIsSectionOrganizerVisible(false);
    }, [closeInspectorSheet]);
    useCloseOnBack(layout.inspector === 'sheet', isInspectorSheetOpen || isSectionOrganizerVisible, closeCovers);
    // What the sheet shows is kept in view above it, and the grid has the room under it to be scrolled there.
    const sheetRoom = useSheetRoom({
        enabled: layout.inspector === 'sheet',
        isOpen: isInspectorSheetOpen,
        selectedIntentId: selectedIntentIds[0],
        selectedInstrumentId: selectedInstrumentIds[0],
        scrollbarRef,
        editorRef,
    });
    // A finger swiped sideways over the lanes goes on to the next section or back to the one before, as a chip does:
    // beside the panel on its side too, but not under Arrange, or past a sheet that is over the grid.
    useSectionSwipe({
        enabled: layout.sections === 'focused' && layout.input === 'coarse',
        isCovered: () => isSectionOrganizerVisible || (isInspectorSheetOpen && sheetRoom.isOverGrid()),
        focusedIndex: focusedSection.focusedIndex,
        sectionCount: registeredBlockIds.length,
        choose: focusedSection.choose,
        selectedIntentIds,
        trackHeadWidthInPixels: layout.trackHeadWidthInPixels,
        gridViewRef,
        lanesRef: mainBodyDivRef,
    });

    // A finger's long press opens none of the right-click menus; what they held is in the sheet and the rail.
    const holdMenus = useCallback((event : React.MouseEvent) => {
        if (layout.input === 'coarse') {
            event.stopPropagation();
        }
    }, [layout.input]);

    const selection = {
        selectedIntentIds,
        setSelectedIntentIds,
        setSelectedInstrumentIds,
        selectedInstrumentIds,
        selectedSongBlockIds,
        setSelectedSongBlockIds,
        isShiftPressed,
    };
    // Closing the sheet lets go of what it showed at once, but as it goes down it goes on showing it, rather
    // than the song's settings that nothing selected brings up.
    const sheetSelectionRef = useRef(selection);
    if (isInspectorSheetOpen) {
        sheetSelectionRef.current = selection;
    }

    return (
    <SectionOrganizerContext.Provider value={{
        isSectionOrganizerVisible,
        setIsSectionOrganizerVisible
    }}>
    <DocumentErrorContext.Provider value={ initialDocumentErrorContext }>
    <FrameworkSelectionContext.Provider value={ selection }>
    <TrackHeadContext.Provider value={initialTrackHeadContext}>
    <GridSizeContext.Provider value={{
        beatWidthInPixels,
        trackHeadWidthInPixels: layout.trackHeadWidthInPixels,
    }}>
    <ProgressionDraggingContext.Provider value={{
        skeletonBarIndex,
        setSkeletonBarIndex,
    }}>
    <InstrumentTrackContext.Provider value={{
        instrumentModels,
        mutedInstrumentIds,
        setMutedInstrumentIds
    }}>
    <InspectorContext.Provider value={ inspector }>
        <PlaybackController />
        { layout.input === 'coarse' && <EditorHeaderActions /> }
        <div
            ref={ editorRef }
            className={ frameworkClassName }
            { ...editorLayoutAttributes(layout) }
            data-inspector-sheet={ isInspectorSheetOpen ? 'open' : undefined }
            onContextMenuCapture={ holdMenus }>
            <div className={ styles.frameworkEditorContainer }>
                <div className={styles.frameworkView}>
                    { layout.sections === 'focused' && (
                        <SectionRail
                            sectionNames={ sectionNames }
                            focusedIndex={ focusedSection.focusedIndex }
                            onChoose={ focusedSection.choose }
                            onArrange={ arrangeSections }
                            onOpenSong={ layout.inspector === 'sheet' ? () => revealInspector('composition') : undefined } />
                    )}
                    <div id="trackGridView" ref={ gridViewRef } className={ styles.frameworkTrackGridView}>
                        <Scrollbar
                        noScrollX={ layout.sections === 'focused' }
                        onScroll={ () => { hideContextMenu(); focusedSection.holdScroll(); } }
                        ref={ scrollbarRef as any }
                        style={{ width: '100%', height: '100%', marginBottom: 10 }}>
                        <SectionOrganizer registeredSectionIds={ registeredBlockIds } />
                        <div className={ styles.frameworkTrackGrid }>
                            <InstrumentSidebar
                                instrumentModelIds={ instrumentModelIds }
                                scrollbarRef={ scrollbarRef } />
                            <div
                                ref={ mainBodyDivRef }
                                className={styles.frameworkViewContainer }>
                                <TrackHead scrollerRef={ scrollbarRef } />
                                <TrackHeadSpacer />
                                { registeredBlockIds.map((songBlockModelId : string, index : number) => {
                                    return (
                                    <BlockEditor
                                        key={ 'blockEditor_' + songBlockModelId + '_ ' + index }
                                        songBlockModelId={songBlockModelId}
                                        index={index}
                                        startingMeasureNumber={sumMeasureArrayUpToIndex(accumulatedMeasureCounts, index)}
                                        totalBeatsInProgressions={accumulatedMeasureCounts[index][0]}
                                        numberOfMeasuresInProgressions={accumulatedMeasureCounts[index][1]}
                                        beatNoteType={beatNoteType}
                                        scrollerRef={ scrollbarRef }
                                        isFocused={ layout.sections === 'focused' && index === focusedSection.focusedIndex }
                                        beatsPerMeasure={beatsPerMeasure} />
                                    )
                                })}
                                <EmptyBlockEditor 
                                    startingMeasureNumber={
                                        sumMeasureArrayUpToIndex(accumulatedMeasureCounts, registeredBlockIds.length)
                                    }
                                    totalBeats={ beatsPerMeasure * NUMBER_OF_EMPTY_MEASURES }
                                    numberOfMeasures={ NUMBER_OF_EMPTY_MEASURES }
                                    beatNoteType={beatNoteType}
                                    beatsPerMeasure={beatsPerMeasure}
                                    />
                            </div>
                        </div>
                        </Scrollbar>
                    </div>
                    
                </div>
            </div>
            { layout.inspector === 'docked' && (
                <Routes>
                    <Route path='/*' element={ <ContextEditorGateway /> } />
                </Routes>
            )}
            { layout.inspector === 'sheet' && (
                <InspectorSheet
                    ref={ sheetRoom.ref }
                    open={ isInspectorSheetOpen }
                    height={ inspectorSheetHeight }
                    onHeightChange={ setInspectorSheetHeight }
                    onClose={ closeInspectorSheet }>
                    <FrameworkSelectionContext.Provider value={ sheetSelectionRef.current }>
                        <Routes>
                            <Route path='/*' element={
                                <ContextEditorGateway footer={ <SelectionActions onDone={ closeInspectorSheet } /> } />
                            } />
                        </Routes>
                    </FrameworkSelectionContext.Provider>
                </InspectorSheet>
            )}
        </div>
    </InspectorContext.Provider>
    </InstrumentTrackContext.Provider>
    </ProgressionDraggingContext.Provider>
    </GridSizeContext.Provider>
    </TrackHeadContext.Provider>
    </FrameworkSelectionContext.Provider>
    </DocumentErrorContext.Provider>
    </SectionOrganizerContext.Provider>
    );
});
