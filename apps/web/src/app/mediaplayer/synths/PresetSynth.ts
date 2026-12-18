'use strict';

import type * as Tone from 'tone';

import { BaseSynth } from './BaseSynth';
import { recordingsOf, recordStrings } from './PluckedStrings';
import { EffectSpec, SynthPreset, VELOCITY_TONE } from './SynthPresets';
import { peakPolyphony, ScheduledNote } from '../ScheduledNotes';

/** A plucked note: the recording of its string playing, and when it was plucked. */
interface PluckedNote {
    source : Tone.ToneBufferSource;
    start : number;
}

/** Tone's Monophonic base class is not exported from its index; these are its concrete voices. */
type MonoVoice = Tone.Synth | Tone.FMSynth | Tone.AMSynth | Tone.MonoSynth | Tone.MembraneSynth;

/**
 * A pitched instrument built from a {@link SynthPreset}: one Tone voice type
 * with its options, an effect chain, a velocity-following filter and a send
 * to the shared reverb bus.
 */
export class PresetSynth extends BaseSynth<Tone.ToneAudioNode> {

    /**
     * How many plucked notes ring at once. A PluckSynth has one string, and
     * a pluck preset had eight of them in turn, so the ninth note took over
     * the string of the first and cut it short; the recordings keep to that.
     */
    private static PLUCK_STRINGS = 8;

    /** How quickly a string still ringing is damped when a ninth note takes its place. */
    private static PLUCK_DAMP_SECONDS = 0.02;

    /** Voices built beyond the notes sounding at once, for a release that outlasts its envelope. */
    private static VOICE_HEADROOM = 2;

    /** The warnings already logged, so each is logged once rather than once an instrument. */
    private static warned : Set<string> = new Set();

    /** The release assumed for a preset whose envelope does not give one in seconds. */
    private static ASSUMED_RELEASE_SECONDS = 1;

    private preset : SynthPreset;

    private poly : Tone.PolySynth | undefined;

    /** Where a pluck preset's notes play, at the preset's trim. */
    private pluckMixer : Tone.Gain | undefined;

    /** The sample rate of the context a pluck preset plays in, which its strings are recorded at. */
    private pluckSampleRate : number = 0;

    /** The plucked notes still ringing, oldest first. */
    private plucked : PluckedNote[] = [];

    /** Which take of a pitch the next plucked note plays, in turn. */
    private nextTake : number = 0;

    private velocityFilter : Tone.Filter | undefined;

    /** How far open the filter is asked to be, 0 to 1, from the brightness the file carries. */
    private brightness : number = 1;

    /** The velocity the filter was last opened for, so a change of brightness keeps the tone of the note sounding. */
    private lastVelocity : number = 1;

    /** The one voice of a mono preset. */
    private monoVoice : MonoVoice | undefined;

    /**
     * Whether the note now sounding has no release scheduled because the next
     * note was announced as overlapping it. That next note then glides in
     * instead of attacking.
     */
    private legatoPending : boolean = false;

    /**
     * A note runs into the next one when the gap left after it is at most this
     * fraction of the note's own length. The engine scales notes to a share of
     * the space before the next onset, so only legato 10 makes them touch; a
     * fifth of slack lets legato 8 and 9 glide on their fast passages while
     * detached lines still attack cleanly.
     */
    private static LEGATO_SLACK = 0.2;

    /** Where the filter sits for a preset with no tone of its own: open enough to be no filter at all. */
    private static OPEN_HZ = 20000;

    /** How far brightness can close the filter, in octaves, at nothing. */
    private static BRIGHTNESS_OCTAVES = 4;

    /** Time constant of a pitch bend's move: the engine writes a bend as closely spaced steps, and this smooths them into a line. */
    private static BEND_GLIDE_SECONDS = 0.004;

    /** A short glide rather than a step, so a sounding note does not click as the filter moves. */
    private static FILTER_GLIDE_SECONDS = 0.005;

    constructor(toneModule : typeof import('tone'), outputNode : Tone.ToneAudioNode, reverbBus : Tone.ToneAudioNode,
        instrumentId : string, preset : SynthPreset) {
        super(toneModule, outputNode, reverbBus, instrumentId);
        this.preset = preset;
    }

