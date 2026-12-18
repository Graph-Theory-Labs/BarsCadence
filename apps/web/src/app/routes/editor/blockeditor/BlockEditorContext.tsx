'use strict';

import { createContext } from 'react';
import { BaseInstrumentModel, InstrumentModel } from '@barscadence/barsdatamodels';

export interface InstrumentContext {
    instrumentModels : BaseInstrumentModel[];
    mutedInstrumentIds : string[];
    setMutedInstrumentIds : React.Dispatch<React.SetStateAction<string[]>>;
};

const initialContext : InstrumentContext = {
    instrumentModels: [],
    mutedInstrumentIds: [],
    setMutedInstrumentIds: () => {}
};

export const InstrumentTrackContext : React.Context<InstrumentContext> = createContext(initialContext);
