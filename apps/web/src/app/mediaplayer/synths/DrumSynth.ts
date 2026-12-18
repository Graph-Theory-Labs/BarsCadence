'use strict';

import type * as Tone from 'tone';

import { BaseSynth } from './BaseSynth';
import type { ScheduledNote } from '../ScheduledNotes';

/**
 * One drum voice: a synth that hits when its note name arrives. The hit
 * length is fixed per drum because a drum rings by its own envelope, not by
 * how long the MIDI note is held.
 */
interface DrumVoice {
    hit(time : number, velocity : number) : void;
}

/**
 * A drum kit synthesised from Tone's percussion voices, keyed by the note
 * names in {@link DrumKitNotes}: membranes for kick and toms, filtered noise
 * for snare and hi-hat, metal synths for ride and cymbals. Only the drums a
 * song plays are made, so a kit that only plays kick, snare and hats stays
 * small, and they are made when the song is loaded (see prepareVoices).
 *
 * Velocity shapes the hit, not only its level. The engine's grooves send four
 * bands: accents near 1, normal hits around 0.85, off-beats around 0.65 and
 * ghost notes around 0.4, all scaled down by section intensity. A ghost snare
 * is a short, dark tap; an accented hat opens up and rings; a soft kick loses
 * its click. That is what makes fills and phrase ends read as played.
 */
export class DrumSynth extends BaseSynth<Tone.Gain> {

    private voices : Map<string, DrumVoice> = new Map();

    /** The open hat's noise, so a closed hat can choke it. */
    private openHatNoise : Tone.NoiseSynth | undefined;

    constructor(toneModule : typeof import('tone'), outputNode : Tone.ToneAudioNode, reverbBus : Tone.ToneAudioNode,
        instrumentId : string) {
        super(toneModule, outputNode, reverbBus, instrumentId);
    }

    public createSourceNode() : Tone.Gain {
        return new this.toneModule.Gain(1);
    }

    protected getReverbSend() : number {
        return 0.12;
    }

    public triggerAttackRelease(note : string, duration : number, time : number, velocity : number) : void {
        this.voiceFor(note).hit(time, velocity);
    }

    /**
     * Builds the voice of every drum these notes hit. Built on its first hit
     * instead, a drum's voice was made inside the transport callback that
     * plays it, and a cymbal's metal synth takes about 6 ms to build, usually
     * on a section's downbeat: enough of a stall for the note to click.
     */
    public async prepareVoices(notes : ScheduledNote[]) : Promise<void> {
        if (!this.sourceNode) {
            return;
        }

        for (const note of notes) {
            this.voiceFor(note.name);
        }
    }

    /** The voice for a drum-kit note name, built the first time it is asked for. */
    private voiceFor(note : string) : DrumVoice {
        if (!this.sourceNode) {
            throw new Error('sourceNode is undefined');
        }

        let voice = this.voices.get(note);
        if (!voice) {
            voice = this.createVoice(note, this.sourceNode);
            this.voices.set(note, voice);
        }
        return voice;
    }

    protected releaseVoices() : void {
        // Drum voices are one-shots; the kill gain silences anything still ringing.
    }

    /** Builds the voice for a drum-kit note name (see DrumKitNotes). */
    private createVoice(note : string, output : Tone.ToneAudioNode) : DrumVoice {
        switch (note) {
            case 'A1': return this.kick(output);
            case 'B1': return this.snare(output);
            case 'D1': return this.hiHat(output);
            case 'C3': return this.openHiHat(output);
            case 'D3': return this.rim(output);
            case 'C1': return this.ride(output);
            case 'E1': return this.cymbal(output, 260, 1.4);
            case 'F1': return this.cymbal(output, 300, 1.7);
            case 'G1': return this.cymbal(output, 340, 1.2);
            case 'A2': return this.cymbal(output, 220, 2.2);
            case 'B2': return this.cymbal(output, 400, 0.9);
            case 'C2': return this.tom(output, 'A1');
            case 'D2': return this.tom(output, 'C2');
            case 'E2': return this.tom(output, 'E2');
            case 'F2': return this.tom(output, 'G2');
            case 'G2': return this.tom(output, 'B2');
            default:   return this.tom(output, note);
        }
    }

    private track<T extends Tone.ToneAudioNode>(node : T) : T {
        this.signalChainNodes.push(node);
        return node;
    }

    /** Ghost notes sit further under the beat than a linear velocity would put them. */
    private static level(velocity : number) : number {
        return Math.pow(velocity, 1.4);
    }

    private kick(output : Tone.ToneAudioNode) : DrumVoice {
        const synth = this.track(new this.toneModule.MembraneSynth({
            pitchDecay: 0.05,
            octaves: 6,
            oscillator: { type: 'sine' },
            envelope: { attack: 0.001, decay: 0.45, sustain: 0.01, release: 0.4, attackCurve: 'exponential' },
            volume: 2
        }));
        synth.connect(output);
        return {
            hit: (time, velocity) => {
                // The pitch sweep is the click. A soft kick is a thud; a hard one snaps.
                synth.octaves = 3 + 3.5 * velocity;
                synth.envelope.decay = 0.3 + 0.2 * velocity;
                synth.triggerAttackRelease('C1', 0.5, time, DrumSynth.level(velocity));
            }
        };
    }

