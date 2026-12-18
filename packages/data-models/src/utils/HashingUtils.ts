'use strict';

// Only SHA-256: the whole library would put every cipher in the client's bundle.
import SHA256 from 'crypto-js/sha256';
import stringify from 'json-stable-stringify';

export class HashingUtils {

    private static DEFAULT_EXCLUSION_LIST = [
        "instruments.instrumentShortName",
        "chordProgressions.chordProgressionMetadata.shortName",
        "songBlocks.songBlockShortName",
        "songFramework.songFrameworkShortName"
    ];

    private constructor() {
    }

    public static generateHashFromComposition(jsonObject: object, exclusionList?: string[]): string {
        if (!exclusionList) {
            exclusionList = HashingUtils.DEFAULT_EXCLUSION_LIST;
        }

        // Clone the original object to avoid modifying it
        let clonedJson = JSON.parse(JSON.stringify(jsonObject));
    
        // Recursive function to handle object traversal
        const processObject = (obj: any, parts: string[], index: number) => {
            let key = isNaN(Number(parts[index])) ? parts[index] : Number(parts[index]);
            if (Array.isArray(obj[key]) && index < parts.length - 1) {
                for (let item of obj[key]) {
                    processObject(item, parts, index + 1);
                }
            } else if (obj && obj[key] && index === parts.length - 1) {
                delete obj[key];
            } else if (obj && obj[key]) {
                processObject(obj[key], parts, index + 1);
            }
        }
    
        // Exclude the specified paths
        for (let path of exclusionList) {
            let parts = path.split(".");
            processObject(clonedJson, parts, 0);
        }
    
        // Generate the stable JSON string
        const stableJson = stringify(clonedJson);
    
        // Calculate the hash
        const result = SHA256(stableJson ?? '').toString();
    
        return result;
    }
}