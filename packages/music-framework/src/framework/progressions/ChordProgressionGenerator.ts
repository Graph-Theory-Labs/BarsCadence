'use strict';

import { Scale as ScaleUtils } from '@tonaljs/tonal';
import * as UUID from 'uuid';
import { Scale } from '@tonaljs/scale';
import { ChordModel, ChordProgressionModel, ChordType, ChordUtils, DurationUtils, BaseDuration } from "@barscadence/barsdatamodels";
import { MarkovChain } from './MarkovChain';
import { buildMarkovChainForScale } from './MarkovMatrixBuilder';
import { pickChordWithBestVoiceLeading, ChordTypeExtended } from './VoiceLeading';
import { parseTimeSignature } from '../../engine/timeline/Meter';
import { durationsToTicks } from '../../engine/time/Ticks';

// Interfaces
export interface ChordProgressionGeneratorParams {
    scale: string;
}

export interface SynthesizeChordProgressionParams {
    scale: string;
    tonic: string;
    chordQuantity: number;
    
    /** How many bars the progression fills. */
    barCount: number;
    /** The song's meter, e.g. "4/4" or "6/8": a 6/8 bar is six eighths, not six quarters. */
    timeSignature: string;

    /**
     * Each chord's length, one list of note values per chord, together filling
     * `barCount` bars of the meter. Left out, the chords share the bars evenly.
     */
    durationSpread?: BaseDuration[][];
}

export class ChordProgressionGenerator {
    private scaleName: string;

    constructor(params: ChordProgressionGeneratorParams) {
        this.scaleName = params.scale;
    }

    public synthesizeChordProgression(params: SynthesizeChordProgressionParams): ChordProgressionModel {
        const scaleObj: Scale = ScaleUtils.get(params.tonic + ' ' + params.scale);
        if (scaleObj.empty) {
            throw new Error(`Could not find scale ${params.tonic} ${params.scale}`);
        }

        const chordProgressionId: string = UUID.v4();

        // 1) Precompute chord pools for each degree in the scale
        //    We'll store them as arrays of "ChordTypeExtended" for usage in voice leading, etc.
        const chordPools: ChordTypeExtended[][] = scaleObj.notes.map((rootNote) => {
            const rotatedNotes = ChordUtils.rotateScale(scaleObj.notes, rootNote);
            // getAvailableChordsFromScale returns TonalChordType[] from your chord utils
            const availableChordTypes = ChordUtils.getAvailableChordsFromScale(rotatedNotes);
            // Convert them to a ChordTypeExtended if desired:
            return availableChordTypes.map((ct) => ({
                name: ct.name,
                aliases: ct.aliases,
                intervals: ct.intervals,
                // Example placeholder for actual chord notes. 
                // If you want actual spelled notes, you'd apply intervals to `rootNote` or something similar.
                _dummyNotes: []
            }));
        });

        // 2) Build Markov chain for transitions between scale degrees
        const markovChain = buildMarkovChainForScale(scaleObj);

        // 3) Decide total chords to generate: at most one a beat, in the song's meter
        const totalBeats = params.barCount * parseTimeSignature(params.timeSignature).beatsPerBar;
        const chordQuantity = Math.min(params.chordQuantity, totalBeats);
        if (chordQuantity <= 0) {
            throw new Error(`Invalid chordQuantity: ${chordQuantity}`);
        }

        // 4) Generate the chord progression using Markov chain and voice leading
        const chordSequence: ChordModel[] = [];
        let currentDegree = 0; // Start on the 0th degree (often "tonic")
        let previousChordNotes: string[] | undefined = undefined;

        for (let i = 0; i < chordQuantity; i++) {
            let nextDegree = markovChain.pickNextState(currentDegree);
            let chordOptions = chordPools[nextDegree];
            
            // Try up to 10 times to find a chord
            let tries = 0;
            while (( !chordOptions || chordOptions.length === 0 ) && tries < 10) {
              nextDegree = markovChain.pickNextState(currentDegree);
              chordOptions = chordPools[nextDegree];
              tries++;
            }
          
            // If still no chord, fall back to the tonic, then to any degree that has one. Skipping would give
            // fewer chords than asked for, and the caller's lengths are one per chord.
            if (!chordOptions || chordOptions.length === 0) {
              const playable = chordPools.map((pool, degree) => pool.length > 0 ? degree : -1).filter((degree) => degree >= 0);
              if (playable.length === 0) {
                throw new Error(`no chords fit ${params.tonic} ${params.scale}`);
              }
              nextDegree = playable.includes(0) ? 0 : playable[Math.floor(Math.random() * playable.length)];
              chordOptions = chordPools[nextDegree];
            }
          
            // Now we definitely have chordOptions
            const chosenChord = pickChordWithBestVoiceLeading(chordOptions, previousChordNotes);
            // Construct a ChordModel that matches your interface
            const chordToPush: ChordModel = {
                chordType: chosenChord.aliases[0] || chosenChord.name,
                tonicNote: scaleObj.notes[nextDegree],
                rootNote: '',
                duration: []
            };
            
            // Push the chordToPush object (no spread operator)
            chordSequence.push(chordToPush);
            
            // Update your previousChordNotes or other variables
            currentDegree = nextDegree;
            previousChordNotes = chosenChord._dummyNotes; // If using voice leading, etc.
        }

        // 5) Insert a final resolution chord if desired (Tonic):
        if (chordSequence.length > 0) {
            this.ensureFinalResolution(chordSequence, chordPools, scaleObj);
        }

        // 6) Give each chord its length, together filling the bars asked for in the song's meter.
        this.assignChordDurations(chordSequence, params);

        // Build final model
        const chordProgressionModel: ChordProgressionModel = {
            chordProgressionId,
            chordSequence,
            chordProgressionMetadata: {
                tonic: params.tonic,
                scale: params.scale,
                shortName: ''
            }
        };

        console.log("--completed chord progression generation");
        return chordProgressionModel;
    }