    private snare(output : Tone.ToneAudioNode) : DrumVoice {
        const Tone = this.toneModule;
        const noise = this.track(new Tone.NoiseSynth({
            noise: { type: 'white' },
            envelope: { attack: 0.001, decay: 0.18, sustain: 0, release: 0.05 },
            volume: -4
        }));
        const bandpass = this.track(new Tone.Filter({ type: 'bandpass', frequency: 1800, Q: 0.8 }));
        noise.chain(bandpass, output);

        const body = this.track(new Tone.MembraneSynth({
            pitchDecay: 0.02,
            octaves: 2,
            oscillator: { type: 'sine' },
            envelope: { attack: 0.001, decay: 0.13, sustain: 0, release: 0.05 },
            volume: -6
        }));
        body.connect(output);

        return {
            hit: (time, velocity) => {
                const ghost = velocity < 0.5;
                // A ghost note is a short dark tap, mostly stick on head; an accent cracks with a longer wire rattle.
                const noiseDecay = ghost ? 0.07 : 0.12 + 0.12 * velocity;
                noise.envelope.decay = noiseDecay;
                bandpass.frequency.setValueAtTime(ghost ? 900 : 1200 + 1400 * velocity, time);
                bandpass.Q.setValueAtTime(ghost ? 1.6 : 0.8, time);
                noise.triggerAttackRelease(noiseDecay, time, DrumSynth.level(velocity));
                body.triggerAttackRelease('A2', 0.13, time, ghost ? velocity * 0.9 : DrumSynth.level(velocity));
            }
        };
    }

    private hiHat(output : Tone.ToneAudioNode) : DrumVoice {
        const Tone = this.toneModule;
        const noise = this.track(new Tone.NoiseSynth({
            noise: { type: 'white' },
            envelope: { attack: 0.001, decay: 0.06, sustain: 0, release: 0.02 },
            volume: -10
        }));
        const highpass = this.track(new Tone.Filter({ type: 'highpass', frequency: 7000, Q: 1 }));
        noise.chain(highpass, output);
        return {
            hit: (time, velocity) => {
                // Tight and dark when soft, a short open bark on accents. There is no separate
                // open hat in the kit map, so the accent band is where the openness lives.
                const accent = velocity > 0.8;
                const decay = accent ? 0.16 + 0.2 * (velocity - 0.8) : 0.03 + 0.04 * velocity;
                noise.envelope.decay = decay;
                highpass.frequency.setValueAtTime(accent ? 5500 : 6500 + 3000 * (1 - velocity), time);
                noise.triggerAttackRelease(decay, time, DrumSynth.level(velocity));
                // The foot closes the hat: whatever the open hat was ringing stops here.
                this.openHatNoise?.triggerRelease(time);
            }
        };
    }

    private openHiHat(output : Tone.ToneAudioNode) : DrumVoice {
        const Tone = this.toneModule;
        const noise = this.track(new Tone.NoiseSynth({
            noise: { type: 'white' },
            envelope: { attack: 0.001, decay: 0.45, sustain: 0, release: 0.04 },
            volume: -12
        }));
        const highpass = this.track(new Tone.Filter({ type: 'highpass', frequency: 5000, Q: 1.2 }));
        noise.chain(highpass, output);
        this.openHatNoise = noise;
        return {
            hit: (time, velocity) => {
                // Louder is longer and a touch brighter; the next closed hat cuts it short either way.
                const decay = 0.25 + 0.3 * velocity;
                noise.envelope.decay = decay;
                highpass.frequency.setValueAtTime(4500 + 1500 * velocity, time);
                noise.triggerAttackRelease(decay, time, DrumSynth.level(velocity));
            }
        };
    }

    /** Cross-stick: a short woody click with almost no ring. */
    private rim(output : Tone.ToneAudioNode) : DrumVoice {
        const Tone = this.toneModule;
        const click = this.track(new Tone.Synth({
            oscillator: { type: 'square' },
            envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.02 },
            volume: -10
        }));
        click.connect(output);
        const noise = this.track(new Tone.NoiseSynth({
            noise: { type: 'white' },
            envelope: { attack: 0.001, decay: 0.02, sustain: 0, release: 0.01 },
            volume: -16
        }));
        const bandpass = this.track(new Tone.Filter({ type: 'bandpass', frequency: 2800, Q: 2 }));
        noise.chain(bandpass, output);
        return {
            hit: (time, velocity) => {
                click.triggerAttackRelease('D5', 0.03, time, velocity);
                noise.triggerAttackRelease(0.02, time, velocity);
            }
        };
    }

    private ride(output : Tone.ToneAudioNode) : DrumVoice {
        const synth = this.track(new this.toneModule.MetalSynth({
            harmonicity: 5.1,
            modulationIndex: 24,
            resonance: 6000,
            octaves: 1.2,
            envelope: { attack: 0.001, decay: 0.9, release: 0.3 },
            volume: -16
        }));
        synth.connect(output);
        return { hit: (time, velocity) => synth.triggerAttackRelease(320, 0.9, time, velocity) };
    }

    private cymbal(output : Tone.ToneAudioNode, frequency : number, decay : number) : DrumVoice {
        const synth = this.track(new this.toneModule.MetalSynth({
            harmonicity: 3.1,
            modulationIndex: 32,
            resonance: 4000,
            octaves: 1.5,
            envelope: { attack: 0.001, decay, release: 0.5 },
            volume: -14
        }));
        synth.connect(output);
        return { hit: (time, velocity) => synth.triggerAttackRelease(frequency, decay, time, velocity) };
    }

    private tom(output : Tone.ToneAudioNode, pitch : string) : DrumVoice {
        const synth = this.track(new this.toneModule.MembraneSynth({
            pitchDecay: 0.04,
            octaves: 3,
            oscillator: { type: 'sine' },
            envelope: { attack: 0.001, decay: 0.4, sustain: 0.01, release: 0.3 },
            volume: -2
        }));
        synth.connect(output);
        return { hit: (time, velocity) => synth.triggerAttackRelease(pitch, 0.4, time, velocity) };
    }
}
