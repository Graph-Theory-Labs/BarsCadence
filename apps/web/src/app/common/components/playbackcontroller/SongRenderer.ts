'use strict';

import { CompositionModel, RenderCompositionResponse } from '@barscadence/barsdatamodels';

/** A rendered composition, with the hash of the model it came from. */
export interface RenderedSong {
    hash : string;
    midi : Uint8Array;
    instrumentTracks : { [instrumentId : string] : number };
}

export interface SongRendererDependencies {
    /** The composition as it stands, or null when none is open. */
    currentModel : () => CompositionModel | null;
    /** Equal for two models that sound the same; names are left out. */
    hashOf : (model : CompositionModel) => string;
    render : (model : CompositionModel) => Promise<RenderCompositionResponse>;
    decodeMidi : (midiData : string) => Uint8Array;
    /** Called with each render that becomes the current song, for its previews and engine version. */
    onRendered : (response : RenderCompositionResponse) => void;
}

/**
 * Keeps the editor's song rendered without asking the engine twice for the
 * same thing. A song already rendered is returned as it is; a render under
 * way for the same song is shared, whether the play button or the
 * background render asked first; and an older render that finishes after a
 * newer one leaves the newer song alone. It also remembers which song is
 * loaded in the player, so a pause resumes only while that is still the
 * song on screen.
 */
export class SongRenderer {

    private renderedSong : RenderedSong | null = null;

    private inFlight : { hash : string; promise : Promise<RenderedSong | null> } | null = null;

    private loadedHash = '';

    public constructor(private readonly dependencies : SongRendererDependencies) {
    }

    /** The last song rendered, whatever the composition has become since. */
    public get rendered() : RenderedSong | null {
        return this.renderedSong;
    }

    public currentHash() : string {
        const model = this.dependencies.currentModel();
        return model ? this.dependencies.hashOf(model) : '';
    }

    /** The composition as it stands, rendered. Resolves with null when none is open or the render failed. */
    public request() : Promise<RenderedSong | null> {
        const model = this.dependencies.currentModel();
        if (!model) {
            return Promise.resolve(null);
        }
        const hash = this.dependencies.hashOf(model);
        if (this.renderedSong?.hash === hash) {
            return Promise.resolve(this.renderedSong);
        }
        if (this.inFlight?.hash === hash) {
            return this.inFlight.promise;
        }

        const promise : Promise<RenderedSong | null> = this.dependencies.render(model)
            .then((response) => {
                const song : RenderedSong = {
                    hash,
                    midi: this.dependencies.decodeMidi(response.midiData),
                    instrumentTracks: response.instrumentTracks,
                };
                const now = this.currentHash();
                if (hash !== now && this.renderedSong?.hash === now) {
                    return song;
                }
                this.renderedSong = song;
                this.dependencies.onRendered(response);
                return song;
            })
            .catch((error) => {
                console.error(error);
                return null;
            })
            .finally(() => {
                if (this.inFlight?.promise === promise) {
                    this.inFlight = null;
                }
            });
        this.inFlight = { hash, promise };
        return promise;
    }

    /** Records the song the player has just loaded. */
    public markLoaded(song : RenderedSong) : void {
        this.loadedHash = song.hash;
    }

    /** Whether the song in the player is still the composition on screen, so a pause can resume it. */
    public isLoadedCurrent() : boolean {
        return this.loadedHash !== '' && this.loadedHash === this.currentHash();
    }
}
