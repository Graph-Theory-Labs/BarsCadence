'use strict';

import { sha256 } from 'js-sha256';

export class ObjectUtils {

    private constructor() {

    }

    public static deepCopy(obj : any) {
        let copy : any;
    
        // Handle the 3 simple types, and null or undefined
        if (null == obj || "object" != typeof obj) {
            return obj;
        }
    
        // Handle Date
        if (obj instanceof Date) {
            copy = new Date();
            copy.setTime(obj.getTime());
            return copy;
        }
    
        // Handle Array
        if (obj instanceof Array) {
            copy = [];
            for (var i = 0, len = obj.length; i < len; i++) {
                copy[i] = ObjectUtils.deepCopy(obj[i]);
            }

            return copy;
        }
    
        // Handle Object
        if (obj instanceof Object) {
            copy = {};

            for (var attr in obj) {
                if (obj.hasOwnProperty(attr)) copy[attr] = ObjectUtils.deepCopy(obj[attr]);
            }

            return copy;
        }
    
        throw new Error("Unable to copy obj! Its type isn't supported.");
    }

    public static isDeepEqual(obj1: any, obj2: any): boolean {
        // compare types of objects
        if (typeof obj1 !== typeof obj2) {
            return false;
        }

        // compare arrays
        if (Array.isArray(obj1)) {
            if (!Array.isArray(obj2)) {
                return false;
            }

            if (obj1.length !== obj2.length) {
                return false;
            }

            for (let i = 0; i < obj1.length; i++) {
                if (!ObjectUtils.isDeepEqual(obj1[i], obj2[i])) {
                    return false;
                }
            }

            return true;
        }

        // compare objects
        if (typeof obj1 === "object" && obj1 !== null && obj2 !== null) {
            const keys1 = Object.keys(obj1);
            const keys2 = Object.keys(obj2);

            if (keys1.length !== keys2.length) {
                return false;
            }
            for (const key of keys1) {
                if (!ObjectUtils.isDeepEqual(obj1[key], obj2[key])) {
                    return false;
                }
            }

            return true;
        }

        // compare primitives and functions
        return obj1 === obj2;
    }

    public static toHash(object : any) {
        return JSON.stringify(object);
    }

        /**
     * Returns a canonical, stable JSON string representation of an object.
     * This ensures that objects that are structurally and value-wise identical
     * always produce the same string, regardless of original key order.
     */
        private static stableStringify(obj: any): string {
            if (obj === null || typeof obj !== 'object') {
                // For primitives, just return the JSON string form.
                return JSON.stringify(obj);
            }
    
            if (Array.isArray(obj)) {
                // For arrays, we don't sort, but we do recursively stable stringify each element.
                return '[' + obj.map(item => ObjectUtils.stableStringify(item)).join(',') + ']';
            }
    
            // For plain objects, sort keys and recursively stable stringify values.
            const keys = Object.keys(obj).sort();
            const keyValues = keys.map(key => JSON.stringify(key) + ':' + ObjectUtils.stableStringify(obj[key]));
            return '{' + keyValues.join(',') + '}';
        }
    
        /**
         * Deterministically hashes a JSON object by first converting it into a stable,
         * canonical string representation, and then hashing that string.
         */
        public static deterministicHash(obj: any): string {
            const stableString = ObjectUtils.stableStringify(obj);
            return sha256(stableString);
        }
}