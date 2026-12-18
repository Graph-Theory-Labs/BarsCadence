'use strict';

import { CommonMediaPlayer } from "./CommonMediaPlayer";
import { Midi } from '@tonejs/midi';
import { DecibelUtils } from "../utils/DecibelUtils";
import { BaseSynth, LocalSynth } from "./synths/BaseSynth";
import { createMasterBus, MasterBus } from "./MasterBus";
import { createLocalSynth } from "./synths/SynthFactory";
import { CompositionModel, VirtualDeviceOptions } from "@barscadence/barsdatamodels";
import { brightnessForTrack, expressionAt, expressionForTrack, ExpressionPoint, notesForTrack, pitchBendForTrack, ScheduledNote } from "./ScheduledNotes";
import { LocalCompositions } from "../storage/LocalCompositions";
import type * as Tone from 'tone';

(window as any)['TONE_SILENCE_LOGGING'] = true;

/**
 * Read this for performance related info:
 * https://padenot.github.io/web-audio-perf/
 * see on envelope shape:
 * https://upload.wikimedia.org/wikipedia/commons/thumb/e/ea/ADSR_parameter.svg/1920px-ADSR_parameter.svg.png
 */
/** Exported for tests; the app uses the single instance below. */
export class WebTonejsPlayer implements CommonMediaPlayer {

    /**
     * Ticks per quarter note of the file being played, read from its header
     * when it is loaded. The engine writes at 480; nothing here assumes that.
     */

    private static POLLING_TIME_IN_MILLISECONDS : number = 17;

    /**
     * How far ahead of the audio clock Tone dispatches, in seconds. Its
     * default, a tenth of a second on a tick every 50 ms, leaves only 30-45 ms
     * of real headroom, and the phone layout takes more than that: playback
     * reaching a new section re-selects it and refits the whole grid, and with
     * the inspector sheet open mounts the section editor, stalling the main
     * thread for 90-156 ms (measured in WebKit). A note dispatched after its
     * time lands in the past, where WebKit starts its envelopes at once, and a
     * few milliseconds' attack becomes a one-sample step: a click. A quarter
     * second kept 130 ms or more of margin through the same stalls. The
     * context's latencyHint would be the usual lever, but WebKit ignores it.
     */
    private static LOOK_AHEAD_SECONDS : number = 0.25;

    /** How often Tone dispatches, in seconds: its default, which setting the lookahead halves. */
    private static UPDATE_INTERVAL_SECONDS : number = 0.05;

    /** A note due less than this far ahead of the audio clock is late: its attack would not start where it should. */
    private static LATE_NOTE_MARGIN_SECONDS : number = 0.003;

    /** How far after the audio clock a late note starts instead, so its attack still ramps. */
    private static LATE_NOTE_START_SECONDS : number = 0.005;

    /** The least a late note plays, for one so late that its end has passed too. */
    private static LATE_NOTE_MINIMUM_SECONDS : number = 0.01;

    /** Tone's own arithmetic can put the first tick after a start a hair before it; a callback that close is not stale. */
    private static START_TOLERANCE_SECONDS : number = 1e-6;

    /** A song paused this close to its end, or past it, starts again from the top. */
    private static AT_END_SECONDS : number = 0.1;

    private isLooping : boolean;

    private isPlaying : boolean;

    private bpm : number;

    private instrumentMap : Map<string, LocalSynth>;

    private onTimestampChangedCallbacks : ((event : any, playerId: string, timestamp : number) => void)[];

    private onPlaybackStoppedCallbacks : ((event : string, playerId : string) => void)[];

    private onPlaybackPausedCallbacks : ((event : string, playerId : string, timestamp : number) => void)[];

    private onInstrumentTerminatedCallbacks : ((event : any, playerId: string, instrumentId : string) => void)[];

    private onInstrumentMuteChangeCallbacks : ((event : any, playerId: string, instrumentId : string, isMuted : boolean) => void)[];

    private onVolumeChangedCallbacks : ((event : any, playerId: string, volumePercentage : number) => void)[];

    private onMuteChangedCallbacks : ((event : any, playerId: string, isMuted : boolean) => void)[];

    private timestampIntervalId : NodeJS.Timeout | null;

    private trackDurationInMs : number;

    private playerId : string;

    private toneModule : typeof import('tone') | null;

    private isInitialized : boolean;

    /** The player volume, last in the master bus. */
    private mainVolumeNode : Tone.Volume | null;

    /** Where instruments connect: the mix processing, the shared reverb and the player volume. */
    private masterBus : MasterBus | null;

    /** Each instrument's expression and brightness curves in the loaded file, so a seek can start them where they are. */
    private expressionCurves : Map<string, ExpressionPoint[]> = new Map();

    private brightnessCurves : Map<string, ExpressionPoint[]> = new Map();

    /** Each instrument's pitch bend in the loaded file, so a seek can start a bend where it is. */
    private bendCurves : Map<string, ExpressionPoint[]> = new Map();