    public getPresetId() : string {
        return this.preset.id;
    }

    public createSourceNode() : Tone.ToneAudioNode {
        const Tone = this.toneModule;
        const voice = this.preset.voice;
        const maxPolyphony = this.preset.maxPolyphony ?? 32;
        const trimDb = this.preset.trimDb ?? 0;

        if (voice.kind === 'pluck') {
            // The strings are recorded before the song plays (see PluckedStrings) and their recordings play here.
            this.pluckMixer = new Tone.Gain(Tone.dbToGain(trimDb));
            this.pluckSampleRate = Tone.getContext().sampleRate;
            return this.pluckMixer;
        }

        if (this.preset.mono) {
            const mono = this.createMonoVoice();
            mono.volume.value = trimDb;
            this.monoVoice = mono;
            return mono;
        }

        let poly : Tone.PolySynth;
        switch (voice.kind) {
            case 'fm':
                poly = new Tone.PolySynth({ maxPolyphony, voice: Tone.FMSynth, options: voice.options }) as unknown as Tone.PolySynth;
                break;
            case 'am':
                poly = new Tone.PolySynth({ maxPolyphony, voice: Tone.AMSynth, options: voice.options }) as unknown as Tone.PolySynth;
                break;
            case 'mono':
                poly = new Tone.PolySynth({ maxPolyphony, voice: Tone.MonoSynth, options: voice.options }) as unknown as Tone.PolySynth;
                break;
            case 'membrane':
                poly = new Tone.PolySynth({ maxPolyphony, voice: Tone.MembraneSynth, options: voice.options }) as unknown as Tone.PolySynth;
                break;
            case 'synth':
            default:
                poly = new Tone.PolySynth({ maxPolyphony, voice: Tone.Synth, options: voice.options });
                break;
        }
        poly.volume.value = trimDb;
        this.poly = poly;
        PresetSynth.keepVoices(poly);
        return poly;
    }

    /**
     * A PolySynth drops an idle voice from its pool every second and builds a
     * new one the next time a note needs it, inside the callback that plays
     * that note. Offline that is pathological: the clock runs ahead of the
     * audio, so the dropped voice may still have notes to render and stays
     * connected and running while the pool builds more, which over a song
     * piles up into thousands of running nodes and an export slower than the
     * song. Live it is heard: building a voice's oscillators and filters in
     * the moment a note is due is enough of a stall for Safari to click. The
     * pool is kept either way, so it settles at the song's polyphony, which
     * {@link prepareVoices} builds before a note is due. (The interval is a
     * private Tone field, and tone is pinned to the version it was read
     * from; without it the chord that widens the pool costs a click, and the
     * export is slower.)
     */
    private static keepVoices(poly : Tone.PolySynth) : void {
        const gcTimeout = (poly as unknown as { _gcTimeout? : number })._gcTimeout;
        if (typeof gcTimeout === 'number' && gcTimeout >= 0) {
            poly.context.clearInterval(gcTimeout);
        } else {
            PresetSynth.warnOnce('keepVoices', 'Bars player: this Tone keeps its PolySynth voice pool differently; '
                + 'idle voices will be dropped and built again while songs play, which can click.');
        }
    }

