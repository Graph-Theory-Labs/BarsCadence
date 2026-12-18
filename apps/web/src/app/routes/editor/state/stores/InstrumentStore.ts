'use strict';

import { BaseInstrumentModel, DrumKitInstrumentModel, InstrumentType } from '@barscadence/barsdatamodels';
import { InternalEditorStore } from '../EditorState';
import { MidiUtils } from '../../../../utils/MidiUtils';
import BarsMediaPlayer from '../../../../mediaplayer/BarsMediaPlayer';

export interface InstrumentStore {
    instruments : BaseInstrumentModel[];
    addInstrument: (instrumentModel : BaseInstrumentModel) => Promise<void>;
    getInstrumentById : (instrumentId : string) => BaseInstrumentModel | null;
    updateInstrumentById : (instrumentModeUpdate : BaseInstrumentModel) => void;
    deleteInstrumentById : (instrumentId : string) => Promise<void>;
    deleteInstrumentsById : (instrumentIds : string[]) => Promise<void>;
}

export const createInstrumentStoreSlice : (initialInstruments : BaseInstrumentModel[], set : any,
    get : any) => InstrumentStore = (initialInstruments, set, get) => {

    // initialize all pre-existing instruments
    for (let instrumentModel of initialInstruments) {
        MidiUtils.createVirtualInstrument(instrumentModel);
    }

    return {
        instruments: initialInstruments,
        addInstrument: async (instrumentModel) => {
            set((state : InternalEditorStore) => {
                if (instrumentModel.instrumentType === InstrumentType.DRUM_KIT && !(instrumentModel as DrumKitInstrumentModel).drumKitMapId) {
                    (instrumentModel as DrumKitInstrumentModel).drumKitMapId = 'GENERAL_MIDI';
                }
                state.instruments.push(instrumentModel);
                state.linkInstrumentToFramework(state, instrumentModel.instrumentId);
                return state;
            });

            await MidiUtils.createVirtualInstrument(instrumentModel);
        },
        deleteInstrumentById: async (instrumentId) => {
            set(async (state : InternalEditorStore) => {
                let instruments : BaseInstrumentModel[] = state.instruments;

                for (let i = 0; i < instruments.length; i++) {
                    if (instruments[i].instrumentId === instrumentId) {
                        instruments.splice(i, 1);
                        state.unlinkInstrumentFromFramework(state, instrumentId);

                        for (let songBlock of state.songBlocks) {
                            state.deleteTrackFromSongBlockByInstrumentId(state, songBlock.songBlockId, instrumentId);
                        }
                        
                        break;
                    }
                }

                await BarsMediaPlayer.deleteVirtualDevice(instrumentId);         
                return state;
            });
        },
        deleteInstrumentsById: async (instrumentIds) => {
            set((state : InternalEditorStore) => {
                let instruments : BaseInstrumentModel[] = state.instruments;

                for (let instrumentId of instrumentIds) {
                    for (let i = 0; i < instruments.length; i++) {
                        if (instruments[i].instrumentId === instrumentId) {
                            instruments.splice(i, 1);
                            state.unlinkInstrumentFromFramework(state, instrumentId);

                            for (let songBlock of state.songBlocks) {
                                state.deleteTrackFromSongBlockByInstrumentId(state, songBlock.songBlockId, instrumentId);
                            }
                            
                            break;
                        }
                    }
                }

                return state;
            });

            setTimeout(async () => {
                for (let instrumentId of instrumentIds) {
                    await BarsMediaPlayer.deleteVirtualDevice(instrumentId);
                }
            }, 1000);
        },
        getInstrumentById: (instrumentId : string) => {
            let instruments : BaseInstrumentModel[] = get().instruments;
            for (let instrument of instruments) {
                if (instrument.instrumentId === instrumentId) {
                    return instrument;
                }
            }

            return null;
        },
        updateInstrumentById: (instrumentModelUpdate : BaseInstrumentModel) => {
            set((state : InternalEditorStore) => {
                let instruments : BaseInstrumentModel[] = state.instruments;
                for (let instrument of instruments) {
                    if (instrument.instrumentId === instrumentModelUpdate.instrumentId) {
                        for (const [key, value] of Object.entries(instrumentModelUpdate)) {
                            (instrument as any)[key] = (instrumentModelUpdate as any)[key];
                        }
                    }
                }

                return state;
            });
        }
    }
};
