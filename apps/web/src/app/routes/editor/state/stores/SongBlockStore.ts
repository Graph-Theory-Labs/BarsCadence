'use strict';

import { BaseIntentBlockModel, EMPTY_SECTION_BARS, newIntentSeed, SongBlockModel } from '@barscadence/barsdatamodels';
import { InternalEditorStore } from '../EditorState';
import { fitIntentsToSection, sectionLengthInEighths } from '../../../../utils/SectionUtils';
import { parseMeter } from '../../../../utils/MeterUtils';

/** A section plays as long as its chords, or a few silent bars without any; blocks past the end are cut to it. */
function fitSectionToChords(state : InternalEditorStore, songBlock : SongBlockModel) : void {
    const chords = sectionLengthInEighths(songBlock, state.chordProgressions);
    const length = chords > 0
        ? chords : EMPTY_SECTION_BARS * parseMeter(state.songFramework.songFrameworkMetadata.timeSignature).eighthsPerBar;
    songBlock.instrumentTracks = fitIntentsToSection(songBlock.instrumentTracks, length);
}

export interface SongBlockStore {
    songBlocks : SongBlockModel[];
    addSongBlock : (songBlock : SongBlockModel) => void;
    deleteSongBlockById: (songBlockId : string) => void;
    getSongBlockById: (songBlockId : string) => SongBlockModel | null;
    updateSongBlockById : (songBlockModelUpdate : SongBlockModel) => void;
    addIntentBlockToSongBlock : (songBlockId : string, instrumentId : string, intentBlock : BaseIntentBlockModel) => void;
    updateIntentBlockById : (songBlockId : string, intentBlockUpdate : BaseIntentBlockModel) => void;
    /** A fresh seed for every intent in the song, so the next render is a different song. */
    reseedAllIntents : () => void;
    addProgressionModelToSongBlock : (songBlockId : string, progressionId : string) => void;
    setProgressionModelIdsForSongBlock : (songBlockId : string, progressionIds : string[]) => void;
    getIntentBlockById: (songBlockId : string, intentBlockId : string) => BaseIntentBlockModel | null;
    deleteIntentBlockById: (songBlockId : string, intentBlockId : string) => void;
    deleteIntentBlocksByIds: (songBlockId : string, intentBlockIds : string[]) => void;
    removeProgressionModelFromSongBlock: (songBlockId : string, progressionIds : string, index: number) => void;
    getInstrumentIdFromIntentBlockId: (songBlockId : string, intentBlockId : string) => string | null;
    deleteTrackFromSongBlockByInstrumentId: (state : InternalEditorStore, songBlockId : string, instrumentId : string) => void;
}

