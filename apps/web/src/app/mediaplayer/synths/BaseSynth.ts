'use strict';

import type * as Tone from 'tone';
import { DecibelUtils } from '../../utils/DecibelUtils';
import type { ScheduledNote } from '../ScheduledNotes';

export interface LocalSynth {
    setVolume(volume : number) : void;
    destruct() : void;
    getInstrumentId() : string;
    /** Silences the instrument at once: releases every voice and closes the kill gain. */
    stopAll() : void;
    /**
     * Reopens the kill gain so the instrument sounds again from `time`, the
     * audio time the transport (re)starts: fully open then and not before,
     * so nothing dispatched ahead of a stop leaks through, and never sooner
     * than a kill still closing allows.
     */
    arm(time : number) : void;
    /**
     * Builds the voices these notes need before they play, where an
     * instrument's voices are made as notes ask for them. Building one costs a
     * handful of audio nodes, and built while the song plays that is heard as
     * a click. An instrument whose voices all exist already does nothing. A
     * plucked instrument records its strings, which takes a moment, so this
     * is waited for before the song plays.
     */
    prepareVoices(notes : ScheduledNote[]) : Promise<void>;
    /**
     * @param secondsToNextNote seconds from this note's start to the next note on
     * the same track, if any. A monophonic synth uses it to decide whether the
     * note ends or glides into its successor.
     */
    triggerAttackRelease(note : string, duration : number, time : number, velocity : number, secondsToNextNote? : number) : void;
    /**
     * Sets the instrument's expression (MIDI CC 11), 0 to 1, from `time` on: a held
     * note's swell or fade. A short glide rather than a step, so a sounding note does not click.
     */
    setExpression(value : number, time : number) : void;
    /**
     * Sets the instrument's brightness (MIDI CC 74), 0 to 1, from `time` on: how far
     * open a synth's filter is. An instrument without a filter to move ignores it.
     */
    setBrightness(value : number, time : number) : void;
    /**
     * Bends the instrument by semitones from `time` on (MIDI pitch bend): every
     * voice together, as a single line bends. An instrument that cannot bend a
     * sounding note ignores it.
     */
    setPitchBend(semitones : number, time : number) : void;
    /** Mutes or unmutes the instrument at the audio clock. A muted instrument keeps its volume for when it is unmuted. */
    setMute(muteValue : boolean) : void;
    getMute() : boolean;
}

export abstract class BaseSynth<T extends Tone.ToneAudioNode> implements LocalSynth {

    protected instrumentId : string;

    protected volumeNode : Tone.Volume;

    protected toneModule : typeof import('tone');

    protected signalChainNodes : Tone.ToneAudioNode[];

    protected sourceNode : T | undefined;

    /**
     * A plain gain right after the source. Stopping ramps it to zero at the
     * audio clock's current time, which cuts every voice whether or not its
     * envelope can still be reached. Releasing a voice is not enough on its
     * own: the transport dispatches notes a lookahead (a quarter second)
     * ahead of the audio clock, and a release scheduled before a voice's
     * attack is ignored by the envelope, so that voice plays out its full
     * duration after a pause.
     */
    protected killGain : Tone.Gain | undefined;

    /** The performer's loudness within a note, MIDI Expression (CC 11), right after the kill gain. */
    protected expressionGain : Tone.Gain | undefined;

    protected isCreated : boolean;

    protected outputNode : Tone.ToneAudioNode;

    /** The player's shared reverb; every instrument sends into it instead of owning a reverb. */
    protected reverbBus : Tone.ToneAudioNode;

    protected reverbSend : Tone.Gain | undefined;

    /** The instrument's volume in decibels, kept while it is muted so unmuting returns to it. */
    private volumeDecibels : number;

    private isMuted : boolean;

    public static INITIAL_VOLUME_PERCENTAGE = 55;

    /** Seconds for the kill gain to close. Short enough to feel instant, long enough not to click. */
    private static KILL_RAMP_SECONDS = 0.01;

    /** Seconds for the kill gain to reopen. */
    private static ARM_RAMP_SECONDS = 0.02;

    /** Seconds a volume or mute change takes: at once to the ear, but a ramp rather than a step, which would click. */
    private static VOLUME_RAMP_SECONDS = 0.005;

    /** Time constant of an expression change: a curve's steps are sixteenths apart, so this smooths them into a line. */
    private static EXPRESSION_SMOOTHING_SECONDS = 0.03;

    /** The velocity a pitched note is as loud at as it was before velocities were curved (see playedLevel). */
    private static UNCHANGED_VELOCITY = 0.8;

    /**
     * How loud a pitched note plays for its velocity. Loudness follows the
     * square of velocity, as most instruments' velocity response does, where a
     * linear map would leave soft and hard notes a few decibels apart. Scaled
     * so a note at 0.8 plays as loud as it did linearly: softer notes come out
     * quieter than before and the hardest a little louder. The drum synth has
     * its own curve.
     */
    public static playedLevel(velocity : number) : number {
        return velocity * velocity / BaseSynth.UNCHANGED_VELOCITY;
    }

    /**
     * Moves a volume to `decibels` at the audio clock, over a few
     * milliseconds. Tone's own value setter schedules the change at its
     * now(), which is a lookahead (a quarter second) behind what is heard,
     * so a mute or a turn of the volume would lag by that much.
     */
    public static moveVolume(volume : Tone.Param<'decibels'>, decibels : number) : void {
        const now = volume.immediate();
        // Read before cancelling, so a change made while the last one is still ramping carries on from where it is.
        const current = volume.getValueAtTime(now);
        volume.cancelScheduledValues(now);
        volume.setValueAtTime(current, now);
        volume.linearRampToValueAtTime(decibels, now + BaseSynth.VOLUME_RAMP_SECONDS);
    }

