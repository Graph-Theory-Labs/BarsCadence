'use strict';

import { CompositionModel } from '@barscadence/barsdatamodels';
import { Midi } from '@tonejs/midi';
import { BarsEngine, midiBytes } from '../../clients/engine/BarsEngine';
import BarsMediaPlayer from '../../mediaplayer/BarsMediaPlayer';
import TonejsPlayer from '../../mediaplayer/TonejsPlayer';
import { loadTemplate } from '../../storage/LocalCompositions';
import { MidiUtils } from '../../utils/MidiUtils';
import { Cycle, EndlessSong } from './EndlessSong';
import { RadioSong, songFrom, songSeed, templateFor } from './RadioStation';

/** The media player's layer the radio plays on, apart from the editor's. */
const RADIO_PLAYER_ID = 'RADIO';

/**
 * Where the radio stands: off (nothing asked for yet), tuning (a song is
 * being written and its instruments loaded), playing, and paused.
 */
export type RadioStatus = 'off' | 'tuning' | 'playing' | 'paused';

/**
 * What the radio plays: songs, one after another, each with an end; or one
 * endless song, which plays on in parts until it is stopped.
 */
export type RadioMode = 'songs' | 'endless';

/** The part of an endless song that is playing. */
export interface RadioPart {
    /** The song's name, the same for every part of it. */
    title : string;
    /** Which part this is, counting from one. */
    number : number;
    tonic : string;
    bpm : number;
    /** Where in the song the part starts and ends. */
    startMs : number;
    endMs : number;
}

export interface RadioState {
    status : RadioStatus;
    station : string;
    mode : RadioMode;
    /**
     * The song playing or paused, or the part of an endless song that is; while tuning, the one before it,
     * until the new one starts.
     */
    song : RadioSong | null;
    /** The part of the endless song playing, and null for a song with an end. */
    part : RadioPart | null;
    /** How far into the song the player is. An endless song has no duration. */
    positionMs : number;
    durationMs : number;
    /** Set when a song could not be made or played; the radio is off until play is pressed again. */
    failed : boolean;
}

export interface RadioTemplate {
    id : string;
    name : string;
}

/** How many takes of a song are tried before the radio gives up on it. */
const WRITE_ATTEMPTS = 4;

/** A song written and rendered, ready to load into the player. */
interface ReadySong {
    song : RadioSong;
    midi : Uint8Array;
    instrumentTracks : { [instrumentId : string] : number };
    durationMs : number;
}

/** A cycle of an endless song, rendered, and how long it runs. */
interface ReadyCycle {
    cycle : Cycle;
    midi : Uint8Array;
    instrumentTracks : { [instrumentId : string] : number };
    seconds : number;
}

/** The endless song playing: the parts of it the player holds, and where the last of them ends. */
interface EndlessPlay {
    song : EndlessSong;
    templateId : string;
    index : number;
    parts : { cycle : Cycle; startSeconds : number; endSeconds : number }[];
    /** Whether the next part is being written or joined on now. */
    joining : boolean;
}

/** How many parts of an endless song are remembered: the one playing, and those either side of it. */
const PARTS_KEPT = 3;

/**
 * Plays one generated song after another. Each song is a template given a
 * new take (see RadioStation), rendered by the engine here in the browser
 * and played through the media player on a layer of its own. While a song
 * plays the next is written and its instruments loaded, so the gap between
 * songs is the player's load and nothing more. Nothing is stored: a song
 * exists while it plays, unless it is kept.
 *
 * In its endless mode it plays one song that does not end (see
 * EndlessSong). That song is rendered a cycle at a time, each joined onto
 * the player's transport while the one before it plays, so the song runs
 * on without a break for as long as it is left to.
 *
 * Every change of song counts a generation, so a song that finishes
 * loading after a skip or a change of station was asked for is dropped
 * rather than played over what was asked for since.
 */
export class RadioPlayer {

    private state : RadioState;

    private readonly listeners = new Set<(state : RadioState) => void>();

    /** The one source of chance: where this visit's songs start from. */
    private readonly sessionSeed = Math.floor(Math.random() * 0x80000000);

    /** How many songs have been asked for; the next song's index. */
    private count = 0;

    private generation = 0;

