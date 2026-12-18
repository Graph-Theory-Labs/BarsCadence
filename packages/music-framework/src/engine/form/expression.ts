'use strict';

import { MusicIntent, SectionType } from "@barscadence/barsdatamodels";
import { ControlEvent, IntentResult, NoteEvent } from "../score/Score";
import { PPQ } from "../time/Ticks";
import { landingStep } from "../timeline/Meter";
import { Timeline } from "../timeline/Timeline";
import { finalBarTick } from "./ending";

/**
 * How hard the band plays in each kind of section, relative to a chorus, at
 * the default expression. A chorus is the top: shaping only ever brings
 * notes down from where the techniques put them, so nothing clips.
 */
export const ENERGY: { [type in SectionType]: number } = {
    [SectionType.CHORUS]: 1,
    [SectionType.BRIDGE]: 0.9,
    // A section without a type plays as a verse; an outro starts there and fades.
    [SectionType.VERSE]: 0.88,
    [SectionType.OTHER]: 0.88,
    [SectionType.OUTRO]: 0.88,
    [SectionType.INTRO]: 0.82,
    [SectionType.BREAKDOWN]: 0.75,
};

/** At the default expression: how far below its peak a phrase starts, how far it settles into its cadence. */
const PHRASE_RISE = 0.06;
const PHRASE_SETTLE = 0.08;
/** Where in a phrase it peaks, as the melody's arc does. */
const PHRASE_PEAK = 0.6;
/** The lift on a phrase's first downbeat. */
const PHRASE_ACCENT = 0.05;
/** How far the accompaniment eases while a melody sounds. */
const YIELD = 0.06;
/** The most bars a build into a louder section takes. */
const BUILD_BARS = 4;

/** MIDI's Expression controller: the performer's loudness within a note, under the mixer's volume. */
const EXPRESSION_CC = 11;
/** At the default expression: how far under full a held part starts a build, */
const BUILD_DIP = 0.25;
/** how far it eases while a cadence's chord rings, */
const CADENCE_EASE = 0.15;
/** and how far the song's last chord fades. */
const FINAL_FADE = 0.8;

/** MIDI's brightness: a synth's filter, which is how an electronic track opens up and closes down. */
const BRIGHTNESS_CC = 74;
/** How far below open a synth plays in the quietest section, at the default expression. */
const BRIGHTNESS_RANGE = 2.5;

export interface ShapedSection {
    sectionType: SectionType;
    startTick: number;
    endTick: number;
    /** Null for a section with no chords, which plays nothing. */
    timeline: Timeline | null;
    intents: IntentResult[];
}

/**
 * Shapes the song's loudness the way a band plays it, in the notes'
 * velocities, so it is in the MIDI file as well as the player. Three things,
 * each scaled by the song's expression (5 is as described, 0 is none, 10
 * twice as much):
 *
 * - Sections have energy: a chorus at full strength, a verse or bridge a
 *   little under, an intro or breakdown further. The last phrase before a
 *   stronger section builds into it (its last four bars at most).
 * - Every phrase swells toward its peak, about three fifths in, and settles
 *   into its cadence, with a lift on its first downbeat. Drums take the lift
 *   but not the swell: their fills drive to the phrase's end.
 * - Chords, bass and the other accompaniment ease a little while a melody
 *   note sounds, and come back up in its gaps.
 *
 * A note's velocity is fixed once it sounds, so a part on an instrument
 * that sustains (organ, strings, voices, winds, synth pads and leads: see
 * instrumentSustains) also gets MIDI Expression (CC 11) where a held note
 * should move: it swells through a build, eases while a cadence's note
 * rings until the next phrase starts, and the song's last chord fades
 * away. A piano, guitar, bass or drum gets none: its notes decay from the
 * moment they sound, and cannot swell.
 *
 * A part on a synth also gets MIDI brightness (CC 74), which opens and
 * closes its filter with the same energy: full in a chorus, further down
 * the quieter the section, and opening through a build. Nothing acoustic
 * gets it, having no such control.
 */
