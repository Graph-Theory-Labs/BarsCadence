'use strict';

import React, { Fragment } from 'react';
import { CompositionDetailsTab } from './CompositionDetailsTab';
import { ConfigSection } from '../../common/primitives/ConfigSection';
import { ExportActions } from '../../common/export/ExportActions';
import { ShareActions } from '../../common/share/ShareActions';
import { useEditorStore } from '../../../editor/state/EditorState';

export function FrameworkContextEditor() {
    const compositionName = useEditorStore(state => state.songFramework.songFrameworkShortName);

    return (
    <Fragment>
        <CompositionDetailsTab />
        <ConfigSection
            title="Export"
            paddingBottom={ 0 }
            headerAction={
                <ExportActions target={ { kind: 'COMPOSITION' } } fileName={ compositionName } />
            }>
        </ConfigSection>
        <ConfigSection
            title="Share"
            paddingBottom={ 0 }
            headerAction={
                <ShareActions />
            }>
        </ConfigSection>
    </Fragment>
    );
}
