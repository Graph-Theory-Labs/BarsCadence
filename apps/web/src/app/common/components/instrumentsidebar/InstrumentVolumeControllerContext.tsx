'use strict';

import { Dispatch, SetStateAction, createContext } from 'react';

export interface InstrumentVolumeControllerState {
    activeInstrumentControllerId : string;
    setActiveInstrumentControllerId : Dispatch<SetStateAction<string>>;
};

const initialContext : InstrumentVolumeControllerState = {
    activeInstrumentControllerId : '',
    setActiveInstrumentControllerId : () => {}
};

export const InstrumentVolumeControllerContext : React.Context<InstrumentVolumeControllerState> = createContext(initialContext);