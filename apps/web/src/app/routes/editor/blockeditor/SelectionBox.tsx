import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import styles from './SelectionBox.module.css';
import { IntentDraggingContext } from './IntentDraggingContext';

interface Position {
    x: number;
    y: number;
}

interface SelectionBoxProps {
    onSelectionEnd: (startPos: Position, endPos: Position, event: MouseEvent) => void;
    containerRef: React.RefObject<HTMLElement>;
    enabled: boolean;
}

export function SelectionBox({ onSelectionEnd, containerRef, enabled }: SelectionBoxProps) {
    const [isSelecting, setIsSelecting] = useState(false);
    const [selectionStart, setSelectionStart] = useState<Position>({ x: 0, y: 0 });
    const [selectionEnd, setSelectionEnd] = useState<Position>({ x: 0, y: 0 });
    const boxRef = useRef<HTMLDivElement>(null);
    const scrollIntervalRef = useRef<number | null>(null);
    const { setIsRubberBandSelecting } = useContext(IntentDraggingContext);

    useEffect(() => {
        setIsRubberBandSelecting(isSelecting);
    }, [isSelecting, setIsRubberBandSelecting]);

    const handleMouseDown = useCallback((e: MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.closest('[data-intent-id]') || target.closest('button') || target.closest('.click-ignore')) {
            return;
        }
        
        if (!enabled || e.button !== 0) {
            return;
        }
        
        const container = containerRef.current;
        if (!container) {
            return;
        }

        const rect = container.getBoundingClientRect();
        const startPos = {
            x: e.clientX - rect.left + container.scrollLeft,
            y: e.clientY - rect.top + container.scrollTop
        };
    
        setSelectionStart(startPos);
        setSelectionEnd(startPos);
        setIsSelecting(true);
    }, [enabled]);

    const handleMouseMove = useCallback((e: MouseEvent) => {
        if (!isSelecting || !containerRef.current) {
            return;
        }

        const container = containerRef.current;
        const rect = container.getBoundingClientRect();
        const currentPos = {
            x: e.clientX - rect.left + container.scrollLeft,
            y: e.clientY - rect.top + container.scrollTop
        };

        // Handle auto-scrolling when near edges
        const SCROLL_THRESHOLD = 50; // pixels from edge
        const SCROLL_SPEED = 15; // pixels per frame

        if (scrollIntervalRef.current === null) {
            scrollIntervalRef.current = window.setInterval(() => {
                if (!container) {
                    return;
                }

                const { top, bottom, height } = container.getBoundingClientRect();
                const mouseY = e.clientY;

                if (mouseY < top + SCROLL_THRESHOLD) {
                    container.scrollTop -= SCROLL_SPEED;
                } else if (mouseY > bottom - SCROLL_THRESHOLD) {
                    container.scrollTop += SCROLL_SPEED;
                }
            }, 16); // ~60fps
        }

        setSelectionEnd(currentPos);
    }, [isSelecting]);

    const handleMouseUp = useCallback((e: MouseEvent) => {
        if (!isSelecting) {
            return;
        }

        if (scrollIntervalRef.current !== null) {
            clearInterval(scrollIntervalRef.current);
            scrollIntervalRef.current = null;
        }

        setIsSelecting(false);
        onSelectionEnd(selectionStart, selectionEnd, e);
    }, [isSelecting, selectionStart, selectionEnd, onSelectionEnd]);

    useEffect(() => {
        if (!containerRef.current) {
            return;
        }

        const container = containerRef.current;
        container.addEventListener('mousedown', handleMouseDown);
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);

        return () => {
            container.removeEventListener('mousedown', handleMouseDown);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);

            if (scrollIntervalRef.current !== null) {
                clearInterval(scrollIntervalRef.current);
            }
        };
    }, [handleMouseDown, handleMouseMove, handleMouseUp]);

    if (!isSelecting) {
        return null;
    }

    return (
        <div
            ref={boxRef}
            className={styles.selectionBox}
            style={{
                left: Math.min(selectionStart.x, selectionEnd.x),
                top: Math.min(selectionStart.y, selectionEnd.y),
                width: Math.abs(selectionEnd.x - selectionStart.x),
                height: Math.abs(selectionEnd.y - selectionStart.y),
            }} />
    );
}