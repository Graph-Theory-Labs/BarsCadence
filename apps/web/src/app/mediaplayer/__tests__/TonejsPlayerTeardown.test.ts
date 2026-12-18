import type { LocalSynth } from '../synths/BaseSynth';
import type { WebTonejsPlayer as PlayerClass } from '../TonejsPlayer';

// The player quiets Tone's logging through window as it loads, and these tests run without a browser.
let WebTonejsPlayer : typeof PlayerClass;
beforeAll(() => {
    (globalThis as { window? : unknown }).window = {};
    ({ WebTonejsPlayer } = require('../TonejsPlayer'));
});

/** A synth that records what the player did to it. */
function fakeSynth(instrumentId : string) {
    const calls = { destructs: 0, stops: 0 };
    const synth : LocalSynth = {
        setVolume: () => {}, destruct: () => { calls.destructs++; }, getInstrumentId: () => instrumentId,
        stopAll: () => { calls.stops++; }, arm: () => {}, prepareVoices: async () => {}, triggerAttackRelease: () => {},
        setExpression: () => {}, setBrightness: () => {}, setPitchBend: () => {},
        setMute: () => {}, getMute: () => false,
    };
    return { synth, calls };
}

/** Just enough of Tone for the teardown path: a transport that can be cancelled, paused and seeked. */
const fakeTone = () => ({
    getTransport: () => ({ cancel: () => {}, pause: () => {}, stop: () => {}, start: () => {}, seconds: 0, bpm: { value: 120 } }),
    immediate: () => 0,
});

function playerWith(synths : { synth : LocalSynth }[]) : PlayerClass {
    const player = new WebTonejsPlayer();
    const internals = player as unknown as { isInitialized : boolean; toneModule : unknown; instrumentMap : Map<string, LocalSynth> };
    internals.isInitialized = true;
    internals.toneModule = fakeTone();
    internals.instrumentMap = new Map(synths.map(({ synth }) => [synth.getInstrumentId(), synth]));
    return player;
}

test('deleting every device disposes every instrument, so switching compositions leaves nothing running', async () => {
    const synths = ['lead', 'bass', 'drums'].map(fakeSynth);
    const player = playerWith(synths);

    player.deleteAllVirtualDevices();
    // The instruments are disposed a tick later, once Tone has finished stopping.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(synths.map((s) => s.calls.destructs)).toEqual([1, 1, 1]);
    expect(await player.hasVirtualDevice('lead')).toBe(false);
});

test('resetting the state disposes them too', async () => {
    const synths = ['lead', 'pad'].map(fakeSynth);
    const player = playerWith(synths);

    player.resetState();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(synths.map((s) => s.calls.destructs)).toEqual([1, 1]);
});

test('a seek tells the timestamp listeners where it landed, so a paused counter and playhead follow it', async () => {
    const player = playerWith([]);
    player.setPlayerId('MAIN_EDITOR');
    const heard : [string, number][] = [];
    player.onTimestampChanged((event, playerId, timestamp) => { heard.push([playerId, timestamp]); });

    await player.seekToTimestamp(4500);

    expect(heard).toEqual([['MAIN_EDITOR', 4500]]);
});
