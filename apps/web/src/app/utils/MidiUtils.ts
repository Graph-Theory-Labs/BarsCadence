'use strict';

import { BaseInstrumentModel, VirtualDeviceOptions } from "@barscadence/barsdatamodels";
import { Midi, Note } from "@tonaljs/tonal";
import BarsMediaPlayer from "../mediaplayer/BarsMediaPlayer";
import { BaseSynth } from "../mediaplayer/synths/BaseSynth";

export class MidiUtils {

    private constructor() {
    }

    /** The sharp spelling of a MIDI note number, e.g. 61 → "C#4". */
    public static getNoteName(noteNumber: number | undefined): string {
        if (noteNumber === undefined) {
            throw new Error("value is undefined");
        }

        return Midi.midiToNoteName(noteNumber, { sharps: true });
    }

    /**
     * The MIDI note number of a note name, sharp or flat, e.g. "Db4" → 61. NaN for
     * anything that is not a note with an octave, such as a half-typed "C#".
     */
    public static getMidiNoteNumber(noteName: string): number {
        return Note.midi(noteName) ?? NaN;
    }

    /** How an instrument's synth is set up: its device and its volume. */
    public static deviceOptionsFor(instrumentModel : BaseInstrumentModel) : VirtualDeviceOptions {
        return {
            deviceName: instrumentModel.instrumentShortName + " Output",
            samplerDeviceId: instrumentModel.uiData?.samplerDeviceOptions.samplerDeviceId,
            synthDeviceId: instrumentModel.uiData?.samplerDeviceOptions.synthDeviceId,
            volumePercentage: instrumentModel.uiData?.samplerDeviceOptions.volumePercentage || BaseSynth.INITIAL_VOLUME_PERCENTAGE
        };
    }

    public static async createVirtualInstrument(instrumentModel : BaseInstrumentModel) : Promise<void> {
        const deviceOptions = MidiUtils.deviceOptionsFor(instrumentModel);

        if (!deviceOptions.samplerDeviceId?.length && !deviceOptions.synthDeviceId?.length) {
            console.error("Sampler or Synth device ID must be specified");
            return;
        }

        await BarsMediaPlayer.createVirtualDevice(instrumentModel.instrumentId, deviceOptions);
    }

    public static async deleteVirtualInstrument(instrumentModel : BaseInstrumentModel) {
        await BarsMediaPlayer.deleteVirtualDevice(instrumentModel.instrumentId);
    }

    public static async deleteAllVirtualInstruments() {
        await BarsMediaPlayer.deleteAllVirtualDevices();
    }

    public static async hasVirtualInstrument(instrumentModel : BaseInstrumentModel) : Promise<boolean> {
        return await BarsMediaPlayer.hasVirtualDevice(instrumentModel.instrumentId);
    }
}