    /** The next song, being written while this one plays, and the index and station it was written for. */
    private upcoming : { index : number; station : string; ready : Promise<ReadySong> } | null = null;

    /** The endless song playing, in the endless mode; null between songs and in the other mode. */
    private endless : EndlessPlay | null = null;

    /** Every instrument the radio has made in the player and not yet taken away, this song's and the next's. */
    private readonly madeInstrumentIds = new Set<string>();

    private readonly removeListeners : (() => void)[];

    public constructor(private readonly templates : RadioTemplate[], station : string) {
        this.state = { status: 'off', station, mode: 'songs', song: null, part: null, positionMs: 0, durationMs: 0, failed: false };

        this.removeListeners = [
            BarsMediaPlayer.onPlaybackStopped((event, playerId) => {
                // The end of a song, heard: on to the next. A pause or a skip has already left 'playing'.
                if (playerId === RADIO_PLAYER_ID && this.state.status === 'playing') {
                    this.playNext();
                }
            }),
            BarsMediaPlayer.onTimestampChanged((event, playerId, timestamp) => {
                if (playerId !== RADIO_PLAYER_ID || this.state.status !== 'playing') {
                    return;
                }
                if (this.endless) {
                    this.followEndless(timestamp);
                } else {
                    this.update({ positionMs: Math.min(timestamp, this.state.durationMs) });
                }
            }),
        ];
    }

    public getState() : RadioState {
        return this.state;
    }

    public subscribe(listener : (state : RadioState) => void) : () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    /** Play, from a press: the first song, or the paused one from where it stopped. */
    public async play() : Promise<void> {
        if (this.state.status === 'paused') {
            this.update({ status: 'playing' });
            await BarsMediaPlayer.resume();
        } else if (this.state.status === 'off') {
            await this.playNext();
        }
    }

    public async pause() : Promise<void> {
        if (this.state.status !== 'playing') {
            return;
        }
        this.update({ status: 'paused' });
        await BarsMediaPlayer.pause();
    }

    /** Leaves this song for the next. */
    public skip() : Promise<void> {
        return this.playNext();
    }

    /** Changes what the radio plays from. A radio that is on goes straight to the new station's first song. */
    public async tune(station : string) : Promise<void> {
        if (station === this.state.station) {
            return;
        }
        this.update({ station });
        if (this.state.status !== 'off') {
            await this.playNext();
        }
    }

    /** Changes between songs with an end and one without. A radio that is on starts at once on what was chosen. */
    public async setMode(mode : RadioMode) : Promise<void> {
        if (mode === this.state.mode) {
            return;
        }
        this.update({ mode });
        if (this.state.status !== 'off') {
            await this.playNext();
        }
    }

    /** Stops the radio and gives the player back as the editor expects to find it. */
    public dispose() : void {
        this.generation++;
        this.endless = null;
        this.removeListeners.forEach((remove) => remove());
        this.listeners.clear();
        if (TonejsPlayer.getIsInitialized()) {
            BarsMediaPlayer.pause();
            BarsMediaPlayer.resetState();
        }
        TonejsPlayer.setCompositionModel(null);
    }

    private update(change : Partial<RadioState>) : void {
        this.state = { ...this.state, ...change };
        this.listeners.forEach((listener) => listener(this.state));
    }

