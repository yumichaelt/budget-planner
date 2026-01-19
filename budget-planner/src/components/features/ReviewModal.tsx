"use client";

import React, { useMemo } from 'react';
import styles from './ReviewModal.module.css';
import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { X, Check, Trash2, ShieldCheck, TrendingUp } from 'lucide-react';
import { format, addDays, isAfter, isBefore, parseISO, startOfDay } from 'date-fns';

interface ReviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    events: LedgerEvent[]; // All events (projected)
    allEvents: LedgerEvent[]; // All historical events (for confidence math)
    alerts: { goal: GoalBundle; variance: number }[]; // [NEW]
    onApprove: (event: LedgerEvent) => void;
    onReject: (event: LedgerEvent) => void;
    onApproveAlert: (goal: GoalBundle, variance: number) => void; // [NEW]
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
    isOpen,
    onClose,
    events,
    allEvents,
    alerts, // [NEW]
    onApprove,
    onReject,
    onApproveAlert // [NEW]
}) => {
    if (!isOpen) return null;

    // --- 1. Filter Logic (Rolling 30 Days) ---
    const today = startOfDay(new Date());
    const horizon = addDays(today, 30);

    // Items to SHOW (Proposed only, in range)
    const queueItems = useMemo(() => {
        return events
            .filter(e => e.status === 'PROPOSED')
            .filter(e => {
                const d = parseISO(e.date);
                return isBefore(d, horizon); // Anything before +30 days (includes overdue)
            })
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [events, horizon]);

    // Items for MATH (All items in range: Paid + Proposed + Planned)
    // Numerator: Status is PAID or PURCHASED or APPROVED? (Basically specific certainty)
    // Denominator: All items
    const confidenceStats = useMemo(() => {
        // We need to merge 'events' (projected) and 'allEvents' (history) roughly to get a full picture
        // BUT 'events' (projected) usually covers the future.
        // Let's rely on 'events' (projected) for the FUTURE window.

        // Filter projected events in the next 30 days
        const relevantProjected = events.filter(e => {
            const d = parseISO(e.date);
            return isAfter(d, today) && isBefore(d, horizon);
        });

        // "Certain" items in future = PLANNED (Goals) or PAID (if any future paid exist)
        // Actually, PROPOSED lowers confidence. PLANNED is neutral/good?
        // Let's stick to the user's mental model: "Approve Proposed items".

        const proposedCount = queueItems.length;
        // Let's assume there are ~20 standard items a month.
        // Or we can count 'relevantProjected'.
        const totalItems = relevantProjected.length;

        // If total is 0 (rare), confidence is 100.
        // If total is 10, and 5 are proposed, confidence is 50%.

        // However, 'proposed' items are duplicates of 'projected' usually? 
        // No, in our store, PROPOSED items *are* the projections for recurring.

        // Let's calculate purely on: 1 - (Proposed / Total Volume)
        // Or simpler: Gamify it. "5 items to review".
        // Base Confidence starts at 100%. Each proposed item deducts X%? No, that's arbitrary.

        // Real Math:
        // Denominator: Count of all LedgerEvents in [Today, Today+30]
        // Numerator: Count of LedgerEvents where status != 'PROPOSED' (i.e. PLANNED, PAID, etc)
        // This encourages converting PROPOSED -> PAID/APPROVED.

        const denominator = totalItems || 1;
        const numerator = totalItems - proposedCount;

        const score = Math.round((numerator / denominator) * 100);

        return { score, count: proposedCount };

    }, [events, queueItems.length, today, horizon]);

    const { score, count } = confidenceStats;
    const isHighConfidence = score > 80;


    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={e => e.stopPropagation()}>

                {/* Header */}
                <div className={styles.header}>
                    <div className={styles.headerTop}>
                        <div className={styles.title}>
                            <h2>Projection Confidence</h2>
                            <p>Lock in your forecast for the next 30 days.</p>
                        </div>
                        <button className={styles.closeBtn} onClick={onClose}><X size={20} /></button>
                    </div>

                    {/* Meter */}
                    <div className={styles.meterContainer}>
                        <div className={styles.meterHeader}>
                            <span>{score}% Reliability</span>
                            <span>{count} items pending</span>
                        </div>
                        <div className={styles.track}>
                            <div
                                className={`${styles.fill} ${!isHighConfidence ? styles.fillWarning : ''}`}
                                style={{ width: `${score}%` }}
                            />
                        </div>
                    </div>
                </div>

                {/* Content List */}
                <div className={styles.content}>
                    {queueItems.length === 0 && alerts.length === 0 ? (
                        <div className={styles.emptyState}>
                            <ShieldCheck size={48} color="#10b981" style={{ marginBottom: '1rem' }} />
                            <h3>30-Day Forecast Secured</h3>
                            <p>You have approved all upcoming transactions for the month.</p>
                        </div>
                    ) : (
                        <>
                            {/* Alerts Section */}
                            {alerts.map(alert => (
                                <div key={alert.goal.id} className={styles.card} style={{ borderLeft: '4px solid #f59e0b', background: '#fffbeb' }}>
                                    <div className={styles.cardHeader}>
                                        <div>
                                            <div className={styles.cardTitle} style={{ color: '#b45309' }}>Budget Alert: {alert.goal.name}</div>
                                            <div className={styles.cardDate}>Over budget by ${(Math.abs(alert.variance) / 100).toFixed(2)}</div>
                                        </div>
                                        <div className={styles.cardAmount} style={{ color: '#ef4444' }}>
                                            Warn
                                        </div>
                                    </div>
                                    <div className={styles.cardActions}>
                                        <button className={styles.approveBtn} onClick={() => onApproveAlert(alert.goal, alert.variance)} style={{ background: '#b45309' }}>
                                            <Check size={16} /> Acknowledge
                                        </button>
                                    </div>
                                </div>
                            ))}

                            {/* Standard Items */}
                            {queueItems.map(item => (
                                <div key={item.id} className={styles.card}>
                                    <div className={styles.cardHeader}>
                                        <div>
                                            <div className={styles.cardTitle}>{item.description}</div>
                                            <div className={styles.cardDate}>{format(parseISO(item.date), 'MMM d, yyyy')}</div>
                                        </div>
                                        <div className={styles.cardAmount}>
                                            {item.amount_cents > 0 ? '+' : ''}${(Math.abs(item.amount_cents) / 100).toFixed(2)}
                                        </div>
                                    </div>
                                    <div className={styles.cardActions}>
                                        <button className={styles.approveBtn} onClick={() => onApprove(item)}>
                                            <Check size={16} /> Confirm
                                        </button>
                                        <button className={styles.rejectBtn} onClick={() => onReject(item)}>
                                            <Trash2 size={16} /> Reject
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </>
                    )}
                </div>

            </div>
        </div>
    );
};
