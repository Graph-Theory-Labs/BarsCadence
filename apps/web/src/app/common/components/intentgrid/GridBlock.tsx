'use strict';

import styles from './GridBlock.module.css';

import React, { RefObject, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BaseIntentBlockModel, HashingUtils, MusicIntent, SongBlockModel } from '@barscadence/barsdatamodels';
import { FrameworkSelectionContext } from '../../../routes/editor/frameworkeditor/FrameworkSelectionContext';
import { GridSizeContext } from '../../../routes/editor/frameworkeditor/GridSizeContext';
import { useContextMenu } from 'react-contexify';
import { ActionContextMenu } from '../actions/ActionContextMenu';
import { useEditorStore } from '../../../routes/editor/state/EditorState';
import { useStateRef } from '../../../routes/contexteditor/common/UseStateRef';
import Scrollbar from 'react-scrollbars-custom';
import { ScrollState } from 'react-scrollbars-custom/dist/types/types';
import ArrowReloadHorizontal2 from '../../../../assets/icons/ArrowReloadHorizontal2.svg';
import { IntentDraggingContext } from '../../../routes/editor/blockeditor/IntentDraggingContext';
import { TutorialContext } from '../../../tutorials/TutorialContext';
import Joyride, { Callback, Step, TooltipRenderProps } from 'react-joyride';
import { BarsProductTooltip } from '../producttour/BarsProductTour';
import { PulsingDot } from '../pulsingdot/PulsingDot';
import * as UUID from 'uuid';
import { IntentStateContext } from '../../../routes/editor/frameworkeditor/IntentStateContext';
import { ObjectUtils } from '../../../utils/ObjectUtils';
import { usePointerDrag } from '../../../utils/UsePointerDrag';
import { useIntentBlockActions } from '../../../routes/editor/actions/UseIntentActions';
import { InspectorContext } from '../../../routes/editor/frameworkeditor/InspectorContext';
import { anchorColumn, DragLimits, moveBlock, pointerColumn, resizeLeftEdge, resizeRightEdge, snapToUnit } from './GridDragMath';
import { useEditorLayout } from '../../../routes/editor/layout/EditorLayout';

const MIN_WIDTH_IN_BEATS = 1;
// How far a finger can travel between landing and lifting for it still to be a tap.
const TAP_SLOP_IN_PIXELS = 10;
// The narrowest block whose grips fit inside it with a fingertip's width of block left between them to drag by.
const ROOM_FOR_GRIPS_IN_PIXELS = 82;

/**
 * A press on a block never selects text or moves focus. Drags start from the
 * pointerdown before this, which leaves the mouse's own mousedown to cancel.
 */
function preventMouseDefault(event : React.MouseEvent) {
    event.preventDefault();
}

export interface GridBlockProps {
    intentBlockModelId : string;
    songBlockModelId : string;
    timeSignature : string;
    /** The section's length in columns: no block reaches past its end. */
    sectionLengthInColumns : number;
    multiplier : number;
    startingSectionMeasure : number;
    attemptUpdateIntentBlock : (updatedIntentBlock : BaseIntentBlockModel) => void;
    scrollerRef : RefObject<Scrollbar>;
    restrictedBoundaries : number[][];
    isTutorialEligible : boolean;
    index : number;
}

const INTENT_MODIFICATION_TUTORIAL_STATUS = 'intentModificationTutorial';

