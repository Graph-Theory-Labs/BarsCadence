'use strict';

// Before anything can load tone, which builds its audio context as it loads (see SilentConnections).
import './mediaplayer/SilentConnections';

import './common/styles/reset.css';
import 'react-contexify/dist/ReactContexify.css';

import './global.css';
import './common/styles/customScrollbar.css';
import './common/styles/mui/MuiOverrides.css';

import * as React from 'react';
import * as ReactClient from 'react-dom/client';

import { BrowserRouter, HashRouter } from 'react-router-dom';
import { AppShell } from './launch/AppShell';
import { DetectionUtils } from './utils/DetectionUtils';

const container : Element|null = document.getElementById('root');
if (container == null) {
    throw new Error("Root container doesn't exist!!!!");
}

container.addEventListener('contextmenu', function(event) {
    event.preventDefault();
});

// What is sized for a phone outside the editor, which marks its own root with its layout (the portal's cards, the
// header's buttons, text fields), is styled from this mark, so it goes to a phone, decided as the editor's layout is,
// and not to every touch screen: a tablet is laid out as a desktop is.
document.documentElement.toggleAttribute('data-phone', DetectionUtils.isPhone());

const root : any = ReactClient.createRoot(container);

/**
 * This is here to prevent the last clicked button from automatically focusing
 * when the user tabs back into the application after tabbing out. Hopefully
 * there are no unintended consequences of this.
 */
window.addEventListener('blur', function() {
    if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
    }
});

root.render(
    <BrowserRouter basename={ process.env.BASE_PATH }>
        <AppShell />
        <div id="contextMenuContainer"></div>
    </BrowserRouter>
);
