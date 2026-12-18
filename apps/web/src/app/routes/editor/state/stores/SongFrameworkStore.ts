'use strict';

import { DrumKitMap, SongFrameworkMetadataModel, SongFrameworkModel} from '@barscadence/barsdatamodels';
import { InternalEditorStore } from '../EditorState';
import { rescaleSong } from '../../../../utils/MeterUtils';

export interface SongFrameworkStore {
    songFramework : SongFrameworkModel;
    linkInstrumentToFramework : (state : InternalEditorStore, instrumentId : string) => void;
    unlinkInstrumentFromFramework : (state : InternalEditorStore, instrumentId : string) => void;
    setSongBlockIds : (songBlockIds : string[]) => void;
    /** Merges the fields given into the song's metadata. */
    updateMetadata : (songCompositionMetadata : Partial<SongFrameworkMetadataModel>) => void;
    /** Moves the song into another meter bar for bar, chords and blocks with it, as one undoable change. */
    changeTimeSignature : (timeSignature : string) => void;
    updateSongFramework : (songCompositionMetadata : SongFrameworkModel) => void;
    setInstrumentIds : (instrumentIds : string[]) => void;
    addDrumKitMap : (drumKitMapId : string, drumKitMap : DrumKitMap) => void;
    deleteDrumKitMapById : (drumKitMapId : string) => void;
    updateDrumKitMapById : (drumKitMapId : string, drumKitMap : DrumKitMap) => void;
    getDrumKitMapById : (drumKitMapId : string) => DrumKitMap | undefined;
}

export const createSongFrameworkStoreSlice : (initialCompositionState : SongFrameworkModel, set : any, 
    get : any) => SongFrameworkStore = (initialCompositionState : any, set, get) => {

    return {
        songFramework: initialCompositionState,
        linkInstrumentToFramework(state, instrumentId : string) {
            state.songFramework.instrumentIds.push(instrumentId);
            return state;
        },
        unlinkInstrumentFromFramework(state, instrumentId : string) {
            if (state.songFramework.instrumentIds.includes(instrumentId)) {
                state.songFramework.instrumentIds.splice(state.songFramework.instrumentIds.indexOf(instrumentId), 1);
            }
    
            return state;
        },
        setSongBlockIds(songBlockIds : string[]) {
            set((state : InternalEditorStore) => {
                state.songFramework.songBlockIds = songBlockIds;
                return state;
            });
        },
        setInstrumentIds(instrumentIds : string[]) {
            set((state : InternalEditorStore) => {
                state.songFramework.instrumentIds = instrumentIds;

                const newInstrumentArray = [];
                for (const instrumentId of instrumentIds) {
                    for (const instrument of state.instruments) {
                        if (instrument.instrumentId === instrumentId) {
                            newInstrumentArray.push(instrument);
                            break;
                        }
                    }
                }
            
                state.instruments = newInstrumentArray;
                return state;
            });
        },
        updateMetadata(songCompositionMetadata : Partial<SongFrameworkMetadataModel>) {
            set((state : InternalEditorStore) => {
                state.songFramework.songFrameworkMetadata = Object.assign(
                    {}, state.songFramework.songFrameworkMetadata, songCompositionMetadata);
                return state;
            });
        },
        changeTimeSignature(timeSignature : string) {
            const { songFramework, chordProgressions, songBlocks } = get() as InternalEditorStore;
            const from = songFramework.songFrameworkMetadata.timeSignature;
            if (from === timeSignature) {
                return;
            }
            const rescaled = rescaleSong({ chordProgressions, songBlocks }, from, timeSignature);
            set((state : InternalEditorStore) => {
                state.chordProgressions = rescaled.chordProgressions;
                state.songBlocks = rescaled.songBlocks;
                state.songFramework.songFrameworkMetadata.timeSignature = timeSignature;
                return state;
            });
        },
        updateSongFramework : (songCompositionMetadata : SongFrameworkModel) => {
            set((state : InternalEditorStore) => {
                state.songFramework = Object.assign({}, state.songFramework, songCompositionMetadata);
                return state;
            });
        },
        addDrumKitMap(drumKitMapId : string, drumKitMap : DrumKitMap) {
            set((state : InternalEditorStore) => {
                if (!state.songFramework.drumKitMaps) {
                    state.songFramework.drumKitMaps = {};
                }

                state.songFramework.drumKitMaps[drumKitMapId] = drumKitMap;
                return state;
            });
        },
        deleteDrumKitMapById(drumKitMapId : string) {
            set((state : InternalEditorStore) => {
                if (!state.songFramework.drumKitMaps) {
                    state.songFramework.drumKitMaps = {};
                    return state;
                }

                delete state.songFramework.drumKitMaps[drumKitMapId];
                return state;
            });
        },
        updateDrumKitMapById(drumKitMapId : string, drumKitMap : DrumKitMap) {
            set((state : InternalEditorStore) => {
                if (!state.songFramework.drumKitMaps) {
                    state.songFramework.drumKitMaps = {};
                }

                state.songFramework.drumKitMaps[drumKitMapId] = drumKitMap;
                return state;
            });
        },
        getDrumKitMapById(drumKitMapId : string) {
            const drumKitMaps = get().songFramework.drumKitMaps;
            if (!drumKitMaps) {
                return undefined;
            }

            return drumKitMaps[drumKitMapId];
        }
    }

};
