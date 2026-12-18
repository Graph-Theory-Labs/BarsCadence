'use strict';

import { useStore, create } from 'zustand';
import { createJSONStorage, persist, subscribeWithSelector } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { ChordProgressionStore, createChordProgressionStoreSlice } from './stores/ChordProgressionStore';
import { createInstrumentStoreSlice, InstrumentStore } from './stores/InstrumentStore';
import { createSongBlockStoreSlice, SongBlockStore } from './stores/SongBlockStore';
import { createSongFrameworkStoreSlice, SongFrameworkStore } from './stores/SongFrameworkStore';
import { CompositionModel } from '@barscadence/barsdatamodels';
import { useContext } from 'react';
import { FrameworkStoreContext } from '../frameworkeditor/FrameworkStoreContext';
import { LocalCompositions, StoredComposition, MODEL_VERSION } from '../../../storage/LocalCompositions';
import { TemporalState, temporal } from 'zundo';
import { throttledHistory, UNDO_STEP_MILLISECONDS } from './UndoHistory';

export type InternalEditorStore = SongBlockStore & SongFrameworkStore & InstrumentStore & ChordProgressionStore;

const createRootSlice = (initialState : CompositionModel, set : any, get : any) => ({
    ...createInstrumentStoreSlice(initialState.instruments, set, get),
    ...createChordProgressionStoreSlice(initialState.chordProgressions, set, get),
    ...createSongBlockStoreSlice(initialState.songBlocks, set, get),
    ...createSongFrameworkStoreSlice(initialState.songFramework, set, get)
});

export function useEditorStore<T>(
    selector: (state : InternalEditorStore) => T,
    equalityFn?: (left : T, right : T) => boolean): T {
    const store = useContext(FrameworkStoreContext);

    if (!store) {
        throw new Error('Missing EditorStore.Provider in the tree');
    }

    return useStore(store, selector);
}


export function useTemporalStore<T>(
    selector: (state : TemporalState<InternalEditorStore>) => T,
    equalityFn?: (left : T, right : T) => boolean): T {
    const store = useContext(FrameworkStoreContext);

    if (!store) {
        throw new Error('Missing EditorStore.Provider in the tree');
    }

    return useStore(store.temporal, selector);
}

export const createEditorStore = (initialState : StoredComposition) => {
    const store = create<InternalEditorStore>()(persist(temporal(subscribeWithSelector(immer((set, get) => {
        return createRootSlice(initialState.composition as CompositionModel, set, get);
    })), { // zundo state configuration object. see: https://github.com/charkour/zundo
        limit: 50,
        ...throttledHistory<InternalEditorStore>(UNDO_STEP_MILLISECONDS),
    }), { // persist configuration object
        name: 'composition',
        version: MODEL_VERSION,
        storage: createJSONStorage(() => LocalCompositions.storageFor(initialState.compositionId))
    }));

    return store;
}

export type EditorStore = ReturnType<typeof createEditorStore>;