    /**
     * Takes voices from the pool until it holds as many as these notes ask
     * for, then hands them all back unused. Tone takes a voice when the
     * transport callback for its note runs, a lookahead and up to a tick
     * before the note, and a voice is free again only once its note has died
     * away, which Tone notices on a tick up to one later. So each note is
     * counted from a lead before it until a tick after its release: every
     * start earlier by the lead is the same, for the count, as every tail
     * longer by it. A couple of voices are kept spare on top.
     *
     * A pluck preset has no pool; its strings are recorded instead, every
     * pitch these notes pluck (see PluckedStrings).
     */
    public async prepareVoices(notes : ScheduledNote[]) : Promise<void> {
        if (notes.length === 0) {
            return;
        }
        if (this.preset.voice.kind === 'pluck') {
            await this.recordStrings(notes.map((note) => note.name));
            return;
        }
        if (!this.poly) {
            return;
        }

        const context = this.toneModule.getContext() as Tone.Context;
        const held = this.releaseSeconds() + context.lookAhead + 2 * context.updateInterval;
        const voiceCount = peakPolyphony(notes, held) + PresetSynth.VOICE_HEADROOM;

        const pool = this.poly as unknown as { _getNextAvailableVoice? : () => unknown; _availableVoices? : unknown[] };
        if (typeof pool._getNextAvailableVoice !== 'function' || !Array.isArray(pool._availableVoices)) {
            // A Tone that keeps its pool differently; the voices are built as the song asks for them, as before.
            PresetSynth.warnOnce('prepareVoices', 'Bars player: this Tone keeps its PolySynth voice pool differently; '
                + 'voices will be built while songs play, which can click.');
            return;
        }

        const taken : unknown[] = [];
        for (let voice = 0; voice < voiceCount; voice++) {
            const next = pool._getNextAvailableVoice();
            if (!next) {
                break;
            }
            taken.push(next);
        }
        pool._availableVoices.push(...taken);
    }

    /**
     * Records the strings for these notes that this preset has no recordings
     * of yet. A string that cannot be recorded stays silent, said once in
     * the console, rather than stopping the song from loading.
     */
    private async recordStrings(notes : string[]) : Promise<void> {
        const voice = this.preset.voice;
        if (voice.kind !== 'pluck') {
            return;
        }

        const midis = notes.map((note) => this.toneModule.Frequency(note).toMidi());
        try {
            await recordStrings(this.toneModule, this.preset.id, voice.options, midis, this.pluckSampleRate);
        } catch (error) {
            PresetSynth.warnOnce(`recordStrings:${this.preset.id}`, `Bars player: the ${this.preset.id} strings could not be `
                + `recorded, so its notes will be silent: ${error}`);
        }
    }

    private static warnOnce(key : string, message : string) : void {
        if (!PresetSynth.warned.has(key)) {
            PresetSynth.warned.add(key);
            console.warn(message);
        }
    }

    /** How long a voice keeps ringing after its note ends, from the preset's own envelope. */
    private releaseSeconds() : number {
        const envelope = (this.poly?.get() as { envelope? : { release? : unknown } } | undefined)?.envelope;
        return typeof envelope?.release === 'number' ? envelope.release : PresetSynth.ASSUMED_RELEASE_SECONDS;
    }

    private createMonoVoice() : MonoVoice {
        const Tone = this.toneModule;
        const voice = this.preset.voice;
        switch (voice.kind) {
            case 'fm': return new Tone.FMSynth(voice.options as Partial<Tone.FMSynthOptions>);
            case 'am': return new Tone.AMSynth(voice.options as Partial<Tone.AMSynthOptions>);
            case 'mono': return new Tone.MonoSynth(voice.options as Partial<Tone.MonoSynthOptions>);
            case 'membrane': return new Tone.MembraneSynth(voice.options as Partial<Tone.MembraneSynthOptions>);
            case 'synth': return new Tone.Synth(voice.options as Partial<Tone.SynthOptions>);
            case 'pluck':
            default:
                throw new Error(`preset ${this.preset.id}: a ${voice.kind} voice cannot be mono`);
        }
    }

    protected createEffects() : Tone.ToneAudioNode[] {
        const nodes : Tone.ToneAudioNode[] = [];

        // Every preset gets the filter: a preset with no tone of its own sits wide open, where it does nothing
        // until the song's brightness closes it.
        const tone = this.velocityTone();
        this.velocityFilter = new this.toneModule.Filter({
            type: 'lowpass',
            frequency: tone ? tone.base * Math.pow(2, tone.octaves) : PresetSynth.OPEN_HZ,
            Q: tone?.Q ?? 0.7,
            rolloff: -12
        });
        nodes.push(this.velocityFilter);

        for (const spec of this.preset.effects ?? []) {
            nodes.push(this.createEffect(spec));
        }

        return nodes;
    }

    protected getReverbSend() : number {
        return this.preset.reverbSend ?? 0.2;
    }

