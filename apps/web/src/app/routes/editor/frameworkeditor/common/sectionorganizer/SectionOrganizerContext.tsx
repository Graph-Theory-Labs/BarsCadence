'use strict';

import { createContext } from 'react';

export interface SectionOrganizerContext {
    isSectionOrganizerVisible : boolean;
    setIsSectionOrganizerVisible : React.Dispatch<React.SetStateAction<boolean>>;
};

const initialContext : SectionOrganizerContext = {
    isSectionOrganizerVisible: false,
    setIsSectionOrganizerVisible: () => {}
};

export const SectionOrganizerContext : React.Context<SectionOrganizerContext> = createContext(initialContext);
