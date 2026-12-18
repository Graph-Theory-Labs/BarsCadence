'use strict';

import { createContext } from 'react';

export interface DocumentError {
    errorId: string;
    errorSourceId: string;
    errorCode: string;
    errorMessage: string;
}

export interface DocumentErrorContext {
    errors: DocumentError[];
    addError: (error: DocumentError) => void;
    removeError: (errorSourceId : string, errorId: string) => void;
};

export const initialDocumentErrorContext : DocumentErrorContext = {
    errors: [],
    addError: (error: DocumentError) => {
        if (!initialDocumentErrorContext.errors.find(
            existingError => existingError.errorId === error.errorId && existingError.errorSourceId === error.errorSourceId)) {
            initialDocumentErrorContext.errors.push(error);
        }
    },
    removeError: (errorSourceId : string, errorId: string) => {
        const index = initialDocumentErrorContext.errors.findIndex(
            error => error.errorId === errorId && error.errorSourceId === errorSourceId);
        if (index >= 0) {
            initialDocumentErrorContext.errors.splice(index, 1);
        }
    },
};

export const DocumentErrorContext : React.Context<DocumentErrorContext> = createContext(initialDocumentErrorContext);