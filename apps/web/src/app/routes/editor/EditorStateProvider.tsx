'use strict';

import React, { useEffect, useRef } from 'react'
import { createEditorStore, EditorStore } from './state/EditorState';
import { FrameworkStoreContext } from './frameworkeditor/FrameworkStoreContext';
import { LocalCompositions, StoredComposition } from '../../storage/LocalCompositions';

type EditorStateProviderProps = React.PropsWithChildren<{ compositionData : StoredComposition }>

/** The editor's store for one composition, persisted to this browser as it changes. */
export function EditorStateProvider({ children, compositionData } : EditorStateProviderProps) {
    const storeRef = useRef<EditorStore>();

    if (!storeRef.current) {
        LocalCompositions.setActiveId(compositionData.compositionId);
        storeRef.current = createEditorStore(compositionData);
    }

    useEffect(() => {
        return () => {
            LocalCompositions.flush();
            LocalCompositions.setActiveId('');
        }
    }, []);

    return (
        <FrameworkStoreContext.Provider value={storeRef.current}>
            {children}
        </FrameworkStoreContext.Provider>
    )
}