    /**
     * Bends every voice together: the one voice of a mono preset, or each of a
     * PolySynth's, which Tone keeps to itself but whose detune can be moved
     * on the audio clock. Plucked strings cannot be bent once sounding and
     * ignore it.
     */
    public setPitchBend(semitones : number, time : number) : void {
        const cents = semitones * 100;
        const voices : MonoVoice[] = this.monoVoice
            ? [this.monoVoice]
            : ((this.poly as unknown as { _voices? : MonoVoice[] } | undefined)?._voices ?? []);
        for (const voice of voices) {
            voice.detune.setTargetAtTime(cents, time, PresetSynth.BEND_GLIDE_SECONDS);
        }
    }

    public setBrightness(value : number, time : number) : void {
        this.brightness = Math.max(0, Math.min(1, value));
        // A note already sounding moves with it, which is the point of a filter sweep.
        this.openFilter(this.lastVelocity, time);
    }

    /** Where the filter sits: the preset's tone for this velocity, closed by however dark the song asks for. */
    private openFilter(velocity : number, time : number) : void {
        if (!this.velocityFilter) {
            return;
        }
        this.lastVelocity = velocity;
        const tone = this.velocityTone();
        const open = tone ? tone.base * Math.pow(2, tone.octaves * velocity) : PresetSynth.OPEN_HZ;
        const cutoff = open * Math.pow(2, PresetSynth.BRIGHTNESS_OCTAVES * (this.brightness - 1));
        this.velocityFilter.frequency.setTargetAtTime(Math.max(40, cutoff), time, PresetSynth.FILTER_GLIDE_SECONDS);
    }

    /** How the preset's tone follows velocity: its own filter, or its family's (see VELOCITY_TONE). */
    private velocityTone() : SynthPreset['velocityFilter'] {
        return this.preset.velocityFilter ?? VELOCITY_TONE[this.preset.id];
    }

    private createEffect(spec : EffectSpec) : Tone.ToneAudioNode {
        const Tone = this.toneModule;
        switch (spec.type) {
            case 'chorus': {
                const chorus = new Tone.Chorus({
                    frequency: spec.frequency ?? 1.5,
                    delayTime: spec.delayTime ?? 3.5,
                    depth: spec.depth ?? 0.5,
                    wet: spec.wet ?? 0.5
                });
                chorus.start();
                return chorus;
            }
            case 'distortion':
                return new Tone.Distortion({ distortion: spec.amount, oversample: spec.oversample ?? 'none', wet: spec.wet ?? 1 });
            case 'vibrato':
                return new Tone.Vibrato({ frequency: spec.frequency, depth: spec.depth });
            case 'tremolo': {
                const tremolo = new Tone.Tremolo({ frequency: spec.frequency, depth: spec.depth });
                tremolo.start();
                return tremolo;
            }
            case 'phaser':
                return new Tone.Phaser({
                    frequency: spec.frequency, octaves: spec.octaves, baseFrequency: spec.baseFrequency, wet: spec.wet ?? 0.5
                });
            case 'lowpass':
                return new Tone.Filter({ type: 'lowpass', frequency: spec.frequency, Q: spec.Q ?? 0.7, rolloff: -12 });
            case 'highpass':
                return new Tone.Filter({ type: 'highpass', frequency: spec.frequency, Q: spec.Q ?? 0.7, rolloff: -12 });
            case 'peak':
                return new Tone.Filter({ type: 'peaking', frequency: spec.frequency, Q: spec.Q, gain: spec.gain });
            case 'delay':
                return new Tone.FeedbackDelay({ delayTime: spec.delayTime, feedback: spec.feedback, wet: spec.wet });
        }
    }

    public triggerAttackRelease(note : string, duration : number, time : number, velocity : number, secondsToNextNote? : number) : void {
        if (!this.sourceNode) {
            throw new Error('sourceNode is undefined');
        }

        this.openFilter(velocity, time);

        const level = BaseSynth.playedLevel(velocity);
        if (this.pluckMixer) {
            // A plucked string decays on its own; the note length does not shorten it.
            this.pluck(note, time, level);
            return;
        }

        const pitch = this.drifted(note);
        if (this.poly) {
            this.poly.triggerAttackRelease(pitch, duration, time, level);
            return;
        }

        if (this.monoVoice && this.preset.mono) {
            this.triggerMono(this.monoVoice, this.preset.mono.glide, pitch, duration, time, level, secondsToNextNote);
        }
    }

