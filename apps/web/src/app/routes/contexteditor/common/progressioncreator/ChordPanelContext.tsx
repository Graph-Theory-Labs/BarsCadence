'use strict';

import { ChordModel } from '@barscadence/barsdatamodels';
import { createContext } from 'react';

export const EMPTY_CHORD_MODEL : ChordModel = {
    chordType: '',
    duration: [],
    rootNote: '',
    tonicNote: ''
}

export interface ChordPanelContext {
    selectedIndex : number;
    setSelectedIndex : React.Dispatch<React.SetStateAction<number>>;
    updateChordProgressionModel : (index : number, chordModel : ChordModel | null) => void;
};

const initialContext : ChordPanelContext = {
    selectedIndex: -1,
    setSelectedIndex: () => {},
    updateChordProgressionModel: () => {}
};

export const ChordPanelContext : React.Context<ChordPanelContext> = createContext(initialContext);
