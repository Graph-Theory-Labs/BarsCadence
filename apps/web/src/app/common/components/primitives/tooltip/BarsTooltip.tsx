'use strict';

// Overrides for MUI's tooltip; global on purpose, see global.css.
import './BarsTooltip.css';

import Tooltip from '@mui/material/Tooltip';
import React, { ReactElement } from 'react';

export interface BarsTooltipProps {
    title: string | ReactElement<any, any>;
    children: ReactElement<any, any>;
    placement?: 'bottom' | 'left' | 'right' | 'top' | undefined;
    classes?: {
        popper?: string;
    };
}

export function BarsTooltip(props : BarsTooltipProps) {
    return (
        <Tooltip
            arrow
            enterDelay={ 500 }
            disableFocusListener
            disableInteractive
            placement={ props.placement }
            enterTouchDelay={ 500 }
            title={ props.title }>
            { props.children }
        </Tooltip>
    );
}