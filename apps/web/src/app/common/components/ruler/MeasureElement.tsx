'use strict';

import styles from './MeasureElement.module.css';

import React, { useMemo } from 'react';

export interface MeasureElementProps {
    subdivisions : number;
    measureNumber: number;
    style? : React.CSSProperties;
    displayMeasureNumber : number;
}

export function MeasureElement(props : MeasureElementProps) {
    const beatMarkers = useMemo(() => {
        const tempBeatMarkers : JSX.Element[] = [];
        for (let i = 0; i < props.subdivisions; i++) {
            if (i == 0) {
                const style : React.CSSProperties = {
                    borderLeft: '1px solid var(--color-neutral-500)',
                }
    
                tempBeatMarkers.push(
                    <div key={ `beat_marker_${i}` }
                        className={ styles.beatMarker } 
                        style={ style }>
                        <span className={ [styles.barsText, styles.measureDisplayNumber].join(' ') }>
                            { props.displayMeasureNumber }
                        </span>
                    </div>
                );
            } else {
                tempBeatMarkers.push(
                    <div key={ `beat_marker_${i}` } className={ styles.smallBeatMarker } />
                );
            }
        }

        return tempBeatMarkers;
    }, [props.subdivisions, props.displayMeasureNumber]);

    let measureGridStart = ((props.measureNumber -1) * props.subdivisions) + 1;
    let measureGridEnd = measureGridStart + props.subdivisions;

    const style = Object.assign(props.style || {}, { gridColumnStart: measureGridStart, gridColumnEnd: measureGridEnd });
    
    return (
        <div className={ styles.measureElement } style={ style }>
            { beatMarkers }
        </div>
    );
}