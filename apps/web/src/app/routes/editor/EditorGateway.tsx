'use strict';


import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CompositionLoader } from './compositionloader/CompositionLoader';
import { MediaPlayerContextProvider } from '../../mediaplayer/MediaPlayerContextProvider';
import BarsMediaPlayer from '../../mediaplayer/BarsMediaPlayer';
import { MidiUtils } from '../../utils/MidiUtils';
import { chooseEditorLayout, EditorLayoutContext } from './layout/EditorLayout';

/**
 * The editor, loaded on its own when a composition is opened, and with it
 * the player: nothing outside the editor makes sound. Leaving it stops the
 * music and removes the song's instruments. The layout it is drawn in is
 * chosen here, once, for everything under it.
 */
export function EditorGateway() {
    const [layout] = useState(chooseEditorLayout);

    useEffect(() => {
        return () => {
            BarsMediaPlayer.stopPlaybackOfMidiContent();
            setTimeout(() => {
                MidiUtils.deleteAllVirtualInstruments();
            }, 50);
        };
    }, []);

    return (
    <EditorLayoutContext.Provider value={ layout }>
    <MediaPlayerContextProvider>
        <Routes>
            <Route path='/:compositionId/*' element={ <CompositionLoader /> } />
            <Route path='/' element={ <Navigate to='/app/portal/' replace /> } />
        </Routes>
    </MediaPlayerContextProvider>
    </EditorLayoutContext.Provider>
    );
}
