'use strict';

import { createContext } from 'react';

export interface BatchSelectionState {
    instrumentIds : string[];
    setInstrumentIds : (instrumentIds : string[]) => void;
};

const initialContext : BatchSelectionState = {
    instrumentIds : [],
    setInstrumentIds : (instrumentIds : string[]) => {}
};

export const BatchSelectionContext : React.Context<BatchSelectionState> = createContext(initialContext);