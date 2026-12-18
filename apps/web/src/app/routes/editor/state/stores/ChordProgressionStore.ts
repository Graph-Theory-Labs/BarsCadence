'use strict';

import { ChordProgressionModel } from '@barscadence/barsdatamodels';
import { InternalEditorStore } from '../EditorState';

export interface ChordProgressionStore {
    chordProgressions : ChordProgressionModel[];
    getChordProgressionById : (chordProgressionId : string) => ChordProgressionModel | null;
    addChordProgression : (newChordProgressionModel : ChordProgressionModel) => void;
    deleteChordProgressionById : (chordProgressionId : string) => void;
}

export const createChordProgressionStoreSlice : (initialChordProgressions : ChordProgressionModel[], 
    set : any, get : any) => ChordProgressionStore = (initialChordProgressions, 
        set, get) => {
    return {
        chordProgressions: initialChordProgressions,
        getChordProgressionById: (chordProgressionId : string) => {
            let chordProgressions : ChordProgressionModel[] = get().chordProgressions;
            for (let chordProgression of chordProgressions) {
                if (chordProgression.chordProgressionId === chordProgressionId) {
                    return chordProgression;
                }
            }

            return null;
        },
        deleteChordProgressionById: (chordProgressionId : string) => set((state : InternalEditorStore) => {
            for (let i = 0; i < state.chordProgressions.length; i++) {
                if (state.chordProgressions[i].chordProgressionId === chordProgressionId) {
                    state.chordProgressions.splice(i, 1);
                    break;
                }
            }

            state.songFramework.chordProgressions = state.songFramework.chordProgressions.filter((id : string) => id !== chordProgressionId);

            for (let songBlockModel of state.songBlocks) {
                songBlockModel.progressionIds = songBlockModel.progressionIds.filter((id : string) => id !== chordProgressionId);
            }

            return state;
        }),
        addChordProgression: (newChordProgressionModel : ChordProgressionModel) => set((state : InternalEditorStore) => {
            if (get().getChordProgressionById(newChordProgressionModel.chordProgressionId) !== null) {
                return state;
            }

            const chordProgressionModel : ChordProgressionModel = { ...newChordProgressionModel };

            state.chordProgressions.push(chordProgressionModel);
            state.songFramework.chordProgressions.push(chordProgressionModel.chordProgressionId);
            return state;
        })
    }
};
