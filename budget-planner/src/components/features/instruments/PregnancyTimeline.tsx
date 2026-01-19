"use client";

import React, { useMemo } from 'react';
import { differenceInCalendarWeeks, differenceInCalendarDays, subDays, addWeeks, parseISO, startOfDay } from 'date-fns';
import { Plane, AlertTriangle, CheckCircle, Baby } from 'lucide-react';
import styles from './PregnancyTimeline.module.css';
import clsx from 'clsx';

interface PregnancyTimelineProps {
    dueDate: string | null;
    daysUntilBreach: number | null;
}

export const PregnancyTimeline: React.FC<PregnancyTimelineProps> = ({ dueDate, daysUntilBreach }) => {

    const timeline = useMemo(() => {
        if (!dueDate) return null;

        const due = parseISO(dueDate);
        const today = startOfDay(new Date());
        const conception = subDays(due, 280); // 40 weeks

        const totalDays = 280;
        const daysProgress = differenceInCalendarDays(today, conception);
        const progressPercent = Math.min(100, Math.max(0, (daysProgress / totalDays) * 100));

        const currentWeek = Math.floor(daysProgress / 7) + 1;

        let trimester = 1;
        let trimesterLabel = "Trimester 1";
        if (currentWeek > 13) { trimester = 2; trimesterLabel = "Trimester 2"; }
        if (currentWeek > 27) { trimester = 3; trimesterLabel = "Trimester 3"; }
        if (currentWeek > 40) { trimester = 4; trimesterLabel = "Post Partum"; }

        const daysRemaining = differenceInCalendarDays(due, today);

        return {
            progressPercent,
            currentWeek,
            trimesterLabel,
            daysRemaining
        };
    }, [dueDate]);

    // Financial Health Status moved to TimeMachineChart

    if (!timeline) {
        return (
            <div className={styles.container}>
                <div className={styles.header}>
                    <div className={styles.title}>Baby Journey</div>
                </div>
                <div className={styles.emptyState}>
                    Set a Due Date in Settings to track your journey.
                </div>
            </div>
        );
    }

    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <div className={styles.title}>Baby Journey</div>
            </div>

            <div className={styles.content}>
                <div className={styles.currentInfo}>
                    Week {timeline.currentWeek} <span className={styles.subInfo}>• {timeline.trimesterLabel}</span>
                </div>
                <div className={styles.subInfo}>
                    {timeline.daysRemaining > 0 ? `${timeline.daysRemaining} days to go` : 'Welcome Baby!'}
                </div>

                <div className={styles.timelineWrapper}>
                    {/* Track Background */}
                    <div className={styles.track}>
                        {/* Trim 1 End (13w approx 32.5%) */}
                        <div className={styles.divider} style={{ left: '32.5%' }} />
                        {/* Trim 2 End (27w approx 67.5%) */}
                        <div className={styles.divider} style={{ left: '67.5%' }} />

                        {/* Progress Fill */}
                        <div className={styles.progress} style={{ width: `${timeline.progressPercent}%` }} />

                        {/* Current Marker */}
                        <div className={styles.marker} style={{ left: `${timeline.progressPercent}%` }} />

                        {/* Baby Emoji at Finish */}
                        <div style={{ position: 'absolute', right: '-10px', top: '-14px', fontSize: '20px' }}>👶</div>
                    </div>

                    <div className={styles.labels}>
                        <span className={styles.labelItem} style={{ left: '0%' }}>Conception</span>
                        <span className={styles.labelItem} style={{ left: '32.5%' }}>T2</span>
                        <span className={styles.labelItem} style={{ left: '67.5%' }}>T3</span>
                        <span className={styles.labelItem} style={{ left: '100%' }}>Due Date</span>
                    </div>
                </div>
            </div>
        </div>
    );
};
