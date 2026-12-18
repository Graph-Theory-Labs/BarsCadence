'use strict';

import { ChordModel, ChordProgressionModel, HarmonyStyle } from "@barscadence/barsdatamodels";
import { Chord, Scale } from "@tonaljs/tonal";
import { hashString, Rng } from "../random/Rng";
import { Meter, metricWeight } from "./Meter";
import { pitchClassOf } from "./Harmony";
import { transposeNote } from "./Transpose";

/** A chord of the section where it sounds, with the progression (as heard, after any key change) it came from. */
export interface PlacedChord {
    chord: ChordModel;
    progression: ChordProgressionModel;
    chordIndex: number;
    startTick: number;
    endTick: number;
}

type Quality = "major" | "minor" | "diminished" | "dominant" | "other";

/** How often a chord change gets a chord leading into it, by style. */
const APPROACH_CHANCE: { [style in HarmonyStyle]: number } = { written: 0, color: 0, passing: 0.5, jazz: 0.7 };

/** How often a dominant resolving to its tonic is suspended first, by style. */
const SUSPEND_CHANCE: { [style in HarmonyStyle]: number } = { written: 0, color: 0, passing: 0.6, jazz: 0.3 };

/** How often a jazz dominant turns to its tritone substitute for its last beats. */
const TRITONE_CHANCE = 0.4;

/**
 * The section's chords as the band reads them. Every part hears this
 * reading, since it is laid into the timeline before any technique runs:
 * the melody's chord tones, the bass's roots and approaches and the
 * scorer's clashes all follow it.
 *
 * - Color adds sevenths and ninths to plain triads: a seventh on a
 *   dominant, an added ninth or a major seventh on the other major chords,
 *   a minor seventh on minor ones, a half-diminished seventh on a
 *   diminished triad.
 * - Passing chords adds color, then carves a chord leading into the next
 *   one out of the end of a chord held a bar or more: its secondary
 *   dominant, or the diminished seventh a semitone below it. A dominant
 *   that already resolves down a fifth is suspended for most of its length
 *   and resolves in its last beats instead.
 * - Jazz colors every chord with sevenths, ninths and sixths, and leads
 *   into chords with ii–V's, secondary dominants, tritone substitutes and
 *   diminished passing chords.
 *
 * A chord's reading depends on its progression, its place there and the
 * chord after it, never on where the section is, so a progression is read
 * the same way every time it comes round and a repeated phrase stays a
 * repeat. Chords are only carved at a bar's second accent (beat three of
 * 4/4) or its last pulse, and only out of a chord ending on a bar line, so
 * what is carved still sits on the beat.
 */
export function reharmonize(chords: PlacedChord[], style: HarmonyStyle, meter: Meter): PlacedChord[] {
    if (style === "written") {
        return chords;
    }
    const approachTicks = meter.barTicks - carveStep(meter) * meter.stepTicks;

    const read: PlacedChord[] = [];
    chords.forEach((placed, i) => {
        const rng = new Rng(hashString(`${placed.progression.chordProgressionId}:${placed.chordIndex}:${style}`));
        const colored = { ...placed, chord: color(placed, style, rng.child("color")) };
        const next = chords[i + 1];
        const length = placed.endTick - placed.startTick;
        const canCarve = next !== undefined && length >= meter.barTicks && placed.endTick % meter.barTicks === 0;
        if (!canCarve) {
            read.push(colored);
            return;
        }

        const own = describe(placed.chord);
        const target = describe(next.chord);
        // Chance is keyed by the chord it leads into too, so a progression's last chord reads one way before its
        // repeat and another before the next progression.
        const leading = rng.child(`into:${target.root}:${target.quality}`);
        const carveAt = placed.endTick - approachTicks;

        const resolvesDown = (own.quality === "major" || own.quality === "dominant") && own.root === (target.root + 7) % 12
            && target.quality !== "diminished" && target.quality !== "other";
        if (resolvesDown) {
            const suspend = leading.next() < SUSPEND_CHANCE[style];
            const substitute = style === "jazz" && leading.next() < TRITONE_CHANCE;
            if (!suspend && !substitute) {
                read.push(colored);
                return;
            }
            const first = suspend ? { ...colored, chord: suspended(colored.chord) } : colored;
            const last = substitute ? build(next.chord.tonicNote, 1, "7") : colored.chord;
            read.push({ ...first, endTick: carveAt }, { ...colored, chord: last, startTick: carveAt });
            return;
        }

        if (target.quality === "diminished" || target.quality === "other" || target.root === own.root
            || leading.next() >= APPROACH_CHANCE[style]) {
            read.push(colored);
            return;
        }

        const choices = approaches(style, own.root, target, length >= 2 * meter.barTicks);
        const approach = choices[leading.weighted(choices.map((choice) => choice.weight))].kind;
        const toMinor = target.quality === "minor";
        if (approach === "ii-V") {
            const twoAt = placed.endTick - meter.barTicks;
            read.push({ ...colored, endTick: twoAt },
                { ...colored, chord: build(next.chord.tonicNote, 2, toMinor ? "m7b5" : "m7"), startTick: twoAt, endTick: carveAt },
                { ...colored, chord: build(next.chord.tonicNote, 7, toMinor ? "7b9" : "7"), startTick: carveAt });
            return;
        }
        const chord = approach === "secondary" ? build(next.chord.tonicNote, 7, toMinor && style === "jazz" ? "7b9" : "7")
            : approach === "tritone" ? build(next.chord.tonicNote, 1, "7")
            : build(next.chord.tonicNote, -1, "dim7");
        read.push({ ...colored, endTick: carveAt }, { ...colored, chord, startTick: carveAt });
    });
    return read;
}