export const GridBlock = (props : GridBlockProps) => {
    const MENU_ID = 'menu_' + props.intentBlockModelId;

    const { show, hideAll } = useContextMenu({
        id: MENU_ID,
    });

    const getIntentBlockById = useEditorStore(state => state.getIntentBlockById);
    const intentBlockModel = getIntentBlockById(props.songBlockModelId, props.intentBlockModelId) as BaseIntentBlockModel;

    const { selectedIntentIds, setSelectedIntentIds, setSelectedInstrumentIds, setSelectedSongBlockIds, isShiftPressed } = useContext(FrameworkSelectionContext);
    const { setIsDragging } = useContext(IntentDraggingContext);
    const { getTutorialStatus, setTutorialStatus } = useContext(TutorialContext);
    const { renderedSvgs } = useContext(IntentStateContext);
    const { reveal } = useContext(InspectorContext);
    const layout = useEditorLayout();
    const isCoarse = layout.input === 'coarse';
    const isSelected = selectedIntentIds.includes(props.intentBlockModelId);

    const intentHash = useMemo(() => ObjectUtils.toHash(intentBlockModel), [intentBlockModel]);
    const [currentIntentHash, setCurrentIntentHash] = useState<string>(intentHash);

    const intentElementId = useMemo(() => {
        return UUID.v4();
    }, []);

    const intentActions = useIntentBlockActions(props.songBlockModelId, props.intentBlockModelId);

    const { beatWidthInPixels, trackHeadWidthInPixels } = useContext(GridSizeContext);
    const beatWidthInPixelsRef = useRef<number>(beatWidthInPixels);

    const dragAnchorPointRef = useRef<number>(0);
    const intentBlockElementRef = useRef<HTMLDivElement>(null);
    const startPointerDrag = usePointerDrag();
    // where a finger came down on this block, until the tap it may be ends
    const tapStartRef = useRef<{ x : number, y : number } | null>(null);
    const [isBlockDragging, setIsBlockDragging] = useState<boolean>(false);

    const beatsPerMeasure = useMemo(() => {
        return parseInt(props.timeSignature.split('/')[0]);
    }, [props.timeSignature]);
    // Where the layout snaps to bars, a drag moves an edge a whole bar at a time.
    const snapUnit = layout.snap === 'bar' ? beatsPerMeasure : 1;

    const [leftPosition, setLeftPosition, leftPositionRef] = useStateRef(intentBlockModel.startingEightNoteNumber / props.multiplier);
    const [rightPosition, setRightPosition, rightPositionRef] = useStateRef((intentBlockModel.startingEightNoteNumber / props.multiplier)
        + (intentBlockModel.durationInEightNotes / props.multiplier));

    const lastValidLeftPositionRef = useRef<number>(leftPosition);
    const lastValidRightPositionRef = useRef<number>(rightPosition);
    const isValidDropSpotRef = useRef<boolean>(true);

    const [selectionStyle, setSelectionStyle] = useState<string>('');
    const [shouldShowIntentModificationTutorial, setShouldShowIntentModificationTutorial] = useState<boolean>(
        !getTutorialStatus(INTENT_MODIFICATION_TUTORIAL_STATUS) && props.isTutorialEligible);
    const [showTutorial, setShowTutorial] = useState(false);

    const [svgContent, setSvgContent] = useState<string>(renderedSvgs[props.intentBlockModelId] || '');

    const [showSvgContent, setShowSvgContent] = useState<boolean>(svgContent !== '');

    useEffect(() => {    
        if (!props.isTutorialEligible) {
            setShouldShowIntentModificationTutorial(false);
        } else {
            setShouldShowIntentModificationTutorial(!getTutorialStatus(INTENT_MODIFICATION_TUTORIAL_STATUS));
        }
    
    }, [props.isTutorialEligible]);

    useEffect(() => {
        if (renderedSvgs[props.intentBlockModelId]) {
            const svg = renderedSvgs[props.intentBlockModelId];

            if (svg.length > 0) {
                setSvgContent(svg);
                setShowSvgContent(true);
            }
        }
    }, [renderedSvgs, props.intentBlockModelId]);

    useEffect(() => {
        const newHash = ObjectUtils.toHash(intentBlockModel);
        
        if (newHash != currentIntentHash) {
            setCurrentIntentHash(newHash);
            setShowSvgContent(false);
        } else {
            if (svgContent.length === 0) {
                return;
            }

            setShowSvgContent(true);
        }
    }, [intentHash]);

    const joyrideState : Step[] = useMemo(() => {
        return [
            {
                target: `${'#intent_' + intentElementId}`,
                title: 'Intents',
                content: `This is an Intent. Intents represent the musical ideas that make up a song.
                          Intents can be melodies, rhythms, harmonies, counterpoints, and more!`,
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#intent_' + intentElementId}`,
                title: 'Intent Tracks',
                content: `Intents can be placed directly onto an instrument track. You can place Intents
                          by double clicking anywhere on a track.`,
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#intent_' + intentElementId}`,
                title: 'Opening the Intent Editor',
                content: `Clicking on an Intent will open the Intent Editor on the right sidebar.
                          Here you can modify the Intent's properties.`,
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#intent_right_drag_' + intentElementId}`,
                title: 'Changing an Intent\'s Duration',
                content: `You can change the duration of an Intent by dragging its handles,
                          which can be found on the left and right side of an Intent block.`,
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#intent_' + intentElementId}`,
                title: 'Repositioning an Intent',
                content: `You can reposition an Intent by dragging the block.
                          Take note of the grid lines and chords to help you align your Intents.`,
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#intent_' + intentElementId}`,
                title: 'Deleting an Intent',
                content: `You can delete an Intent by either pressing the Delete key on your keyboard,
                          or by right clicking on the Intent and selecting 'Delete Intent'.`,
                disableBeacon: true,
                placement: 'right-start',
            },
        ];
    }, [intentBlockModel.intentBlockId, intentElementId]);

    /*
     * A finger's grips sit just inside the selected block's edges, with the name moved clear of the left one. On
     * a block too narrow to leave anything between them to drag it by, they hang outside its edges instead, but
     * not at the edge of the section, where outside is off the lanes. A grip that could do nothing is left off:
     * the one at the section's edge of a block as short as a block can be, which can neither grow past the edge
     * nor shrink. The grips go by where the block is, not where a drag has it for now, so a grip stays under the
     * finger that holds it.
     */
    const isHoldingGrips = isCoarse && isSelected;
    const blockStartColumn = intentBlockModel.startingEightNoteNumber / props.multiplier;
    const blockEndColumn = blockStartColumn + intentBlockModel.durationInEightNotes / props.multiplier;
    const isShortest = blockEndColumn - blockStartColumn <= Math.max(MIN_WIDTH_IN_BEATS, snapUnit);
    const isTooNarrowForGrips = (blockEndColumn - blockStartColumn) * beatWidthInPixels < ROOM_FOR_GRIPS_IN_PIXELS;
    const atSectionStart = blockStartColumn <= 0;
    const atSectionEnd = blockEndColumn >= props.sectionLengthInColumns;
    const showsLeftGrip = !isCoarse || (isSelected && !(atSectionStart && isShortest));
    const showsRightGrip = !isCoarse || (isSelected && !(atSectionEnd && isShortest));
    const leftGripOutside = isTooNarrowForGrips && !atSectionStart;
    const rightGripOutside = isTooNarrowForGrips && !atSectionEnd;

    const displayName = useMemo(() => {
        if (intentBlockModel.type === MusicIntent.LEAD) {
            return 'Melody';
        } else if (intentBlockModel.type === MusicIntent.RHYTHM) {
            return 'Rhythm';
        } else if (intentBlockModel.type === MusicIntent.DRUM_KIT) {
            return 'Drum Kit';
        } else {
            return 'Unknown';
        }
    }, [intentBlockModel.type]);

    /**
     * If an element is clicked, apply the selection css style to it
     */
    useEffect(() => {
        if (selectedIntentIds.includes(props.intentBlockModelId)) {
            setSelectionStyle('selected');
        } else {
            setSelectionStyle('');
        }
    }, [selectedIntentIds, props.intentBlockModelId]);

    /**
     * If the position of this intent is updated outside the scope of this intent
     */
    useEffect(() => {
        const oldLeftValue = intentBlockModel.startingEightNoteNumber / props.multiplier;
        const oldRightValue = (intentBlockModel.startingEightNoteNumber / props.multiplier)
        + (intentBlockModel.durationInEightNotes / props.multiplier);

        setLeftPosition(oldLeftValue);
        setRightPosition(oldRightValue);
    }, [intentBlockModel.startingEightNoteNumber, intentBlockModel.durationInEightNotes, props.multiplier]);

    const [wrapperClass, setWrapperClass] = useState(styles.blockElementContainer);

    /**
     * ensure that the beat width ref is updated when the beat width changes
     */
    useEffect(() => {
        beatWidthInPixelsRef.current = beatWidthInPixels;
    }, [beatWidthInPixels]);

    /**
     * Method for opening the context menu
     */
    const displayMenu = useCallback((event : React.MouseEvent) => {
        // The block's menu answers this right-click; left to bubble, the grid under it opens its own menu in
        // this one's place and takes the block out of the selection.
        event.stopPropagation();

        if (!selectedIntentIds.includes(intentBlockModel.intentBlockId)) {
            setSelectedSongBlockIds([props.songBlockModelId]);
            setSelectedIntentIds([intentBlockModel.intentBlockId]);
            setSelectedInstrumentIds([]);
        }

        show({
            event,
        });
    }, [show, props.songBlockModelId, selectedIntentIds, setSelectedSongBlockIds,
        setSelectedIntentIds, setSelectedInstrumentIds]);
    
    /**
     * Resets the position of the intent block to the original position in the scenario
     * where the attempted update was rejected.
     */
    const resetIntentPosition = useCallback(() => {
        const oldLeftValue = intentBlockModel.startingEightNoteNumber / props.multiplier;
        const oldRightValue = (intentBlockModel.startingEightNoteNumber / props.multiplier)
            + (intentBlockModel.durationInEightNotes / props.multiplier);

        setLeftPosition(prevValue => { return oldLeftValue });
        setRightPosition(prevValue => { return oldRightValue });
    }, [setLeftPosition, setRightPosition, intentBlockModel.startingEightNoteNumber,
        intentBlockModel.durationInEightNotes, props.multiplier, leftPosition, rightPosition]);

    const dragLimits : DragLimits = useMemo(() => ({
        multiplier: props.multiplier,
        sectionLengthInColumns: props.sectionLengthInColumns,
        restrictedBoundaries: props.restrictedBoundaries,
        index: props.index,
        minWidthInColumns: Math.max(MIN_WIDTH_IN_BEATS, snapUnit),
    }), [props.multiplier, props.sectionLengthInColumns, props.restrictedBoundaries, props.index, snapUnit]);

    /**
     * The column under the pointer, counted from the start of this block's section
     */
    const columnAt = useCallback((event : PointerEvent) : number => {
        const scrollState = props.scrollerRef?.current?.getScrollState() as ScrollState;

        return pointerColumn({
            clientX: event.clientX,
            laneOriginX: trackHeadWidthInPixels,
            scrollLeft: scrollState.scrollLeft,
            sectionOffset: beatsPerMeasure * props.startingSectionMeasure * beatWidthInPixelsRef.current,
            beatWidthInPixels: beatWidthInPixelsRef.current,
        });
    }, [props.scrollerRef, trackHeadWidthInPixels, beatsPerMeasure, props.startingSectionMeasure]);

    /**
     * Handles the dragging of the left side of the intent block
     */
    const handleLeftDragTick = useCallback((event : PointerEvent) => {
        const left = resizeLeftEdge(snapToUnit(columnAt(event), snapUnit), { left: leftPositionRef.current, right: rightPositionRef.current }, dragLimits);
        if (left === null) {
            return;
        }

        setLeftPosition(left);
        leftPositionRef.current = left;
    }, [columnAt, dragLimits, setLeftPosition, snapUnit]);

    /**
     * Handles the dragging of the center of the intent block
     */
    const handleCenterDragTick = useCallback((event : PointerEvent) => {
        // the block's left edge lands on the snap, with the pointer still where it took hold
        const anchor = dragAnchorPointRef.current;
        const column = snapToUnit(columnAt(event) - anchor, snapUnit) + anchor;
        const moved = moveBlock(column, anchor, { left: leftPositionRef.current, right: rightPositionRef.current }, dragLimits);
        if (!moved) {
            return;
        }

        const containsDraggingClass = intentBlockElementRef.current?.classList.contains(styles.blockElementDragging);

        if (!moved.overlaps) {
            isValidDropSpotRef.current = true;

            if (containsDraggingClass) {
                intentBlockElementRef.current?.classList.remove(styles.blockElementDragging);
            }

            lastValidLeftPositionRef.current = moved.left;
            lastValidRightPositionRef.current = moved.right;
        } else {
            isValidDropSpotRef.current = false;

            if (!containsDraggingClass) {
                intentBlockElementRef.current?.classList.add(styles.blockElementDragging);
            }
        }

        setLeftPosition(moved.left);
        leftPositionRef.current = moved.left;

        setRightPosition(moved.right);
        rightPositionRef.current = moved.right;
    }, [columnAt, dragLimits, setLeftPosition, setRightPosition, snapUnit]);

    /**
     * Handles the dragging of the right side of the intent block
     */
    const handleRightDragTick = useCallback((event : PointerEvent) => {
        const right = resizeRightEdge(snapToUnit(columnAt(event), snapUnit), { left: leftPositionRef.current, right: rightPositionRef.current }, dragLimits);
        if (right === null) {
            return;
        }

        setRightPosition(right);
        rightPositionRef.current = right;
    }, [columnAt, dragLimits, setRightPosition, snapUnit]);

    /**
     * Puts the page back the way it was before the drag, whether it was dropped or cancelled
     */
    const stopDragging = useCallback(() => {
        setIsDragging(false);
        setIsBlockDragging(false);
        document.body.classList.remove(styles.dragging);

        dragAnchorPointRef.current = 0;
    }, [setIsDragging]);

    /**
     * Handles the release at the end of a drag of the intent block
     */
    const onDragUp = useCallback(() => {
        stopDragging();

        if (!isValidDropSpotRef.current) {
            setLeftPosition(lastValidLeftPositionRef.current);
            setRightPosition(lastValidRightPositionRef.current);
            leftPositionRef.current = lastValidLeftPositionRef.current;
            rightPositionRef.current = lastValidRightPositionRef.current;
            isValidDropSpotRef.current = true;

            if (intentBlockElementRef.current?.classList.contains(styles.blockElementDragging)) {
                intentBlockElementRef.current?.classList.remove(styles.blockElementDragging);
            }
        }

        if ((leftPositionRef.current * props.multiplier) !== intentBlockModel.startingEightNoteNumber ||
            (rightPositionRef.current * props.multiplier) !== intentBlockModel.startingEightNoteNumber
                + intentBlockModel.durationInEightNotes) {

            let updatedIntentBlock : BaseIntentBlockModel = {...intentBlockModel};
            updatedIntentBlock.startingEightNoteNumber = leftPositionRef.current * props.multiplier;
            updatedIntentBlock.durationInEightNotes = (rightPositionRef.current - leftPositionRef.current) * props.multiplier;

            try {
                props.attemptUpdateIntentBlock(updatedIntentBlock);
            } catch (error) {
                setWrapperClass(styles.blockElementContainer + " " + styles.errorAnimation);
                // simple timer to let the animation play out before removing the css class

                resetIntentPosition();

                setTimeout(() => {
                    setWrapperClass(styles.blockElementContainer);
                }, 200);
            }
        }
    }, [props.intentBlockModelId, setWrapperClass, stopDragging,
        props.attemptUpdateIntentBlock, props.multiplier, resetIntentPosition]);

    /**
     * When the browser takes the pointer away mid-drag, the block goes back to where it was and nothing is changed
     */
    const onDragCancel = useCallback(() => {
        stopDragging();

        isValidDropSpotRef.current = true;
        intentBlockElementRef.current?.classList.remove(styles.blockElementDragging);
        resetIntentPosition();
    }, [stopDragging, resetIntentPosition]);

    /**
     * Starts a drag of the block, or of one of its edges, with the primary button, finger or pen
     */
    const beginDrag = useCallback((event : React.PointerEvent, move : (event : PointerEvent) => void) => {
        setIsDragging(true);
        setIsBlockDragging(true);
        hideAll();
        document.body.classList.add(styles.dragging);

        startPointerDrag(event, { move, end: onDragUp, cancel: onDragCancel });
    }, [setIsDragging, hideAll, startPointerDrag, onDragUp, onDragCancel]);

    /**
     * Handles the press that starts a drag of the whole intent block
     */
    const onDragCenterDown = useCallback((event : React.PointerEvent) => {
        if (event.button !== 0 || !event.isPrimary) {
            return;
        }
        // a finger takes hold of a block only once a tap has selected it
        if (isCoarse && !isSelected) {
            return;
        }

        const boundingRect = intentBlockElementRef.current?.getBoundingClientRect();
        if (boundingRect) {
            dragAnchorPointRef.current = anchorColumn(event.clientX, boundingRect.left, beatWidthInPixelsRef.current);
        }

        beginDrag(event, handleCenterDragTick);
    }, [beginDrag, handleCenterDragTick, isCoarse, isSelected]);

    /**
     * Handles the press that starts a drag of the right edge of the intent block
     */
    const onDragRightDown = useCallback((event : React.PointerEvent) => {
        if (event.button !== 0 || !event.isPrimary) {
            return;
        }
        // a finger takes hold of a block only once a tap has selected it
        if (isCoarse && !isSelected) {
            return;
        }

        beginDrag(event, handleRightDragTick);
    }, [beginDrag, handleRightDragTick, isCoarse, isSelected]);

    /**
     * Handles the press that starts a drag of the left edge of the intent block
     */
    const onDragLeftDown = useCallback((event : React.PointerEvent) => {
        if (event.button !== 0 || !event.isPrimary) {
            return;
        }
        // a finger takes hold of a block only once a tap has selected it
        if (isCoarse && !isSelected) {
            return;
        }

        beginDrag(event, handleLeftDragTick);
    }, [beginDrag, handleLeftDragTick, isCoarse, isSelected]);

    /**
     * Selects this intent, or adds it to the selection or takes it out with shift held, and brings up its settings
     */
    const selectIntent = useCallback(() => {
        if (!selectedIntentIds.includes(props.intentBlockModelId) && !isShiftPressed) {
            setSelectedSongBlockIds([props.songBlockModelId]);
            setSelectedIntentIds([props.intentBlockModelId]);
            setSelectedInstrumentIds([]);
        } else if (!selectedIntentIds.includes(props.intentBlockModelId) && isShiftPressed) {
            setSelectedIntentIds(prevValue => {
                return [...prevValue, props.intentBlockModelId];
            });
        } else if (selectedIntentIds.includes(props.intentBlockModelId) && isShiftPressed) {
            setSelectedIntentIds(prevValue => {
                return prevValue.filter((value) => {
                    return value !== props.intentBlockModelId;
                });
            });
        } else if (selectedIntentIds.length > 1) {
            setSelectedSongBlockIds([props.songBlockModelId]);
            setSelectedIntentIds([props.intentBlockModelId]);
            setSelectedInstrumentIds([]);
        }

        reveal();
    }, [setSelectedSongBlockIds, setSelectedIntentIds, setSelectedInstrumentIds, props.intentBlockModelId,
        props.songBlockModelId, selectedIntentIds, isShiftPressed, reveal]);

    /**
     * A mouse selects the intent on the press, so the same press can go on to drag it
     */
    const onIntentPointerDown = useCallback((event : React.PointerEvent) => {
        if (event.button !== 0 || !event.isPrimary) {
            return;
        }

        selectIntent();
    }, [selectIntent]);

    /**
     * A finger's press is only noted: whether it was a tap is known when it lifts
     */
    const onIntentTouchDown = useCallback((event : React.PointerEvent) => {
        tapStartRef.current = event.isPrimary ? { x: event.clientX, y: event.clientY } : null;
    }, []);

    /**
     * A finger selects the intent with a tap, once it has lifted. A press that turns into a scroll or a swipe
     * selects nothing, and the sheet the tap brings up arrives after the whole tap has been delivered, so no
     * part of the tap lands on whatever the sheet puts under the finger.
     */
    const onIntentTap = useCallback((event : React.MouseEvent) => {
        const start = tapStartRef.current;
        tapStartRef.current = null;
        if (event.button !== 0 || !start) {
            return;
        }
        if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP_IN_PIXELS) {
            return;
        }

        selectIntent();
    }, [selectIntent]);

    const handleTutorialCallback : Callback = useCallback((data) => {
        if (data.action === 'close') {
            setShowTutorial(false);
        } else if (data.action === 'next' && data.status === 'finished' && data.lifecycle === 'complete') {
            setShouldShowIntentModificationTutorial(false);
            setTutorialStatus(INTENT_MODIFICATION_TUTORIAL_STATUS, true);
        }
    }, []);

    return (
    <div className={ isHoldingGrips ? [wrapperClass, styles.holdingGrips].join(' ') : wrapperClass }
        data-intent-id={props.intentBlockModelId}
        onContextMenu={displayMenu}
        ref={intentBlockElementRef}
        data-selectable
        onPointerDown={ isCoarse ? onIntentTouchDown : onIntentPointerDown }
        onClick={ isCoarse ? onIntentTap : undefined }
        onMouseDown={ preventMouseDefault }
        id={ 'intent_' + intentElementId }
        style={ {
            gridColumnStart: leftPosition + 1,
            gridColumnEnd: rightPosition + 1,
            // a finger on the selected block moves it rather than the page
            touchAction: (isCoarse && isSelected) ? 'none' : undefined,
        } }>
        <Joyride
            steps={joyrideState}
            tooltipComponent={ BarsProductTooltip }
            floaterProps={{
                hideArrow: true,
            }}
            continuous={ true }
            run={ showTutorial }
            callback={ handleTutorialCallback }
            styles={{
                options: {
                    zIndex: 9999,
                }
            }}
            disableScrollParentFix />
        { (shouldShowIntentModificationTutorial && !showTutorial) && (
            <PulsingDot
                onClick={ () => { setShowTutorial(true); } }
                className={ styles.tutorialDot } />
        )}
        <div className={ [styles.intentContainer, styles[intentBlockModel.type], styles[selectionStyle],
            (isHoldingGrips && showsLeftGrip && !leftGripOutside) ? styles.clearOfLeftGrip : ''].join(' ') }>
            { showsLeftGrip && (
                <div
                    id={ 'intent_left_drag_' + intentElementId }
                    className={ isCoarse ? [styles.handleElementContainer, styles.grip, styles.gripLeft,
                        leftGripOutside ? styles.gripOutside : ''].join(' ') : styles.handleElementContainer }
                    onPointerDown={onDragLeftDown}>
                    <div className={ styles.handleElement } />
                </div>
            )}
            <div
                className={ [styles.intentContentsContainer, styles[intentBlockModel.type], styles[selectionStyle]].join(' ')}
                onPointerDown={onDragCenterDown}>
                <div className={ [styles.intentTypeDisplayContainer, styles.barsText].join(' ') }>
                    { displayName }
                </div>
                <div className={ styles.backgroundContainer }>
                        <div className={ styles.background } style={{ opacity: (!showSvgContent || isBlockDragging) ? 0 : 1 }} dangerouslySetInnerHTML={{ __html: svgContent }}></div>
                        { /* until this intent has been rendered (or after it changed), a reload mark stands in for the preview */ }
                        <div className={ styles.placeholder } style={{ opacity: (showSvgContent || isBlockDragging) ? 0 : 1 }}>
                            <ArrowReloadHorizontal2 />
                        </div>
                </div>
            </div>
            { showsRightGrip && (
                <div
                    className={ isCoarse ? [styles.handleElementContainer, styles.grip, styles.gripRight,
                        rightGripOutside ? styles.gripOutside : ''].join(' ') : styles.handleElementContainer }
                    id={ 'intent_right_drag_' + intentElementId }
                    onPointerDown={onDragRightDown}>
                    <div className={ styles.handleElement } />
                </div>
            )}
        </div>
        <ActionContextMenu id={ MENU_ID } actions={ [intentActions.remove] } />
     </div>);
}
