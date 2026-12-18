'use strict';

import { createContext, Dispatch, SetStateAction } from 'react';

export interface FrameworkSelectionContext {
    selectedSongBlockIds : string[];
    setSelectedSongBlockIds : Dispatch<SetStateAction<string[]>>;
    selectedIntentIds : string[];
    setSelectedIntentIds : Dispatch<SetStateAction<string[]>>;
    selectedInstrumentIds : string[];
    setSelectedInstrumentIds : Dispatch<SetStateAction<string[]>>;
    isShiftPressed : boolean;
};

const initialContext : FrameworkSelectionContext = {
    selectedSongBlockIds: [],
    setSelectedSongBlockIds: () => {},
    selectedIntentIds: [],
    setSelectedIntentIds: () => {},
    selectedInstrumentIds: [],
    setSelectedInstrumentIds: () => {},
    isShiftPressed: false,
};

export const FrameworkSelectionContext : React.Context<FrameworkSelectionContext> = createContext(initialContext);
