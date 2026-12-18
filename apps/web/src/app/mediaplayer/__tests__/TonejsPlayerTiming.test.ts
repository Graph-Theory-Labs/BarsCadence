import { Midi } from '@tonejs/midi';
import type { LocalSynth } from '../synths/BaseSynth';
import type { WebTonejsPlayer as PlayerClass } from '../TonejsPlayer';

// initialize() loads Tone and builds the master bus; a stand-in for each is enough to see what it sets.
const mockContext = { lookAhead: 0.1, updateInterval: 0.05 };
jest.mock('tone', () => ({ getContext: () => mockContext }));
jest.mock('../MasterBus', () => ({ createMasterBus: () => ({ input: {}, reverb: {}, volume: {} }) }));

// The player quiets Tone's logging through window as it loads, and these tests run without a browser.
let WebTonejsPlayer : typeof PlayerClass;
beforeAll(() => {
    (globalThis as { window? : unknown }).window = {};
    ({ WebTonejsPlayer } = require('../TonejsPlayer'));
});

const LOOK_AHEAD = 0.25;
const TICK = 0.05;

/** From audio time `time` on, the transport is `seconds` into the song, and moving if it runs. */
interface Stretch {
    time : number;
    seconds : number;
    running : boolean;
}

/**
 * Tone's transport as the player uses it: a timeline of where it is from each
 * audio time on, and callbacks at song positions, dispatched on each tick for
 * everything up to the audio clock plus the lookahead.
 */
class FakeTransport {
    public stretches : Stretch[] = [{ time: 0, seconds: 0, running: false }];
    public events : { seconds : number; callback : (time : number) => void }[] = [];
    public bpm = { value: 120 };
    public sampleTime = 1 / 48000;
    public loop = false;
    public loopStart = 0;
    public loopEnd = 0;
    private lastTick : number;

    constructor(private audio : { currentTime : number }) {
        this.lastTick = this.now();
    }

    public now() : number {
        return this.audio.currentTime + LOOK_AHEAD;
    }

    private at(time : number) : Stretch {
        return this.stretches.filter((stretch) => stretch.time <= time + 1e-9).slice(-1)[0];
    }

    public getSecondsAtTime(time : number) : number {
        const stretch = this.at(time);
        return stretch.seconds + (stretch.running ? time - stretch.time : 0);
    }

    get seconds() : number {
        return this.getSecondsAtTime(this.now());
    }

    set seconds(seconds : number) {
        const now = this.now();
        this.from(now, seconds, this.at(now).running, true);
    }

    public start(time : number = this.now(), offset? : number) : this {
        if (!this.at(time).running) {
            this.from(time, offset ?? this.getSecondsAtTime(time), true, offset !== undefined);
        }
        return this;
    }

    public pause(time : number = this.now()) : this {
        if (this.at(time).running) {
            this.from(time, this.getSecondsAtTime(time), false, false);
        }
        return this;
    }

    /** Stopping cancels whatever was set for later and puts the transport back at the top. */
    public stop(time : number = this.now()) : this {
        this.from(time, 0, false, true);
        return this;
    }

    private from(time : number, seconds : number, running : boolean, cancelLater : boolean) : void {
        const kept = this.stretches.filter((stretch) => cancelLater ? stretch.time < time : stretch.time <= time);
        const later = cancelLater ? [] : this.stretches.filter((stretch) => stretch.time > time);
        this.stretches = [...kept, { time, seconds, running }, ...later];
    }

    public schedule(callback : (time : number) => void, seconds : number) : number {
        this.events.push({ seconds, callback });
        return this.events.length;
    }

    public cancel() : this {
        this.events = [];
        return this;
    }