    /**
     * Plays a recording of the string for this note, at its level, nudged
     * within the preset's drift by playing it a little fast or slow. The
     * takes of a pitch play in turn. A pitch with no recording, which a
     * song's own notes always have once it is loaded, is recorded for next
     * time and not played.
     */
    private pluck(note : string, time : number, level : number) : void {
        const Tone = this.toneModule;
        const takes = recordingsOf(this.preset.id, this.pluckSampleRate, Tone.Frequency(note).toMidi());
        if (!takes || !this.pluckMixer) {
            void this.recordStrings([note]);
            return;
        }

        const drift = this.preset.drift;
        const cents = drift ? (Math.random() * 2 - 1) * drift : 0;
        const source = new Tone.ToneBufferSource({
            url: takes[this.nextTake++ % takes.length],
            playbackRate: Math.pow(2, cents / 1200),
            fadeOut: PresetSynth.PLUCK_DAMP_SECONDS,
        }).connect(this.pluckMixer);
        const plucked : PluckedNote = { source, start: time };
        source.onended = () => {
            this.plucked = this.plucked.filter((ringing) => ringing !== plucked);
        };
        source.start(time, 0, undefined, level);
        this.plucked.push(plucked);

        // A ninth note takes the string of the first still ringing, which is damped as this one is plucked.
        while (this.plucked.length > PresetSynth.PLUCK_STRINGS) {
            const oldest = this.plucked.shift() as PluckedNote;
            oldest.source.stop(Math.max(time, oldest.start));
        }
    }

    /**
     * The note's frequency, nudged a random amount within the preset's drift.
     * The PolySynth keys its voices by the rounded MIDI note, so a few cents
     * either way still releases the right voice.
     */
    private drifted(note : string) : string | number {
        const drift = this.preset.drift;
        if (!drift) {
            return note;
        }
        const cents = (Math.random() * 2 - 1) * drift;
        return this.toneModule.Frequency(note).toFrequency() * Math.pow(2, cents / 1200);
    }

    /**
     * One voice, played like a keyboardist with one finger down at a time.
     * A note that runs into the next one keeps sounding and the next one
     * glides in on the same envelope; a note with a gap after it releases
     * and the next one attacks fresh with no glide. Notes come in time
     * order, so one flag carries the decision from each note to the next.
     */
    private triggerMono(voice : MonoVoice, glide : number, note : string | number, duration : number, time : number,
        velocity : number, secondsToNextNote : number | undefined) : void {
        const runsIntoNext = secondsToNextNote !== undefined
            && secondsToNextNote - duration <= duration * PresetSynth.LEGATO_SLACK;

        if (this.legatoPending) {
            voice.set({ portamento: glide });
            voice.setNote(note, time);
        } else {
            voice.set({ portamento: 0 });
            voice.triggerAttack(note, time, velocity);
        }

        if (runsIntoNext) {
            this.legatoPending = true;
        } else {
            this.legatoPending = false;
            voice.triggerRelease(time + duration);
        }
    }

    protected releaseVoices() : void {
        if (this.poly) {
            this.poly.releaseAll();
        }
        if (this.monoVoice) {
            this.monoVoice.triggerRelease();
            this.legatoPending = false;
        }
        // Plucked strings have no release stage. The kill gain silences them, and they are damped under it, so a
        // string plucked before a stop, or one dispatched to be plucked just after it, does not ring on when the
        // gain opens again.
        const now = this.toneModule.immediate();
        for (const { source, start } of this.plucked) {
            source.stop(Math.max(now, start));
        }
        this.plucked = [];
    }

    public destruct() : void {
        for (const { source } of this.plucked) {
            if (!source.disposed) {
                source.dispose();
            }
        }
        this.plucked = [];
        super.destruct();
    }
}
