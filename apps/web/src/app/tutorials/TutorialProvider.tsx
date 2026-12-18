'use strict';

import React, { useCallback, useState } from 'react';
import { TutorialContext } from './TutorialContext';

const STORAGE_KEY = 'tutorialsCompleted';

function readCompleted() : string[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
        return [];
    }
}

/** Tour completion, remembered in this browser only. */
export function TutorialProvider({ children } : React.PropsWithChildren) {
    const [completed, setCompleted] = useState<string[]>(readCompleted);

    const getTutorialStatus = useCallback((tutorialId : string) => completed.includes(tutorialId), [completed]);

    const setTutorialStatus = useCallback((tutorialId : string, isCompleted : boolean) => {
        setCompleted((previous) => {
            const next = isCompleted
                ? (previous.includes(tutorialId) ? previous : [...previous, tutorialId])
                : previous.filter((id) => id !== tutorialId);
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
            } catch {
                // a private window: the tour simply shows again next time
            }
            return next;
        });
    }, []);

    return (
        <TutorialContext.Provider value={{ getTutorialStatus, setTutorialStatus }}>
            {children}
        </TutorialContext.Provider>
    );
}
