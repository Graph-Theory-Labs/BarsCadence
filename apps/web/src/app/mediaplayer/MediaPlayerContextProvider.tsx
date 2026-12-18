'use strict';

import React, { useEffect, useState } from "react";
import { MediaPlayerContext } from "./MediaPlayerContext";
import BarsMediaPlayer from "./BarsMediaPlayer";

export function MediaPlayerContextProvider({ children } : React.PropsWithChildren) {

    const [activePlayerId, setActivePlayerId] = useState(() => BarsMediaPlayer.getPlayerId());

    useEffect(() => {
        const removePlayerIdListener = BarsMediaPlayer.onPlayerIdChanged((event, playerId) => {
            setActivePlayerId(playerId);
        });
        // Children's effects run first and may already have switched layers before this listened.
        setActivePlayerId(BarsMediaPlayer.getPlayerId());

        return () => {
            removePlayerIdListener();
        }
    }, []);

    return (
        <MediaPlayerContext.Provider value={{ activePlayerId }}>
            {children}
        </MediaPlayerContext.Provider>
    );
}
