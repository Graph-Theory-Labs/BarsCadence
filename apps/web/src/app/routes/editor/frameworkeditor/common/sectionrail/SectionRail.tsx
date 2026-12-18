'use strict';

import styles from './SectionRail.module.css';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import VerticalSliderAdjustmentSymbol from '../../../../../../assets/icons/VerticalSliderAdjustmentSymbol.svg';
import WindowGridSymbol from '../../../../../../assets/icons/WindowGridSymbol.svg';
import { DetectionUtils } from '../../../../../utils/DetectionUtils';
import { MoreChips, moreChips } from './MoreChips';
import { useLatestRef } from '../../../../contexteditor/common/UseLatestRef';

export interface SectionRailProps {
    /** The arrangement's sections in order, a section appearing as often as it is played. */
    sectionNames : string[];
    focusedIndex : number;
    onChoose : (index : number) => void;
    /** Opens the full-screen arrangement; the button is left out where this is not given. */
    onArrange? : () => void;
    /** Opens the song's own settings; the button is left out where this is not given. */
    onOpenSong? : () => void;
}

/**
 * The arrangement as a row of chips, for a layout that shows one section at a
 * time: the focused one is lit, and tapping another moves the grid to it. The
 * row scrolls sideways when the arrangement is longer than the screen, and
 * keeps the focused chip in view as the focus moves on its own during playback,
 * and as the row narrows or widens, when the inspector's panel comes up beside
 * the grid or the phone is turned. A section put into the arrangement is
 * scrolled into view too, so the row shows that it arrived, at the end where a
 * section's row in the sheet adds it. Where chips are out of sight, the row
 * fades out on that side.
 */
export function SectionRail(props : SectionRailProps) {
    const railRef = useRef<HTMLDivElement>(null);
    const previousNamesRef = useRef<string[]>(props.sectionNames);
    const focusedIndexRef = useLatestRef(props.focusedIndex);

    const [more, setMore] = useState<MoreChips>(undefined);

    const showChip = (index : number) => {
        const chip = railRef.current?.querySelector<HTMLElement>(`[data-rail-index="${index}"]`);
        chip?.scrollIntoView({ block: 'nearest', inline: 'nearest',
            behavior: DetectionUtils.prefersReducedMotion() ? 'auto' : 'smooth' });
    };

    const measureMore = useCallback(() => {
        if (railRef.current) {
            setMore(moreChips(railRef.current));
        }
    }, []);

    // measured before the row is first drawn, and again whenever its chips or its width change
    useLayoutEffect(measureMore, [props.sectionNames, measureMore]);
    useEffect(() => {
        const rail = railRef.current;
        if (!rail) {
            return;
        }
        let width = rail.clientWidth;
        const observer = new ResizeObserver(() => {
            measureMore();
            // a row of another width may have left the focused chip out of sight, the panel's coming up having
            // narrowed it to the grid's width, or the phone turned with the focus on a chip near its end
            if (rail.clientWidth !== width) {
                width = rail.clientWidth;
                showChip(focusedIndexRef.current);
            }
        });
        observer.observe(rail);
        return () => observer.disconnect();
    }, [measureMore]);

    useEffect(() => {
        showChip(props.focusedIndex);
    }, [props.focusedIndex]);

    useEffect(() => {
        const previous = previousNamesRef.current;
        previousNamesRef.current = props.sectionNames;
        if (props.sectionNames.length > previous.length) {
            const added = props.sectionNames.findIndex((name, index) => name !== previous[index]);
            showChip(added === -1 ? props.sectionNames.length - 1 : added);
        }
    }, [props.sectionNames]);

    return (
    <nav className={ styles.sectionRail } aria-label='Sections'>
        <div className={ styles.chips } ref={ railRef } data-more={ more } onScroll={ measureMore }>
            { props.sectionNames.map((name, index) => (
                <button
                    type='button'
                    key={ index }
                    data-rail-index={ index }
                    aria-current={ index === props.focusedIndex ? 'true' : undefined }
                    className={ styles.chipButton }
                    onClick={ () => props.onChoose(index) }>
                    <span className={ [styles.barsText, styles.chip, index === props.focusedIndex ? styles.focused : ''].join(' ') }>
                        { name }
                    </span>
                </button>
            ))}
        </div>
        { props.onArrange && (
            <button type='button' className={ styles.songButton } aria-label='Arrange sections' onClick={ props.onArrange }>
                <WindowGridSymbol />
            </button>
        )}
        { props.onOpenSong && (
            <button type='button' className={ styles.songButton } aria-label='Song settings' onClick={ props.onOpenSong }>
                <VerticalSliderAdjustmentSymbol />
            </button>
        )}
    </nav>
    );
}
