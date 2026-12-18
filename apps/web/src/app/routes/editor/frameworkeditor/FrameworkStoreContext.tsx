import { createContext } from 'react'
import { EditorStore } from '../state/EditorState'

export const FrameworkStoreContext = createContext<EditorStore | null |undefined>(null);
