import React, { useEffect, useState, useRef } from 'react';

let globalTypingQueue = Promise.resolve();
export const resetTypingQueue = () => { globalTypingQueue = Promise.resolve(); };

interface TypewriterTextProps {
    text: string;
    noAnimation?: boolean;
    speed?: number;
    onStart?: () => void;
}

export const TypewriterText: React.FC<TypewriterTextProps> = ({ text, noAnimation, speed = 1, onStart }) => {
    const [displayedText, setDisplayedText] = useState(noAnimation ? text : '');
    const isMounted = useRef(true);
    const queuedTextLength = useRef(noAnimation ? text.length : 0);
    const hasStartedRef = useRef(false);

    useEffect(() => {
        return () => { isMounted.current = false; };
    }, []);

    useEffect(() => {
        if (noAnimation) {
            setDisplayedText(text);
            queuedTextLength.current = text.length;
            if (onStart && !hasStartedRef.current) {
                hasStartedRef.current = true;
                onStart();
            }
            return;
        }
        
        const newTextLength = text.length;
        if (queuedTextLength.current >= newTextLength) return;
        
        const targetText = text;
        const startIndex = queuedTextLength.current;
        queuedTextLength.current = newTextLength;
        
        globalTypingQueue = globalTypingQueue.then(() => new Promise<void>(resolve => {
            if (!isMounted.current) return resolve();
            
            if (onStart && !hasStartedRef.current) {
                hasStartedRef.current = true;
                onStart();
            }
            
            let currentI = startIndex;
            const interval = setInterval(() => {
                if (!isMounted.current) {
                    clearInterval(interval);
                    return resolve();
                }
                
                if (currentI < targetText.length) {
                    currentI = Math.min(currentI + speed, targetText.length);
                    setDisplayedText(targetText.slice(0, currentI));
                } else {
                    clearInterval(interval);
                    resolve();
                }
            }, 15);
        }));
    }, [text, noAnimation, speed]);

    useEffect(() => {
        const listElement = document.querySelector('.log-list');
        if (listElement) {
            listElement.scrollTop = listElement.scrollHeight;
        }
    }, [displayedText]);

    return <span>{displayedText}</span>;
};
