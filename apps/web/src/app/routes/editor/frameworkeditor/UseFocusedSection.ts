'use strict';

import { RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Scrollbar from 'react-scrollbars-custom';
import BarsMediaPlayer from '../../../mediaplayer/BarsMediaPlayer';
import { useTempoMap } from '../state/UseTempoMap';
import { TempoMap } from '../../../utils/MeterUtils';
import { useLatestRef } from '../../contexteditor/common/UseLatestRef';
import { initialTrackHeadContext } from './common/trackhead/TrackHeadContext';

export interface FocusedSectionOptions {
    /** Whether the layout holds the grid to one section at all. */
    enabled : boolean;
    /** Whether the beats are sized so the focused section fills the lanes. */
    fit : boolean;
    /** The arrangement's sections, in order, a section appearing as often as it is played. */
    sectionIds : string[];
    /** How many beats each section in the arrangement spans, in order. */
    sectionBeats : number[];
    trackHeadWidthInPixels : number;
    beatWidthInPixels : number;
    setBeatWidthInPixels : (beatWidthInPixels : number) => void;
    scrollbarRef : RefObject<Scrollbar>;
    /** The element the grid scrolls in, measured for the width the lanes have. */
    gridViewRef : RefObject<HTMLDivElement>;
    /** Called whenever the focus moves to a section, by a choice or by playback, to select it. */
    onFocus : (index : number) => void;
}

/**
 * The one section a focused layout shows. The whole song is still laid out,
 * so the playhead, the ruler and every measurement keep working in song time:
 * the grid is sized so this section fills the lanes, and scrolled and held
 * there. Choosing a section moves the playhead to its start, so play plays it;
 * while the song plays on past its end, the focus follows into the next one.
 * When the arrangement changes under it, reordered in Arrange, or a section
 * added, removed or undone, the focus stays with the section it was on, and
 * where that has moved, or gone, the section it is now on is chosen again,
 * so the playhead and the counter are at its start rather than in another.
 */
export function useFocusedSection(options : FocusedSectionOptions) :
    { focusedIndex : number, choose : (index : number) => void, holdScroll : () => void } {
    const { enabled, fit, sectionIds, sectionBeats, trackHeadWidthInPixels, beatWidthInPixels, setBeatWidthInPixels,
        scrollbarRef, gridViewRef, onFocus } = options;
    const [focusedIndex, setFocusedIndex] = useState<number>(0);
    const [laneWidthInPixels, setLaneWidthInPixels] = useState<number>(0);
    const tempoMap = useTempoMap();
    const tempoMapRef = useLatestRef(tempoMap);
    const sectionBeatsRef = useLatestRef(sectionBeats);
    const focusedIndexRef = useLatestRef(focusedIndex);
    const onFocusRef = useLatestRef(onFocus);
    /** Where the grid is held, sideways: where the focused section meets the track heads. */
    const heldScrollLeftRef = useRef<number | null>(null);

    const choose = useCallback((index : number) => {
        // The seek below reports where it landed to the timestamp listener at once, before React has rendered
        // the new focus and brought the ref up to date; set here, the ref has the listener compare that moment
        // with the section chosen rather than with the one focused before it.
        focusedIndexRef.current = index;
        setFocusedIndex(index);
        onFocusRef.current(index);

        const milliseconds = sectionStartTimestamp(tempoMapRef.current, sectionBeatsRef.current, index);
        BarsMediaPlayer.seekToTimestamp(milliseconds);
        initialTrackHeadContext.seekToTimestamp(milliseconds);
    }, []);

    // The arrangement changed: the focus goes with its section, and is chosen again where that moved it or the
    // section's start, before the grid is painted for it. An arrangement left with no sections leaves the focus
    // at its start with nothing to choose.
    const arrangementRef = useRef<Arrangement>({ ids: sectionIds, beats: sectionBeats });
    useLayoutEffect(() => {
        const before = arrangementRef.current;
        const after = { ids: sectionIds, beats: sectionBeats };
        arrangementRef.current = after;
        if (isSameArrangement(before, after)) {
            return;
        }
        if (after.ids.length === 0) {
            setFocusedIndex(0);
            return;
        }
        const index = refocusAfterArranging(before, after, focusedIndex);
        if (index !== null && enabled) {
            // the section, and its start, as the arrangement now has them, which the refs have only once this is
            // painted
            sectionBeatsRef.current = sectionBeats;
            tempoMapRef.current = tempoMap;
            onFocusRef.current = onFocus;
            choose(index);
        } else if (index !== null) {
            setFocusedIndex(index);
        }
    }, [sectionIds, sectionBeats]);

    // the width the lanes have, beside the track heads: measured before the grid is first painted, so it is
    // painted fitted, and again whenever it changes, as when the screen is turned, and then re-fitted before the
    // browser paints the new width at all, rather than painting it first with the old section's fit
    useLayoutEffect(() => {
        const element = gridViewRef.current;
        if (!enabled || !element) {
            return;
        }
        const measure = () => setLaneWidthInPixels(element.clientWidth - trackHeadWidthInPixels);
        measure();
        const observer = new ResizeObserver(() => flushSync(measure));
        observer.observe(element);
        return () => observer.disconnect();
    }, [enabled, gridViewRef, trackHeadWidthInPixels]);

    // beats wide enough that the section fills the lanes; the section's grid is a pixel wider than its beats.
    // Set before the page is painted, so a new focus, as playback crosses into the next section, is painted
    // only at its own width and scrolled to, never first at the width of the section before it.
    const focusedBeats = sectionBeats[focusedIndex] ?? 0;
    useLayoutEffect(() => {
        if (!enabled || !fit || laneWidthInPixels <= 0 || focusedBeats <= 0) {
            return;
        }
        setBeatWidthInPixels((laneWidthInPixels - 1) / focusedBeats);
    }, [enabled, fit, laneWidthInPixels, focusedBeats, setBeatWidthInPixels]);

    // hold the grid on the section once it is drawn at its width: measured as soon as React has put the new
    // widths in the page, before it is painted, so the grid never shows anywhere else first
    useLayoutEffect(() => {
        if (!enabled) {
            return;
        }
        const scroller = scrollbarRef.current?.scrollerElement;
        const section = scroller?.querySelector<HTMLElement>(`[data-section-index="${focusedIndex}"]`);
        if (!scroller || !section) {
            return;
        }
        const lanesStart = scroller.getBoundingClientRect().left + trackHeadWidthInPixels;
        heldScrollLeftRef.current = scroller.scrollLeft + laidOutLeft(section) - lanesStart;
        scroller.scrollLeft = heldScrollLeftRef.current;
    }, [enabled, focusedIndex, beatWidthInPixels, laneWidthInPixels, trackHeadWidthInPixels, scrollbarRef]);

    // and keep it there, called on every scroll of the grid: nothing else moves it sideways, the scrollbar
    // setting itself up on load included
    const holdScroll = useCallback(() => {
        const scroller = scrollbarRef.current?.scrollerElement;
        const held = heldScrollLeftRef.current;
        if (enabled && scroller && held !== null && Math.abs(scroller.scrollLeft - held) > 0.5) {
            scroller.scrollLeft = held;
        }
    }, [enabled, scrollbarRef]);

    // playback carries the focus into the section it has reached
    useEffect(() => {
        if (!enabled) {
            return;
        }
        return BarsMediaPlayer.onTimestampChanged((event : unknown, playerId : string, timestamp : number) => {
            if (playerId !== 'MAIN_EDITOR') {
                return;
            }
            const beat = tempoMapRef.current.beatAtMs(timestamp);
            const index = sectionAtBeat(sectionBeatsRef.current, beat);
            if (index !== null && index !== focusedIndexRef.current) {
                setFocusedIndex(index);
                onFocusRef.current(index);
            }
        });
    }, [enabled]);

    return { focusedIndex, choose, holdScroll };
}

/** The arrangement as the focus sees it: its sections, in order, and how many beats each spans. */
export interface Arrangement {
    ids : string[];
    beats : number[];
}

export function isSameArrangement(before : Arrangement, after : Arrangement) : boolean {
    return before.ids.length === after.ids.length && before.beats.length === after.beats.length
        && before.ids.every((id, index) => id === after.ids[index])
        && before.beats.every((beats, index) => beats === after.beats[index]);
}

/**
 * Where the focus goes when the arrangement changes from before to after
 * under it: to the section it was on, wherever that is now. With one section
 * taken out or put in, as Arrange and the sheet do and their undos undo, the
 * sections after it move up or down a place, and where the one in focus is
 * the one taken out, the focus goes to the one now at its place, or the last.
 * Reordered, it goes to the same one of the section's plays, where the
 * section is played more than once; and changed in any other way, there too
 * if it can, or else to the same place, or the last. Null where that is the
 * same section in the same place, starting on the same beat, so nothing
 * moves.
 */
export function refocusAfterArranging(before : Arrangement, after : Arrangement, focusedIndex : number) : number | null {
    // with no sections before, the focus was on none, and stays at the first
    if (after.ids.length === 0 || before.ids.length === 0) {
        return null;
    }
    const index = Math.min(followFocus(before.ids, after.ids, focusedIndex), after.ids.length - 1);
    const startOf = (beats : number[], upTo : number) => beats.slice(0, upTo).reduce((sum, each) => sum + each, 0);
    if (index === focusedIndex && after.ids[index] === before.ids[focusedIndex]
        && startOf(after.beats, index) === startOf(before.beats, focusedIndex)) {
        return null;
    }
    return index;
}

/** Where the play at focusedIndex of the arrangement before is in the one after; see refocusAfterArranging. */
function followFocus(before : string[], after : string[], focusedIndex : number) : number {
    const last = after.length - 1;
    let changedAt = 0;
    while (changedAt < before.length && changedAt < after.length && before[changedAt] === after[changedAt]) {
        changedAt++;
    }
    const isSameFrom = (from : number, to : number) => before.length - from === after.length - to
        && before.slice(from).every((id, index) => id === after[to + index]);
    if (before.length === after.length + 1 && isSameFrom(changedAt + 1, changedAt)) {
        return focusedIndex < changedAt ? focusedIndex : (focusedIndex === changedAt ? Math.min(changedAt, last) : focusedIndex - 1);
    }
    if (after.length === before.length + 1 && isSameFrom(changedAt, changedAt + 1)) {
        return focusedIndex < changedAt ? focusedIndex : focusedIndex + 1;
    }
    const id = before[focusedIndex];
    const play = before.slice(0, focusedIndex).filter((other) => other === id).length;
    const plays = after.flatMap((other, index) => other === id ? [index] : []);
    return plays[play] ?? Math.min(focusedIndex, last);
}

/**
 * Where a section is laid out across the screen, leaving out wherever a finger swiping the lanes that hold it has
 * them slid to (useSectionSwipe), as when playback carries the focus on while a finger is part way through a swipe.
 */
function laidOutLeft(section : HTMLElement) : number {
    const transform = section.parentElement ? getComputedStyle(section.parentElement).transform : 'none';
    const slid = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m41 : 0;
    return section.getBoundingClientRect().left - slid;
}

/**
 * The moment the playhead is put at to play a section from its start: rounded up to a whole millisecond, as the
 * player is sought to, since a section seldom starts on one and the millisecond before it is still the section
 * before. Rounded down, a section chosen at 124 bpm opened on the last beat of the one before it.
 */
export function sectionStartTimestamp(tempoMap : TempoMap, sectionBeats : number[], index : number) : number {
    const startBeat = sectionBeats.slice(0, index).reduce((sum, beats) => sum + beats, 0);
    return Math.ceil(tempoMap.msAtBeat(startBeat));
}

/** How far short of a section's start a beat may fall and still count as in it: a moment turned into beats and back is not exact. */
const BEAT_TOLERANCE = 1e-6;

/** Which section in the arrangement a beat of the song falls in, or null past the end. */
export function sectionAtBeat(sectionBeats : number[], beat : number) : number | null {
    let start = 0;
    for (let index = 0; index < sectionBeats.length; index++) {
        if (beat + BEAT_TOLERANCE < start + sectionBeats[index]) {
            return index;
        }
        start += sectionBeats[index];
    }
    return null;
}
