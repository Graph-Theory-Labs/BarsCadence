import { DRUM_KIT_COMPONENTS, DrumKitComponent } from '@barscadence/barsdatamodels';
import { DrumKitNotes } from '../DrumKitNotes';

describe('DrumKitNotes', () => {
    test('every kit component has a playback note name', () => {
        const missing = DRUM_KIT_COMPONENTS.filter((component) => !DrumKitNotes.get(component));
        expect(missing.map((component) => DrumKitComponent[component])).toEqual([]);
    });

    test('no two components share a note name', () => {
        const names = DRUM_KIT_COMPONENTS.map((component) => DrumKitNotes.get(component));
        expect(new Set(names).size).toBe(names.length);
    });
});
