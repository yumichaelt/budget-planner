
"use client";

import React, { useState, useRef, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import styles from './CommandBar.module.css';
import { useAIConversation } from '@/hooks/useAIConversation';
import { ChatStream } from './ai/ChatStream';
import { DraftCard } from './ai/DraftCard';

const PLACEHOLDERS = [
    "Spent $15 at Starbucks for coffee",
    "Plan a trip to Tokyo for $3k",
    "Add $500 to my Safety Net",
    "How much is a nanny?",
    "Pay Rent $2000",
    "Estimated utility bill $150"
];

export const CommandBar = () => {
    const {
        history,
        isProcessing,
        draftGoal,
        isDraftUpdate,
        sendMessage,
        commitDraft,
        discardDraft,
        clearHistory
    } = useAIConversation();

    const [input, setInput] = useState('');
    const [placeholderIndex, setPlaceholderIndex] = useState(0);

    // UI Visibility State
    const [isChatVisible, setIsChatVisible] = useState(true);

    // Rotate placeholders
    useEffect(() => {
        const interval = setInterval(() => {
            setPlaceholderIndex((prev) => (prev + 1) % PLACEHOLDERS.length);
        }, 3000);
        return () => clearInterval(interval);
    }, []);

    const handleSubmit = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!input.trim() || isProcessing) return;

        const textToken = input; // Capture current input
        setInput(''); // Clear immediately for UX
        setIsChatVisible(true); // Always show chat on interaction
        await sendMessage(textToken);
    };

    return (
        <div className={styles.container}>
            {/* 1. Chat Stream (Floating Upwards) */}
            {/* 1. Chat Stream (Floating Upwards) */}
            <ChatStream
                history={history}
                isVisible={isChatVisible}
                onToggleVisibility={() => setIsChatVisible(!isChatVisible)}
                onClear={clearHistory}
            />

            {/* 2. Draft Card (Interactive Preview) */}
            {draftGoal && (
                <DraftCard
                    draft={draftGoal}
                    isUpdate={isDraftUpdate}
                    onCommit={commitDraft}
                    onDiscard={discardDraft}
                />
            )}

            {/* 3. Input Bar */}
            <form className={styles.inputWrapper} onSubmit={handleSubmit}>
                <input
                    className={styles.input}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={draftGoal ? "Refine this plan..." : PLACEHOLDERS[placeholderIndex]}
                />
                <button type="submit" className={styles.sendButton} disabled={isProcessing || !input.trim()}>
                    {isProcessing ? <div className={styles.loader} /> : <ArrowRight size={20} />}
                </button>

                {/* Discovery UI: Only show if no Chat/Draft context */}
                {history.length === 0 && !draftGoal && (
                    <div className={styles.discovery}>
                        <div className={styles.discoveryTitle}>Quick Examples</div>
                        <div className={styles.chips}>
                            <div className={styles.chip} onClick={() => setInput("Spent $")}>💸 Expense</div>
                            <div className={styles.chip} onClick={() => setInput("Plan a project: ")}>🏗️ Project</div>
                            <div className={styles.chip} onClick={() => setInput("Can I afford ")}>🤔 Advice</div>
                        </div>
                    </div>
                )}
            </form>
        </div>
    );
};
