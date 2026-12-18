'use strict';

import { ChordProgressionModel, DEFAULT_HARMONY, SongBlockModel, SongFrameworkMetadataModel } from "@barscadence/barsdatamodels";
import { EngineInputError } from "../errors";
import { durationsToTicks, EIGHTH_TICKS } from "../time/Ticks";
import { transposeProgression } from "./Transpose";
import { PlacedChord, reharmonize } from "./Reharmonize";
import { buildHarmonicContext, HarmonicContext } from "./Harmony";
import { Meter, metricWeight, parseTimeSignature } from "./Meter";
import { ProgressionPass, SectionPhrase, sectionPhrases } from "./Phrases";
import { hashString, Rng } from "../random/Rng";

/** One sixteenth of the section, with everything a technique wants to know about that moment. */
export interface Step {
    index: number;
    tick: number;
    bar: number;
    /** Which pulse of the bar the step falls in (see Meter.pulses). */
    beatInBar: number;
    stepInBar: number;
    metricWeight: number;
    harmony: HarmonicContext;
    isBarStart: boolean;
    /** The step starts a pulse: a written beat, or in 6/8, 7/8 and 12/8 a group of eighths. */
    isBeat: boolean;
    /** The step falls on an eighth note. */
    isEighth: boolean;
    isChordStart: boolean;
}

/**
 * The section laid out on the engine's grid: its meter, its chords with
 * their spans, and a step per sixteenth. Built once per section and read by
 * every technique in it, so no technique re-derives where the chords are.
 */
export class Timeline {

    public readonly meter: Meter;

    public readonly harmonies: HarmonicContext[];

    public readonly steps: Step[];

    public readonly lengthTicks: number;

    /** The section's progressions in order, one entry each time one is played. */
    public readonly passes: ProgressionPass[];

    /** The section's phrases, which every part closes, answers, fills and crashes by. */
    public readonly phrases: SectionPhrase[];

    private constructor(meter: Meter, harmonies: HarmonicContext[], lengthTicks: number, passes: ProgressionPass[], formRng: Rng,
        form: string | undefined) {
        this.meter = meter;
        this.harmonies = harmonies;
        this.lengthTicks = lengthTicks;
        this.passes = passes;
        this.phrases = sectionPhrases(meter, passes, lengthTicks, formRng, form);
        this.steps = this.buildSteps();
    }

    public static forSection(section: SongBlockModel, progressions: Map<string, ChordProgressionModel>,
        metadata: SongFrameworkMetadataModel): Timeline {
        const meter = parseTimeSignature(metadata.timeSignature);

        const placed: PlacedChord[] = [];
        const passes: ProgressionPass[] = [];
        let tick = 0;
        for (const progressionId of section.progressionIds) {
            const passStart = tick;
            const progression = progressions.get(progressionId);
            if (!progression) {
                throw new EngineInputError(`section ${section.songBlockId} uses unknown progression ${progressionId}`);
            }
            // A section in another key hears its progressions moved there, chords and key together.
            const heard = transposeProgression(progression, section.transpose ?? 0);
            heard.chordSequence.forEach((chord, chordIndex) => {
                const ticks = durationsToTicks(chord.duration);
                if (ticks <= 0) {
                    throw new EngineInputError(`chord ${chordIndex} of progression ${progressionId} has no duration`);
                }
                placed.push({ chord, progression: heard, chordIndex, startTick: tick, endTick: tick + ticks });
                tick += ticks;
            });
            passes.push({ progressionId, startTick: passStart, endTick: tick });
        }

        if (placed.length === 0) {
            throw new EngineInputError(`section ${section.songBlockId} has no chords`);
        }

        // A section fills whole bars: chords that stop short of the bar line hold their last chord to it. The
        // editor draws sections in whole bars, and the next section, in the song and in an exported file under
        // its one time signature, starts on a bar line.
        const wholeBars = Math.ceil(tick / meter.barTicks) * meter.barTicks;
        if (wholeBars > tick) {
            placed[placed.length - 1].endTick = wholeBars;
            passes[passes.length - 1].endTick = wholeBars;
            tick = wholeBars;
        }

        // The band's reading of the chords is what every part hears; the phrases still follow the progressions.
        const style = section.harmony ?? metadata.harmony ?? DEFAULT_HARMONY;
        const harmonies = reharmonize(placed, style, meter).map((chord, index) =>
            buildHarmonicContext(chord.chord, chord.progression, chord.chordIndex, index, chord.startTick, chord.endTick));

        // The form is the section's: every time the section plays, and every part in it, hears the same one. A form
        // seed draws another Auto form; without one the section keeps its first.
        const formKey = section.formSeed === undefined ? `${section.songBlockId}:form` : `${section.songBlockId}:form:${section.formSeed}`;
        return new Timeline(meter, harmonies, tick, passes, new Rng(hashString(formKey)), section.form);
    }

    private buildSteps(): Step[] {
        const steps: Step[] = [];
        const { stepTicks, stepsPerBar, pulses } = this.meter;
        const stepCount = Math.ceil(this.lengthTicks / stepTicks);
        let harmonyIndex = 0;

        for (let index = 0; index < stepCount; index++) {
            const tick = index * stepTicks;
            while (harmonyIndex < this.harmonies.length - 1 && tick >= this.harmonies[harmonyIndex].endTick) {
                harmonyIndex++;
            }
            const stepInBar = index % stepsPerBar;
            steps.push({
                index,
                tick,
                bar: Math.floor(index / stepsPerBar),
                beatInBar: pulses.filter((pulse) => pulse <= stepInBar).length - 1,
                stepInBar,
                metricWeight: metricWeight(this.meter, stepInBar),
                harmony: this.harmonies[harmonyIndex],
                isBarStart: stepInBar === 0,
                isBeat: pulses.includes(stepInBar),
                isEighth: (stepInBar * stepTicks) % EIGHTH_TICKS === 0,
                isChordStart: tick === this.harmonies[harmonyIndex].startTick,
            });
        }

        return steps;
    }

    /** The phrase a bar of the section belongs to; past the end, the last. */
    public phraseAt(bar: number): SectionPhrase {
        return this.phrases.find((phrase) => bar < phrase.startBar + phrase.length) ?? this.phrases[this.phrases.length - 1];
    }

    /** Whether a phrase starts at this tick. */
    public phraseStartsAt(tick: number): boolean {
        return this.phrases.some((phrase) => phrase.startBar * this.meter.barTicks === tick);
    }

    /** Whether a phrase ends at this tick. */
    public phraseEndsAt(tick: number): boolean {
        return this.phrases.some((phrase) => (phrase.startBar + phrase.length) * this.meter.barTicks === tick);
    }

    /** The chord sounding at a tick; past the end, the last chord. */
    public harmonyAt(tick: number): HarmonicContext {
        let found = this.harmonies[0];
        for (const harmony of this.harmonies) {
            if (harmony.startTick <= tick) {
                found = harmony;
            } else {
                break;
            }
        }
        return found;
    }

    /** The step a tick falls in, or undefined past the end. */
    public stepAt(tick: number): Step | undefined {
        return this.steps[Math.floor(tick / this.meter.stepTicks)];
    }

    /** The steps whose ticks fall in [startTick, endTick). */
    public stepsBetween(startTick: number, endTick: number): Step[] {
        const first = Math.max(0, Math.ceil(startTick / this.meter.stepTicks));
        const last = Math.min(this.steps.length, Math.ceil(endTick / this.meter.stepTicks));
        return this.steps.slice(first, last);
    }
}
