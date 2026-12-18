'use strict';

import { createContext } from 'react';

export interface ProgressionDraggingContext {
    skeletonBarIndex : number;
    setSkeletonBarIndex : (skeletonBarIndex : number) => void;
};

const initialContext : ProgressionDraggingContext = {
    skeletonBarIndex: -1,
    setSkeletonBarIndex: () => {},
};

export const ProgressionDraggingContext : React.Context<ProgressionDraggingContext> = createContext(initialContext);
