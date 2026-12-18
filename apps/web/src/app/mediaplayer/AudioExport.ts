'use strict';

import { Midi } from '@tonejs/midi';
import { CompositionModel } from '@barscadence/barsdatamodels';
import { createMasterBus } from './MasterBus';
import { createLocalSynth } from './synths/SynthFactory';
import { brightnessForTrack, expressionForTrack, notesForTrack, pitchBendForTrack } from './ScheduledNotes';
import { MidiUtils } from '../utils/MidiUtils';
import { encodeWav, NORMALIZED_PEAK } from '../utils/WavEncoder';

/** Silence before the first note, so its attack is not clipped at the file's start. */
const LEAD_SECONDS = 0.05;
/** Room after the last note for releases and the reverb to ring out. */
const TAIL_SECONDS = 3;
const SAMPLE_RATE = 44100;

/**
 * A rendered song as a .wav file, made the way the player makes sound: the
 * same synths from the same instrument settings, the same master bus, and
 * notes timed by the file's tempo map, so each section keeps its tempo.
 * Rendered offline, faster than it plays. Instruments muted in the player
 * are left out, so the file is what was being heard. Normalized, the file
 * is brought to full level whatever its mix level, as for one block, which
 * alone would come out as quiet as it sits in the mix.
 */
export async function renderSongToWav(midiData : Uint8Array, composition : CompositionModel,
    mutedInstrumentIds : string[], normalize = false) : Promise<Uint8Array> {
    const Tone = await import('tone');
    const midi = new Midi(midiData);

    const instruments = composition.instruments.filter((instrument) => !mutedInstrumentIds.includes(instrument.instrumentId));

    // Tone.Offline, reworked. Notes go through the offline transport, as the player's go through the live
    // one, so each reaches its synth just ahead of when it plays and voices are reused as the song goes;
    // scheduled all at once, every instrument would hold its most voices for the whole song. Those voices
    // are built while Tone's clock runs, so the clock has to run while the offline context is still Tone's
    // own: Tone.Offline hands the live context back before its clock starts, and a voice built then belongs
    // to the wrong context. The clock runs here without yielding, so nothing else can run in that window;
    // then the browser renders the audio.
    const context = new Tone.OfflineContext(2, LEAD_SECONDS + midi.duration + TAIL_SECONDS, SAMPLE_RATE);
    const internals = context as unknown as { _renderClock? : (asynchronous : boolean) => Promise<void>; workletsAreReady? : () => Promise<void> };
    const clock = internals._renderClock;
    const worklets = internals.workletsAreReady;
    if (typeof clock !== 'function' || typeof worklets !== 'function') {
        throw new Error('this version of Tone renders its offline clock differently; the audio export needs updating');
    }
    const liveContext = Tone.getContext();
    Tone.setContext(context);
    try {
        const bus = createMasterBus(Tone);
        await bus.reverb.ready;
        for (const instrument of instruments) {
            const track = midi.tracks.find((candidate) => candidate.name === instrument.instrumentId);
            if (!track || track.notes.length === 0) {
                continue;
            }
            const synth = createLocalSynth(Tone, bus.input, bus.reverb, instrument.instrumentId,
                MidiUtils.deviceOptionsFor(instrument));
            if (!synth) {
                continue;
            }
            // As the player does before it plays: a plucked part's strings are recorded, here at the file's rate.
            const notes = notesForTrack(track, instrument, composition);
            await synth.prepareVoices(notes);
            for (const note of notes) {
                context.transport.schedule((time) => {
                    synth.triggerAttackRelease(note.name, note.duration, time, note.velocity, note.secondsToNextNote);
                }, LEAD_SECONDS + note.time);
            }
            for (const point of expressionForTrack(track)) {
                context.transport.schedule((time) => {
                    synth.setExpression(point.value, time);
                }, LEAD_SECONDS + point.time);
            }
            for (const point of brightnessForTrack(track)) {
                context.transport.schedule((time) => {
                    synth.setBrightness(point.value, time);
                }, LEAD_SECONDS + point.time);
            }
            for (const point of pitchBendForTrack(track)) {
                context.transport.schedule((time) => {
                    synth.setPitchBend(point.value, time);
                }, LEAD_SECONDS + point.time);
            }
        }
        context.transport.start(0);
        await worklets.call(context);
        await clock.call(context, false);
    } finally {
        Tone.setContext(liveContext);
    }
    // Tone keeps every note's source connected in an offline context, so the browser renders at about the
    // speed of the synths themselves: a busy song can take most of its own length.
    const offline = context.rawContext as unknown as { startRendering() : Promise<AudioBuffer> };
    const rendered = new Tone.ToneAudioBuffer(await offline.startRendering());

    const audio = rendered.get();
    if (!audio) {
        throw new Error('the offline render produced no audio');
    }
    return encodeWav(audio, normalize ? { normalizeTo: NORMALIZED_PEAK } : {});
}
