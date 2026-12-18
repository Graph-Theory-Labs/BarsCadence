'use strict';

import styles from './SectionItem.module.css';

import React, { Fragment, useEffect, useMemo, } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { SongBlockModel } from '@barscadence/barsdatamodels';
import { useEditorStore } from '../../../state/EditorState';
import { useContextMenu } from 'react-contexify';
import { ActionContextMenu } from '../../../../../common/components/actions/ActionContextMenu';
import { EditorAction } from '../../../../../common/components/actions/EditorAction';
import { useSectionActions } from '../../../actions/UseSectionActions';
import { useEditorLayout } from '../../../layout/EditorLayout';
import UnlinkSymbol from '../../../../../../assets/icons/UnlinkSymbol.svg';
import SubtractSymbol from '../../../../../../assets/icons/SubtractSymbol.svg';
import DragGripSymbol from '../../../../../../assets/icons/DragGripSymbol.svg';
import { DetectionUtils } from '../../../../../utils/DetectionUtils';

export interface SectionItemProps {
    index : number;
    sectionId : string;
    deleteFromArrangement : (songBlockId : string, index : number) => void;
}

export function SectionItem(props : SectionItemProps) {
    const getSongBlockById = useEditorStore(state => state.getSongBlockById);
    const songBlockModel = getSongBlockById(props.sectionId) as SongBlockModel;

    const MENU_ID = 'sectionItemBoard_menu_' + songBlockModel.songBlockId + props.index;

    const {attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isSorting} = useSortable({
        id: songBlockModel.songBlockId + '_' + props.index,
    });

    const { show } = useContextMenu({
        id: MENU_ID,
    });

    const { edit } = useSectionActions(songBlockModel.songBlockId);

    // The organizer's own removal, which also moves the selection off a section that has left the arrangement.
    const removeFromArrangement : EditorAction = useMemo(() => ({
        id: 'removeSectionFromArrangement',
        label: 'Remove',
        icon: <UnlinkSymbol />,
        destructive: true,
        run: () => props.deleteFromArrangement(songBlockModel.songBlockId, props.index),
    }), [props.deleteFromArrangement, songBlockModel.songBlockId, props.index]);

    const displayMenu = (event : React.MouseEvent) => {
        // put whatever custom logic you need
        // you can even decide to not display the Menu
        show({
            event
        });
    }

    // A full-screen arrangement is a list down the page; the desktop's is a row across it.
    const isList = useEditorLayout().sections === 'focused';

    // In the list, asked for less motion, the sections a dragged one passes step out of its way rather than slide.
    let draggingStyle : React.CSSProperties = {};
    if (isDragging || isSorting) {
        draggingStyle = transform ? {
            transform: isList ? `translate3d(0px, ${transform.y}px, 0)` : `translate3d(${transform.x}px, 0px, 0)`,
            zIndex: 1,
            transition: (isList && DetectionUtils.prefersReducedMotion()) ? undefined : transition,
        } : {};
    }

    // The desktop's tile is picked up anywhere on it. A row of the list is picked up by its grip alone, so the
    // rest of it is left to scroll the list, and a thumb resting there while it scrolls never moves a section.
    const dragSource = isList ? {} : { ...attributes, ...listeners };

    const nameAndCount = (
    <Fragment>
        <span className={ [styles.barsText, styles.sectionItemName].join(' ') }>
            { songBlockModel.songBlockShortName }
        </span>
        <span className={ [styles.barsText, styles.sectionItemProgressionCount].join(' ') }>
            { songBlockModel.progressionIds.length } progression{ songBlockModel.progressionIds.length === 1 ? '' : 's' }
        </span>
    </Fragment>
    );

    return (
    <div
        ref={setNodeRef}
        {...dragSource}
        style={ draggingStyle }
        onContextMenu={displayMenu}
        className={ isList ? [styles.sectionItemContainer, styles.listItem, isDragging ? styles.lifted : ''].join(' ') : styles.sectionItemContainer }>
            { isList && (
                <button
                    type='button'
                    ref={ setActivatorNodeRef }
                    className={ styles.grip }
                    data-grip={ props.index }
                    {...attributes}
                    {...listeners}
                    aria-label={ `Move ${songBlockModel.songBlockShortName}` }>
                    <DragGripSymbol />
                </button>
            )}
            { isList ? (
                <span className={ styles.sectionItemText }>
                    { nameAndCount }
                </span>
            ) : nameAndCount }
            { isList && (
                <button
                    type='button'
                    className={ styles.removeButton }
                    aria-label={ `Remove ${songBlockModel.songBlockShortName} from the arrangement` }
                    onClick={ removeFromArrangement.run }>
                    <span className={ styles.removeIcon }>
                        <SubtractSymbol />
                    </span>
                </button>
            )}
        <ActionContextMenu id={ MENU_ID } actions={ [edit, removeFromArrangement] } />
    </div>
    );
}
