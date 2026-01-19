"use client";

import React, { useMemo, useState, useEffect } from 'react';
import styles from './CopilotBriefing.module.css';
import { differenceInCalendarWeeks, differenceInCalendarDays, subDays, parseISO, startOfDay } from 'date-fns';
import { Sparkles, ArrowRight, History, CheckCircle, AlertOctagon } from 'lucide-react';
import { BriefingData } from '@/hooks/useAIConversation';

interface CopilotBriefingProps {
    briefing: BriefingData | null;
    isLoading: boolean;
    dueDate: string | null;
    onAction: (actionType: string) => void;
}

export const CopilotBriefing: React.FC<CopilotBriefingProps> = ({
    briefing,
    isLoading,
    dueDate,
    onAction
}) => {
    // --- 1. Timeline Logic (Reused) ---
    const timeline = useMemo(() => {
        if (!dueDate) return null;

        const due = parseISO(dueDate);
        const today = startOfDay(new Date());
        const conception = subDays(due, 280); // 40 weeks

        const totalDays = 280;
        const daysProgress = differenceInCalendarDays(today, conception);
        const progressPercent = Math.min(100, Math.max(0, (daysProgress / totalDays) * 100));
        const currentWeek = Math.floor(daysProgress / 7) + 1;

        let trimesterLabel = "Trimester 1";
        if (currentWeek > 13) trimesterLabel = "Trimester 2";
        if (currentWeek > 27) trimesterLabel = "Trimester 3";
        if (currentWeek > 40) trimesterLabel = "Post Partum";

        const daysRemaining = differenceInCalendarDays(due, today);

        return {
            progressPercent,
            currentWeek,
            trimesterLabel,
            daysRemaining
        };
    }, [dueDate]);

    // --- 2. Typing Effect for Summary ---
    const [displayedSummary, setDisplayedSummary] = useState('');

    useEffect(() => {
        if (!briefing?.summary) {
            setDisplayedSummary('');
            return;
        }

        let i = 0;
        const text = briefing.summary;
        setDisplayedSummary(text);

    }, [briefing]);


    // --- 3. Render ---

    // Loading State
    if (isLoading && !briefing) {
        return (
            <div className={styles.container}>
                <div className={styles.timelineHeader} style={{ height: '60px' }}>
                    <div className={styles.skeleton} style={{ width: '100%', height: '100%' }} />
                </div>
                <div className={styles.body}>
                    <div className={styles.content}>
                        <div className={styles.skeleton} style={{ width: '40%', height: '24px', marginBottom: '1rem' }} />
                        <div className={styles.skeleton} style={{ width: '80%', height: '16px', marginBottom: '0.5rem' }} />
                        <div className={styles.skeleton} style={{ width: '60%', height: '16px' }} />
                    </div>
                </div>
            </div>
        );
    }

    // Empty State (No Briefing yet)
    if (!briefing) return null;

    // determine icon and color based on sentiment/scope
    const isUrgent = briefing.time_scope === 'URGENT';
    const isGood = briefing.sentiment === 'positive';

    return (
        <div className={styles.container}>
            {/* A. Integrated Timeline Header */}
            {timeline && (
                <div className={styles.timelineHeader}>
                    <div className={styles.timelineLabels} style={{ marginBottom: '6px' }}>
                        <span style={{ fontWeight: 700, color: '#0f172a' }}>
                            Week {timeline.currentWeek}
                        </span>
                        <span style={{ color: '#64748b' }}>
                            {timeline.trimesterLabel} • {timeline.daysRemaining > 0 ? `${timeline.daysRemaining} days left` : 'Welcome Baby!'}
                        </span>
                    </div>

                    <div className={styles.timelineTrack}>
                        {/* Trim 1 End (13w approx 32.5%) */}
                        <div style={{ position: 'absolute', left: '32.5%', top: 0, bottom: 0, width: 1, background: 'rgba(0,0,0,0.1)' }} />
                        {/* Trim 2 End (27w approx 67.5%) */}
                        <div style={{ position: 'absolute', left: '67.5%', top: 0, bottom: 0, width: 1, background: 'rgba(0,0,0,0.1)' }} />

                        <div className={styles.progressFill} style={{ width: `${timeline.progressPercent}%` }} />
                    </div>
                </div>
            )}

            {/* B. Briefing Body */}
            <div className={styles.body}>
                <div className={styles.content}>
                    <div className={styles.greeting}>
                        {isUrgent ? <AlertOctagon color="#ef4444" size={22} /> : <Sparkles color="#8b5cf6" size={22} />}
                        {briefing.greeting}
                    </div>
                    <div className={styles.summary}>
                        {displayedSummary}
                    </div>
                </div>

                <div className={styles.actions}>
                    {briefing.actions.map(action => (
                        <button
                            key={action.type} // Assuming unique types for main actions
                            className={action.type === 'VIEW_HISTORY' ? styles.secondaryAction : styles.primaryAction}
                            onClick={() => onAction(action.type)}
                        >
                            {action.type === 'APPROVE_QUEUE' && <CheckCircle size={16} />}
                            {action.type === 'VIEW_HISTORY' && <History size={16} />}
                            {action.label}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};
