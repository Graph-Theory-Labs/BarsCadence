'use strict';

/** The composition asked for something the engine cannot do. The message names what. */
export class EngineInputError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "EngineInputError";
        // The package compiles to ES5, where a subclass of Error loses its prototype without this.
        Object.setPrototypeOf(this, EngineInputError.prototype);
    }
}
