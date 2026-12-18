'use strict';

import { createContext } from 'react';

/**
 * Something that covers the screen as a screen of its own, such as Arrange
 * on a phone, while it is open: the back button closes it rather than
 * leaving, and is named for where it goes back to.
 */
export interface CoverBack {
    label : string;
    close : () => void;
}

export interface BreadcrumbsContext {
    breadcrumbsCompositionId : string;
    compositionDisplayName : string;
    breadcrumbsSongBlockId : string;
    songBlockDisplayName : string;
    backPath : string;
    backPathLabel : string;
    showInteractions : boolean;
    showBackNavigation : boolean;
    showLogo : boolean;
    coverBack : CoverBack | null;
    setBreadcrumbsCompositionId : (frameworkId : string) => void;
    setBreadcrumbsSongBlockId : (songBlockId : string) => void;
    setCompositionDisplayName : (compositionDisplayName : string) => void;
    setSongBlockDisplayName : (songBlockDisplayName : string) => void;
    setBackPath : (backPath : string) => void;
    setBackPathLabel : (backPathLabel : string) => void;
    setShowInteractions : (showInteractions : boolean) => void;
    setShowLogo : (showLogo : boolean) => void;
    setShowBackNavigation : (showBackNavigation : boolean) => void;
    setCoverBack : (coverBack : CoverBack | null) => void;
};

const initialContext : BreadcrumbsContext = {
    breadcrumbsCompositionId: "",
    compositionDisplayName: "",
    breadcrumbsSongBlockId: "",
    songBlockDisplayName: "",
    backPath: "",
    backPathLabel: "",
    showInteractions: false,
    showBackNavigation: false,
    showLogo: false,
    coverBack: null,
    setBreadcrumbsCompositionId: () => {},
    setBreadcrumbsSongBlockId: () => {},
    setCompositionDisplayName: () => {},
    setSongBlockDisplayName: () => {},
    setBackPath: () => {},
    setBackPathLabel: () => {},
    setShowInteractions: () => {},
    setShowBackNavigation: () => {},
    setShowLogo: () => {},
    setCoverBack: () => {}
};

export const BreadcrumbsContext : React.Context<BreadcrumbsContext> = createContext(initialContext);