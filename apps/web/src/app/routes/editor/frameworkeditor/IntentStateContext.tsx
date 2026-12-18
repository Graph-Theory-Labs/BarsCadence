'use strict';

import { createContext, Dispatch, SetStateAction } from 'react';

/**
 * What the last render produced: the SVG preview per intent, and the engine
 * version that made it. Export compares versions so the file matches what
 * was heard. Nothing about how the music was made reaches the client.
 */
export interface IntentStateContext {
    renderedSvgs : { [intentId: string]: string };
    setRenderedSvgs : Dispatch<SetStateAction<{ [intentId: string]: string }>>;
    /** Empty until the composition has been rendered in this editor session. */
    engineVersion : string;
    setEngineVersion : Dispatch<SetStateAction<string>>;
};

const initialContext : IntentStateContext = {
    renderedSvgs: {},
    setRenderedSvgs: () => {},
    engineVersion: '',
    setEngineVersion: () => {}
};

export const IntentStateContext : React.Context<IntentStateContext> = createContext(initialContext);
