'use strict';

import { CommonMediaPlayer } from "./CommonMediaPlayer";
import TonejsPlayer from "./TonejsPlayer";
import { ObjectUtils } from "../utils/ObjectUtils";
import { VirtualDeviceOptions } from "@barscadence/barsdatamodels";

export interface MediaLayer {
    instrumentTracks: { [key: string]: number; };
    midiContent: Uint8Array;
    bpm: number;
    loop: boolean;
    broadcastTimestamp?: boolean | undefined;
}

/**
 * Application-level media player. It wraps the in-browser Tone.js player and adds
 * "layers": each part of the UI that plays audio (main editor, progression creator, ...)
 * registers its own player id, and this class stashes the loaded content and playback
 * position per id so switching between them restores where the user left off.
 */
class BarsMergedMediaPlayer implements CommonMediaPlayer {

    private onPlayerIdChangedCallbacks : ((event : any, playerId : string) => void)[];

    private mediaLayers : Map<string, MediaLayer | null>;

    private mediaLayerTimestamps : Map<string, number>;

    private activeInstruments : Map<string, VirtualDeviceOptions>;

    private playerId : string;

    private loadedPlayerId : string;

    public constructor() {
        this.onPlayerIdChangedCallbacks = [];
        this.mediaLayers = new Map<string, MediaLayer | null>();
        this.mediaLayerTimestamps = new Map<string, number>();
        this.activeInstruments = new Map<string, VirtualDeviceOptions>();
        this.playerId = '';
        this.loadedPlayerId = '';

        // keep each layer's playback position current so it can be restored later
        TonejsPlayer.onPlaybackPaused((event, playerId, timestamp) => {
            if (timestamp >= 0) {
                this.mediaLayerTimestamps.set(playerId, timestamp);
            }
        });

        TonejsPlayer.onTimestampChanged((event, playerId, timestamp) => {
            this.mediaLayerTimestamps.set(playerId, timestamp);
        });
    }

    /** The layer playing now; empty before any has been chosen. */
    public getPlayerId() : string {
        return this.playerId;
    }

    /**
     * Switches to a new "layer". The current layer's position is stashed before the
     * switch, and the new layer's position is restored if one was stashed earlier.
     * @param playerId the ID of the player
     */
    public async setPlayerId(playerId : string) : Promise<void> {
        // if it's the same player, just no op
        if (this.playerId === playerId) {
            return;
        }

        if (this.playerId) {
            const timestamp = await TonejsPlayer.pause();

            if (timestamp >= 0) {
                this.mediaLayerTimestamps.set(this.playerId, timestamp);
            }
        }

        this.playerId = playerId;
        TonejsPlayer.setPlayerId(playerId);

        // if we don't have a stashed state for this player, create one
        if (!this.mediaLayers.has(playerId)) {
            this.mediaLayers.set(playerId, null);
            this.mediaLayerTimestamps.set(playerId, 0);
        } else if (this.mediaLayerTimestamps.has(this.playerId)) {
            const timestamp = this.mediaLayerTimestamps.get(this.playerId) as number;

            if (!isNaN(timestamp)) {
                await this.seekToTimestamp(timestamp);
            }
        }

        for (const callback of this.onPlayerIdChangedCallbacks) {
            callback({}, playerId);
        }
    }

    /**
     * Sets the volume for the player.
     * @param volumePercentage volume percentage from 0 to 100
     */
    public setVolume(volumePercentage: number): Promise<void> {
        return TonejsPlayer.setVolume(volumePercentage);
    }

    public getVolume(): Promise<number> {
        return TonejsPlayer.getVolume();
    }

    public setInstrumentVolume(instrumentId : string, volumePercentage : number): Promise<void> {
        return TonejsPlayer.setInstrumentVolume(instrumentId, volumePercentage);
    }

    /**
     * Creates a virtual instrument. This method is idempotent: it will not recreate an
     * instrument that already exists with the same options. If the instrument exists but
     * the options differ, the existing one is deleted and a new one created.
     * @param instrumentId the ID of the instrument being created
     * @param deviceOptions the options for said instrument
     */
    public async createVirtualDevice(instrumentId: string, deviceOptions : VirtualDeviceOptions): Promise<void> {
        if (this.activeInstruments.has(instrumentId)) {
            const currentDeviceOptions = this.activeInstruments.get(instrumentId);

            if (ObjectUtils.isDeepEqual(currentDeviceOptions, deviceOptions)) {
                return;
            } else {
                await this.deleteVirtualDevice(instrumentId);
            }
        }

        this.activeInstruments.set(instrumentId, deviceOptions);
        await TonejsPlayer.createVirtualDevice(instrumentId, deviceOptions);
    }

    /**
     * Deletes an instrument.
     * @param instrumentId the ID of the instrument being deleted
     */
    public async deleteVirtualDevice(instrumentId: string): Promise<void> {
        await TonejsPlayer.deleteVirtualDevice(instrumentId);
        this.activeInstruments.delete(instrumentId);
    }

    /**
     * Deletes all virtual instruments
     */
    public deleteAllVirtualDevices(): void {
        this.activeInstruments.clear();
        TonejsPlayer.deleteAllVirtualDevices();
    }

    /**
     * Loads, buffers, and prepares media content into the player, and stashes it
     * against the current layer so it can be reloaded after a layer switch.
     */
    public async loadMidiContent(instrumentTracks: { [key: string]: number; }, midiContent: Uint8Array, bpm: number,
        loop: boolean, broadcastTimestamp?: boolean | undefined): Promise<void> {
        this.loadedPlayerId = this.playerId;

        const clonedMidiContent = new Uint8Array(midiContent);
        this.mediaLayers.set(this.playerId, {
            instrumentTracks,
            midiContent: clonedMidiContent,
            bpm,
            loop,
            broadcastTimestamp
        });

        await TonejsPlayer.loadMidiContent(instrumentTracks, midiContent, bpm, loop, broadcastTimestamp);
    }

