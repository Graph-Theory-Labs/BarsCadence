/**
 * Just enough of Tone for the synths to be built and played without Web
 * Audio: every node takes any connection, and the params the tests look at
 * record what was scheduled on them.
 */

/** The audio clock the fakes read; a test moves it on by hand. */
export interface FakeClock {
    currentTime : number;
}

/** An AudioParam's schedule, as calls: what each set, ramp or glide was to, and when. */
export class FakeParam {
    public events : { type : 'set' | 'ramp' | 'target'; value : number; time : number }[] = [];

    constructor(private clock : FakeClock, private initial : number = 0) {
    }

    public immediate() : number {
        return this.clock.currentTime;
    }

    /** The value the last event at or before `time` sets; a ramp counts from when it ends. */
    public getValueAtTime(time : number) : number {
        let value = this.initial;
        for (const event of this.events) {
            if (event.time <= time) {
                value = event.value;
            }
        }
        return value;
    }

    public cancelScheduledValues(time : number) : this {
        this.events = this.events.filter((event) => event.time < time);
        return this;
    }

    public setValueAtTime(value : number, time : number) : this {
        this.events.push({ type: 'set', value, time });
        return this;
    }

    public linearRampToValueAtTime(value : number, time : number) : this {
        this.events.push({ type: 'ramp', value, time });
        return this;
    }

    public setTargetAtTime(value : number, time : number) : this {
        this.events.push({ type: 'target', value, time });
        return this;
    }
}

/** Any Tone node: it connects to anything, plays anything, and has the params the synths move. */
export class FakeNode {
    public disposed = false;
    public gain : FakeParam;
    public volume : FakeParam;
    public frequency : FakeParam;
    public Q : FakeParam;
    public detune : FakeParam;
    public envelope : Record<string, unknown> = {};
    public octaves = 0;

    constructor(clock : FakeClock, public options? : unknown) {
        const initial = typeof options === 'number' ? options : 0;
        this.gain = new FakeParam(clock, initial);
        this.volume = new FakeParam(clock, initial);
        this.frequency = new FakeParam(clock);
        this.Q = new FakeParam(clock);
        this.detune = new FakeParam(clock);
    }

    public connect() : this { return this; }
    public chain() : this { return this; }
    public toDestination() : this { return this; }
    public dispose() : this { this.disposed = true; return this; }
    public triggerAttackRelease() : this { return this; }
    public triggerAttack() : this { return this; }
    public triggerRelease() : this { return this; }
    public releaseAll() : this { return this; }
    public set() : this { return this; }
    public get() : Record<string, unknown> { return {}; }
}

/**
 * Tone's PolySynth as far as the preset synth reaches into it: a pool of
 * voices, built as they are asked for, and the interval that would drop
 * idle ones. Without `privatePool` it has none of those private fields, as
 * a Tone that keeps its pool differently would.
 */
export class FakePolySynth extends FakeNode {
    public _voices? : object[];
    public _availableVoices? : object[];
    public _gcTimeout? : number;
    public _getNextAvailableVoice? : () => object;
    public context = { clearInterval: () => {} };

    constructor(clock : FakeClock, options : { options? : { envelope? : { release? : number } } }, privatePool : boolean) {
        super(clock, options);
        if (privatePool) {
            const voices : object[] = [];
            const available : object[] = [];
            this._voices = voices;
            this._availableVoices = available;
            this._gcTimeout = 1;
            this._getNextAvailableVoice = () => {
                const voice = available.shift() ?? {};
                if (!voices.includes(voice)) {
                    voices.push(voice);
                }
                return voice;
            };
        }
    }

    public get() : Record<string, unknown> {
        return { envelope: (this.options as { options? : { envelope? : unknown } }).options?.envelope ?? {} };
    }
}

/** A recording as the synths hold one: a mono channel of samples at a rate. */
export interface FakeBuffer {
    numberOfChannels : number;
    length : number;
    sampleRate : number;
    getChannelData(channel : number) : Float32Array;
}

function fakeBuffer(numberOfChannels : number, length : number, sampleRate : number, fill : number = 0) : FakeBuffer {
    const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length).fill(fill));
    return { numberOfChannels, length, sampleRate, getChannelData: (channel) => channels[channel] };
}