export const createSongBlockStoreSlice : (initialSongBlocks : SongBlockModel[], 
    set : any, get : any) => SongBlockStore = (initialSongBlocks, set, get) => {
    return {
        songBlocks: initialSongBlocks,
        addSongBlock: (songBlock : SongBlockModel) => set((state : InternalEditorStore) => {
            state.songBlocks.push(songBlock);
            return state;
        }),
        deleteSongBlockById: (songBlockId : string) => set((state : InternalEditorStore) => {
            for (let i = 0; i < state.songBlocks.length; i++) {
                if (state.songBlocks[i].songBlockId === songBlockId) {
                    state.songBlocks.splice(i, 1);
                    break;
                }
            }

            state.songFramework.songBlockIds = state.songFramework.songBlockIds.filter((id : string) => id !== songBlockId);

            return state;
        }),
        getSongBlockById: (songBlockId : string) : SongBlockModel | null => {
            let songBlocks : SongBlockModel[] = get().songBlocks;
            for (let songBlock of songBlocks) {
                if (songBlock.songBlockId === songBlockId) {
                    return songBlock;
                }
            }

            return null;
        },
        updateSongBlockById: (songBlockModelUpdate : SongBlockModel) => {
            set((state : InternalEditorStore) => {
                let songBlockModels : SongBlockModel[] = state.songBlocks;

                for (let songBlockModel of songBlockModels) {
                    if (songBlockModel.songBlockId === songBlockModelUpdate.songBlockId) {
                        // Walk the update's keys, not the stored model's: an optional field the
                        // section never had (a type, a feel) must be able to arrive, and one the
                        // update dropped must go.
                        const keys = Object.keys(songBlockModel)
                            .concat(Object.keys(songBlockModelUpdate).filter((key) => !(key in songBlockModel)));
                        for (const key of keys) {
                            if (key in songBlockModelUpdate) {
                                (songBlockModel as any)[key] = (songBlockModelUpdate as any)[key];
                            } else {
                                delete (songBlockModel as any)[key];
                            }
                        }
                    }
                }

                return state;
            });
        },
        addProgressionModelToSongBlock: (songBlockId, progressionId) => {
            set((state : InternalEditorStore) => {
                for (let songBlock of state.songBlocks) {
                    if (songBlock.songBlockId !== songBlockId) {
                        continue;
                    }
    
                    songBlock.progressionIds.push(progressionId);
                    fitSectionToChords(state, songBlock);
                }
    
                return state;
            })
        },
        removeProgressionModelFromSongBlock: (songBlockId, progressionId, expectedIndex : number) => {
            set((state : InternalEditorStore) => {
                let targetSongBlock : SongBlockModel | null = null;
                for (let songBlock of state.songBlocks) {
                    if (songBlock.songBlockId === songBlockId) {
                        targetSongBlock = songBlock;
                    }
                }

                if (!targetSongBlock) {
                    return state;
                }

                const result : string[] = Array.from(targetSongBlock.progressionIds);
                let index : number = - 1;
                for (let i = 0; i < result.length; i++) {
                    if (result[i] === progressionId && i === expectedIndex) {
                        index = i;
                        break;
                    }
                }

                if (index !== -1) {
                    result.splice(index, 1);
                }

                targetSongBlock.progressionIds = result;
                fitSectionToChords(state, targetSongBlock);

                return state;
            })
        },
        setProgressionModelIdsForSongBlock: (songBlockId, progressionIds) => {
            set((state : InternalEditorStore) => {
                for (let songBlock of state.songBlocks) {
                    if (songBlock.songBlockId !== songBlockId) {
                        continue;
                    }
    
                    songBlock.progressionIds = progressionIds;
                    fitSectionToChords(state, songBlock);
                }
    
                return state;
            })
        },
        addIntentBlockToSongBlock: (songBlockId : string, instrumentId : string, intentBlock : BaseIntentBlockModel) =>
            set((state : InternalEditorStore) => {
            let targetSongBlock : SongBlockModel | null = null;
            for (let songBlock of state.songBlocks) {
                if (songBlock.songBlockId !== songBlockId) {
                    continue;
                }

                targetSongBlock = songBlock;
            }

            if (!targetSongBlock) {
                return state;
            }

            if (!targetSongBlock.instrumentTracks[instrumentId]) {
                targetSongBlock.instrumentTracks[instrumentId] = [];
            }

            targetSongBlock.instrumentTracks[instrumentId].push(intentBlock);
            targetSongBlock.instrumentTracks[instrumentId] = targetSongBlock.instrumentTracks[instrumentId]
                .sort((aIntentBlockModel : BaseIntentBlockModel, bIntentBlockModel : BaseIntentBlockModel) => {
                    if (aIntentBlockModel.startingEightNoteNumber < bIntentBlockModel.startingEightNoteNumber) {
                        return -1;
                    }

                    return 1;
                });

            return state;
        }),
        updateIntentBlockById: (songBlockId : string, intentBlockUpdate : BaseIntentBlockModel) =>
            set((state : InternalEditorStore) => {
            let targetSongBlock : SongBlockModel | null = null;

            for (let songBlock of state.songBlocks) {                    
                if (songBlock.songBlockId === songBlockId) {
                    targetSongBlock = songBlock;
                }
            }

            if (!targetSongBlock) {
                return state;
            }

            for (var instrumentId in targetSongBlock.instrumentTracks) {
                for (let intentBlock of targetSongBlock.instrumentTracks[instrumentId]) {
                    if (intentBlock.intentBlockId === intentBlockUpdate.intentBlockId) {
                        for (const [key, value] of Object.entries(intentBlockUpdate)) {
                            (intentBlock as any)[key] = (intentBlockUpdate as any)[key];
                        }
                    }
                }

                targetSongBlock.instrumentTracks[instrumentId] = targetSongBlock.instrumentTracks[instrumentId]
                    .sort((aIntentBlockModel : BaseIntentBlockModel, bIntentBlockModel : BaseIntentBlockModel) => {
                    if (aIntentBlockModel.startingEightNoteNumber < bIntentBlockModel.startingEightNoteNumber) {
                        return -1;
                    }

                    return 1;
                });
            }

            return state;
        }),
        reseedAllIntents: () => set((state : InternalEditorStore) => {
            for (let songBlock of state.songBlocks) {
                for (var instrumentId in songBlock.instrumentTracks) {
                    for (let intentBlock of songBlock.instrumentTracks[instrumentId]) {
                        intentBlock.algorithmOptions = { ...intentBlock.algorithmOptions, seed: newIntentSeed() };
                    }
                }
            }

            return state;
        }),
        getIntentBlockById: (songBlockId : string, intentBlockId : string) : BaseIntentBlockModel | null => {
            let songBlocks : SongBlockModel[] = get().songBlocks;
            let selectedSongBlock : SongBlockModel | null = null;
            for (let songBlock of songBlocks) {
                if (songBlock.songBlockId === songBlockId) {
                    selectedSongBlock = songBlock;
                }
            }

            if (!selectedSongBlock) {
                return null;
            }

            for (var instrumentId in selectedSongBlock.instrumentTracks) {
                for (let intentBlock of selectedSongBlock.instrumentTracks[instrumentId]) {
                    if (intentBlock.intentBlockId === intentBlockId) {
                        return intentBlock;
                    }
                }
            } 

            return null;
        },
        getInstrumentIdFromIntentBlockId: (songBlockId : string, intentBlockId : string) : string | null => {
            let songBlocks : SongBlockModel[] = get().songBlocks;
            let selectedSongBlock : SongBlockModel | null = null;
            for (let songBlock of songBlocks) {
                if (songBlock.songBlockId === songBlockId) {
                    selectedSongBlock = songBlock;
                }
            }

            if (!selectedSongBlock) {
                return null;
            }

            for (var instrumentId in selectedSongBlock.instrumentTracks) {
                for (let intentBlock of selectedSongBlock.instrumentTracks[instrumentId]) {
                    if (intentBlock.intentBlockId === intentBlockId) {
                        return instrumentId;
                    }
                }
            }

            return null;
        },
        deleteIntentBlocksByIds: (songBlockId : string, intentBlockIds : string[]) => set((state : InternalEditorStore) => {
            let targetSongBlock : SongBlockModel | null = null;

            for (let songBlock of state.songBlocks) {                    
                if (songBlock.songBlockId === songBlockId) {
                    targetSongBlock = songBlock;
                }
            }

            if (!targetSongBlock) {
                return state;
            }

            for (var instrumentId in targetSongBlock.instrumentTracks) {
                targetSongBlock.instrumentTracks[instrumentId] = targetSongBlock.instrumentTracks[instrumentId]
                    .filter((intentBlock : BaseIntentBlockModel) => !intentBlockIds.includes(intentBlock.intentBlockId));
            }

            return state;
        }),
        deleteIntentBlockById: (songBlockId : string, intentBlockId : string) => set((state : InternalEditorStore) => {
            let targetSongBlock : SongBlockModel | null = null;

            for (let songBlock of state.songBlocks) {                    
                if (songBlock.songBlockId === songBlockId) {
                    targetSongBlock = songBlock;
                }
            }

            if (!targetSongBlock) {
                return state;
            }

            for (var instrumentId in targetSongBlock.instrumentTracks) {
                for (let i = 0; i < targetSongBlock.instrumentTracks[instrumentId].length; i++) {
                    if (targetSongBlock.instrumentTracks[instrumentId][i].intentBlockId === intentBlockId) {
                        targetSongBlock.instrumentTracks[instrumentId].splice(i, 1);
                        break;
                    }
                }
            }

            return state;
        }),
        deleteTrackFromSongBlockByInstrumentId: (state : InternalEditorStore, songBlockId : string, instrumentId : string) => {
            let targetSongBlock : SongBlockModel | null = null;

            for (let songBlock of state.songBlocks) {                    
                if (songBlock.songBlockId === songBlockId) {
                    targetSongBlock = songBlock;
                }
            }

            if (!targetSongBlock) {
                return state;
            }

            delete targetSongBlock.instrumentTracks[instrumentId];

            return state;
        }
    }
};
