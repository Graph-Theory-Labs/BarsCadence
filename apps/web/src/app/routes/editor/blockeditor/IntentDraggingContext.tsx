'use strict';

import { createContext } from 'react';

export interface IntentDraggingContextState {
    isDragging : boolean;
    setIsDragging : (isDragging : boolean) => void;
    isSelectingEnabled : boolean;
    setIsSelectingEnabled : (isSelectingEnabled : boolean) => void;
    isRubberBandSelecting : boolean;
    setIsRubberBandSelecting : (isRubberBandSelecting : boolean) => void;
    isGridBlockActive : boolean;
};

const initialContext : IntentDraggingContextState = {
    isDragging: false,
    setIsDragging: () => {},
    isSelectingEnabled: false,
    setIsSelectingEnabled: () => {},
    isRubberBandSelecting: false,
    setIsRubberBandSelecting: () => {},
    isGridBlockActive: false,
};

export const IntentDraggingContext : React.Context<IntentDraggingContextState> = createContext(initialContext);
