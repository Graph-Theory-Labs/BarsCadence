'use strict';

import React, { useEffect } from 'react';

import MonoFaceRegular from '../../assets/fonts/jetbrainsmono/JetBrainsMono-Regular.woff2';
import MonoFaceItalic from '../../assets/fonts/jetbrainsmono/JetBrainsMono-Italic.woff2';
import MonoFaceBold from '../../assets/fonts/jetbrainsmono/JetBrainsMono-Bold.woff2';
import MonoFaceBoldItalic from '../../assets/fonts/jetbrainsmono/JetBrainsMono-BoldItalic.woff2';
import MonoFaceExtraBold from '../../assets/fonts/jetbrainsmono/JetBrainsMono-ExtraBold.woff2';
import MonoFaceExtraBoldItalic from '../../assets/fonts/jetbrainsmono/JetBrainsMono-ExtraBoldItalic.woff2';
import MonoFaceMedium from '../../assets/fonts/jetbrainsmono/JetBrainsMono-Medium.woff2';
import MonoFaceMediumItalic from '../../assets/fonts/jetbrainsmono/JetBrainsMono-MediumItalic.woff2';
import MonoFaceSemiBold from '../../assets/fonts/jetbrainsmono/JetBrainsMono-SemiBold.woff2';
import MonoFaceSemiBoldItalic from '../../assets/fonts/jetbrainsmono/JetBrainsMono-SemiBoldItalic.woff2';
import MonoFaceThin from '../../assets/fonts/jetbrainsmono/JetBrainsMono-Thin.woff2';
import MonoFaceThinItalic from '../../assets/fonts/jetbrainsmono/JetBrainsMono-ThinItalic.woff2';
import MonoFaceExtraLight from '../../assets/fonts/jetbrainsmono/JetBrainsMono-ExtraLight.woff2';
import MonoFaceExtraLightItalic from '../../assets/fonts/jetbrainsmono/JetBrainsMono-ExtraLightItalic.woff2';
import MonoFaceLight from '../../assets/fonts/jetbrainsmono/JetBrainsMono-Light.woff2';
import MonoFaceLightItalic from '../../assets/fonts/jetbrainsmono/JetBrainsMono-LightItalic.woff2';

const FONT_FACES = {
    'Regular': MonoFaceRegular,
    'Italic': MonoFaceItalic,
    'Bold': MonoFaceBold,
    'BoldItalic': MonoFaceBoldItalic,
    'ExtraBold': MonoFaceExtraBold,
    'ExtraBoldItalic': MonoFaceExtraBoldItalic,
    'Medium': MonoFaceMedium,
    'MediumItalic': MonoFaceMediumItalic,
    'SemiBold': MonoFaceSemiBold,
    'SemiBoldItalic': MonoFaceSemiBoldItalic,
    'Thin': MonoFaceThin,
    'ThinItalic': MonoFaceThinItalic,
    'ExtraLight': MonoFaceExtraLight,
    'ExtraLightItalic': MonoFaceExtraLightItalic,
    'Light': MonoFaceLight,
    'LightItalic': MonoFaceLightItalic
};

export const useLoadFonts = () => {
    useEffect(() => {
        if (document.fonts.check(`12px 'JetBrains Mono'`)) {
            return;
        }

        Object.keys(FONT_FACES).forEach((fontFace : string) => {
            const fontSettings : FontFaceDescriptors = {};

            if (fontFace.includes('Regular')) {
                fontSettings.weight = 'normal';
                fontSettings.style = 'normal';
            }
            
            if (fontFace.includes('Italic')) {
                fontSettings.style = 'italic';
            }
            
            if (fontFace.includes('Bold')) {
                fontSettings.weight = 'bold';
            }
            
            if (fontFace.includes('ExtraBold')) {
                fontSettings.weight = '800';
            } 
            
            if (fontFace.includes('Medium')) {
                fontSettings.weight = '500';
            }

            if (fontFace.includes('SemiBold')) {
                fontSettings.weight = '600';
            }

            if (fontFace.includes('Thin')) {
                fontSettings.weight = '200';
            }

            if (fontFace.includes('ExtraLight')) {
                fontSettings.weight = '200';
            }

            if (fontFace.includes('Light')) {
                fontSettings.weight = '300';
            }

            const font = new FontFace('JetBrains Mono', `url(${(FONT_FACES as any)[fontFace]})`, fontSettings);
            font.load().then((loadedFont) => {
                document.fonts.add(loadedFont);
            });
        });
    }, []);
}
