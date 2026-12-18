'use strict';

import styles from './SectionOrganizer.module.css';

import React, { useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { SectionOrganizerContext } from './SectionOrganizerContext';
import { BarsButton } from '../../../../../common/components/primitives/button/BarsButton';
import WindowGridSymbol from '../../../../../../assets/icons/WindowGridSymbol.svg';
import { DndContext, DragEndEvent, DragStartEvent, KeyboardSensor, MouseSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { restrictToHorizontalAxis, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { useEditorStore } from '../../../state/EditorState';
import { FrameworkSelectionContext } from '../../FrameworkSelectionContext';
import { BreadcrumbsContext } from '../../../../../common/components/breadcrumbs/BreadcrumbsContext';
import BarsMediaPlayer from '../../../../../mediaplayer/BarsMediaPlayer';
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { SectionItem } from './SectionItem';
import { AddSection } from './AddSection';
import Scrollbar from 'react-scrollbars-custom';
import { contextMenu } from 'react-contexify';
import { useEditorLayout } from '../../../layout/EditorLayout';
import { ARRANGE_INSTRUCTIONS, arrangeAnnouncements, rowIndex } from './ArrangeAnnouncements';

export interface SectionOrganizerProps {
    registeredSectionIds : string[];
}

function getTaggedSectionIds(sectionIds : string[]) {
    const taggedSectionIds : string[] = [];

    for (let i = 0; i < sectionIds.length; i++) {
        const sectionId = sectionIds[i];
        taggedSectionIds.push(sectionId + '_' + i);
    }

    return taggedSectionIds;
}

export function SectionOrganizer(props : SectionOrganizerProps) {
    const { isSectionOrganizerVisible, setIsSectionOrganizerVisible } = useContext(SectionOrganizerContext);
    const { selectedSongBlockIds, setSelectedSongBlockIds, setSelectedIntentIds } = useContext(FrameworkSelectionContext);
    const { setCoverBack } = useContext(BreadcrumbsContext);
    // Where the grid shows one section at a time, arranging takes the screen, as a list to reorder top to bottom.
    const isList = useEditorLayout().sections === 'focused';

    // Taking the screen, the list is a screen of its own over the song's, so the header's back arrow closes it,
    // as going back does, rather than leaving the song from under it.
    useEffect(() => {
        if (!isList || !isSectionOrganizerVisible) {
            return;
        }
        setCoverBack({ label: 'Back to Song', close: () => setIsSectionOrganizerVisible(false) });
        return () => setCoverBack(null);
    }, [isList, isSectionOrganizerVisible]);

    const listRef = useRef<HTMLDivElement>(null);
    const arrangementSongBlockIds = useEditorStore(state => state.songFramework.songBlockIds);
    const setSongBlockIds = useEditorStore(state => state.setSongBlockIds);

    const taggedIds = useMemo(() => {
        return getTaggedSectionIds(arrangementSongBlockIds);
    }, [arrangementSongBlockIds]);

    const mouseSensor = useSensor(MouseSensor, {
        // Require the mouse to move by 10 pixels before activating
        activationConstraint: {
            distance: 10,
        },
        });
    const touchSensor = useSensor(TouchSensor, {
        // Press delay of 250ms, with tolerance of 5px of movement
        activationConstraint: {
            delay: 250,
            tolerance: 5,
        },
    });

    // A row of the list is moved by its grip alone, which a finger or the mouse picks up at once, with no hold,
    // and the keyboard as its instructions say: space or enter, the arrow keys, and space or enter again.
    const gripSensor = useSensor(PointerSensor);
    const keyboardSensor = useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates });

    const sensors = useSensors(isList ? gripSensor : mouseSensor, isList ? keyboardSensor : touchSensor);

    // and a screen reader hears the sections it moves by their names and places, not the ids the rows go by
    const songBlocks = useEditorStore(state => state.songBlocks);
    const accessibility = useMemo(() => {
        if (!isList) {
            return undefined;
        }
        const names = arrangementSongBlockIds.map((songBlockId) =>
            songBlocks.find((songBlock) => songBlock.songBlockId === songBlockId)?.songBlockShortName ?? '');
        return { announcements: arrangeAnnouncements(names), screenReaderInstructions: ARRANGE_INSTRUCTIONS };
    }, [isList, arrangementSongBlockIds, songBlocks]);

    const deleteFromArrangement = useCallback((songBlockId : string, index : number)  => {
        const newArrangement = [...arrangementSongBlockIds];
        newArrangement.splice(index, 1);
        setSongBlockIds(newArrangement);

        if (selectedSongBlockIds.includes(songBlockId) && !newArrangement.includes(songBlockId)) {
            let newSelectedSongBlockId = [newArrangement[0]];
            if (!newSelectedSongBlockId[0]) {
                newSelectedSongBlockId = [];
            }

            setSelectedSongBlockIds(newSelectedSongBlockId);
            setSelectedIntentIds([]);
        }
    }, [arrangementSongBlockIds, selectedSongBlockIds, setSelectedIntentIds, setSelectedSongBlockIds, setSongBlockIds]);

    const handleDragEnd = useCallback((event : DragEndEvent) => {
        const {active, over} = event;

        if (!over || active.id === over.id) {
            return;
        }

        const oldIndex = rowIndex(active.id);
        const newIndex = rowIndex(over.id);

        const newSongBlockIds = arrayMove(arrangementSongBlockIds, oldIndex, newIndex);
        setSongBlockIds(newSongBlockIds);
        BarsMediaPlayer.pause();

        // Moved by the keyboard, the row is drawn anew at its new place, and its grip there takes the focus the
        // old one had, so the next keys move it on.
        if (isList && event.activatorEvent instanceof KeyboardEvent) {
            window.requestAnimationFrame(() => {
                listRef.current?.querySelector<HTMLElement>(`[data-grip="${newIndex}"]`)?.focus();
            });
        }
    }, [setSongBlockIds, arrangementSongBlockIds, isList]);

    return (
    <DndContext
        collisionDetection={closestCenter}
        modifiers={[isList ? restrictToVerticalAxis : restrictToHorizontalAxis]}
        sensors={sensors}
        accessibility={ accessibility }
        onDragEnd={handleDragEnd}>
    <div
        className={ [styles.sectionOrganizerContainer, isList ? styles.list : '', isSectionOrganizerVisible ? '' : styles.inactive].join(' ') }>
        { isList && (
            <div className={ styles.listHeader }>
                <span className={ styles.listTitle }>Arrange</span>
                <button type='button' className={ styles.doneButton } onClick={ () => setIsSectionOrganizerVisible(false) }>
                    Done
                </button>
            </div>
        )}
        <SortableContext items={ taggedIds } strategy={rectSortingStrategy}>
        <Scrollbar
            onScroll={() => { contextMenu.hideAll(); }}
            style={{ width: '100%', height: '100%' }}>
            <div ref={ listRef } className={ styles.sectionElementsContainer }>
                { props.registeredSectionIds.map((sectionId, index) => {
                    return (
                    <SectionItem 
                        key={'track_' + sectionId + '_' + index}
                        index={ index }
                        sectionId={ sectionId }
                        deleteFromArrangement={ deleteFromArrangement } />
                    );
                })}
                { isList && <AddSection /> }
            </div>
        </Scrollbar>
        </SortableContext>
        { !isList && (
            <div className={ styles.sectionExitContainer }>
                <BarsButton 
                    level='secondary'
                    onClick={ () => setIsSectionOrganizerVisible(false) }
                    iconLeft={ <WindowGridSymbol /> }
                    label='Back to grid view' />
            </div>
        )}
    </div>
    </DndContext>
    )

}

