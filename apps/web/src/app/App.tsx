'use strict';

import React from 'react';
import { Outlet } from 'react-router-dom';

/** The frame the portal and editor render into. */
export function App() {
    return <Outlet />;
}