/** The step of the bar a chord leading into the next starts on: the bar's second accent, or else its last pulse. */
function carveStep(meter: Meter): number {
    const strong = meter.pulses.find((pulse) => metricWeight(meter, pulse) === 0.75);
    return strong ?? meter.pulses[meter.pulses.length - 1];
}

type Approach = "secondary" | "diminished" | "ii-V" | "tritone";

function approaches(style: HarmonyStyle, from: number, target: { root: number }, roomForTwo: boolean): { kind: Approach; weight: number }[] {
    // A diminished seventh is a passing chord when the bass climbs a whole step through it.
    const climbing = (target.root - from + 12) % 12 === 2;
    if (style === "jazz") {
        return [
            { kind: "ii-V", weight: roomForTwo ? 3 : 0 },
            { kind: "secondary", weight: 2 },
            { kind: "tritone", weight: 2 },
            { kind: "diminished", weight: climbing ? 2 : 0.5 },
        ];
    }
    return [
        { kind: "secondary", weight: 3 },
        { kind: "diminished", weight: climbing ? 3 : 1 },
    ];
}

/** A triad with the extension the style gives it; any other chord as it is. */
function color(placed: PlacedChord, style: HarmonyStyle, rng: Rng): ChordModel {
    const { chord, progression } = placed;
    const { quality, root, triad } = describe(chord);
    const plainSeventh = quality === "dominant" && Chord.getChord(chord.chordType, chord.tonicNote).notes.length === 4;
    if (!triad && !(style === "jazz" && plainSeventh)) {
        return chord;
    }
    const { tonic, scale } = progression.chordProgressionMetadata;
    const key = Scale.get(`${tonic} ${scale}`).notes.map(pitchClassOf);
    const degree = key.indexOf(root) + 1;
    const diatonic = Chord.getChord(chord.chordType, chord.tonicNote).notes.every((note) => key.includes(pitchClassOf(note)));
    const pick = (options: [string, number][]): string => options[rng.weighted(options.map(([, weight]) => weight))][0];

    let type: string | undefined;
    if (style === "jazz") {
        if (quality === "major") {
            type = degree === 5 || degree === 7 || !diatonic ? pick([["7", 2], ["9", 2], ["13", 1]])
                : degree === 1 ? pick([["maj7", 2], ["maj9", 2], ["6", 1], ["69", 1]])
                : pick([["maj7", 2], ["maj9", 1]]);
        } else if (quality === "minor") {
            type = pick([["m7", 3], ["m9", 2]]);
        } else if (quality === "dominant") {
            type = pick([["7", 1], ["9", 2], ["13", 1]]);
        } else if (quality === "diminished") {
            type = "m7b5";
        }
    } else {
        if (quality === "major") {
            type = degree === 5 ? "7" : pick([["add9", 3], ["maj7", 2], [chord.chordType, 1]]);
        } else if (quality === "minor") {
            type = pick([["m7", 3], ["madd9", 1]]);
        } else if (quality === "diminished") {
            type = "m7b5";
        }
    }
    return type === undefined ? chord : spellable({ ...chord, chordType: type }, chord);
}

/** A dominant held back on its fourth: sus4, or 7sus4 when it has a seventh. */
function suspended(chord: ChordModel): ChordModel {
    const hasSeventh = Chord.getChord(chord.chordType, chord.tonicNote).notes
        .some((note) => (pitchClassOf(note) - pitchClassOf(chord.tonicNote) + 12) % 12 === 10);
    return spellable({ ...chord, chordType: hasSeventh ? "7sus4" : "sus4" }, chord);
}

/** The new chord, unless the theory library cannot spell it over its slash bass, when the chord keeps its old type. */
function spellable(chord: ChordModel, fallback: ChordModel): ChordModel {
    const bass = chord.rootNote && chord.rootNote.length > 0 ? chord.rootNote : undefined;
    return Chord.getChord(chord.chordType, chord.tonicNote, bass).empty ? fallback : chord;
}

/** A chord on the root a number of semitones from a note, spelled simply. */
function build(from: string, semitones: number, chordType: string): ChordModel {
    return { tonicNote: transposeNote(from, semitones), chordType, rootNote: null, duration: [] };
}

/**
 * A chord's root and what kind of chord it is, by its third, fifth and
 * seventh: a written Dm7 is minor and a C9 dominant, so either can be led
 * into. `triad` marks the plain triads color extends.
 */
function describe(chord: ChordModel): { root: number; quality: Quality; triad: boolean } {
    const root = pitchClassOf(chord.tonicNote);
    const intervals = new Set(Chord.getChord(chord.chordType, chord.tonicNote).notes.map((note) => (pitchClassOf(note) - root + 12) % 12));
    const has = (...wanted: number[]) => wanted.every((interval) => intervals.has(interval));
    const quality: Quality = has(4, 10) && !has(3) ? "dominant"
        : has(4, 7) && !has(3) ? "major"
        : has(3, 7) && !has(4) ? "minor"
        : has(3, 6) && !has(7) ? "diminished"
        : "other";
    return { root, quality, triad: intervals.size === 3 && quality !== "other" && quality !== "dominant" };
}
