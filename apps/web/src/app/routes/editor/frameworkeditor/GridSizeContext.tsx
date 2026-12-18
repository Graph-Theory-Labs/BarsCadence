'use strict';

import { createContext } from 'react';
import { DESKTOP_LAYOUT } from '../layout/EditorLayout';

export interface GridSizeContext {
    beatWidthInPixels : number;
    /** The width of the track heads, the column beside the lanes. */
    trackHeadWidthInPixels : number;
};

const initialContext : GridSizeContext = {
    beatWidthInPixels: DESKTOP_LAYOUT.initialBeatWidthInPixels,
    trackHeadWidthInPixels: DESKTOP_LAYOUT.trackHeadWidthInPixels,
};

export const GridSizeContext : React.Context<GridSizeContext> = createContext(initialContext);
