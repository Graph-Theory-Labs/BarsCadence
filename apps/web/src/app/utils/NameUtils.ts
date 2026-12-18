'use strict';

export class NameUtils {

    private constructor() {

    }

    /** The placeholder name for something just created, e.g. "Unnamed Section". */
    public static getUniqueName(postfix : string) : string {
        return ['Unnamed', postfix].join(" ");
    }

    public static capitalizeFirstLetterInEveryWord(str: string): string {
        return str
            .split(' ')
            .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    }

    public static sumArrayOfStrings(arr: string[]): number {
        return arr.reduce((accumulator: number, currentValue: string) => {
            return accumulator + parseFloat(currentValue);
        }, 0);
    }
}