/** Tone's ToneBufferSource as a plucked note uses it: what it was made with, and when it was started and stopped. */
export class FakeBufferSource extends FakeNode {
    public started? : { time : number; offset? : number; duration? : number; gain? : number };
    public stoppedAt? : number;
    public onended : () => void = () => {};

    public start(time : number, offset? : number, duration? : number, gain? : number) : this {
        this.started = { time, offset, duration, gain };
        return this;
    }

    public stop(time : number) : this {
        this.stoppedAt = time;
        return this;
    }
}

/** Tone's PluckSynth, in the offline context it records a string in: the plucks it was asked for. */
export class FakePluckSynth extends FakeNode {
    public release = 1;
    public plucks : { frequency : number; time : number }[] = [];

    public triggerAttack(frequency? : unknown, time? : unknown) : this {
        this.plucks.push({ frequency: frequency as number, time: time as number });
        return this;
    }
}

/** A MIDI note from a name like "C#4", as Tone reads one. */
function midiOf(name : string) : number {
    const match = /^([A-G])(#|b)?(-?\d+)$/.exec(name);
    if (!match) {
        return 69;
    }
    const steps : Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
    return 12 * (Number(match[3]) + 1) + steps[match[1]] + accidental;
}

/** The Tone node classes the synths build, each a FakeNode that notes its name in `built` when made. */
const NODE_CLASSES = ['Gain', 'Volume', 'Filter', 'MembraneSynth', 'NoiseSynth', 'MetalSynth', 'Synth', 'FMSynth', 'AMSynth',
    'MonoSynth', 'Chorus', 'Distortion', 'Vibrato', 'Tremolo', 'Phaser', 'FeedbackDelay'];

/**
 * A stand-in for the tone module, on its own audio clock, with a context of
 * the given lookahead, tick and sample rate. `built` lists every node made,
 * in order, so a test can tell what was built when; `sources` are the
 * buffer sources plucked notes played, and `strings` the PluckSynths that
 * recorded strings offline.
 */
export function fakeTone({ clock = { currentTime: 10 }, lookAhead = 0.25, updateInterval = 0.05, privatePool = true, sampleRate = 48000 }
    : { clock? : FakeClock; lookAhead? : number; updateInterval? : number; privatePool? : boolean; sampleRate? : number } = {}) {
    const built : string[] = [];
    const sources : FakeBufferSource[] = [];
    const strings : FakePluckSynth[] = [];
    const context = {
        lookAhead, updateInterval, sampleRate,
        createBuffer: (channels : number, length : number, rate : number) => fakeBuffer(channels, length, rate),
    };
    const module : Record<string, unknown> = {
        getContext: () => context,
        immediate: () => clock.currentTime,
        now: () => clock.currentTime + lookAhead,
        dbToGain: (db : number) => Math.pow(10, db / 20),
        Frequency: (value : string | number, unit? : string) => {
            const midi = unit === 'midi' ? value as number : midiOf(String(value));
            return { toMidi: () => midi, toFrequency: () => 440 * Math.pow(2, (midi - 69) / 12) };
        },
        // An offline render of a plucked string sounds all the way through, so every recording has something in it.
        OfflineContext: class {
            constructor(public channels : number, public duration : number, public sampleRate : number) {
                built.push('OfflineContext');
            }
            public render() : Promise<FakeBuffer> {
                return Promise.resolve(fakeBuffer(this.channels, Math.ceil(this.duration * this.sampleRate), this.sampleRate, 0.5));
            }
            public dispose() : void {}
        },
        PluckSynth: class extends FakePluckSynth {
            constructor(options? : unknown) {
                super(clock, options);
                built.push('PluckSynth');
                strings.push(this);
            }
        },
        ToneBufferSource: class extends FakeBufferSource {
            constructor(options? : unknown) {
                super(clock, options);
                built.push('ToneBufferSource');
                sources.push(this);
            }
        },
        PolySynth: class extends FakePolySynth {
            constructor(options : { options? : { envelope? : { release? : number } } }) {
                super(clock, options, privatePool);
                built.push('PolySynth');
            }
        },
    };
    for (const name of NODE_CLASSES) {
        module[name] = class extends FakeNode {
            constructor(options? : unknown) {
                super(clock, options);
                built.push(name);
            }
        };
    }
    return { tone: module as unknown as typeof import('tone'), clock, built, sources, strings };
}
