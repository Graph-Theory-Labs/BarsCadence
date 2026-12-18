'use strict';

import styles from './AddSection.module.css';

import React, { useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useEditorStore } from '../../../state/EditorState';
import { useSectionActions } from '../../../actions/UseSectionActions';
import { SectionOrganizerContext } from './SectionOrganizerContext';
import { SectionChoice, sectionChoices, usesLabel } from './SectionChoices';
import { DetectionUtils } from '../../../../../utils/DetectionUtils';
import PlusSymbol from '../../../../../../assets/icons/PlusSymbol.svg';

interface AddSectionChoiceProps {
    choice : SectionChoice;
    onAdded : () => void;
}

/**
 * One of the song's sections in the menu: a tap puts it at the end of the arrangement, as its row in the sheet
 * does. A screen reader hears what it does, Add Intro, and then how often the song plays it already.
 */
function AddSectionChoice(props : AddSectionChoiceProps) {
    const { addToArrangement } = useSectionActions(props.choice.songBlockId);
    const usesId = useId();

    const add = () => {
        addToArrangement.run();
        props.onAdded();
    };

    return (
    <li>
        <button
            type='button'
            className={ styles.choice }
            aria-label={ `Add ${props.choice.name}` }
            aria-describedby={ usesId }
            onClick={ add }>
            <span className={ styles.choiceText }>
                <span className={ [styles.barsText, styles.choiceName].join(' ') }>
                    { props.choice.name }
                </span>
                <span id={ usesId } className={ [styles.barsText, styles.choiceUses].join(' ') }>
                    { usesLabel(props.choice.uses) }
                </span>
            </span>
            <span className={ styles.choiceIcon }>
                <span className={ styles.choiceRing }>
                    <PlusSymbol />
                </span>
            </span>
        </button>
    </li>
    );
}

/**
 * The last row of Arrange's list on a phone. Add section opens a menu under
 * it of the sections the song has, the ones the Composition tab lists, and
 * choosing one puts it at the end of the arrangement, where the row above
 * this one then shows it, and closes the menu. A second tap on Add section
 * closes it too, and so does putting Arrange away.
 */
export function AddSection() {
    const { isSectionOrganizerVisible } = useContext(SectionOrganizerContext);
    const songBlocks = useEditorStore(state => state.songBlocks);
    const arrangement = useEditorStore(state => state.songFramework.songBlockIds);
    const choices = useMemo(() => sectionChoices(songBlocks, arrangement), [songBlocks, arrangement]);

    const [isOpen, setIsOpen] = useState<boolean>(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const menuId = useId();

    useEffect(() => {
        if (!isSectionOrganizerVisible) {
            setIsOpen(false);
        }
    }, [isSectionOrganizerVisible]);

    // Opened at the foot of a list longer than the screen, the menu is scrolled up into view with the row; and
    // again whenever the list it scrolls in changes size while it is open, as when the phone is turned, which can
    // leave it below the foot of a screen now shorter.
    useEffect(() => {
        const container = containerRef.current;
        if (!isOpen || !container) {
            return;
        }
        const reveal = () => container.scrollIntoView({
            block: 'nearest',
            behavior: DetectionUtils.prefersReducedMotion() ? 'auto' : 'smooth',
        });
        const list = container.closest<HTMLElement>('.ScrollbarsCustom-Scroller');
        if (!list) {
            reveal();
            return;
        }
        // told the list's size at once, as it starts to watch it, and so revealed as it opens
        const observer = new ResizeObserver(reveal);
        observer.observe(list);
        return () => observer.disconnect();
    }, [isOpen]);

    return (
    <div ref={ containerRef } className={ isOpen ? [styles.addSection, styles.open].join(' ') : styles.addSection }>
        <button
            type='button'
            className={ styles.addButton }
            aria-expanded={ isOpen }
            aria-controls={ menuId }
            onClick={ () => setIsOpen(!isOpen) }>
            <span className={ styles.addIcon }>
                <PlusSymbol />
            </span>
            <span className={ [styles.barsText, styles.addLabel].join(' ') }>
                Add section
            </span>
        </button>
        { isOpen && (
            <ul id={ menuId } className={ styles.menu } aria-label='Sections to add'>
                { choices.map((choice) => (
                    <AddSectionChoice
                        key={ choice.songBlockId }
                        choice={ choice }
                        onAdded={ () => setIsOpen(false) } />
                ))}
            </ul>
        )}
    </div>
    );
}
