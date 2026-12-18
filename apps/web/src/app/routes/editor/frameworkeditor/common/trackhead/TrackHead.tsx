'use strict';

import styles from './TrackHead.module.css';

import React, { Fragment, RefObject, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStateRef } from '../../../../contexteditor/common/UseStateRef';
import { GridSizeContext } from '../../GridSizeContext';
import { useEditorStore } from '../../../state/EditorState';
import { TrackHeadContext } from './TrackHeadContext';
import { Scrollbar } from 'react-scrollbars-custom';
import BarsMediaPlayer from '../../../../../mediaplayer/BarsMediaPlayer';
import TrackHeadSymbol from '../../../../../../assets/icons/TrackHeadSymbol.svg';
import { useTempoMap } from '../../../state/UseTempoMap';
import { useLatestRef } from '../../../../contexteditor/common/UseLatestRef';
import { useEditorLayout } from '../../../layout/EditorLayout';
import { markerShiftInPixels, toDevicePixels } from './PlayheadPosition';

const MINIMUM_X_POSITION = 4;
const SCROLL_ZONE_WIDTH = 100;
const SCROLL_SPEED = 10;

/**
 * This is derived by the height of the header (64px) - the height of the track head (9px).
 */
const MINIMUM_TRACK_HEAD_BUFFER = 55;

/**
 * 30 refers to the height of that little sliver at the bottom of the screen where the scrollbar is at.
 */
const MINIMUM_TRACK_HEAD_BOTTOM_BUFFER = 30;

/** How many frames the grid's scroll stays put before the playhead stops following it frame by frame. */
const FOLLOW_STILL_FRAMES = 3;

/** The furthest right the track head goes: the end of the grid's content. */
function getMaxXPosition(scrollState : { contentScrollWidth : number }, trackHeadWidthInPixels : number) : number {
    return scrollState.contentScrollWidth - trackHeadWidthInPixels - 20;
}

export interface TrackHeadProps {
    scrollerRef : RefObject<Scrollbar>;
}

