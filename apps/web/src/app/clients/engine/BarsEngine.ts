'use strict';

import { ChordProgressionModel, CompositionModel, ExportMidiFileRequest, ExportMidiFileResponse, GetNewProgressionRequest, GetNewProgressionResponse, RenderCompositionRequest, RenderCompositionResponse } from "@barscadence/barsdatamodels";

/**
 * The generation engine, loaded when it is first asked for something, so
 * the portal comes up without it. It runs on the page: a song renders in
 * tens of milliseconds, which needs no worker.
 */
function loadEngine() {
    return import("@barscadence/barsmusicframework");
}

/** A stretch of a song rendered for the player. */
export interface OpeningStretch {
    midi: Uint8Array;
    instrumentTracks: { [instrumentId: string]: number };
    seconds: number;
}

/**
 * The music generation engine as the client calls it: three stateless
 * calls, each given the composition it is about. They keep the request and
 * response shapes (in data-models) of the API that ran the engine before it
 * moved here, so what calls them did not change when it did.
 */
class BarsEngineClient {
    /** A fresh chord progression for a key, a length in bars, and the song's meter. */
    public async getNewProgression(request: GetNewProgressionRequest): Promise<GetNewProgressionResponse> {
        // The meter: said outright, or the song's, or, from a caller that only counts beats, that many quarters.
        const timeSignature = typeof request.timeSignature === "string" ? request.timeSignature
            : typeof request.songFrameworkMetadata?.timeSignature === "string" ? request.songFrameworkMetadata.timeSignature
            : typeof request.beatsPerMeasure === "number" && Number.isFinite(request.beatsPerMeasure) ? `${request.beatsPerMeasure}/4`
            : null;
        if (!timeSignature) {
            throw new Error("timeSignature is required");
        }

        const { ChordProgressionGenerator } = await loadEngine();
        const generator = new ChordProgressionGenerator({ scale: `${request.tonic} ${request.musicalScale}` });
        const chordProgressionModel: ChordProgressionModel = generator.synthesizeChordProgression({
            chordQuantity: request.numberOfChords,
            scale: request.musicalScale,
            tonic: request.tonic,
            barCount: request.numberOfMeasures,
            timeSignature,
            durationSpread: request.durationSpread,
        });
        return { chordProgressionModel };
    }

    /** The whole composition as MIDI for the player, with a preview per intent. */
    public async renderComposition(request: RenderCompositionRequest): Promise<RenderCompositionResponse> {
        const { ENGINE_VERSION, renderComposition } = await loadEngine();
        const rendered = renderComposition(request.compositionModel);
        return {
            midiData: base64Of(rendered.midi),
            instrumentTracks: rendered.instrumentTracks,
            renderedSvgs: rendered.svgs,
            engineVersion: ENGINE_VERSION,
        };
    }

    /**
     * The first `sectionCount` sections of the song order, each playing as it does in the whole song, and how
     * long they run in seconds by the file's own tempos: where a stretch joined on after them begins.
     */
    public async renderOpening(compositionModel: CompositionModel, sectionCount: number): Promise<OpeningStretch> {
        const { renderOpening } = await loadEngine();
        const opening = renderOpening(compositionModel, sectionCount);
        const { Midi } = await import("@tonejs/midi");
        return {
            midi: opening.midi,
            instrumentTracks: opening.instrumentTracks,
            seconds: new Midi(opening.midi).header.ticksToSeconds(opening.lengthTicks),
        };
    }

    /** A MIDI file for the whole composition, some sections, or one intent, rendered afresh. */
    public async exportMidiFile(request: ExportMidiFileRequest): Promise<ExportMidiFileResponse> {
        const { ENGINE_VERSION, exportMidi } = await loadEngine();
        const midi = exportMidi(request.compositionModel, request.target, request.trackNames ?? "SHORT_NAME");
        return { midiData: base64Of(midi), engineVersion: ENGINE_VERSION };
    }
}

export const BarsEngine = new BarsEngineClient();

/** The bytes of a .mid file as the base64 the responses carry. */
function base64Of(bytes: Uint8Array): string {
    let binary = "";
    // In pieces: a whole song's bytes are too many arguments for one call.
    for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as unknown as number[]);
    }
    return btoa(binary);
}

/** The base64 a response carries, as the bytes of a .mid file. */
export function midiBytes(midiData: string): Uint8Array {
    const binary = atob(midiData.replaceAll('"', ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}