    /**
     * Where the transport last started or restarted: the audio time, and the
     * song position it started from. Tone dispatches a lookahead early, so
     * callbacks for earlier times, where the song was before a pause or a
     * seek, may still be on their way; they are dropped. Until the audio
     * clock gets there, the song is heard at the position it starts from.
     */
    private startPoint : { time : number; seconds : number } = { time: 0, seconds: 0 };

    /**
     * Counts every play, pause, stop, seek and load, so a stop waiting for
     * the end of the song to be heard can tell that one came after it.
     */
    private playGeneration : number = 0;

    /** How many notes of this play reached their synth too late to start on time, and how late the latest was, in seconds. */
    private lateNotes : { count : number; worstSeconds : number } = { count: 0, worstSeconds: 0 };

    private compositionModel : CompositionModel | null; 

    /** Counts the songs loaded, so a stretch being joined on can tell that its song has been replaced. */
    private loadCount : number = 0;

    /** The transport's events for each stretch of the loaded song, oldest first: the song itself, then what was joined on. */
    private stretchEvents : number[][] = [];

    /** The event that stops the song at its end, moved on each time a stretch is joined on. */
    private endEvent : number | null = null;

    /** How many stretches of a song stay scheduled: the newest, the one playing, and the one before. */
    private static readonly STRETCHES_KEPT = 3;

    public constructor() {
        this.isLooping = false;
        this.isPlaying = false;
        this.playerId = '';
        this.instrumentMap = new Map<string, any>();
        this.onTimestampChangedCallbacks = [];
        this.timestampIntervalId = null;
        this.onPlaybackStoppedCallbacks = [];
        this.onPlaybackPausedCallbacks = [];
        this.onInstrumentTerminatedCallbacks = [];
        this.onInstrumentMuteChangeCallbacks = [];
        this.bpm = 120;
        this.trackDurationInMs = 0;
        this.toneModule = null;
        this.isInitialized = false;
        this.mainVolumeNode = null;
        this.masterBus = null;
        this.compositionModel = null;
        this.onVolumeChangedCallbacks = [];
        this.onMuteChangedCallbacks = [];
    }

    /**
     * Sets he player ID
     * @param playerId the current player id
     */
    public setPlayerId(playerId : string) : void {
        this.playerId = playerId;
    }

    public syncCompositionModel() : void {
        this.compositionModel = LocalCompositions.getActiveCompositionModel();
    }

    /** The song whose instruments the next load reads, for one that is not the composition open in the editor. */
    public setCompositionModel(compositionModel : CompositionModel | null) : void {
        this.compositionModel = compositionModel;
    }

    /**
     * Initialized the tonejs player.
     * @returns promise that resolves with tonejs is spun up.
     */
    public async initialize() : Promise<void> {
        if (this.isInitialized) {
            return;
        }

        this.toneModule = await import('tone');
        // Everywhere, desktop included (see LOOK_AHEAD_SECONDS). Setting the lookahead halves the tick
        // interval, which is set back after it.
        const context = this.toneModule.getContext() as Tone.Context;
        context.lookAhead = WebTonejsPlayer.LOOK_AHEAD_SECONDS;
        context.updateInterval = WebTonejsPlayer.UPDATE_INTERVAL_SECONDS;
        this.masterBus = createMasterBus(this.toneModule);
        this.mainVolumeNode = this.masterBus.volume;
        this.isInitialized = true;
    }

    /**
     * Helper method to retrieve initialization status.
     * @returns true if the player is initialized, false otherwise.
     */
    public getIsInitialized() : boolean {
        return this.isInitialized;
    }

    /**
     * Helper method to retrieve the tonejs module.
     * @returns the tonejs module.
     */
    public getToneModule() : typeof import('tone') {
        if (!this.isInitialized || !this.toneModule) {
            throw new Error('TonejsPlayer is not initialized');
        }

        return this.toneModule;
    }

    /**
     * Creates a virtual music device. This will initialize the needed tonejs nodes
     * @returns promise that resolves when the device is created.
     */
    public async createVirtualDevice(instrumentId : string, deviceOptions : VirtualDeviceOptions) : Promise<void> {
        if (!this.isInitialized || !this.toneModule || !this.mainVolumeNode) {
            throw new Error('TonejsPlayer is not initialized');
        }

        if (!this.masterBus) {
            throw new Error('TonejsPlayer is not initialized');
        }
        const { input, reverb } = this.masterBus;

        const localSynth = createLocalSynth(this.toneModule, input, reverb, instrumentId, deviceOptions);
        if (!localSynth) {
            console.error("Sampler or Synth device ID must be specified");
            return;
        }

        // An instrument built again under the same id replaces the old one, which is disposed rather than
        // left connected and running.
        this.instrumentMap.get(instrumentId)?.destruct();
        this.instrumentMap.set(instrumentId, localSynth);
    }