export function TrackHead(props: TrackHeadProps) {
    const trackHeadContext = useContext(TrackHeadContext);
    const { beatWidthInPixels, trackHeadWidthInPixels } = useContext(GridSizeContext);
    const trackHeadWidthRef = useLatestRef(trackHeadWidthInPixels);
    const layout = useEditorLayout();
    // Fitted to the screen, a beat is seldom a whole number of pixels, and a section's beats are narrow, so a
    // playhead moved a whole pixel at a time steps unevenly across them; it moves by the screen's own pixels.
    const movesByDevicePixelsRef = useLatestRef(layout.zoom === 'fit');
    // Held to one section, the grid shows that section's start at the very edge of the lanes.
    const isHeldToSectionRef = useLatestRef(layout.sections === 'focused');

    // Sections can run at their own tempos; the map says where in the song a moment falls.
    const tempoMap = useTempoMap();
    const [isDragging, setIsDragging, isDraggingRef] = useStateRef<boolean>(false);

    const tempoMapRef = useRef(tempoMap);
    const beatWidthInPixelsRef = useRef<number>(beatWidthInPixels);
    const trackHeadElementRef = useRef<HTMLDivElement>(null);
    const markerElementRef = useRef<HTMLDivElement>(null);
    const xPositionRef = useRef<number>(MINIMUM_X_POSITION);
    const mouseXRef = useRef<number>(0);
    const currentTimestampRef = useRef<number>(0);
    const topPaddingRef = useRef<number>(MINIMUM_TRACK_HEAD_BUFFER);
    const bottomPaddingRef = useRef<number>(MINIMUM_TRACK_HEAD_BOTTOM_BUFFER);
    /** The frame a move is waiting on, so a burst of updates draws once. */
    const pendingFrameRef = useRef<number | null>(null);
    /** The frame the playhead next follows the grid's vertical scroll in, while it is scrolling. */
    const followFrameRef = useRef<number | null>(null);
    /** Where the playhead was last drawn, so a frame that would not move it writes nothing. */
    const drawnPositionRef = useRef<{ leftOffset : number; topPadding : number; bottomPadding : number;
        markerShift : number } | null>(null);

    /** Draws the playhead where it now is, at once, writing nothing where it is drawn there already. */
    const drawTrackHead = useCallback(() => {
        if (!trackHeadElementRef.current) {
            return;
        }

        const leftOffset = (xPositionRef.current > MINIMUM_X_POSITION) ? xPositionRef.current : MINIMUM_X_POSITION;
        const topPadding = topPaddingRef.current;
        const bottomPadding = bottomPaddingRef.current;
        // held to a section, the marker is kept clear of the track heads, beside which the lanes start to
        // show at the grid's scroll position
        let markerShift = 0;
        if (isHeldToSectionRef.current) {
            const scrollLeft = props.scrollerRef.current?.scrollerElement?.scrollLeft ?? 0;
            markerShift = markerShiftInPixels(leftOffset - scrollLeft);
        }

        const drawn = drawnPositionRef.current;
        if (drawn && drawn.leftOffset === leftOffset && drawn.topPadding === topPadding
            && drawn.bottomPadding === bottomPadding && drawn.markerShift === markerShift) {
            return;
        }
        drawnPositionRef.current = { leftOffset, topPadding, bottomPadding, markerShift };

        trackHeadElementRef.current.style.height = `calc(100% - ${topPadding + bottomPadding}px)`;
        // On its own layer, where Safari repaints a move it can miss on a layer it shares.
        trackHeadElementRef.current.style.transform = `translate3d(${leftOffset}px, ${topPadding}px, 0)`;
        if (markerElementRef.current) {
            markerElementRef.current.style.transform = markerShift ? `translateX(${markerShift}px)` : '';
        }
    }, []);

    /**
     * The player reports where it is about every 17ms, which does not line up
     * with the frames the browser draws. Writing the position straight from
     * that timer leaves Safari drawing a stale playhead while the song plays
     * on; the writes are batched into the next frame instead, one per frame,
     * and only when the playhead has actually moved.
     */
    const renderTrackHead = useCallback(() => {
        if (pendingFrameRef.current !== null) {
            return;
        }

        pendingFrameRef.current = requestAnimationFrame(() => {
            pendingFrameRef.current = null;
            drawTrackHead();
        });
    }, [drawTrackHead]);

    useEffect(() => {
        return () => {
            if (pendingFrameRef.current !== null) {
                cancelAnimationFrame(pendingFrameRef.current);
                pendingFrameRef.current = null;
            }
            if (followFrameRef.current !== null) {
                cancelAnimationFrame(followFrameRef.current);
                followFrameRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        tempoMapRef.current = tempoMap;
    }, [tempoMap]);


    /**
     * This use effect is to initalize the track head and put it into the correct position
     */
    useEffect(() => {
        renderTrackHead();
    }, []);

    /**
     * This use effect is to ensure that the track head stays in the correct position while scrolling occurs vertically.
     *
     * Held to a section, as on a phone, the playhead is put where the grid's scroll has it in the same frame the
     * grid is drawn at that scroll, rather than a frame or two after, when its head bobbed off the ruler: up out of
     * sight as the sheet's coming up scrolled the grid, and 60 px down into the lanes as it went. It is placed as
     * the grid reports a scroll, and then followed every frame until the scroll is still, after whatever moved the
     * grid in that frame, such as the sheet's glide. The desktop's playhead follows as before.
     */
    useEffect(() => {
        const placeForScroll = (element : HTMLElement) => {
            const scrollTopPositionInPixels = element.scrollTop;

            const topPadding = MINIMUM_TRACK_HEAD_BUFFER + scrollTopPositionInPixels;
            topPaddingRef.current = topPadding;

            let marginBottom = element.scrollHeight - element.clientHeight - scrollTopPositionInPixels;

            if (marginBottom < MINIMUM_TRACK_HEAD_BOTTOM_BUFFER) {
                marginBottom = MINIMUM_TRACK_HEAD_BOTTOM_BUFFER;
            }
            bottomPaddingRef.current = marginBottom;
        };

        const follow = (element : HTMLElement, lastScrollTop : number, stillFrames : number) => {
            followFrameRef.current = requestAnimationFrame(() => {
                placeForScroll(element);
                drawTrackHead();
                const isStill = element.scrollTop === lastScrollTop;
                if (isStill && stillFrames + 1 >= FOLLOW_STILL_FRAMES) {
                    followFrameRef.current = null;
                    return;
                }
                follow(element, element.scrollTop, isStill ? stillFrames + 1 : 0);
            });
        };

        const onScroll = (event : Event) => {
            const typedElement = (event.target as HTMLDivElement);
            if (isHeldToSectionRef.current) {
                placeForScroll(typedElement);
                drawTrackHead();
                if (followFrameRef.current === null) {
                    follow(typedElement, typedElement.scrollTop, 0);
                }
                return;
            }
            requestAnimationFrame(() => {
                placeForScroll(typedElement);
                renderTrackHead();
            });
        }

        props.scrollerRef.current?.scrollerElement?.addEventListener('scroll', onScroll);

        return () => {
            props.scrollerRef.current?.scrollerElement?.removeEventListener('scroll', onScroll);
        }
    }, []);

    const getPixelOffsetFromMilliseconds = useCallback((milliseconds: number) => {
        const beats = tempoMapRef.current.beatAtMs(milliseconds);
        const pixels = beats * beatWidthInPixelsRef.current;
        return movesByDevicePixelsRef.current ? toDevicePixels(pixels, window.devicePixelRatio) : Math.floor(pixels);
    }, []);

    const getMillisecondsFromPixelOffset = useCallback((pixels: number) => {
        const beats = pixels / beatWidthInPixelsRef.current;
        const milliseconds = tempoMapRef.current.msAtBeat(beats);
        return Math.floor(milliseconds);
    }, []);

    /**
     * A beat drawn wider or narrower moves every moment in the song, so the
     * playhead is put back where its own time now falls: worked out before the
     * page is painted at the new width, and drawn in the frame that paints it,
     * not left a frame or two where its time fell at the old one.
     */
    useLayoutEffect(() => {
        beatWidthInPixelsRef.current = beatWidthInPixels;
        xPositionRef.current = getPixelOffsetFromMilliseconds(currentTimestampRef.current) + MINIMUM_X_POSITION;
        renderTrackHead();
    }, [beatWidthInPixels]);

    trackHeadContext.getTimestamp = useCallback(() => currentTimestampRef.current, []);

    trackHeadContext.seekToTimestamp = useCallback((timestamp : number) => {
        // The playhead's own record of where it is, which a skip by bars counts from.
        currentTimestampRef.current = timestamp;
        const pixels = getPixelOffsetFromMilliseconds(timestamp);
        xPositionRef.current = pixels + MINIMUM_X_POSITION;
        renderTrackHead();
    }, [getPixelOffsetFromMilliseconds, renderTrackHead]);

    trackHeadContext.seekByBeats = useCallback((beats : number) => {
        // A bar is as long as the tempo of the section it is in, so the move is worked out in beats.
        const targetBeat = tempoMapRef.current.beatAtMs(currentTimestampRef.current) + beats;
        let newTimestamp = Math.max(0, tempoMapRef.current.msAtBeat(Math.max(0, targetBeat)));

        // stop at the right edge of the content, the same place a drag stops; a scroller that has not
        // measured its content (a hidden page) has no edge to stop at
        const scrollState = props.scrollerRef.current?.getScrollState();
        if (scrollState && getMaxXPosition(scrollState, trackHeadWidthRef.current) > MINIMUM_X_POSITION) {
            const maxTimestamp = getMillisecondsFromPixelOffset(getMaxXPosition(scrollState, trackHeadWidthRef.current) - MINIMUM_X_POSITION);
            newTimestamp = Math.min(newTimestamp, maxTimestamp);
        }

        currentTimestampRef.current = newTimestamp;
        const pixels = getPixelOffsetFromMilliseconds(newTimestamp);
        xPositionRef.current = pixels + MINIMUM_X_POSITION;
        BarsMediaPlayer.seekToTimestamp(newTimestamp);
        renderTrackHead();
        return newTimestamp;
    }, [getPixelOffsetFromMilliseconds, getMillisecondsFromPixelOffset, renderTrackHead]);

    const triggerScroll = () => {
        if (!props.scrollerRef.current) {
            return;
        }

        requestAnimationFrame(() => {
            if (!props.scrollerRef.current) {
                return;
            }

            const scrollState = props.scrollerRef.current.getScrollState();
            const scrollWidth = scrollState.clientWidth - trackHeadWidthRef.current;

            // this check is to ensure that the track head doesn't go below the minimum x position (that spacer area on the left)
            let absoluteLeftOffset = mouseXRef.current - trackHeadWidthRef.current + scrollState.scrollLeft;
            if (absoluteLeftOffset < MINIMUM_X_POSITION && !scrollState.scrollLeft) {
                absoluteLeftOffset = MINIMUM_X_POSITION;
            }

            // this check is to ensure that the track head doesn't go past the left edge of the screen
            const minLeftOffset = scrollState.scrollLeft;
            if (absoluteLeftOffset < minLeftOffset && scrollState.scrollLeft > 0) {
                absoluteLeftOffset = minLeftOffset;
            }

            // this check is to ensure that the track head doesn't go past the right edge of the screen
            const maxLeftOffset = scrollState.clientWidth + scrollState.scrollLeft - trackHeadWidthRef.current;
            if (absoluteLeftOffset > maxLeftOffset) {
                absoluteLeftOffset = maxLeftOffset;
            }

            // this check is to ensure that the track head doesn't go past the right edge of the content
            const MAX_X_POSITION = getMaxXPosition(scrollState, trackHeadWidthRef.current);
            if (absoluteLeftOffset >= MAX_X_POSITION) {
                absoluteLeftOffset = MAX_X_POSITION;
            }

            if (xPositionRef.current !== absoluteLeftOffset) {
                xPositionRef.current = absoluteLeftOffset;
            }

            renderTrackHead();

            if (mouseXRef.current + SCROLL_ZONE_WIDTH >= scrollWidth + trackHeadWidthRef.current) {
                props.scrollerRef.current.scrollTo(
                    scrollState.scrollLeft + SCROLL_SPEED, scrollState.scrollTop);
                if (isDraggingRef.current) {
                    triggerScroll();
                }
            } else if (mouseXRef.current - SCROLL_ZONE_WIDTH <= trackHeadWidthRef.current) {
                props.scrollerRef.current.scrollTo(
                    scrollState.scrollLeft - SCROLL_SPEED, scrollState.scrollTop);
                if (isDraggingRef.current) {
                    triggerScroll();
                }
            }
        });
    }

    const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement, MouseEvent>) => {
        if (e.button !== 0) {
            return;
        }

        setIsDragging(true);
    }, [setIsDragging]);

    const handleMouseUp = useCallback(() => {
        if (!isDraggingRef.current) {
            return;
        }

        const timeOffsetInPixels = xPositionRef.current - MINIMUM_X_POSITION;
        const timeOffsetInMilliseconds = getMillisecondsFromPixelOffset(timeOffsetInPixels);

        currentTimestampRef.current = timeOffsetInMilliseconds;
        BarsMediaPlayer.seekToTimestamp(timeOffsetInMilliseconds);

        setIsDragging(false);
    }, [getMillisecondsFromPixelOffset, setIsDragging]);

    const handleMouseMove = useCallback((e: MouseEvent) => {
        if (isDraggingRef.current) {
            mouseXRef.current = e.clientX;
            triggerScroll();
        }
    }, [triggerScroll]);

    useEffect(() => {
        if (isDraggingRef.current) {
             // of these should only attach if there is a drag in progress.
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
            // a release outside the window never sends mouseup, so losing focus ends the drag too
            window.addEventListener('blur', handleMouseUp);

            return () => {
                window.removeEventListener('mousemove', handleMouseMove);
                window.removeEventListener('mouseup', handleMouseUp);
                window.removeEventListener('blur', handleMouseUp);
            };
        
        }
    }, [handleMouseMove, handleMouseUp]);

    useEffect(() => {
        const onTimestampChanged = (event : any, playerId : string, timestamp: number) => {
            if (!isDraggingRef.current && playerId === 'MAIN_EDITOR') {
                const pixels = getPixelOffsetFromMilliseconds(timestamp);
                xPositionRef.current = pixels + MINIMUM_X_POSITION;
                currentTimestampRef.current = timestamp;

                if (trackHeadElementRef.current) {
                    renderTrackHead();
                }
            }
        }

        const removeListener = BarsMediaPlayer.onTimestampChanged(onTimestampChanged);
    
        return () => {
            removeListener();
        };
    }, []);

    /*
     * The overlay covers the whole editor while a drag is in progress, so a drag that never ends would leave
     * the app stuck behind it. Releasing the button or the window losing focus both end the drag.
     */
    return (
    <Fragment>
         <div
            className={ styles.trackInteractionOverlay }
            style={{ 
                display: isDragging ? 'block' : 'none',
                zIndex: isDragging ? 30 : -1,
            }}  />
        <div
            className={ styles.trackHeadContainer }
            ref={ trackHeadElementRef }
            style={{
                zIndex: isDragging ? 32 : 2,
            }}
            onMouseDown={ handleMouseDown }>
            <div className={ styles.stickyTrackHeader } ref={ markerElementRef }>
                <TrackHeadSymbol />
            </div>
            <div className={ styles.trackHeadStem }>
                <div className={ styles.trackHeadStemInner } />
            </div>
        </div>
    </Fragment>
    );
}