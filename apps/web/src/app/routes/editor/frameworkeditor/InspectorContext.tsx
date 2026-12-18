'use strict';

import { createContext } from 'react';

/** A tab of the inspector: the song's own settings, or those of whatever is selected. */
export type InspectorTab = 'composition' | 'settings';

export interface InspectorContext {
    /**
     * Asks for the inspector to be shown, after a tap has selected something
     * or to open it on a tab. A docked inspector is always shown and ignores
     * the first kind; one that comes up as a sheet opens.
     */
    reveal : (tab? : InspectorTab) => void;
    /** The tab last asked for by name, with when, so asking for the same one again still switches to it. */
    requestedTab : { tab : InspectorTab, at : number } | null;
    /** Whether a sheet is up over the grid. A docked inspector is never up in this sense. */
    isSheetOpen : boolean;
    /** Puts the sheet down and lets go of what it showed, as its close button does. */
    closeSheet : () => void;
};

export const initialInspectorContext : InspectorContext = {
    reveal: () => {},
    requestedTab: null,
    isSheetOpen: false,
    closeSheet: () => {},
};

export const InspectorContext : React.Context<InspectorContext> = createContext(initialInspectorContext);
