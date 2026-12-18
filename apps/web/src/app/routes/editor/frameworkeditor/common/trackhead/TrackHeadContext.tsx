'use strict';

import { createContext } from 'react';

export interface TrackHeadContext {
    seekToTimestamp : (timestamp : number) => void;
    /** Moves the playhead by grid beats, back when negative; the tempo map turns them into time. Returns where it landed, in milliseconds. */
    seekByBeats : (beats : number) => number;
    /** Where the playhead is, in milliseconds into the song. */
    getTimestamp : () => number;
};

export const initialTrackHeadContext : TrackHeadContext = {
    seekToTimestamp: (timestamp : number) => {},
    seekByBeats: (beats : number) => 0,
    getTimestamp: () => 0,
};

export const TrackHeadContext : React.Context<TrackHeadContext> = createContext(initialTrackHeadContext);
