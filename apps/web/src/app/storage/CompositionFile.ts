'use strict';

import { CompositionModel } from "@barscadence/barsdatamodels";
import { Migrations, MIGRATIONS, MODEL_VERSION, upgradeComposition } from "./CompositionMigrations";

/**
 * A composition outside this browser: as a file to keep, or packed into a
 * link to send. Both hold the same JSON, `{ format, modelVersion,
 * composition }`; a link carries it deflated and base64url-encoded after
 * the #, so the song never reaches a server, not even in its logs. A song
 * from an older version of Bars is brought up to date as it opens.
 */

export const COMPOSITION_FILE_FORMAT = "bars-composition";
export const COMPOSITION_FILE_EXTENSION = ".bars.json";

/** The route a share link opens; its fragment is the song. */
export const SHARE_LINK_PATH = "/app/portal/open";

/** A decompressed link larger than this is refused, so a crafted link cannot swell without end. */
const MAX_SHARED_BYTES = 5 * 1024 * 1024;

interface CompositionFileContents {
    format: string;
    modelVersion: number;
    composition: CompositionModel;
}

/** A file or link that is not a song this version of Bars can open, with why, in words for the user. */
export class CompositionFileError extends Error {
    public constructor(message: string) {
        super(message);
        // Compiled down to ES5, as the tests are, a subclass of Error loses its prototype.
        Object.setPrototypeOf(this, CompositionFileError.prototype);
    }
}

export function compositionToFile(composition: CompositionModel, modelVersion: number = MODEL_VERSION): string {
    const contents: CompositionFileContents = { format: COMPOSITION_FILE_FORMAT, modelVersion, composition };
    return JSON.stringify(contents);
}

/** The composition in a file's text, brought up to date. Throws a CompositionFileError when it is not one. */
export function compositionFromFile(text: string, modelVersion: number = MODEL_VERSION, migrations: Migrations = MIGRATIONS): CompositionModel {
    let contents: Partial<CompositionFileContents> | null;
    try {
        contents = JSON.parse(text);
    } catch {
        throw new CompositionFileError("This file is not a Bars song.");
    }
    if (!contents || typeof contents !== "object" || contents.format !== COMPOSITION_FILE_FORMAT) {
        throw new CompositionFileError("This file is not a Bars song.");
    }
    const upgraded = upgradeComposition(contents.composition, contents.modelVersion, modelVersion, migrations);
    if ("refused" in upgraded) {
        throw new CompositionFileError(upgraded.refused === "NEWER"
            ? "This song was saved by a newer version of Bars. Reload the page to get it, then try again."
            : "This song file is damaged.");
    }
    const composition = upgraded.composition;
    if (!composition?.songFramework || !Array.isArray(composition.instruments)) {
        throw new CompositionFileError("This song file is damaged.");
    }
    return composition;
}

/** A composition packed for the fragment of a share link. */
export async function compositionToLinkData(composition: CompositionModel, modelVersion: number = MODEL_VERSION): Promise<string> {
    const json = new TextEncoder().encode(compositionToFile(composition, modelVersion));
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const packed = new Uint8Array(await new Response(stream).arrayBuffer());
    return toBase64Url(packed);
}

/** The composition in a share link's fragment. Throws a CompositionFileError when it is not one. */
export async function compositionFromLinkData(data: string, modelVersion: number = MODEL_VERSION,
    migrations: Migrations = MIGRATIONS): Promise<CompositionModel> {
    let text: string;
    try {
        const stream = new Blob([fromBase64Url(data)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        text = new TextDecoder().decode(await readAtMost(stream, MAX_SHARED_BYTES));
    } catch (error) {
        if (error instanceof CompositionFileError) {
            throw error;
        }
        throw new CompositionFileError("This link is incomplete or damaged. Ask for it to be sent again.");
    }
    return compositionFromFile(text, modelVersion, migrations);
}

/** A full share link to the song, for this app wherever it is served. */
export function shareLink(linkData: string, origin: string, basePath: string): string {
    return origin + basePath.replace(/\/+$/, "") + SHARE_LINK_PATH + "#" + linkData;
}

async function readAtMost(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        total += value.length;
        if (total > limit) {
            await reader.cancel();
            throw new CompositionFileError("This song is too large to open from a link.");
        }
        chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
    }
    return bytes;
}

function toBase64Url(bytes: Uint8Array): string {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(data: string): Uint8Array {
    const base64 = data.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
