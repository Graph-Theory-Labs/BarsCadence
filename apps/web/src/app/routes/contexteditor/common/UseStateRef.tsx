'use strict';

import React, { useEffect, useRef, useState } from 'react';

// https://stackoverflow.com/questions/53845595/wrong-react-hooks-behaviour-with-event-listener
// this is so that I can easily access refs from inside of non react event listeners
export function useStateRef<T>(initialValue: T | (() => T)): 
   [T, React.Dispatch<React.SetStateAction<T>>, React.MutableRefObject<T>] {
    const [value, setValue] = useState(initialValue);

    const ref = useRef(value);

    useEffect(() => {
        ref.current = value;
    }, [value]);

    return [value, setValue, ref];
}