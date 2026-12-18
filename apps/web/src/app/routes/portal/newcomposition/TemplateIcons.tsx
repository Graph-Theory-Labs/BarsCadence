'use strict';

import React, { ReactElement } from 'react';
import BalladSymbol from '../../../../assets/icons/BalladSymbol.svg';
import BluesSymbol from '../../../../assets/icons/BluesSymbol.svg';
import CoolJazzSymbol from '../../../../assets/icons/CoolJazzSymbol.svg';
import ElectricGuitarSymbol from '../../../../assets/icons/ElectricGuitarSymbol.svg';
import ElectronicSymbol from '../../../../assets/icons/ElectronicSymbol.svg';
import FunkSymbol from '../../../../assets/icons/FunkSymbol.svg';
import GuitarSymbol from '../../../../assets/icons/GuitarSymbol.svg';
import JazzSymbol from '../../../../assets/icons/JazzSymbol.svg';
import MicrophoneSymbol from '../../../../assets/icons/MicrophoneSymbol.svg';
import MusicSparkSymbol from '../../../../assets/icons/MusicSparkSymbol.svg';
import PianoSymbol from '../../../../assets/icons/PianoSymbol.svg';
import PolkaSymbol from '../../../../assets/icons/PolkaSymbol.svg';
import ProgSymbol from '../../../../assets/icons/ProgSymbol.svg';
import RadioMusicSymbol from '../../../../assets/icons/RadioMusicSymbol.svg';
import TamborineSymbol from '../../../../assets/icons/TamborineSymbol.svg';
import WaltzSymbol from '../../../../assets/icons/WaltzSymbol.svg';

/**
 * What each template is drawn as. Kept apart from the catalogue so that
 * stays plain data the tests can read without a bundler to turn these
 * drawings into components. A template with none falls back to the mark
 * the empty song uses.
 */
const ICONS : { [templateId : string] : ReactElement } = {
    new: <MusicSparkSymbol />,
    rock: <GuitarSymbol />,
    pop: <RadioMusicSymbol />,
    metal: <ElectricGuitarSymbol />,
    funk: <FunkSymbol />,
    blues: <BluesSymbol />,
    prog: <ProgSymbol />,
    jazz: <JazzSymbol />,
    cooljazz: <CoolJazzSymbol />,
    electronic: <ElectronicSymbol />,
    thegrid: <ElectronicSymbol />,
    rap: <MicrophoneSymbol />,
    classical: <PianoSymbol />,
    ballad: <BalladSymbol />,
    waltz: <WaltzSymbol />,
    polka: <PolkaSymbol />,
    latin: <TamborineSymbol />,
};

export function iconFor(templateId : string) : ReactElement {
    return ICONS[templateId] ?? ICONS.new;
}
