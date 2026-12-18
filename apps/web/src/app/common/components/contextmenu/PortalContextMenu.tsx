'use strict';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export interface PortalContextMenuProps extends React.PropsWithChildren {
}

export function PortalContextMenu(props : PortalContextMenuProps) {

    return createPortal(props.children,
        document.querySelector('#contextMenuContainer') as Element);
}