    constructor(toneModule : typeof import('tone'), outputNode : Tone.ToneAudioNode, reverbBus : Tone.ToneAudioNode,
        instrumentId : string) {
        this.instrumentId = instrumentId;
        this.toneModule = toneModule;
        this.isCreated = false;
        this.outputNode = outputNode;
        this.reverbBus = reverbBus;
        this.volumeDecibels = DecibelUtils.logScalePercentageToDecibel(BaseSynth.INITIAL_VOLUME_PERCENTAGE);
        this.isMuted = false;
        //create a synth for each track
        this.volumeNode = new this.toneModule.Volume(this.volumeDecibels);
        this.volumeNode.connect(this.outputNode);
        this.signalChainNodes = [];
    }

    public getIsCreated() : boolean {
        return this.isCreated;
    }

    public create() : void {
        this.sourceNode = this.createSourceNode();
        this.killGain = new this.toneModule.Gain(1);
        this.expressionGain = new this.toneModule.Gain(1);
        this.signalChainNodes.push(this.killGain, this.expressionGain);

        const effects = this.createEffects();
        this.signalChainNodes.push(...effects);

        this.sourceNode.chain(this.killGain, this.expressionGain, ...effects, this.volumeNode);

        // The send hangs off the volume node so instrument volume and mute apply to the reverb too.
        this.reverbSend = new this.toneModule.Gain(this.getReverbSend());
        this.signalChainNodes.push(this.reverbSend);
        this.volumeNode.connect(this.reverbSend);
        this.reverbSend.connect(this.reverbBus);
        this.isCreated = true;
    }

    abstract createSourceNode() : T;

    /** The effects between the kill gain and the volume node, in order. None by default. */
    protected createEffects() : Tone.ToneAudioNode[] {
        return [];
    }

    /** Level sent to the shared reverb, 0..1. */
    protected getReverbSend() : number {
        return 0.2;
    }

    public setVolume(volume : number) : void {
        this.volumeDecibels = volume;
        if (!this.isMuted) {
            BaseSynth.moveVolume(this.volumeNode.volume, volume);
        }
    }

    /**
     * Disposes every node this instrument created. Disposing a node does not reach
     * the nodes connected to it, so each one is disposed on its own; the guard skips
     * any a subclass already disposed.
     */
    public destruct() : void {
        const nodes = [this.sourceNode, ...this.signalChainNodes, this.volumeNode];
        for (const node of nodes) {
            if (node && !node.disposed) {
                node.dispose();
            }
        }
    }

    public getInstrumentId() : string {
        return this.instrumentId;
    }

    abstract triggerAttackRelease(note : string, duration : number, time : number, velocity : number, secondsToNextNote? : number) : void;

    /** Releases every sounding voice. The kill gain handles the ones a release cannot reach. */
    protected abstract releaseVoices() : void;

    public stopAll() : void {
        if (!this.sourceNode || !this.killGain) {
            throw new Error('sourceNode is undefined');
        }

        this.releaseVoices();

        const now = this.toneModule.immediate();
        const gain = this.killGain.gain;
        // Read before cancelling: a stop made while the gain is reopening closes it from where it is, not from shut.
        const current = gain.getValueAtTime(now);
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(current, now);
        gain.linearRampToValueAtTime(0, now + BaseSynth.KILL_RAMP_SECONDS);
    }

    public arm(time : number) : void {
        if (!this.killGain) {
            return;
        }

        // Notes for where the song was are dispatched up to a lookahead ahead, and play until the transport
        // restarts at `time`; the gain stays shut through them and is fully open just as it restarts. It never
        // starts opening before a kill still in flight has closed (with room to spare, so the cancel below
        // cannot catch the kill's own end), so a seek closes and reopens it in order.
        const closed = this.toneModule.immediate() + 2 * BaseSynth.KILL_RAMP_SECONDS;
        const start = Math.max(time - BaseSynth.ARM_RAMP_SECONDS, closed);
        const gain = this.killGain.gain;
        gain.cancelScheduledValues(start);
        gain.setValueAtTime(gain.getValueAtTime(start), start);
        gain.linearRampToValueAtTime(1, start + BaseSynth.ARM_RAMP_SECONDS);
    }

    /** Nothing to build by default; an instrument whose voices are made on demand overrides this. */
    public async prepareVoices(_notes : ScheduledNote[]) : Promise<void> {
    }

    public setExpression(value : number, time : number) : void {
        if (!this.expressionGain) {
            return;
        }
        const gain = this.expressionGain.gain;
        gain.cancelScheduledValues(time);
        gain.setTargetAtTime(Math.max(0, Math.min(1, value)), time, BaseSynth.EXPRESSION_SMOOTHING_SECONDS);
    }

    /** Nothing to open or close by default; a synth built on a filter overrides this. */
    public setPitchBend(_semitones : number, _time : number) : void {
        // Nothing to bend by default; a synth whose voices can be detuned bends them.
    }

    public setBrightness(_value : number, _time : number) : void {
    }

    public setMute(muteValue : boolean) : void {
        this.isMuted = muteValue;
        BaseSynth.moveVolume(this.volumeNode.volume, muteValue ? -Infinity : this.volumeDecibels);
    }

    public getMute() : boolean {
        return this.isMuted;
    }
}