    /** One of Tone's ticks: every callback the transport passes from the last tick up to now(), in time order. */
    public tick() : void {
        const until = this.now();
        const due : { time : number; callback : (time : number) => void }[] = [];
        this.stretches.forEach((stretch, index) => {
            const next = this.stretches[index + 1];
            const from = Math.max(stretch.time, this.lastTick);
            const to = Math.min(next ? next.time : Infinity, until);
            if (!stretch.running || from >= to) {
                return;
            }
            const fromSeconds = stretch.seconds + from - stretch.time;
            const toSeconds = stretch.seconds + to - stretch.time;
            for (const event of this.events) {
                if (event.seconds >= fromSeconds - 1e-9 && event.seconds < toSeconds - 1e-9) {
                    due.push({ time: stretch.time + event.seconds - stretch.seconds, callback: event.callback });
                }
            }
        });
        this.lastTick = until;
        due.sort((a, b) => a.time - b.time).forEach(({ time, callback }) => callback(time));
    }
}

/** A synth that records what it was asked to play and when it was opened and cut. */
function recordingSynth(instrumentId : string) {
    const played : { note : string; duration : number; time : number }[] = [];
    const armed : number[] = [];
    const expression : number[] = [];
    const prepared : string[][] = [];
    let stops = 0;
    const synth : LocalSynth = {
        setVolume: () => {}, destruct: () => {}, getInstrumentId: () => instrumentId,
        stopAll: () => { stops++; }, arm: (time) => { armed.push(time); },
        prepareVoices: async (notes) => { prepared.push(notes.map((note) => note.name)); },
        triggerAttackRelease: (note, duration, time) => { played.push({ note, duration, time }); },
        setExpression: (value, time) => { expression.push(time); }, setBrightness: () => {}, setPitchBend: () => {},
        setMute: () => {}, getMute: () => false,
    };
    return { synth, played, armed, expression, prepared, stops: () => stops };
}

/** A song on one track, 'lead': a note every `step` seconds, `count` of them, each lasting `length`. */
function song(step : number, count : number, length : number) : Uint8Array {
    const midi = new Midi();
    midi.header.setTempo(120);
    const track = midi.addTrack();
    track.name = 'lead';
    for (let i = 0; i < count; i++) {
        track.addNote({ midi: 60 + (i % 12), time: i * step, duration: length, velocity: 0.8 });
    }
    return midi.toArray();
}

async function playerWith(midiFile : Uint8Array) {
    const audio = { currentTime: 10 };
    const transport = new FakeTransport(audio);
    const timeouts : { at : number; callback : () => void }[] = [];
    const context = {
        state: 'running',
        rawContext: audio,
        get currentTime() { return audio.currentTime; },
        setTimeout(callback : () => void, delay : number) {
            timeouts.push({ at: audio.currentTime + LOOK_AHEAD + delay, callback });
            return timeouts.length;
        },
    };
    const tone = {
        getTransport: () => transport,
        getContext: () => context,
        context,
        now: () => audio.currentTime + LOOK_AHEAD,
        immediate: () => audio.currentTime,
        start: async () => {},
    };

    const lead = recordingSynth('lead');
    const player = new WebTonejsPlayer();
    const internals = player as unknown as { isInitialized : boolean; toneModule : unknown; instrumentMap : Map<string, LocalSynth> };
    internals.isInitialized = true;
    internals.toneModule = tone;
    internals.instrumentMap = new Map([['lead', lead.synth]]);
    player.setPlayerId('MAIN_EDITOR');

    const heard : number[] = [];
    player.onTimestampChanged((event, playerId, timestamp) => { heard.push(timestamp); });
    let stopped = 0;
    player.onPlaybackStopped(() => { stopped++; });

    await player.loadMidiContent({ lead: 0 }, midiFile, 120, false, true);

    /** Moves the audio clock on, ticking every 50 ms as Tone does; a stall moves it with no tick at all. */
    const advance = (seconds : number, { stall = false } = {}) => {
        const end = audio.currentTime + seconds;
        while (audio.currentTime < end - 1e-9) {
            audio.currentTime = stall ? end : Math.min(end, audio.currentTime + TICK);
            if (stall) {
                return;
            }
            for (const timeout of timeouts.filter((candidate) => candidate.at <= tone.now())) {
                timeouts.splice(timeouts.indexOf(timeout), 1);
                timeout.callback();
            }
            transport.tick();
        }
    };
    /** Lets the player's playhead polling run once, and returns what it said. */
    const poll = () => {
        jest.advanceTimersByTime(17);
        return heard[heard.length - 1];
    };

    return { player, audio, transport, lead, advance, poll, heard, stopped: () => stopped };
}