export function shapeExpression(sections: ShapedSection[], expression: number,
    sustains: (instrumentId: string) => boolean = () => false,
    isSynth: (instrumentId: string) => boolean = () => false): ShapedSection[] {
    const amount = Math.max(0, Math.min(10, expression)) / 5;
    if (amount === 0) {
        return sections;
    }
    const levelOf = (type: SectionType) => Math.max(0.3, 1 - amount * (1 - (ENERGY[type] ?? ENERGY[SectionType.OTHER])));

    return sections.map((section, index) => {
        const { timeline } = section;
        if (!timeline) {
            return section;
        }
        const barTicks = timeline.meter.barTicks;
        const level = levelOf(section.sectionType);
        const next = sections[index + 1];
        const nextLevel = next ? levelOf(next.sectionType) : level;

        // A build: the last phrase's last bars climb to the next section's level.
        const lastPhrase = timeline.phrases[timeline.phrases.length - 1];
        const buildBars = Math.min(lastPhrase.length, BUILD_BARS);
        const buildStart = section.startTick + (lastPhrase.startBar + lastPhrase.length - buildBars) * barTicks;
        const energyAt = (tick: number): number => {
            if (nextLevel <= level || tick < buildStart) {
                return level;
            }
            return level + (nextLevel - level) * Math.min(1, (tick - buildStart) / Math.max(1, section.endTick - buildStart));
        };

        const phraseAt = (tick: number) => {
            const bar = Math.floor((tick - section.startTick) / barTicks);
            const phrase = timeline.phraseAt(bar);
            const start = section.startTick + phrase.startBar * barTicks;
            return { start, position: Math.max(0, Math.min(1, (tick - start) / (phrase.length * barTicks))) };
        };
        const swell = (position: number): number => position < PHRASE_PEAK
            ? 1 - amount * PHRASE_RISE * (1 - position / PHRASE_PEAK)
            : 1 - amount * PHRASE_SETTLE * ((position - PHRASE_PEAK) / (1 - PHRASE_PEAK));
        const nearDownbeat = timeline.meter.stepTicks / 2;

        const leads = section.intents.filter((intent) => intent.intentType === MusicIntent.LEAD);
        const melodySoundsAt = (tick: number, instrumentId: string): boolean => leads.some((intent) =>
            intent.instrumentId !== instrumentId
            && intent.events.some((note) => note.tick <= tick && tick < note.tick + note.durationTicks));

        const building = nextLevel > level;
        const endsSong = section.sectionType === SectionType.OUTRO;
        const finalBar = section.startTick + finalBarTick(timeline);
        const isLast = index === sections.length - 1;
        const landing = landingStep(timeline.meter) * timeline.meter.stepTicks;
        const step = timeline.meter.stepTicks;
        // Where a held part's cadences ring: from each closing bar's landing beat, outside a build and the song's end.
        const cadences = timeline.phrases
            .filter((phrase) => phrase.cadence)
            .map((phrase) => section.startTick + (phrase.startBar + phrase.length - 1) * barTicks + landing)
            .filter((tick) => landing > 0 && !(building && tick >= buildStart) && !(endsSong && tick >= finalBar));

        // Brightness follows the section's energy, spread wider than loudness is: a filter closing is heard
        // as a section pulling back even when the level hardly moves.
        const brightnessFor = (): ControlEvent[] => {
            const controls: ControlEvent[] = [];
            const value = (tick: number) => Math.max(0, Math.min(1, 1 - (1 - energyAt(tick)) * BRIGHTNESS_RANGE));
            for (const phrase of timeline.phrases) {
                const start = section.startTick + phrase.startBar * barTicks;
                if (start >= section.endTick) {
                    continue;
                }
                controls.push({ tick: start, controller: BRIGHTNESS_CC, value: value(start) });
            }
            if (building) {
                for (let tick = buildStart; tick < section.endTick; tick += barTicks / 4) {
                    controls.push({ tick, controller: BRIGHTNESS_CC, value: value(tick) });
                }
            }
            const byTick = new Map<number, ControlEvent>();
            for (const control of controls) {
                byTick.set(control.tick, control);
            }
            return Array.from(byTick.values()).sort((a, b) => a.tick - b.tick);
        };

        const swellsFor = (events: NoteEvent[]): ControlEvent[] => {
            const controls: ControlEvent[] = [];
            const ramp = (from: number, to: number, fromValue: number, toValue: number) => {
                for (let tick = from; tick < to; tick += step) {
                    controls.push({ tick, controller: EXPRESSION_CC, value: fromValue + (toValue - fromValue) * ((tick - from) / Math.max(1, to - from)) });
                }
            };
            const soundsAt = (tick: number) => events.some((note) => note.tick <= tick && tick < note.tick + note.durationTicks);
            for (const ring of cadences) {
                const next = events.find((note) => note.tick > ring)?.tick ?? section.endTick;
                if (next - ring >= PPQ && soundsAt(ring)) {
                    ramp(ring, next, 1, 1 - Math.min(0.5, amount * CADENCE_EASE));
                    controls.push({ tick: next, controller: EXPRESSION_CC, value: 1 });
                }
            }
            // After the cadences, so where a cadence's return to full meets the build's start, the build wins.
            if (building) {
                ramp(buildStart, section.endTick, 1 - Math.min(0.6, amount * BUILD_DIP), 1);
                controls.push({ tick: section.endTick, controller: EXPRESSION_CC, value: 1 });
            }
            if (endsSong && soundsAt(finalBar)) {
                ramp(finalBar, section.endTick, 1, Math.max(0, 1 - amount * FINAL_FADE));
                if (!isLast) {
                    controls.push({ tick: section.endTick, controller: EXPRESSION_CC, value: 1 });
                }
            }
            // One value a tick, the later written winning.
            const byTick = new Map<number, ControlEvent>();
            for (const control of controls) {
                byTick.set(control.tick, control);
            }
            return Array.from(byTick.values()).sort((a, b) => a.tick - b.tick);
        };

        const intents = section.intents.map((intent) => {
            const isDrums = intent.intentType === MusicIntent.DRUM_KIT;
            const accompanies = intent.intentType === MusicIntent.RHYTHM;
            const events = intent.events.map((event): NoteEvent => {
                const phrase = phraseAt(event.tick);
                let factor = energyAt(event.tick);
                if (!isDrums) {
                    factor *= swell(phrase.position);
                }
                if (Math.abs(event.tick - phrase.start) < nearDownbeat) {
                    factor *= 1 + amount * PHRASE_ACCENT;
                }
                if (accompanies && melodySoundsAt(event.tick, intent.instrumentId)) {
                    factor *= 1 - amount * YIELD;
                }
                return { ...event, velocity: Math.max(0.05, Math.min(1, event.velocity * factor)) };
            });
            const controls = [
                ...(!isDrums && sustains(intent.instrumentId) ? swellsFor(events) : []),
                ...(!isDrums && isSynth(intent.instrumentId) ? brightnessFor() : []),
            ].sort((a, b) => a.tick - b.tick);
            return controls.length > 0 ? { ...intent, events, controls } : { ...intent, events };
        });
        return { ...section, intents };
    });
}
