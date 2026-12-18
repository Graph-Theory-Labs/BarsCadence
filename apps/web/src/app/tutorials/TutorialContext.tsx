'use strict';

import { createContext } from 'react';

/** Which product tours this browser has finished. */
export interface TutorialContext {
    getTutorialStatus: (tutorialId : string) => boolean;
    setTutorialStatus: (tutorialId : string, completed : boolean) => void;
};

const initialContext : TutorialContext = {
    getTutorialStatus: () => false,
    setTutorialStatus: () => {},
};

export const TutorialContext : React.Context<TutorialContext> = createContext(initialContext);