beforeEach(() => {
    jest.useFakeTimers();
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

test('the player gives Tone a quarter second of lookahead and keeps its tick at 50 ms', async () => {
    const player = new WebTonejsPlayer();

    await player.initialize();

    expect(mockContext.lookAhead).toBe(0.25);
    expect(mockContext.updateInterval).toBe(0.05);
});

test('a play starts the transport at the lookahead, opens the instruments for then, and its first notes are in time', async () => {
    const { player, audio, transport, lead, advance } = await playerWith(song(0.25, 8, 0.2));
    const pressed = audio.currentTime;

    await player.playMidiContent({ lead: 0 }, new Uint8Array(), 120, false, true);

    const startsAt = pressed + LOOK_AHEAD;
    expect(transport.stretches.slice(-1)).toEqual([{ time: startsAt, seconds: 0, running: true }]);
    expect(lead.armed).toEqual([startsAt]);
    expect(lead.expression).toEqual([startsAt]);

    // The first tick dispatches the first notes a good way ahead of the audio clock.
    advance(TICK);
    expect(lead.played[0].note).toBe('C4');
    expect(lead.played[0].time).toBe(startsAt);
    expect(lead.played[0].duration).toBeCloseTo(0.2, 9);
    expect(lead.played[0].time - audio.currentTime).toBeGreaterThan(0.19);
});

test('the playhead follows what is heard, not what Tone has dispatched', async () => {
    const { player, advance, poll } = await playerWith(song(0.25, 16, 0.2));

    await player.playMidiContent({ lead: 0 }, new Uint8Array(), 120, false, true);
    // Until the start is heard, the song is where it starts.
    expect(poll()).toBe(0);

    advance(1);
    // A second after play was pressed, three quarters of a second have been heard; the transport is at one.
    expect(poll()).toBeCloseTo(750, 6);
});

test('a seek while playing opens the instruments as the new position starts, drops what was on its way for the old one, '
    + 'and reports the new position until it is heard', async () => {
    const { player, audio, transport, lead, advance, poll } = await playerWith(song(0.05, 200, 0.04));
    await player.playMidiContent({ lead: 0 }, new Uint8Array(), 120, false, true);
    advance(1);
    // Part way to the next tick, so the old position has notes still to be dispatched.
    advance(0.03, { stall: true });

    const stopsBefore = lead.stops();
    await player.seekToTimestamp(5000);
    const restartsAt = audio.currentTime + LOOK_AHEAD + transport.sampleTime;
    expect(lead.armed.slice(-1)).toEqual([restartsAt]);
    expect(lead.stops()).toBe(stopsBefore + 1);

    const before = lead.played.length;
    expect(poll()).toBe(5000);
    advance(TICK);
    const after = lead.played.slice(before);
    // Nothing from the old position gets through, the note at 1 s that was still on its way included; the new
    // position starts right as the gain is open again.
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((note) => note.time >= restartsAt - 1e-9)).toBe(true);
    expect(after[0]).toEqual({ note: 'E4', duration: expect.closeTo(0.04, 2), time: expect.closeTo(restartsAt, 9) });
    expect(poll()).toBe(5000);

    advance(0.5);
    expect(poll()).toBeGreaterThan(5000);
    expect(poll()).toBeLessThan(5500);
});

test('a pause stops where the song was heard, and resuming plays what was dispatched but not heard', async () => {
    const { player, transport, lead, advance } = await playerWith(song(0.25, 16, 0.2));
    const paused : number[] = [];
    player.onPlaybackPaused((event, playerId, timestamp) => { paused.push(timestamp); });
    await player.playMidiContent({ lead: 0 }, new Uint8Array(), 120, false, true);
    advance(1);

    const at = await player.pause();

    expect(at).toBeCloseTo(750, 6);
    expect(paused).toEqual([at]);
    expect(transport.seconds).toBeCloseTo(0.75, 9);

    // The note at 0.75 s was dispatched before the pause but never heard; it plays again on resume.
    const beforeResume = lead.played.length;
    advance(2);
    await player.resume();
    advance(TICK);
    const replayed = lead.played.slice(beforeResume);
    expect(replayed[0].note).toBe('D#4');
    expect(lead.played.filter((note) => note.note === 'D#4').length).toBe(2);
});

test('the song stops once its end is heard, not a lookahead before', async () => {
    // Eight notes a quarter second apart, the last ending at 2 s.
    const { player, audio, lead, advance, stopped } = await playerWith(song(0.25, 8, 0.25));
    const pressed = audio.currentTime;
    await player.playMidiContent({ lead: 0 }, new Uint8Array(), 120, false, true);
    const end = pressed + LOOK_AHEAD + 2;
    const stopsBefore = lead.stops();

    // Tone reaches the end a lookahead early; the sound has not.
    advance(end - LOOK_AHEAD + TICK - audio.currentTime);
    expect(stopped()).toBe(0);
    expect(lead.stops()).toBe(stopsBefore);

    advance(end + TICK - audio.currentTime);
    expect(stopped()).toBe(1);
    expect(lead.stops()).toBe(stopsBefore + 1);

    // Played through, the song starts again from the top.
    await player.resume();
    advance(TICK);
    expect(lead.played.slice(-1)[0].note).toBe('C4');
});

test('a pause or a seek before the end is heard overtakes the stop', async () => {
    const { player, audio, advance, stopped } = await playerWith(song(0.25, 8, 0.25));
    const pressed = audio.currentTime;
    await player.playMidiContent({ lead: 0 }, new Uint8Array(), 120, false, true);
    const end = pressed + LOOK_AHEAD + 2;

    advance(end - LOOK_AHEAD + TICK - audio.currentTime);
    await player.seekToTimestamp(500);
    advance(0.5);
    expect(stopped()).toBe(0);

    advance(1.5 - LOOK_AHEAD);
    await player.pause();
    advance(1);
    expect(stopped()).toBe(0);
});

test('a note that reaches its synth late starts just after the audio clock, ends where it would have, '
    + 'and is reported once a play', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { player, audio, lead, advance } = await playerWith(song(0.1, 40, 0.5));
    await player.playMidiContent({ lead: 0 }, new Uint8Array(), 120, false, true);
    advance(0.5);

    // The main thread is held up for 0.35 s: the next tick comes after the first two notes it dispatches were due.
    const before = lead.played.length;
    advance(0.35, { stall: true });
    advance(TICK);
    const clockAtDispatch = audio.currentTime;
    const dispatched = lead.played.slice(before);
    const late = dispatched.filter((note) => Math.abs(note.time - (clockAtDispatch + 0.005)) < 1e-9);
    expect(late.length).toBe(2);
    // Each keeps its end: the first was due 0.15 s before the tick came, the second 0.05 s.
    expect(late[0].duration).toBeCloseTo(0.5 - 0.155, 9);
    expect(late[1].duration).toBeCloseTo(0.5 - 0.055, 9);
    // The rest were dispatched in time and play where they were.
    expect(dispatched.slice(2).every((note) => note.time > clockAtDispatch + 0.003)).toBe(true);

    expect(warn).not.toHaveBeenCalled();
    await player.pause();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('2 notes');
    expect(warn.mock.calls[0][0]).toContain('150.0 ms late');
});

test('a song rendered ahead of play has its instruments prepared, with the transport left alone', async () => {
    const { player, transport, lead } = await playerWith(song(0.5, 4, 0.25));
    lead.prepared.length = 0;
    const scheduled = transport.events.length;
    const stretches = transport.stretches.length;

    await player.prepareMidiContent({ lead: 0, absent: 1 }, song(0.5, 4, 0.25));

    expect(lead.prepared).toEqual([['C4', 'C#4', 'D4', 'D#4']]);
    expect(transport.events.length).toBe(scheduled);
    expect(transport.stretches.length).toBe(stretches);
});
