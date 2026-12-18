'use strict';

import { createContext } from 'react';

export interface MediaPlayerContext {
    activePlayerId : string;
};

const initialContext : MediaPlayerContext = {
    activePlayerId: ''
};

export const MediaPlayerContext : React.Context<MediaPlayerContext> = createContext(initialContext);