    /**
     * Sets the volue of the player.
     * @param volumePercentage volume as a percentage
     * @returns resolves when the volume is set.
     */
    public async setVolume(volumePercentage : number) : Promise<void> {
        if (!this.isInitialized || !this.toneModule || !this.mainVolumeNode) {
            return;
        }

        const volume = DecibelUtils.logScalePercentageToDecibel(volumePercentage);
        const currentVolume = DecibelUtils.logScaleDecibelToPercentage(this.mainVolumeNode.volume.value);
        // At the audio clock; Tone's value setter would apply it a lookahead late.
        BaseSynth.moveVolume(this.mainVolumeNode.volume, volume);
        if (volumePercentage === 0) {
            for (let callback of this.onMuteChangedCallbacks) {
                callback('onMuteChanged', this.playerId, true);
            }
        } else if (currentVolume === 0 && volumePercentage > 0) {
            for (let callback of this.onMuteChangedCallbacks) {
                callback('onMuteChanged', this.playerId, false);
            }
        }

        for (let callback of this.onVolumeChangedCallbacks) {
            callback('onVolumeChanged', this.playerId, volumePercentage);
        }
    }

    public async getVolume() : Promise<number> {
        if (!this.isInitialized || !this.toneModule || !this.mainVolumeNode) {
            return 0;
        }

        // Read at Tone's now(), a lookahead after the audio clock, by when a change's few milliseconds of ramp are over.
        return DecibelUtils.logScaleDecibelToPercentage(this.mainVolumeNode.volume.value);
    }

    /**
     * Sets the volume of a particular instrument.
     * @param instrumentId the id of the instrument being modified
     * @param volumePercentage the percentage the volume is being changed to
     * @returns promise that resolves when the volume has been set.
     */
    public async setInstrumentVolume(instrumentId : string, volumePercentage : number) : Promise<void> {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }

        const volume = DecibelUtils.logScalePercentageToDecibel(volumePercentage);
        const synth = this.instrumentMap.get(instrumentId);
        synth?.setVolume(volume);
    }

    /**
     * deletes the instrument and all, it's associated tonejs dependencies.
     * @param instrumentId the instrument being deleted
     * @returns resolves when the instrument has been deleted.
     */
    public async deleteVirtualDevice(instrumentId : string) : Promise<void> {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }
    
        if (this.isPlaying) {
            this.stopPlaybackOfMidiContent();
        }

        return new Promise((resolve, reject) => {
            if (!this.instrumentMap.has(instrumentId)) {
                reject();
                return;
            }

            const synth = this.instrumentMap.get(instrumentId);
            synth?.destruct();
            this.instrumentMap.delete(instrumentId);
            resolve();
        });
    }

    /**
     * Deletes all virtual devices.
     * @returns 
     */
    public deleteAllVirtualDevices() : void {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }

        this.stopPlaybackOfMidiContent();
        this.resetInternalState(true);

        // The instruments are taken before the map is emptied and disposed from that list: clearing the map
        // first and disposing from the map afterwards left every node connected and running, so switching
        // compositions piled up a song's worth of voices and effects each time until the sound broke up.
        const synths = Array.from(this.instrumentMap.values());
        this.instrumentMap.clear();

        // The disposal is in a setTimeout because it looks like Tonejs does some shennainigans
        // with the event loop whenever a "stop" is issued, resulting in really weird behavior
        // in my option. This is a workaround to make sure that the virtual devices are deleted
        // after the tonejs has actually stopped. Without this, tonejs will get stuck into an
        // infinite loop, throwing errors in the console.
        setTimeout(() => {
            for (const synth of synths) {
                synth.destruct();
            }
        }, 0);
    }

    /**
     * Initiates the broadcasting of the current tonejs timestamp to event listeners.
     * @returns
     */
    private startTimestampPolling() : void {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }

        this.stopTimestampPolling();
        this.timestampIntervalId = setInterval(() => {
            if (!this.isInitialized || !this.toneModule) {
                throw new Error('TonejsPlayer is not initialized');
            }

            this.broadcastTimestamp(this.positionSeconds() * 1000);
        }, WebTonejsPlayer.POLLING_TIME_IN_MILLISECONDS);
    }

    /**
     * Where the song is. While it plays, where it is heard: the transport's
     * position at the audio clock, not its seconds, which are at Tone's now()
     * and so a lookahead (a quarter second) ahead of the sound; and until a
     * start or a seek is heard, where it starts from, so the playhead does
     * not jump back to where the song was. Not playing, where it will resume.
     */
    private positionSeconds() : number {
        if (!this.toneModule) {
            return 0;
        }

        const transport = this.toneModule.getTransport();
        if (!this.isPlaying) {
            return transport.seconds;
        }

        const heard = this.toneModule.immediate();
        if (heard < this.startPoint.time) {
            return this.startPoint.seconds;
        }
        return transport.getSecondsAtTime(heard);
    }

    /**
     * Whether a transport callback dispatched for `time` belongs to what is
     * playing now, rather than to where the song was before a pause or a seek.
     */
    private isCurrent(time : number) : boolean {
        return this.isPlaying && time >= this.startPoint.time - WebTonejsPlayer.START_TOLERANCE_SECONDS;
    }

    /**
     * Plays a note the transport has dispatched. One that reaches its synth
     * too late to start where it should, because the main thread was held up
     * past the lookahead, starts just after the audio clock and still ends
     * where it would have: scheduled in the past, its envelope would start at
     * once and a few milliseconds' attack would become a step, a click.
     */
    private playNote(synth : LocalSynth, note : ScheduledNote, time : number) : void {
        if (!this.toneModule) {
            return;
        }

        const audioClock = this.toneModule.context.rawContext.currentTime;
        let start = time;
        if (time < audioClock + WebTonejsPlayer.LATE_NOTE_MARGIN_SECONDS) {
            start = audioClock + WebTonejsPlayer.LATE_NOTE_START_SECONDS;
            this.lateNotes.count++;
            this.lateNotes.worstSeconds = Math.max(this.lateNotes.worstSeconds, audioClock - time);
        }

        const shift = start - time;
        const duration = Math.max(note.duration - shift, WebTonejsPlayer.LATE_NOTE_MINIMUM_SECONDS);
        const secondsToNextNote = note.secondsToNextNote === undefined ? undefined : note.secondsToNextNote - shift;
        synth.triggerAttackRelease(note.name, duration, start, note.velocity, secondsToNextNote);
    }

    /**
     * Says in the console how many notes of the play just ended came too late
     * to start on time, if any did, so it can be seen in Safari's Web
     * Inspector on a phone. Once a play.
     */
    private reportLateNotes() : void {
        const { count, worstSeconds } = this.lateNotes;
        this.lateNotes = { count: 0, worstSeconds: 0 };
        if (count === 0) {
            return;
        }

        console.warn(`Bars player: ${count} ${count === 1 ? 'note' : 'notes'} reached the synths too late to start on time `
            + `and started just after the audio clock instead; the worst was ${(worstSeconds * 1000).toFixed(1)} ms late.`);
    }

    /** Tells every timestamp listener where the song is now. */
    private broadcastTimestamp(timestamp : number) : void {
        this.onTimestampChangedCallbacks.forEach(callback => {
            callback('onTimestampChanged', this.playerId, timestamp);
        });
    }

    /**
     * Stops the broadcasting of the current tonejs timestamp to event listeners.
     * @returns
     */
    private stopTimestampPolling() : void {
        if (this.timestampIntervalId) {
            clearInterval(this.timestampIntervalId);
            this.timestampIntervalId = null;
        }
    }

    /**
     * Loads a midi file into the tonejs player.
     * @param instrumentTracks the instrument tracks to load
     * @param midiFile the midi file to load
     * @param bpm the bpm of the midi file
     * @param loop whether or not the midi file should loop
     * @param broadcastTimestamp whether or not to broadcast the timestamp
     * @returns promise that resolves when the midi file has been loaded.
     */
    public async loadMidiContent(instrumentTracks : { [key: string]: number }, midiFile : Uint8Array, bpm : number,
        loop : boolean, broadcastTimestamp? : boolean) : Promise<void> {
        if (!this.isInitialized || !this.toneModule) {
            throw new Error('TonejsPlayer is not initialized');
        }

        if (this.toneModule.context.state !== "running") {
            await this.toneModule.start();
        }

        return new Promise(async (resolve, reject) => {
            if (!this.isInitialized || !this.toneModule) {
                throw new Error('TonejsPlayer is not initialized');
            }

            if (!(midiFile instanceof Uint8Array)) {
                resolve();
            }
    
            if (midiFile.length === 0) {
                resolve();
            }
    
            this.resetInternalState(false);
            this.isLooping = loop;
            const midi = new Midi(midiFile);
            this.toneModule.getTransport().cancel(0);
            this.expressionCurves = new Map();
            this.brightnessCurves = new Map();
            this.bendCurves = new Map();
            this.toneModule.getTransport().bpm.value = bpm;
            this.bpm = bpm;

            this.loadCount++;
            this.stretchEvents = [await this.scheduleTracks(midi, instrumentTracks, 0, () => false)];

            this.trackDurationInMs = this.getLongestTrackDuration(midi);
            const trackDurationInSeconds = this.trackDurationInMs / 1000;

            this.toneModule.getTransport().loop = this.isLooping;
            this.toneModule.getTransport().loopStart = 0;
            this.toneModule.getTransport().loopEnd = trackDurationInSeconds;
            this.endEvent = null;
            this.scheduleEnd(trackDurationInSeconds);

            resolve();
        });
    }

    /**
     * Schedules a file's notes and curves on the transport, `offset` seconds
     * on from where the file says, and returns the events it scheduled.
     * Scheduling waits for each track's voices, so it stops early, with what
     * it has scheduled so far, once `isStale` says the song has been replaced.
     */
    private async scheduleTracks(midi : Midi, instrumentTracks : { [key: string]: number }, offset : number,
        isStale : () => boolean) : Promise<number[]> {
        const events : number[] = [];
        if (!this.toneModule) {
            return events;
        }
        const transport = this.toneModule.getTransport();

        for (let instrumentId in instrumentTracks) {
            const track = midi.tracks.filter(track => track.name === instrumentId)[0];
            const synth = this.instrumentMap.get(instrumentId);
            if (!track || !synth || track.notes.length === 0) {
                continue;
            }

            const instrumentModel = this.compositionModel?.instruments.find(instrument => instrument.instrumentId === instrumentId);
            const notes = notesForTrack(track, instrumentModel, this.compositionModel);

            // The voices this track needs, built now rather than in the callback that plays the note, and a
            // plucked part's strings recorded.
            await synth.prepareVoices(notes);
            if (isStale()) {
                return events;
            }

            for (const note of notes) {
                // Scheduled in seconds from the file's own tempo map, so each section plays at its tempo.
                events.push(transport.schedule((time) => {
                    // A callback can be dispatched in the lookahead window just before a pause or a seek; drop it.
                    if (!this.isCurrent(time)) {
                        return;
                    }
                    this.playNote(synth, note, time);
                }, note.time + offset));
            }

            // A held note's swell or fade, and a synth's filter, on the same clock as the notes. A stretch joined
            // on carries its curves on from the ones before it.
            const shifted = (curve : ExpressionPoint[]) => offset === 0 ? curve : curve.map((point) => ({ ...point, time: point.time + offset }));
            for (const [curves, curve, apply] of [
                [this.expressionCurves, shifted(expressionForTrack(track)), (value : number, time : number) => synth.setExpression(value, time)],
                [this.brightnessCurves, shifted(brightnessForTrack(track)), (value : number, time : number) => synth.setBrightness(value, time)],
                [this.bendCurves, shifted(pitchBendForTrack(track)), (value : number, time : number) => synth.setPitchBend(value, time)]] as const) {
                curves.set(instrumentId, (curves.get(instrumentId) ?? []).concat(curve));
                for (const point of curve) {
                    events.push(transport.schedule((time) => {
                        if (!this.isCurrent(time)) {
                            return;
                        }
                        apply(point.value, time);
                    }, point.time));
                }
            }
        }
        return events;
    }

    /** Stops the song when the transport reaches `seconds`, in place of wherever it was to stop before. */
    private scheduleEnd(seconds : number) : void {
        if (!this.toneModule) {
            return;
        }
        const transport = this.toneModule.getTransport();
        if (this.endEvent !== null) {
            transport.clear(this.endEvent);
        }
        this.endEvent = transport.schedule((time) => {
            if (this.isLooping || !this.isCurrent(time)) {
                return;
            }

            this.stopWhenHeard(time);
        }, seconds);
    }

    /**
     * Joins more music onto the song that is loaded, to play on from
     * `atSeconds` without a break: the song then ends `lengthSeconds` after
     * that, instead of where it was to end. A song with no end is played a
     * stretch at a time this way, each joined on while the one before it
     * plays. The stretches before the one playing are forgotten as new ones
     * arrive, so the transport does not fill with notes long since played.
     * Resolves with false, and joins nothing, when another song was loaded
     * while this stretch's voices were being built.
     */
    public async appendMidiContent(instrumentTracks : { [key: string]: number }, midiFile : Uint8Array,
        atSeconds : number, lengthSeconds : number) : Promise<boolean> {
        if (!this.isInitialized || !this.toneModule) {
            throw new Error('TonejsPlayer is not initialized');
        }
        const transport = this.toneModule.getTransport();
        const loaded = this.loadCount;
        const events = await this.scheduleTracks(new Midi(midiFile), instrumentTracks, atSeconds, () => loaded !== this.loadCount);
        if (loaded !== this.loadCount) {
            // The new song's load cancelled everything on the transport but what this scheduled after it.
            events.forEach((event) => transport.clear(event));
            return false;
        }

        this.stretchEvents.push(events);
        // This stretch, the one playing and the one before it are kept: a note of that one may still be ringing.
        while (this.stretchEvents.length > WebTonejsPlayer.STRETCHES_KEPT) {
            this.stretchEvents.shift()?.forEach((event) => transport.clear(event));
        }

        const end = atSeconds + lengthSeconds;
        this.trackDurationInMs = end * 1000;
        transport.loopEnd = end;
        this.scheduleEnd(end);
        return true;
    }

    /**
     * Prepares every instrument for a song, as loading it does, without
     * loading it: voices built and a plucked part's strings recorded, and the
     * transport left alone. The editor calls this when it has rendered a song
     * in the background, so the first play of it has nothing left to prepare;
     * recording a plucked part's strings takes a moment, and loading would
     * otherwise wait for it after play was pressed.
     */
    public async prepareMidiContent(instrumentTracks : { [key: string]: number }, midiFile : Uint8Array) : Promise<void> {
        if (!this.isInitialized || !(midiFile instanceof Uint8Array) || midiFile.length === 0) {
            return;
        }

        const midi = new Midi(midiFile);
        for (const instrumentId in instrumentTracks) {
            const track = midi.tracks.find((candidate) => candidate.name === instrumentId);
            const synth = this.instrumentMap.get(instrumentId);
            if (!track || !synth || track.notes.length === 0) {
                continue;
            }

            const instrumentModel = this.compositionModel?.instruments.find(instrument => instrument.instrumentId === instrumentId);
            await synth.prepareVoices(notesForTrack(track, instrumentModel, this.compositionModel));
        }
    }

    /**
     * Stops the song once its end, at audio time `time`, is heard. The
     * transport reaches the end a lookahead before the sound does, and
     * stopping there would cut the last quarter second. A pause, a stop, a
     * seek, a load or a new play in the meantime, or looping turned on,
     * overtakes it.
     */
    private stopWhenHeard(time : number) : void {
        if (!this.toneModule) {
            return;
        }

        const generation = this.playGeneration;
        const context = this.toneModule.getContext();
        // Tone's timeouts run on its ticks once its now() has passed them, and its now() is the audio clock plus
        // the lookahead: this one runs on the first tick after the audio clock reaches `time`.
        context.setTimeout(() => {
            if (generation !== this.playGeneration || this.isLooping || !this.isPlaying) {
                return;
            }

            this.internalPause(false);
            this.onPlaybackStoppedCallbacks.forEach(callback => {
                callback('onPlaybackStopped', this.playerId);
            });
        }, time - context.currentTime);
    }

    /**
     * Starts the playback of the currently loaded midi file.
     * @param instrumentTracks the instrument tracks to play
     * @param midiFile the midi file to play
     * @param bpm the bpm of the midi file
     * @param loop whether or not the midi file should loop
     * @param broadcastTimestamp whether or not to broadcast the timestamp
     * @returns promise that resolves when the midi file has been played.
     */
    public async playMidiContent(instrumentTracks : { [key: string]: number }, midiFile : Uint8Array, bpm : number,
        loop : boolean, broadcastTimestamp? : boolean) : Promise<void> {
        if (!this.isInitialized || !this.toneModule) {
            throw new Error('TonejsPlayer is not initialized');
        }

        // this is to cover an edge case where new content being loaded as a timestamp that is after the end of the track
        const currentTimestampInMs = (this.toneModule.getTransport().seconds * 1000);

        if (this.trackDurationInMs <= currentTimestampInMs) {
            await this.seekToTimestamp(0);
        }

        this.startPlaying();
    }

    /**
     * Starts the transport from where it is, at Tone's now(). The lookahead
     * is the margin every note is dispatched with, the first ones of a play
     * included, so the transport needs no start offset of its own: the song
     * sounds a quarter second after play is pressed.
     */
    private startPlaying() : void {
        if (!this.toneModule) {
            return;
        }

        const transport = this.toneModule.getTransport();
        const time = this.toneModule.now();
        const seconds = transport.seconds;
        this.playGeneration++;
        // Playing is set before the transport starts so no note callback sees a stale flag.
        this.isPlaying = true;
        this.startPoint = { time, seconds };
        this.lateNotes = { count: 0, worstSeconds: 0 };
        this.armSynths(time, seconds);
        transport.start(time);
        this.startTimestampPolling();
    }

    /**
     * Resets the internal state of the player.
     */
    private resetInternalState(seekToStart : boolean) : void {
        this.internalPause(false);
        if (seekToStart) {
            this.seekToTimestamp(0);
        }
    }

    /**
     * Gets the longest track duration of the midi file.
     * @param midi the midi file to get the longest track duration of
     * @returns the longest track duration in milliseconds
     */
    private getLongestTrackDuration(midi : Midi) : number {
        let longestTrackDuration = 0;

        for (let track of midi.tracks) {
            // Seconds from the file's tempo map, like the notes.
            const trackDuration = midi.header.ticksToSeconds(track.durationTicks) * 1000;
            if (trackDuration > longestTrackDuration) {
                longestTrackDuration = trackDuration;
            }
        }

        return longestTrackDuration;
    }

    /**
     * Sets whether or not the midi file should loop.
     * @param isLooping whether or not the midi file should loop
     */
    public setIsLooping(isLooping : boolean) : void {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }

        this.isLooping = isLooping;
        this.toneModule.getTransport().loop = this.isLooping;
    }

    /**
     * Gets whether or not the midi file is looping.
     * @returns true if the midi file is looping, false otherwise
     */
    private stopSynths() : void {
        this.instrumentMap.forEach(synth => {
            synth.stopAll();
        });
    }

    /**
     * Reopens every instrument's kill gain for `time`, the audio time the
     * transport (re)starts from `seconds` into the song. Each instrument's
     * expression, brightness and bend are set for that moment to where their
     * curves are at `seconds`, so playing from the middle of a swell does not
     * start at full or at a fade's end.
     */
    private armSynths(time : number, seconds : number) : void {
        this.instrumentMap.forEach((synth, instrumentId) => {
            synth.setExpression(expressionAt(this.expressionCurves.get(instrumentId) ?? [], seconds), time);
            synth.setBrightness(expressionAt(this.brightnessCurves.get(instrumentId) ?? [], seconds), time);
            synth.setPitchBend(expressionAt(this.bendCurves.get(instrumentId) ?? [], seconds, 0), time);
            synth.arm(time);
        });
    }

    /**
     * Pauses the playback of the currently loaded midi file.
     * @returns promise that resolves with the current timestamp.
     */
    public async pause() : Promise<number> {
        if (!this.isInitialized || !this.toneModule) {
            throw new Error('TonejsPlayer is not initialized');
        }

        return new Promise((resolve, reject) => {
            if (!this.isInitialized || !this.toneModule) {
                throw new Error('TonejsPlayer is not initialized');
            }

            resolve(this.internalPause(true) * 1000);
        });
    }

    /**
     * Internal pause method. This is used to pause the player without broadcasting
     * the pause event. A song that was playing stops where it was heard: the
     * transport has already dispatched a lookahead beyond that, and pausing
     * there would skip a quarter second of music on every pause and resume, so
     * it is set back and resuming plays what was dispatched but never heard.
     * @param broadcastPauseEvent whether or not to broadcast the pause event
     * @returns where the song stopped, in seconds
     */
    private internalPause(broadcastPauseEvent : boolean) : number {
        if (!this.isInitialized || !this.toneModule) {
            return 0;
        }

        const transport = this.toneModule.getTransport();
        const wasPlaying = this.isPlaying;
        const seconds = this.positionSeconds();
        this.playGeneration++;
        if (wasPlaying) {
            // Stopped rather than paused, which also cancels a restart a seek has scheduled that the transport
            // has not reached yet, and then put back where the song was heard.
            transport.stop();
            transport.seconds = seconds;
        } else {
            transport.pause();
        }
        this.stopSynths();
        this.isPlaying = false;
        this.stopTimestampPolling();
        if (wasPlaying) {
            this.reportLateNotes();
        }

        if (broadcastPauseEvent) {
            this.onPlaybackPausedCallbacks.forEach(callback => {
                callback('onPlaybackPaused', this.playerId, seconds * 1000);
            });
        }
        return seconds;
    }

    /**
     * Sets the mute value of an instrument.
     * @param instrumentId the id of the instrument being muted
     * @param isMuted the new mute value (true or false)
     * @returns 
     */
    /** The instruments muted in the player now, which an export of what is heard leaves out. */
    public getMutedInstrumentIds() : string[] {
        return Array.from(this.instrumentMap.entries()).filter(([, synth]) => synth.getMute()).map(([instrumentId]) => instrumentId);
    }

    public setMute(instrumentId : string, isMuted : boolean) : void {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }

        const synth = this.instrumentMap.get(instrumentId);
        synth?.setMute(isMuted);

        this.onInstrumentMuteChangeCallbacks.forEach(callback => {
            callback('onInstrumentMuteChange', this.playerId, instrumentId, isMuted);
        });
    }

    /**
     * Toggles the mute value of an instrument.
     * @param instrumentId the id of the instrument being muted
     * @returns 
     */
    public toggleMute(instrumentId : string) : void {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }
    
        const synth = this.instrumentMap.get(instrumentId);
        synth?.setMute(!synth?.getMute());

        const newMuteValue = !!synth?.getMute();

        this.onInstrumentMuteChangeCallbacks.forEach(callback => {
            callback('onInstrumentMuteChange', this.playerId, instrumentId, newMuteValue);
        });
    }

    public async resume() : Promise<void> {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }

        if (this.isPlaying || this.trackDurationInMs === 0) {
            return;
        }

        // Safari suspends the audio context whenever playback stops for long enough, so
        // resuming has to start it again rather than assume loading left it running.
        if (this.toneModule.context.state !== 'running') {
            await this.toneModule.start();
        }

        // A song that played through stops where its end was heard, which a stalled tick can leave a little past
        // the end; at the end or past it, it starts again from the top.
        const trackDurationInSeconds = this.trackDurationInMs / 1000;
        if (this.toneModule.getTransport().seconds > trackDurationInSeconds - WebTonejsPlayer.AT_END_SECONDS) {
            this.resetInternalState(true);
        }

        this.startPlaying();
    }

    /**
     * Sets the bpm value of the player.
     * @param bpm the new bpm value
     * @returns 
     */
    public setBpm(bpm : number) : void {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }

        this.toneModule.getTransport().bpm.value = bpm;
        this.bpm = bpm;
    }

    /**
     * Stops the playback of the currently loaded midi file.
     * @returns promise that resolves when the midi file has been stopped.
     */
    public stopPlaybackOfMidiContent() : void {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }

        const wasPlaying = this.isPlaying;
        this.playGeneration++;
        this.toneModule.getTransport().cancel();
        this.stopSynths();
        this.isPlaying = false;
        this.stopTimestampPolling();
        if (wasPlaying) {
            this.reportLateNotes();
        }
        this.onPlaybackStoppedCallbacks.forEach(callback => {
            callback('onPlaybackStopped', this.playerId);
        });
    }

    public async seekToTimestamp(timestamp : number) : Promise<void> {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }

        return new Promise((resolve, reject) => {
            if (!this.isInitialized || !this.toneModule) {
                throw new Error('TonejsPlayer is not initialized');
            }

            // Convert milliseconds to Tone.Transport's time format (seconds)
            const timeToSeek = timestamp / 1000;
            const transport = this.toneModule.getTransport();
            this.playGeneration++;
            this.stopSynths();

            if (this.isPlaying) {
                // Everything before Tone's now() has been dispatched already, and plays until the transport moves.
                // It stops there and starts again from the new position a sample later: callbacks still on their way
                // for the old position fall before that start and are dropped, the instruments are open again just as
                // it starts, and until the audio clock reaches it the song is heard at the new position. Stopping also
                // cancels the restart of a seek made a moment ago that the transport has not reached yet.
                const stoppedAt = this.toneModule.now();
                const time = stoppedAt + transport.sampleTime;
                transport.stop(stoppedAt);
                transport.start(time, timeToSeek);
                this.startPoint = { time, seconds: timeToSeek };
                this.armSynths(time, timeToSeek);
            } else {
                // Set the Transport time to the desired timestamp
                transport.seconds = timeToSeek;
            }

            // Polling only runs while playing, so a seek says where it landed itself: the counter and the
            // playhead follow a seek made while paused, too.
            this.broadcastTimestamp(timestamp);

            resolve();
        });
    }

    public hasVirtualDevice(instrumentId : string) : Promise<boolean> {
        return Promise.resolve(this.instrumentMap.has(instrumentId));
    }

    public onPlaybackStopped(callback : (event : string, playerId : string) => void) : () => void {
        this.onPlaybackStoppedCallbacks.push(callback);

        return () => {
            const index = this.onPlaybackStoppedCallbacks.indexOf(callback);
            if (index > -1) {
                this.onPlaybackStoppedCallbacks.splice(index, 1);
            }
        }
    }

    public onPlaybackPaused(callback : (event : string, playerId: string, timestamp : number) => void) : () => void {
        this.onPlaybackPausedCallbacks.push(callback);

        return () => {
            const index = this.onPlaybackPausedCallbacks.indexOf(callback);
            if (index > -1) {
                this.onPlaybackPausedCallbacks.splice(index, 1);
            }
        }
    }

    public onInstrumentTerminated(callback : (event : any, playerId: string, instrumentId : string) => void) : () => void {
        this.onInstrumentTerminatedCallbacks.push(callback);

        return () => {
            const index = this.onInstrumentTerminatedCallbacks.indexOf(callback);
            if (index > -1) {
                this.onInstrumentTerminatedCallbacks.splice(index, 1);
            }
        }
    }

    public onInstrumentMuteChange(callback : (event : any, playerId: string, instrumentId : string, isMuted : boolean) => void) : () => void {
        this.onInstrumentMuteChangeCallbacks.push(callback);

        return () => {
            const index = this.onInstrumentMuteChangeCallbacks.indexOf(callback);
            if (index > -1) {
                this.onInstrumentMuteChangeCallbacks.splice(index, 1);
            }
        }
    }

    public onTimestampChanged(callback : (event : any, playerId: string, timestamp : number) => void) : () => void {
        this.onTimestampChangedCallbacks.push(callback);

        return () => {
            const index = this.onTimestampChangedCallbacks.indexOf(callback);
            if (index > -1) {
                this.onTimestampChangedCallbacks.splice(index, 1);
            }
        }
    }

    public onVolumeChanged(callback : (event : any, playerId: string, volumePercentage : number) => void) : () => void {
        this.onVolumeChangedCallbacks.push(callback);

        return () => {
            const index = this.onVolumeChangedCallbacks.indexOf(callback);
            if (index > -1) {
                this.onVolumeChangedCallbacks.splice(index, 1);
            }
        }
    }

    public onMuteChanged(callback : (event : any, playerId: string, isMuted : boolean) => void) : () => void {
        this.onMuteChangedCallbacks.push(callback);

        return () => {
            const index = this.onMuteChangedCallbacks.indexOf(callback);
            if (index > -1) {
                this.onMuteChangedCallbacks.splice(index, 1);
            }
        }
    }

    public resetState(): void {
        if (!this.isInitialized || !this.toneModule) {
            return;
        }

        this.deleteAllVirtualDevices();
        this.instrumentMap.clear();
        this.resetInternalState(true);
    }
}

const TonejsPlayer = new WebTonejsPlayer();

export default TonejsPlayer;