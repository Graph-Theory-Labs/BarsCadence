'use strict';

import { useMemo } from 'react';
import { EMPTY_SECTION_BARS, sectionBeatTempos } from '@barscadence/barsdatamodels';
import { useEditorStore } from './EditorState';
import { parseMeter, TempoMap } from '../../../utils/MeterUtils';
import { sectionLengthInEighths } from '../../../utils/SectionUtils';

/**
 * The song's tempo map as the editor draws it: every section in song order,
 * as many whole bars as it plays, at its own tempo or the song's. A section
 * that glides to another tempo is taken a beat at a time, at the same tempos
 * the engine writes into the file, so the playhead keeps pace with the audio.
 */
export function useTempoMap() : TempoMap {
    const songFramework = useEditorStore(state => state.songFramework);
    const songBlocks = useEditorStore(state => state.songBlocks);
    const chordProgressions = useEditorStore(state => state.chordProgressions);

    return useMemo(() => {
        const { timeSignature, bpm } = songFramework.songFrameworkMetadata;
        const meter = parseMeter(timeSignature);
        const sections = songFramework.songBlockIds.flatMap((songBlockId) => {
            const songBlock = songBlocks.find((candidate) => candidate.songBlockId === songBlockId);
            if (!songBlock) {
                return [];
            }
            const eighths = sectionLengthInEighths(songBlock, chordProgressions);
            const bars = eighths > 0 ? Math.ceil(eighths / meter.eighthsPerBar) : EMPTY_SECTION_BARS;
            const beats = bars * meter.beatsPerBar;
            const start = songBlock.bpm ?? bpm;
            if (songBlock.bpmEnd === undefined) {
                return [{ beats, bpm: start }];
            }
            return sectionBeatTempos(start, songBlock.bpmEnd, beats).map((beatBpm) => ({ beats: 1, bpm: beatBpm }));
        });
        return new TempoMap(sections, timeSignature, bpm);
    }, [songFramework, songBlocks, chordProgressions]);
}