    /** Writes and renders the station's song at `index`. */
    private async write(station : string, index : number) : Promise<ReadySong> {
        const templateId = templateFor(station, this.templates.map((template) => template.id), this.sessionSeed, index);
        const template = await loadTemplate(templateId);
        if (!template) {
            throw new Error(`The radio has no template called ${templateId}`);
        }
        const name = this.templates.find((entry) => entry.id === templateId)?.name ?? templateId;

        // A take the engine refuses is passed over for the next: the song is no one's to lose, and a radio
        // that stopped on it would be worse than one that plays another.
        let refusal : unknown;
        for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
            const composition = songFrom(template, name, songSeed(songSeed(this.sessionSeed, index), attempt - 1));
            try {
                const rendered = await BarsEngine.renderComposition({ compositionModel: composition });
                const midi = midiBytes(rendered.midiData);
                return {
                    song: { index, templateId, composition },
                    midi,
                    instrumentTracks: rendered.instrumentTracks,
                    durationMs: new Midi(midi).duration * 1000,
                };
            } catch (error) {
                console.warn(`Bars radio: the engine refused a ${name} take; writing another`, error);
                refusal = error;
            }
        }
        throw refusal;
    }

    /** The song at `index`, from the one written ahead where that is the one wanted. */
    private songAt(station : string, index : number) : Promise<ReadySong> {
        const ahead = this.upcoming;
        this.upcoming = null;
        return ahead && ahead.index === index && ahead.station === station ? ahead.ready : this.write(station, index);
    }

    /** Starts on the song after this one while this one plays, instruments and all, so it is ready when wanted. */
    private writeAhead() : void {
        const index = this.count;
        const station = this.state.station;
        const ready = this.write(station, index);
        this.upcoming = { index, station, ready };
        ready.then(async (next) => {
            if (this.upcoming?.ready === ready) {
                await this.makeInstruments(next.song.composition);
            }
        }).catch((error) => {
            // Asked for again when its turn comes, and reported then if it fails again.
            console.warn('Bars radio: the next song could not be written ahead', error);
            if (this.upcoming?.ready === ready) {
                this.upcoming = null;
            }
        });
    }

    /** An instrument that is already there with the same sound is left as it is. */
    private async makeInstruments(composition : CompositionModel) : Promise<void> {
        for (const instrument of composition.instruments) {
            this.madeInstrumentIds.add(instrument.instrumentId);
            await MidiUtils.createVirtualInstrument(instrument);
        }
    }

    /** Takes away the instruments of earlier songs that this one does not play, and makes those it does. */
    private async changeInstruments(composition : CompositionModel) : Promise<void> {
        const wanted = new Set(composition.instruments.map((instrument) => instrument.instrumentId));
        for (const instrumentId of Array.from(this.madeInstrumentIds)) {
            if (!wanted.has(instrumentId)) {
                this.madeInstrumentIds.delete(instrumentId);
                // Refused for one that was never made, which leaves nothing to take away.
                await BarsMediaPlayer.deleteVirtualDevice(instrumentId).catch(() => undefined);
            }
        }
        await this.makeInstruments(composition);
    }

    /** Renders a cycle of an endless song, passing over a take the engine refuses as a song's is. */
    private async writeCycle(song : EndlessSong, index : number) : Promise<ReadyCycle> {
        let refusal : unknown;
        for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
            const cycle = song.cycle(index, attempt);
            try {
                const opening = await BarsEngine.renderOpening(cycle.rendering, cycle.sectionCount);
                return { cycle, midi: opening.midi, instrumentTracks: opening.instrumentTracks, seconds: opening.seconds };
            } catch (error) {
                console.warn(`Bars radio: the engine refused part ${index + 1} of ${song.title}; writing another take`, error);
                refusal = error;
            }
        }
        throw refusal;
    }

    private partOf(play : EndlessPlay, part : EndlessPlay['parts'][number]) : Pick<RadioState, 'song' | 'part'> {
        return {
            song: { index: play.index, templateId: play.templateId, composition: part.cycle.composition },
            part: {
                title: play.song.title,
                number: part.cycle.index + 1,
                tonic: part.cycle.tonic,
                bpm: part.cycle.bpm,
                startMs: part.startSeconds * 1000,
                endMs: part.endSeconds * 1000,
            },
        };
    }

    /** Starts an endless song: its first cycle loaded and playing, and the second being joined on. */
    private async playEndless(generation : number, station : string, index : number) : Promise<void> {
        const isCurrent = () => generation === this.generation;
        const templateId = templateFor(station, this.templates.map((template) => template.id), this.sessionSeed, index);
        const template = await loadTemplate(templateId);
        if (!template) {
            throw new Error(`The radio has no template called ${templateId}`);
        }
        const name = this.templates.find((entry) => entry.id === templateId)?.name ?? templateId;
        const song = new EndlessSong(template, name, songSeed(this.sessionSeed, index));

        const first = await this.writeCycle(song, 0);
        if (!isCurrent()) {
            return;
        }
        const composition = first.cycle.composition;
        await this.changeInstruments(composition);
        if (!isCurrent()) {
            return;
        }

        TonejsPlayer.setCompositionModel(composition);
        await BarsMediaPlayer.loadMidiContent(first.instrumentTracks, first.midi, first.cycle.bpm, false, true);
        await BarsMediaPlayer.seekToTimestamp(0);
        if (!isCurrent()) {
            return;
        }
        await BarsMediaPlayer.playMidiContent(first.instrumentTracks, first.midi, first.cycle.bpm, false, true);
        if (!isCurrent()) {
            return;
        }

        const play : EndlessPlay = { song, templateId, index, joining: false,
            parts: [{ cycle: first.cycle, startSeconds: 0, endSeconds: first.seconds }] };
        this.endless = play;
        this.update({ status: 'playing', positionMs: 0, durationMs: 0, ...this.partOf(play, play.parts[0]) });
        this.joinNextPart(play);
    }

    /**
     * Writes the part after the last one held and joins it onto the player, to play when that one ends. Asked for
     * as each part starts, so the player is always a part ahead of what is heard. A part that cannot be written
     * leaves the song to end where it is, and the radio then starts another.
     */
    private async joinNextPart(play : EndlessPlay) : Promise<void> {
        if (play.joining || this.endless !== play) {
            return;
        }
        play.joining = true;
        try {
            const last = play.parts[play.parts.length - 1];
            const next = await this.writeCycle(play.song, last.cycle.index + 1);
            if (this.endless !== play) {
                return;
            }
            const joined = await BarsMediaPlayer.appendMidiContent(next.instrumentTracks, next.midi, last.endSeconds, next.seconds);
            if (!joined || this.endless !== play) {
                return;
            }
            play.parts.push({ cycle: next.cycle, startSeconds: last.endSeconds, endSeconds: last.endSeconds + next.seconds });
            while (play.parts.length > PARTS_KEPT) {
                play.parts.shift();
            }
        } catch (error) {
            console.error(`Bars radio: the next part of ${play.song.title} could not be joined on`, error);
        } finally {
            play.joining = false;
        }
    }

    /** Shows where an endless song has got to, and on reaching the last part held, asks for the one after it. */
    private followEndless(timestamp : number) : void {
        const play = this.endless;
        if (!play) {
            return;
        }
        const seconds = timestamp / 1000;
        const playing = [...play.parts].reverse().find((part) => part.startSeconds <= seconds) ?? play.parts[0];
        const shown = this.state.part?.number === playing.cycle.index + 1 ? {} : this.partOf(play, playing);
        this.update({ positionMs: timestamp, ...shown });
        if (playing === play.parts[play.parts.length - 1]) {
            this.joinNextPart(play);
        }
    }

    private async playNext() : Promise<void> {
        const generation = ++this.generation;
        const isCurrent = () => generation === this.generation;
        const station = this.state.station;
        const index = this.count++;
        this.endless = null;
        this.update({ status: 'tuning', failed: false });

        try {
            // Chrome only makes an audio context after the user has interacted with the page.
            if (!TonejsPlayer.getIsInitialized()) {
                await TonejsPlayer.initialize();
            }
            await BarsMediaPlayer.setPlayerId(RADIO_PLAYER_ID);
            await BarsMediaPlayer.pause();

            if (this.state.mode === 'endless') {
                this.upcoming = null;
                await this.playEndless(generation, station, index);
                return;
            }

            const ready = await this.songAt(station, index);
            if (!isCurrent()) {
                return;
            }
            const composition = ready.song.composition;

            await this.changeInstruments(composition);
            if (!isCurrent()) {
                return;
            }

            const bpm = composition.songFramework.songFrameworkMetadata.bpm;
            TonejsPlayer.setCompositionModel(composition);
            await BarsMediaPlayer.loadMidiContent(ready.instrumentTracks, ready.midi, bpm, false, true);
            await BarsMediaPlayer.seekToTimestamp(0);
            if (!isCurrent()) {
                return;
            }
            await BarsMediaPlayer.playMidiContent(ready.instrumentTracks, ready.midi, bpm, false, true);
            if (!isCurrent()) {
                return;
            }

            this.update({ status: 'playing', song: ready.song, part: null, positionMs: 0, durationMs: ready.durationMs });
            this.writeAhead();
        } catch (error) {
            console.error('Bars radio: the song could not be played', error);
            if (isCurrent()) {
                this.update({ status: 'off', failed: true });
            }
        }
    }
}
