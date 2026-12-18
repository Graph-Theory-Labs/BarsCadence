'use strict';

import { VirtualDeviceOptions } from "@barscadence/barsdatamodels";

export interface CommonMediaPlayer {

    createVirtualDevice(instrumentId : string, deviceOptions? : VirtualDeviceOptions) : Promise<void>;

    deleteVirtualDevice(instrumentId : string) : Promise<void>;

    deleteAllVirtualDevices() : void;

    setVolume(volumePercentage : number) : Promise<void>;

    setInstrumentVolume(instrumentId : string, volumePercentage : number) : Promise<void>;

    loadMidiContent(instrumentTracks : { [key: string]: number }, midiContent : object | Uint8Array,
        bpm : number, loop : boolean, broadcastTimestamp? : boolean) : Promise<void>;

    playMidiContent(instrumentTracks : { [key: string]: number }, midiContent : object | Uint8Array,
        bpm : number, loop : boolean, broadcastTimestamp? : boolean) : Promise<void>;

    setIsLooping(isLooping : boolean) : void;

    pause() : Promise<number>;

    setMute(instrumentId : string, isMuted : boolean) : void;

    toggleMute(instrumentId : string) : void;

    resume() : Promise<void>;

    stopPlaybackOfMidiContent() : void;

    onPlaybackStopped(callback : () => void) : () => void;

    setBpm(bpm : number) : void;

    onPlaybackPaused(callback : (event : any, playerId: string) => void) : () => void;

    onInstrumentTerminated(callback : (event : any, playerId: string, instrumentId : string) => void) : () => void;

    onInstrumentMuteChange(callback : (event : any, playerId: string, instrumentId : string, isMuted : boolean) => void) : () => void;

    onTimestampChanged(callback : (event : any, playerId: string, timestamp : number) => void) : () => void;

    onVolumeChanged(callback : (event : any, playerId: string, volumePercentage : number) => void) : () => void;

    onMuteChanged(callback : (event : any, playerId: string, isMuted : boolean) => void) : () => void;

    seekToTimestamp(timestamp : number) : Promise<void>;

    hasVirtualDevice(instrumentId : string) : Promise<boolean>;

    resetState() : void;
}
