'use strict';

import React, { createContext, useContext } from 'react';
import { DetectionUtils } from '../../../utils/DetectionUtils';

/**
 * How the editor lays itself out: the sizes of the track heads, the inspector
 * and the rows, how the beat grid is sized, and which parts are shown. The
 * editor is one tree on any screen; a layout is the data that tells its parts
 * how to place themselves, so a different screen is a different preset of
 * this, not different components. Parts read the one setting they need and
 * never ask what kind of screen they are on.
 *
 * A setting joins this when something reads it.
 */
export interface EditorLayout {
    /**
     * Every section side by side, scrolled through freely; or one section at a
     * time, the one in focus, chosen from a rail of them. Either way the whole
     * song is laid out: a focused section is one the grid is fitted and held to.
     */
    sections : 'all' | 'focused';
    /**
     * Beats drawn at a width that alt+shift and the scroll wheel change; or
     * fitted, so the section in focus fills the width of the lanes.
     */
    zoom : 'free' | 'fit';
    /** How wide a beat is drawn when a song opens, where the zoom is free. */
    initialBeatWidthInPixels : number;
    /** Track heads with their number, volume and controls; or only the instrument's name. */
    trackHeads : 'full' | 'compact';
    /** The column of track heads beside the lanes, which is where the lanes start. */
    trackHeadWidthInPixels : number;
    /** One instrument's row, in the track heads and in every section's grid. */
    rowHeightInPixels : number;
    /**
     * The settings pane docked on the right of the grid, or a sheet that comes up over it when asked for: on a
     * phone on its side, a panel beside it, which the grid narrows for while it is up.
     */
    inspector : 'docked' | 'sheet';
    /** The docked pane's width. */
    inspectorWidthInPixels : number;
    /** Play, loop and the rest in the header, or docked along the bottom. */
    transport : 'header' | 'dock';
    /**
     * Whether the grid can be changed from here: blocks moved, added or
     * deleted, tracks and sections rearranged. Without it the grid still
     * answers a tap on a block, a track or a section title, to select it.
     */
    gridEditing : boolean;
    /** Whether the product tours offer themselves, with their pulsing dots. */
    productTours : boolean;
    /**
     * A mouse, or a finger. A finger gets what it can hit and nothing it can
     * set off by accident: a block is tapped before it can be dragged, its
     * handles are thumb-sized and only on the selected block, undo is a button,
     * and there are no right-click menus, rubber-band selection, or dragging
     * of tracks and chord progressions into a new order.
     */
    input : 'fine' | 'coarse';
    /** What a dragged block's edges land on: any beat, or only bar lines. */
    snap : 'beat' | 'bar';
    /**
     * Whether the song plays on in the background, as it does in a desktop
     * tab; or only in the foreground, so the screen is kept on while it plays
     * or renders audio, and turning the screen off or leaving the page pauses
     * it where it is.
     */
    playback : 'background' | 'foreground';
    /**
     * The pink button that gives every part a new seed. An icon, Generate
     * New Song, that stops a song that is playing and renders the new one
     * for the next play; or a button labelled New take, that plays on into
     * the new take from the playhead and says what it changed, with an Undo.
     */
    reseed : 'generate' | 'newTake';
}

export const DESKTOP_LAYOUT : EditorLayout = {
    sections: 'all',
    zoom: 'free',
    initialBeatWidthInPixels: 20,
    trackHeads: 'full',
    trackHeadWidthInPixels: 280,
    rowHeightInPixels: 48,
    inspector: 'docked',
    inspectorWidthInPixels: 280,
    transport: 'header',
    gridEditing: true,
    productTours: true,
    input: 'fine',
    snap: 'beat',
    playback: 'background',
    reseed: 'generate',
};

/**
 * A phone: one section at a time, fitted to the screen, with the transport
 * under the thumb. A tap on a block, a track or a section brings its settings
 * up in a sheet; a tap on an empty lane adds a block, and a selected block is
 * dragged and stretched a bar at a time.
 */
export const PHONE_LAYOUT : EditorLayout = {
    sections: 'focused',
    zoom: 'fit',
    initialBeatWidthInPixels: 20,
    trackHeads: 'compact',
    trackHeadWidthInPixels: 96,
    rowHeightInPixels: 72,
    inspector: 'sheet',
    inspectorWidthInPixels: 0,
    transport: 'dock',
    gridEditing: true,
    productTours: false,
    input: 'coarse',
    snap: 'bar',
    playback: 'foreground',
    reseed: 'newTake',
};

/** The layout for the screen the editor opens on. */
export function chooseEditorLayout() : EditorLayout {
    return DetectionUtils.isPhone() ? PHONE_LAYOUT : DESKTOP_LAYOUT;
}

export const EditorLayoutContext : React.Context<EditorLayout> = createContext(DESKTOP_LAYOUT);

export function useEditorLayout() : EditorLayout {
    return useContext(EditorLayoutContext);
}

/**
 * The layout's sizes as CSS custom properties, and its choices as data
 * attributes, both set on the editor's root, so its stylesheets read the same
 * layout the code does.
 */
export function editorLayoutAttributes(layout : EditorLayout) : React.HTMLAttributes<HTMLDivElement> & Record<string, unknown> {
    return {
        style: {
            '--editor-track-head-width': `${layout.trackHeadWidthInPixels}px`,
            '--editor-inspector-width': `${layout.inspectorWidthInPixels}px`,
            '--editor-row-height': `${layout.rowHeightInPixels}px`,
        } as React.CSSProperties,
        'data-track-heads': layout.trackHeads,
        'data-transport': layout.transport,
        'data-grid-editing': layout.gridEditing ? 'on' : 'off',
        'data-input': layout.input,
    };
}
