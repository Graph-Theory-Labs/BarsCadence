'use strict';

import styles from '../IntentDetailsTab.module.css';

import { BaseIntentBlockModel, defaultIntentOptions, getTechniqueSchema, IntentOptions, OptionField,
    OptionFieldType, SongBlockModel, TechniqueId, techniquesFor, TechniqueSchema } from '@barscadence/barsdatamodels';
import React, { Fragment, ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import MenuItem from '@mui/material/MenuItem';
import { SelectChangeEvent } from '@mui/material/Select';
import { useEditorStore } from '../../../../editor/state/EditorState';
import { ObjectUtils } from '../../../../../utils/ObjectUtils';
import { ConfigSection } from '../../../common/primitives/ConfigSection';
import { BarsSelect } from '../../../../../common/components/primitives/select/BarsSelect';
import { BarsSlider } from '../../../../../common/components/primitives/slider/BarsSlider';

const PIXEL_GAP_SIZE = 6;

const SECTION_TITLES : { [intentType : string] : string } = {
    LEAD: 'Melody Options',
    RHYTHM: 'Rhythm Options',
    DRUM_KIT: 'Drum Kit Options',
};

export interface TechniqueDetailsFormProps {
    intentBlockModel : BaseIntentBlockModel;
    songBlockModel : SongBlockModel;
}

/**
 * The technique picker and, under it, the controls the chosen technique
 * declares. The controls come from the technique's schema, so the form and
 * the engine can never disagree about which options exist.
 */
export function TechniqueDetailsForm(props : TechniqueDetailsFormProps) {
    const updateIntentBlockById = useEditorStore(state => state.updateIntentBlockById);
    const timeSignature = useEditorStore(state => state.songFramework.songFrameworkMetadata.timeSignature);

    const techniques = useMemo(() => techniquesFor(props.intentBlockModel.type), [props.intentBlockModel.type]);
    const schema : TechniqueSchema | undefined = getTechniqueSchema(props.intentBlockModel.algorithmType);

    // Slider values are held locally while dragging and written to the model on release.
    const [localOptions, setLocalOptions] = useState<IntentOptions>(props.intentBlockModel.algorithmOptions);

    useEffect(() => {
        setLocalOptions(props.intentBlockModel.algorithmOptions);
    }, [props.intentBlockModel]);

    const commitOptions = useCallback((options : IntentOptions) => {
        const updated : BaseIntentBlockModel = ObjectUtils.deepCopy(props.intentBlockModel);
        updated.algorithmOptions = options;
        updateIntentBlockById(props.songBlockModel.songBlockId, updated);
    }, [props.intentBlockModel, props.songBlockModel, updateIntentBlockById]);

    const onTechniqueChange = useCallback((event : SelectChangeEvent<string>, _child : ReactNode) => {
        const techniqueId = event.target.value as TechniqueId;
        const updated : BaseIntentBlockModel = ObjectUtils.deepCopy(props.intentBlockModel);
        updated.algorithmType = techniqueId;
        // The seed survives a change of technique; the other options start over.
        updated.algorithmOptions = defaultIntentOptions(techniqueId, props.intentBlockModel.algorithmOptions.seed);
        updateIntentBlockById(props.songBlockModel.songBlockId, updated);
    }, [props.intentBlockModel, props.songBlockModel, updateIntentBlockById]);

    const renderField = (field : OptionField) => {
        const key = props.intentBlockModel.intentBlockId + '_' + field.key;
        if (field.type === OptionFieldType.SLIDER) {
            const value = typeof localOptions[field.key] === 'number' ? localOptions[field.key] as number : field.defaultValue;
            return (
                <BarsSlider
                    key={ key }
                    label={ field.label }
                    tooltip={ field.tooltip }
                    min={ field.min }
                    max={ field.max }
                    step={ field.step }
                    value={ value }
                    onChange={ (_event, next) => {
                        setLocalOptions({ ...localOptions, [field.key]: next as number });
                    } }
                    onChangeCommitted={ (_event, next) => {
                        // A press let go where it started, as a finger's tap on the thumb is, changes nothing,
                        // and leaves nothing to undo.
                        const stored = props.intentBlockModel.algorithmOptions[field.key];
                        if (next === (typeof stored === 'number' ? stored : field.defaultValue)) {
                            return;
                        }
                        commitOptions({ ...localOptions, [field.key]: next as number });
                    } } />
            );
        }

        const value = typeof localOptions[field.key] === 'string' ? localOptions[field.key] as string : field.defaultValue;
        // An option tied to a meter, like a drum pattern, is offered only in a song in that meter. One chosen
        // before the song changed meter stays listed so the select can show it, marked as not playing.
        const options = field.options.filter((option) => !option.meter || option.meter === timeSignature || option.value === value);
        return (
            <BarsSelect
                key={ key }
                label={ field.label }
                tooltip={ field.tooltip }
                value={ value }
                onChange={ (event) => {
                    commitOptions({ ...localOptions, [field.key]: event.target.value });
                } }>
                { options.map((option) => (
                    <MenuItem disableRipple={ true } key={ option.value } value={ option.value }>
                        { option.meter && option.meter !== timeSignature
                            ? `${option.label} (${option.meter}, plays Auto here)` : option.label }
                    </MenuItem>
                )) }
            </BarsSelect>
        );
    };

    return (
    <ConfigSection title={ SECTION_TITLES[props.intentBlockModel.type] ?? 'Options' }
        paddingBottom={ PIXEL_GAP_SIZE } bodyGapSize={ PIXEL_GAP_SIZE }>
        <BarsSelect
            value={ schema ? schema.id : '' }
            onChange={ onTechniqueChange }
            label="Technique">
            { techniques.map((technique) => (
                <MenuItem disableRipple={ true } key={ technique.id } value={ technique.id }>
                    <div className={ styles.algorithmStack }>
                        <span className={ styles.algorithmTitle }>{ technique.displayName }</span>
                        <span className={ styles.algorithmDescription }>{ technique.description }</span>
                    </div>
                </MenuItem>
            )) }
        </BarsSelect>
        <Fragment>
            { (schema?.options ?? []).map(renderField) }
        </Fragment>
    </ConfigSection>
    );
}
