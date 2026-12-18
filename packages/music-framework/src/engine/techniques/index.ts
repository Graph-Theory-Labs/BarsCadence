'use strict';

import { MusicIntent } from "@barscadence/barsdatamodels";
import { Technique } from "./Technique";
import { chords } from "./chords";
import { bassLine } from "./bassLine";
import { melody } from "./melody";
import { counterMelody } from "./counterMelody";
import { riff } from "./riff";
import { arpeggio, chordArpeggio } from "./arpeggio";
import { pedalTone } from "./pedalTone";
import { groove } from "./groove";
import { sequence } from "./sequence";
import { stabs } from "./stabs";
import { accompaniment } from "./accompaniment";
import { voices } from "./voices";
import { response } from "./response";

/** Every technique the engine implements. A test checks this matches the schemas the client shows. */
export const TECHNIQUES: Technique[] = [melody, counterMelody, response, riff, arpeggio, chords, bassLine, chordArpeggio, pedalTone, sequence, stabs, accompaniment, voices, groove];

const BY_ID: Map<string, Technique> = new Map(TECHNIQUES.map((technique) => [technique.id, technique]));

export function getTechnique(id: string, intentType: MusicIntent): Technique | undefined {
    const technique = BY_ID.get(id);
    return technique && technique.intentType === intentType ? technique : undefined;
}

export * from "./Technique";
