
import React, { useEffect, useRef } from 'react';
import { ChatMessage } from '@/hooks/useAIConversation';
import styles from '../CommandBar.module.css';
import clsx from 'clsx';
import { Trash2, ChevronDown, ChevronUp } from 'lucide-react';

interface ChatStreamProps {
    history: ChatMessage[];
    isVisible: boolean;
    onToggleVisibility: () => void;
    onClear: () => void;
}

export const ChatStream: React.FC<ChatStreamProps> = ({
    history,
    isVisible,
    onToggleVisibility,
    onClear
}) => {
    const bottomRef = useRef<HTMLDivElement>(null);

    // Auto-scroll to bottom only when visible
    useEffect(() => {
        if (isVisible) {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [history, isVisible]);

    if (history.length === 0) return null;

    return (
        <div className={styles.chatStreamContainer}>
            {/* Toolbar (Always visible if history exists) */}
            <div className={styles.chatToolbar}>
                <button
                    onClick={onToggleVisibility}
                    className={styles.toolbarButton}
                    title={isVisible ? "Hide Chat" : "Show Chat"}
                >
                    {isVisible ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                    {isVisible ? "Hide" : `Show (${history.length})`}
                </button>

                <button
                    onClick={onClear}
                    className={styles.toolbarButton}
                    title="Clear History"
                >
                    <Trash2 size={14} />
                    Clear
                </button>
            </div>

            {/* Message Stream (Toggleable) */}
            {isVisible && (
                <div className={styles.chatStreamWrapper}>
                    {history.map((msg, i) => (
                        <div
                            key={i}
                            className={clsx(
                                styles.chatBubble,
                                msg.role === 'user' ? styles.userBubble : styles.aiBubble
                            )}
                        >
                            {msg.content}
                        </div>
                    ))}
                    <div ref={bottomRef} />
                </div>
            )}
        </div>
    );
};