    /**
     * Prepares the instruments for a rendered song ahead of loading it to play: voices built and plucked
     * strings recorded (see TonejsPlayer.prepareMidiContent).
     */
    public async prepareMidiContent(instrumentTracks: { [key: string]: number; }, midiContent: Uint8Array): Promise<void> {
        await TonejsPlayer.prepareMidiContent(instrumentTracks, midiContent);
    }

    /** Joins more music onto the loaded song, to play on without a break (see TonejsPlayer.appendMidiContent). */
    public appendMidiContent(instrumentTracks: { [key: string]: number; }, midiContent: Uint8Array,
        atSeconds: number, lengthSeconds: number): Promise<boolean> {
        return TonejsPlayer.appendMidiContent(instrumentTracks, midiContent, atSeconds, lengthSeconds);
    }

    /**
     * Plays the loaded MIDI content. If the active layer changed since content was last
     * loaded, the layer's stashed content and position are restored first.
     */
    public async playMidiContent(instrumentTracks: { [key: string]: number; }, midiContent: Uint8Array, bpm: number,
        loop: boolean, broadcastTimestamp?: boolean | undefined): Promise<void> {
        if (this.loadedPlayerId !== this.playerId) {
            const mediaLayer = this.mediaLayers.get(this.playerId);

            if (!mediaLayer) {
                return;
            }

            await this.loadMidiContent(mediaLayer.instrumentTracks, mediaLayer.midiContent,
                mediaLayer.bpm, mediaLayer.loop, mediaLayer.broadcastTimestamp);

            const timestamp = this.mediaLayerTimestamps.get(this.playerId);
            if (timestamp) {
                await this.seekToTimestamp(timestamp);
            }

            await TonejsPlayer.resume();
            return;
        }

        await TonejsPlayer.playMidiContent(instrumentTracks, midiContent, bpm, loop, broadcastTimestamp);
    }

    public setIsLooping(isLooping: boolean): void {
        TonejsPlayer.setIsLooping(isLooping);
    }

    public pause(): Promise<number> {
        return TonejsPlayer.pause();
    }

    public setMute(instrumentId: string, isMuted: boolean): void {
        TonejsPlayer.setMute(instrumentId, isMuted);
    }

    public toggleMute(instrumentId: string): void {
        TonejsPlayer.toggleMute(instrumentId);
    }

    public async resume(): Promise<void> {
        if (this.loadedPlayerId !== this.playerId) {
            const mediaLayer = this.mediaLayers.get(this.playerId);

            if (!mediaLayer) {
                return;
            }

            await this.playMidiContent(mediaLayer.instrumentTracks, mediaLayer.midiContent,
                mediaLayer.bpm, mediaLayer.loop, mediaLayer.broadcastTimestamp);
            return;
        }

        await TonejsPlayer.resume();
    }

    public stopPlaybackOfMidiContent(): void {
        TonejsPlayer.stopPlaybackOfMidiContent();
    }

    public setBpm(bpm: number): void {
        TonejsPlayer.setBpm(bpm);
    }

    public onPlaybackStopped(callback: (event : string, playerId : string) => void): () => void {
        return TonejsPlayer.onPlaybackStopped(callback);
    }

    public onPlaybackPaused(callback: (event : string, playerId : string, timestamp : number) => void): () => void {
        return TonejsPlayer.onPlaybackPaused(callback);
    }

    public onInstrumentTerminated(callback: (event: any, playerId : string, instrumentId: string) => void): () => void {
        return TonejsPlayer.onInstrumentTerminated(callback);
    }

    public onPlayerIdChanged(callback: (event: any, playerId : string) => void): () => void {
        this.onPlayerIdChangedCallbacks.push(callback);

        return () => {
            const index = this.onPlayerIdChangedCallbacks.indexOf(callback);
            if (index > -1) {
                this.onPlayerIdChangedCallbacks.splice(index, 1);
            }
        };
    }

    public onInstrumentMuteChange(callback: (event: any, playerId : string, instrumentId: string, isMuted: boolean) => void): () => void {
        return TonejsPlayer.onInstrumentMuteChange(callback);
    }

    public onVolumeChanged(callback: (event: any, playerId : string, volumePercentage: number) => void): () => void {
        return TonejsPlayer.onVolumeChanged(callback);
    }

    public onMuteChanged(callback: (event: any, playerId : string, isMuted: boolean) => void): () => void {
        return TonejsPlayer.onMuteChanged(callback);
    }

    public onTimestampChanged(callback: (event: any, playerId : string, timestamp: number) => void): () => void {
        return TonejsPlayer.onTimestampChanged(callback);
    }

    public seekToTimestamp(timestamp: number): Promise<void> {
        return TonejsPlayer.seekToTimestamp(timestamp);
    }

    public hasVirtualDevice(instrumentId: string): Promise<boolean> {
        return TonejsPlayer.hasVirtualDevice(instrumentId);
    }

    public resetState(): void {
        TonejsPlayer.resetState();
        this.mediaLayerTimestamps.clear();
        this.mediaLayers.clear();
        this.activeInstruments.clear();
    }
}

const BarsMediaPlayer = new BarsMergedMediaPlayer();

export default BarsMediaPlayer;
