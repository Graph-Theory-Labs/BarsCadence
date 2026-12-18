'use strict';


import React, { Fragment, useContext, useEffect, useLayoutEffect } from 'react';
import { useEditorStore } from '../../../editor/state/EditorState';
import { FrameworkSelectionContext } from '../../../editor/frameworkeditor/FrameworkSelectionContext';
import { InstrumentDetailsTab } from './InstrumentDetailsTab';


export function InstrumentContextEditor() {
    const { selectedInstrumentIds, setSelectedInstrumentIds } = useContext(FrameworkSelectionContext);
    const getInstrumentById = useEditorStore(state => state.getInstrumentById);

    const instrumentModel = getInstrumentById(selectedInstrumentIds[0] as string);

    // this is to cover the scenario where the user deletes the selected instrument
    // while the instrument context editor is open
    useEffect(() => {
        if (!instrumentModel) {
            setSelectedInstrumentIds([]);
        }
    }, [instrumentModel]);

    return (
    <Fragment>
        {(instrumentModel) && (
            <InstrumentDetailsTab instrumentModel={ instrumentModel } />
        )}
    </Fragment>
    );
}
