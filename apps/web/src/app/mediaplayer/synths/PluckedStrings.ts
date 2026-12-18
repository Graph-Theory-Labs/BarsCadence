'use strict';

import type * as Tone from 'tone';

/**
 * Plucked strings, recorded before a song plays. Tone's PluckSynth is a
 * Karplus-Strong string: a burst of pink noise into a delay line a period of
 * the note long, fed back on itself at the string's resonance. Its delay line
 * is an AudioWorklet, and in WebKit the first AudioWorklet a context runs
 * moves all of that context's rendering, every instrument and the master bus
 * with it, off the realtime audio thread onto the worklet's own thread, which
 * runs at an ordinary priority, for as long as the page is open. On an iPhone
 * that thread misses its deadlines, heard as static, and a PluckSynth's
 * worklet runs its JavaScript every quantum whether it is sounding or not.
 *
 * So the strings are plucked offline instead, by the same PluckSynth with the
 * same options in an OfflineContext of its own, and the song plays the
 * recordings. Each pitch is recorded {@link TAKES} times: the noise that
 * plucks the string starts somewhere different in Tone's noise each time,
 * which is what keeps a repeated note from sounding like a copy of itself.
 * A recording runs until the string has died away by {@link DECAY_DECIBELS},
 * which for Tone's string is a fixed number of periods set by its resonance.
 * Recordings are kept for the page, by preset, sample rate and pitch, so a
 * song loaded again, or another part on the same preset, records nothing new.
 */

/** Tone's PluckSynth options, as a preset gives them. */
export type PluckOptions = Partial<Tone.PluckSynthOptions>;

/** How many recordings are made of each pitch. */
export const TAKES = 4;

/**
 * Tone's noise is two independent channels, so its string is two strings,
 * left and right, plucked by different noise: recorded in stereo, it keeps
 * its width.
 */
const CHANNELS = 2;

/** How far a string has died away where its recording ends, in decibels. */
const DECAY_DECIBELS = -60;

/** The longest a recording runs, for a string that would ring on and on. */
const MAX_RING_SECONDS = 8;

/**
 * Silence between recordings in the one render: longer than the period of
 * the lowest note, so a string damped at the end of one recording has
 * emptied its delay line before it is plucked for the next.
 */
const GAP_SECONDS = 0.05;

/** How quickly the string is damped at the end of a recording. */
const DAMP_SECONDS = 0.002;

/** A fade over the end of a recording, so ending it where the string has almost died away cannot click. */
const FADE_SECONDS = 0.01;

/** Tone's own default, for a preset that does not give a resonance. */
const DEFAULT_RESONANCE = 0.7;

/** The recordings made, by preset, sample rate and MIDI note. */
const recordings = new Map<string, AudioBuffer[]>();

/** The recordings being made, so two parts asking for the same pitch at once wait for one render. */
const recording = new Map<string, Promise<void>>();

function keyOf(presetId : string, sampleRate : number, midi : number) : string {
    return `${presetId}|${sampleRate}|${midi}`;
}

/**
 * How long a string rings before it has died away by {@link DECAY_DECIBELS}.
 * Each period round the delay line leaves `resonance` of the sound there was,
 * so that is a fixed number of periods, and a low string takes longer.
 */
export function ringSeconds(frequency : number, resonance : number) : number {
    if (!(frequency > 0) || !(resonance > 0) || resonance >= 1) {
        return MAX_RING_SECONDS;
    }
    const periods = Math.log(Math.pow(10, DECAY_DECIBELS / 20)) / Math.log(resonance);
    return Math.min(periods / frequency, MAX_RING_SECONDS);
}

/** The recordings of a pitch, once made. */
export function recordingsOf(presetId : string, sampleRate : number, midi : number) : AudioBuffer[] | undefined {
    return recordings.get(keyOf(presetId, sampleRate, midi));
}

/**
 * Records every pitch here that the preset has no recordings of yet, at the
 * sample rate of the context that will play them, and waits for any that
 * another part is already recording.
 */
export async function recordStrings(toneModule : typeof import('tone'), presetId : string, options : PluckOptions,
    midis : number[], sampleRate : number) : Promise<void> {
    const pitches = Array.from(new Set(midis));
    const waiting = pitches.map((midi) => recording.get(keyOf(presetId, sampleRate, midi))).filter((job) => job !== undefined);
    const missing = pitches.filter((midi) => !recordings.has(keyOf(presetId, sampleRate, midi))
        && !recording.has(keyOf(presetId, sampleRate, midi)));

    if (missing.length > 0) {
        const job = pluck(toneModule, options, missing, sampleRate).then((takes) => {
            takes.forEach((buffers, midi) => recordings.set(keyOf(presetId, sampleRate, midi), buffers));
        }).finally(() => {
            missing.forEach((midi) => recording.delete(keyOf(presetId, sampleRate, midi)));
        });
        missing.forEach((midi) => recording.set(keyOf(presetId, sampleRate, midi), job));
        waiting.push(job);
    }

    await Promise.all(waiting);
}

/**
 * Plucks each pitch {@link TAKES} times on one PluckSynth in one offline
 * render, a take after another with a gap between, and cuts the render into
 * a recording per take. The string is damped at the end of each take, and
 * with nothing fed back its delay line is empty again within a period, so
 * each take starts from a still string as a new PluckSynth would.
 */
async function pluck(toneModule : typeof import('tone'), options : PluckOptions, midis : number[],
    sampleRate : number) : Promise<Map<number, AudioBuffer[]>> {
    const resonance = options.resonance ?? DEFAULT_RESONANCE;
    const plan : { midi : number; frequency : number; start : number; seconds : number }[] = [];
    let time = GAP_SECONDS;
    for (const midi of midis) {
        const frequency = toneModule.Frequency(midi, 'midi').toFrequency();
        const seconds = ringSeconds(frequency, resonance);
        for (let take = 0; take < TAKES; take++) {
            plan.push({ midi, frequency, start: time, seconds });
            time += seconds + GAP_SECONDS;
        }
    }

    const context = new toneModule.OfflineContext(CHANNELS, time, sampleRate);
    const string = new toneModule.PluckSynth({ ...options, context });
    try {
        string.release = DAMP_SECONDS;
        string.toDestination();
        for (const take of plan) {
            string.triggerAttack(take.frequency, take.start);
            string.triggerRelease(take.start + take.seconds);
        }
        const rendered = await context.render();

        // The recordings are made on the context that will play them, as Tone makes its own buffers.
        const player = toneModule.getContext();
        const fadeFrames = Math.round(FADE_SECONDS * sampleRate);
        const takes = new Map<number, AudioBuffer[]>();
        for (const take of plan) {
            const from = Math.round(take.start * sampleRate);
            const frames = Math.max(1, Math.round(take.seconds * sampleRate));
            const buffer = player.createBuffer(CHANNELS, frames, sampleRate);
            for (let channelIndex = 0; channelIndex < CHANNELS; channelIndex++) {
                const channel = buffer.getChannelData(channelIndex);
                channel.set(rendered.getChannelData(channelIndex).subarray(from, from + frames));
                for (let frame = Math.max(0, frames - fadeFrames); frame < frames; frame++) {
                    channel[frame] *= (frames - frame) / fadeFrames;
                }
            }
            takes.set(take.midi, [...(takes.get(take.midi) ?? []), buffer]);
        }
        return takes;
    } finally {
        string.dispose();
        context.dispose();
    }
}