    /**
     * Example method to forcibly set the last chord to the Tonic chord 
     * if it exists in the chord pool at degree 0.
     */
    private ensureFinalResolution(chordSequence: ChordModel[], chordPools: ChordTypeExtended[][], scale: Scale) {
        const finalIndex = chordSequence.length - 1;
        const tonicPool = chordPools[0];
        if (!tonicPool || tonicPool.length === 0) return;
      
        // 1) Filter out no-5, no-3, or "power-chord" type chords:
        const filteredPool = tonicPool.filter(ch => {
          const intervals = ch.intervals;
          const hasThird = intervals.includes("3M") || intervals.includes("3m");
          const hasFifth = intervals.includes("5P");
          const isNo5Chord = ch.name.toLowerCase().includes("no5") 
                             || ch.aliases.some(a => a.toLowerCase().includes("no5"));
          return hasThird && hasFifth && !isNo5Chord;
        });
      
        // If that filter is too strict, fall back to original
        const finalPool = filteredPool.length ? filteredPool : tonicPool;
      
        // 2) Random pick from finalPool
        const idx = Math.floor(Math.random() * finalPool.length);
        const chord = finalPool[idx];
      
        // 3) Assign chord
        chordSequence[finalIndex].chordType = chord.aliases[0] || chord.name;
        chordSequence[finalIndex].tonicNote = scale.notes[0];
    }

    /**
     * Gives every chord its length. Lengths asked for must be one per chord
     * and fill the bars exactly in the song's meter; without them, the chords
     * share the bars evenly (see evenSpread).
     */
    private assignChordDurations(chordSequence: ChordModel[], params: SynthesizeChordProgressionParams) {
        const chordCount = chordSequence.length;
        if (chordCount === 0) {
            return;
        }

        const meter = parseTimeSignature(params.timeSignature);
        const barTicks = params.barCount * meter.barTicks;

        const spread = params.durationSpread && params.durationSpread.length > 0
            ? params.durationSpread
            : this.evenSpread(chordCount, params.barCount, meter);
        if (spread.length !== chordCount) {
            throw new Error(`durationSpread has ${spread.length} chords, not ${chordCount}`);
        }
        const spreadTicks = spread.reduce((sum, duration) => sum + durationsToTicks(duration), 0);
        if (spreadTicks !== barTicks) {
            throw new Error(`durationSpread fills ${spreadTicks / meter.barTicks} bars of ${params.timeSignature}, not ${params.barCount}`);
        }

        chordSequence.forEach((chord, index) => {
            chord.duration = DurationUtils.simplify(spread[index]) as BaseDuration[];
        });
    }

    /**
     * Chord lengths for when none were asked for. Chords are shared among the
     * bars first and then split each bar, so none runs across a bar line: four
     * chords in two bars of 3/4 are a half and a quarter, twice. Fewer chords
     * than bars take whole bars. Anything left over goes to the first ones.
     */
    private evenSpread(chordCount: number, barCount: number, meter: { beatsPerBar: number; beatUnit: number }): BaseDuration[][] {
        const beatUnit = String(meter.beatUnit) as BaseDuration;
        const split = (total: number, parts: number) =>
            Array.from({ length: parts }, (_, index) => Math.floor(total / parts) + (index < total % parts ? 1 : 0));
        const beats = chordCount <= barCount
            ? split(barCount, chordCount).map((bars) => bars * meter.beatsPerBar)
            : split(chordCount, barCount).flatMap((chordsInBar) => split(meter.beatsPerBar, chordsInBar));
        return beats.map((count) => DurationUtils.getDurationFromNoteCount(beatUnit, count));
    }
}
