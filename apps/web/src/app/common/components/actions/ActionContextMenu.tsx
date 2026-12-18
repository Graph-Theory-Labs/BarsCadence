'use strict';

import React from 'react';
import { contextMenu, Item, Menu } from 'react-contexify';
import { PortalContextMenu } from '../contextmenu/PortalContextMenu';
import { EditorAction } from './EditorAction';

export interface ActionContextMenuProps {
    /** The id the owner opens the menu by, through useContextMenu. */
    id : string;
    actions : EditorAction[];
    onVisibilityChange? : (isVisible : boolean) => void;
}

/** A list of actions as a right-click menu. Choosing one closes every menu and then runs it. */
export function ActionContextMenu(props : ActionContextMenuProps) {
    return (
    <PortalContextMenu>
        <Menu id={ props.id } animation={ false } onVisibilityChange={ props.onVisibilityChange }>
            { props.actions.filter((action) => !action.hidden).map((action) => (
                <Item key={ action.id } onClick={ () => {
                    contextMenu.hideAll();
                    action.run();
                }}>
                    { action.icon }{ action.label }
                </Item>
            ))}
        </Menu>
    </PortalContextMenu>
    );
}
