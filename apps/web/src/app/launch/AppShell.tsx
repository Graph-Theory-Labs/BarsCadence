'use strict';

import styles from './AppShell.module.css';

import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { App } from '../App';
import { PortalGateway } from '../routes/portal/PortalGateway';
import { ThemeProvider } from '@emotion/react';
import { BarsBaseTheme } from '../common/themes/BarsTheme';
import { TopMenuBar } from '../common/components/topmenubar/TopMenuBar';
import { BreadcrumbsContext, CoverBack } from '../common/components/breadcrumbs/BreadcrumbsContext';
import { useLoadFonts } from './UseLoadFonts';
import { StyledEngineProvider } from '@mui/material/styles';
import { WindowSizeContext, getWindowSize } from './WindowSizeContext';
import { TutorialProvider } from '../tutorials/TutorialProvider';
import { ScreenErrorBoundary } from '../common/components/errorboundary/ScreenErrorBoundary';

// The editor, with its grid, drag and drop and product tours, is most of the client. It loads when a
// composition is opened, so the portal comes up without it.
const EditorGateway = lazy(() => import('../routes/editor/EditorGateway').then((module) => ({ default: module.EditorGateway })));

/**
 * The providers every screen sits under, the header, and the two areas of
 * the app: the portal (this browser's compositions) and the editor. There
 * is no sign-in; the app is ready as soon as it renders. A screen that
 * fails to render shows a way back instead of blanking the app.
 */
export const AppShell = React.memo(function AppShell() {
    useLoadFonts();

    const [breadcrumbsCompositionId, setBreadcrumbsCompositionId] = useState("");
    const [breadcrumbsSongBlockId, setBreadcrumbsSongBlockId] = useState("");
    const [compositionDisplayName, setCompositionDisplayName] = useState("");
    const [songBlockDisplayName, setSongBlockDisplayName] = useState("");
    const [backPath, setBackPath] = useState("");
    const [backPathLabel, setBackPathLabel] = useState("");
    const [showInteractions, setShowInteractions] = useState(false);
    const [showBackNavigation, setShowBackNavigation] = useState(false);
    const [showLogo, setShowLogo] = useState(false);
    const [coverBack, setCoverBack] = useState<CoverBack | null>(null);

    const [windowSize, setWindowSize] = useState(getWindowSize());

    useEffect(() => {
        const onResize = () => {
            requestAnimationFrame(() => {
                setWindowSize(getWindowSize());
            });
        };
        window.addEventListener('resize', onResize);
        return () => {
            window.removeEventListener('resize', onResize);
        };
    }, []);

    return (
    <WindowSizeContext.Provider value={{ windowSize, setWindowSize }}>
    <BreadcrumbsContext.Provider value={ {
        backPath,
        setBackPath,
        backPathLabel,
        setBackPathLabel,
        compositionDisplayName,
        setCompositionDisplayName,
        songBlockDisplayName,
        setSongBlockDisplayName,
        breadcrumbsCompositionId,
        setBreadcrumbsCompositionId,
        breadcrumbsSongBlockId,
        setBreadcrumbsSongBlockId,
        showInteractions,
        setShowInteractions,
        showBackNavigation,
        setShowBackNavigation,
        showLogo,
        setShowLogo,
        coverBack,
        setCoverBack
    } }>
    <StyledEngineProvider injectFirst>
    <ThemeProvider theme={ BarsBaseTheme }>
    <TutorialProvider>
    <div className={ styles.appPage }>
        <div className={ styles.appBody }>
                <div className={styles.header}>
                    <TopMenuBar />
                </div>
                <ScreenErrorBoundary>
                    <Suspense fallback={ null }>
                        <Routes>
                            <Route path="/app" element={<App /> }>
                                <Route path='/app/portal/*' element={ <PortalGateway /> } />
                                <Route path='/app/editor/*' element={ <EditorGateway /> } />
                                <Route path='/app/' element={ <Navigate to='/app/portal/' replace /> } />
                            </Route>
                            <Route path='*' element={ <Navigate to='/app/portal/' replace /> } />
                        </Routes>
                    </Suspense>
                </ScreenErrorBoundary>
        </div>
    </div>
    </TutorialProvider>
    </ThemeProvider>
    </StyledEngineProvider>
    </BreadcrumbsContext.Provider>
    </WindowSizeContext.Provider>
    );
});
