'use strict';

import React, { createContext } from 'react';

export type WINDOW_SIZE = "EXTRA_SMALL" | "SMALL" | "MEDIUM" | "LARGE";

export interface WindowSizeContext {
    windowSize : WINDOW_SIZE;
    setWindowSize: (windowSize : WINDOW_SIZE) => void;
};

const initialContext : WindowSizeContext = {
    windowSize: getWindowSize(),
    setWindowSize: (windowSize : WINDOW_SIZE) : void => {}
};

export const WindowSizeContext = createContext(initialContext);


export function getWindowSize() : WINDOW_SIZE {
    if (window.innerWidth <= 650) {
        return "EXTRA_SMALL";
    } else if (window.innerWidth <= 1000) {
        return "SMALL";
    } else if (window.innerWidth <= 1500) {
        return "MEDIUM";
    } else {
        return "LARGE";
    }
}