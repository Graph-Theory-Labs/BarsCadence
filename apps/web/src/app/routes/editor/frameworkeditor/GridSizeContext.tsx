'use strict';

import { createContext } from 'react';
import { DESKTOP_LAYOUT } from '../layout/EditorLayout';

export interface GridSizeContext {
    beatWidthInPixels : number;
    /** How far from the left of the page the lanes start: pointer positions over the grid are measured from here. */
    trackHeadWidthInPixels : number;
};

const initialContext : GridSizeContext = {
    beatWidthInPixels: DESKTOP_LAYOUT.initialBeatWidthInPixels,
    trackHeadWidthInPixels: DESKTOP_LAYOUT.trackHeadWidthInPixels,
};

export const GridSizeContext : React.Context<GridSizeContext> = createContext(initialContext);
