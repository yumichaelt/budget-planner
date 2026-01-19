"use client";

import React, { useState, useMemo, useEffect } from 'react';
import styles from './ActivityHub.module.css';
import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { X, Check, Trash2, ShieldCheck, Search, History, AlertOctagon } from 'lucide-react';
import { format, addDays, isAfter, isBefore, parseISO, startOfDay, subDays } from 'date-fns';

interface ActivityHubProps {
    isOpen: boolean;
    onClose: () => void;
    events: LedgerEvent[]; // Projected/Future Events
    allEvents: LedgerEvent[]; // Full History
    alerts: { goal: GoalBundle; variance: number }[];
    onApprove: (event: LedgerEvent) => void;
    onReject: (event: LedgerEvent) => void;
    onApproveAlert: (goal: GoalBundle, variance: number) => void;
    initialTab?: 'review' | 'history';
}

export const ActivityHub: React.FC<ActivityHubProps> = ({
    isOpen,
    onClose,
    events,
    allEvents,
    alerts,
    onApprove,
    onReject,
    onApproveAlert,
    initialTab = 'review'
}) => {
    const [activeTab, setActiveTab] = useState<'review' | 'history'>('review');
    const [searchTerm, setSearchTerm] = useState("");

    // Reset tab when opening
    useEffect(() => {
        if (isOpen) {
            // Smart Default: If nothing to review, go to history?
            // User requested explicit tabs, let's respect initialTab but check review first.
            // Actually, keep it simple.
            setActiveTab(initialTab);
        }
    }, [isOpen, initialTab]);

    // --- 1. REVIEW LOGIC (Review Tab) ---
    const today = startOfDay(new Date());
    const horizon = addDays(today, 30);

    const reviewItems = useMemo(() => {
        return events
            .filter(e => e.status === 'PROPOSED')
            .filter(e => {
                const d = parseISO(e.date);
                return isBefore(d, horizon); // Next 30 days
            })
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [events, horizon]);

    // Confidence Math (Rolling 30 Days)
    const confidenceStats = useMemo(() => {
        // [FIXED] If queue is empty, confidence is 100%.
        if (reviewItems.length === 0) return { score: 100, count: 0 };

        const relevantProjected = events.filter(e => {
            const d = parseISO(e.date);
            return isAfter(d, today) && isBefore(d, horizon);
        });

        const totalItems = relevantProjected.length; // Approximate "Busy-ness"
        const proposedCount = reviewItems.length;

        // Use a simple ratio: 1 - (Pending / Total)
        // If 5 items pending out of 20 total -> 75% confident.
        const denominator = Math.max(totalItems, proposedCount, 1);
        const numerator = denominator - proposedCount;

        return {
            score: Math.round((numerator / denominator) * 100),
            count: proposedCount
        };
    }, [events, reviewItems.length, today, horizon]);


    // --- 2. HISTORY LOGIC (History Tab) ---
    // [FIXED] "Full Project History" - No arbitrary cutoffs.
    // Filter out PROPOSED items (they belong in Review).
    const historyItems = useMemo(() => {
        return allEvents
            .filter(e => e.status !== 'PROPOSED') // Only confirmed stuff
            .filter(e => {
                if (!searchTerm) return true;
                const term = searchTerm.toLowerCase();
                return (
                    e.description?.toLowerCase().includes(term) ||
                    e.category?.toLowerCase().includes(term) ||
                    e.amount_cents.toString().includes(term)
                );
            })
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()); // Newest first
    }, [allEvents, searchTerm]);


    // Tabs Logic
    const pendingCount = reviewItems.length + alerts.length;

    if (!isOpen) return null;

    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={e => e.stopPropagation()}>

                {/* Header */}
                <div className={styles.header}>
                    <div className={styles.headerTop}>
                        <div className={styles.title}>
                            <h2>Activity Hub</h2>
                        </div>
                        <button className={styles.closeBtn} onClick={onClose}><X size={24} /></button>
                    </div>

                    {/* Navigation */}
                    <div className={styles.tabs}>
                        <button
                            className={`${styles.tabBtn} ${activeTab === 'review' ? styles.activeTab : ''}`}
                            onClick={() => setActiveTab('review')}
                        >
                            Review
                            {pendingCount > 0 && <span className={styles.badge}>{pendingCount}</span>}
                        </button>
                        <button
                            className={`${styles.tabBtn} ${activeTab === 'history' ? styles.activeTab : ''}`}
                            onClick={() => setActiveTab('history')}
                        >
                            History
                        </button>
                    </div>
                </div>

                {/* --- VIEW: REVIEW --- */}
                {activeTab === 'review' && (
                    <div className={styles.viewContainer}>
                        {/* Confidence Meter */}
                        <div className={styles.confidenceSection}>
                            <div className={styles.meterContainer}>
                                <div className={styles.meterHeader}>
                                    <span>{confidenceStats.score}% Reliability (30 Days)</span>
                                    <span>{confidenceStats.count} Pending</span>
                                </div>
                                <div className={styles.track}>
                                    <div
                                        className={`${styles.fill} ${confidenceStats.score < 80 ? styles.fillWarning : ''}`}
                                        style={{ width: `${confidenceStats.score}%` }}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* List */}
                        {pendingCount === 0 ? (
                            <div className={styles.emptyState}>
                                <ShieldCheck size={48} color="#10b981" style={{ marginBottom: '1rem' }} />
                                <h3>30-Day Forecast Secured</h3>
                                <p>You have approved all upcoming transactions for the month.</p>
                                <button className={styles.approveBtn} style={{ maxWidth: '200px', marginTop: '1rem' }} onClick={() => setActiveTab('history')}>
                                    View Past Activity
                                </button>
                            </div>
                        ) : (
                            <div style={{ paddingBottom: '2rem' }}>
                                {/* Alerts */}
                                {alerts.length > 0 && (
                                    <>
                                        <div className={styles.sectionTitle} style={{ color: '#b45309' }}>Budget Alerts</div>
                                        {alerts.map(alert => (
                                            <div key={alert.goal.id} className={styles.card} style={{ borderLeft: '4px solid #f59e0b', background: '#fffbeb' }}>
                                                <div className={styles.cardHeader}>
                                                    <div>
                                                        <div className={styles.cardTitle} style={{ color: '#b45309' }}>{alert.goal.name}</div>
                                                        <div className={styles.cardDate}>Over budget by ${(Math.abs(alert.variance) / 100).toFixed(2)}</div>
                                                    </div>
                                                    <div className={styles.cardAmount} style={{ color: '#b45309' }}>!</div>
                                                </div>
                                                <div className={styles.cardActions}>
                                                    <button className={styles.approveBtn} onClick={() => onApproveAlert(alert.goal, alert.variance)} style={{ background: '#b45309' }}>
                                                        <Check size={16} /> Acknowledge
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </>
                                )}

                                {/* Proposed Items */}
                                {reviewItems.length > 0 && (
                                    <>
                                        <div className={styles.sectionTitle}>For Approval</div>
                                        {reviewItems.map(item => (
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
                        )}
                    </div>
                )}

                {/* --- VIEW: HISTORY --- */}
                {activeTab === 'history' && (
                    <div className={styles.viewContainer}>
                        {/* Search Bar */}
                        <div style={{ padding: '1rem' }}>
                            <div style={{ position: 'relative' }}>
                                <Search size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                                <input
                                    type="text"
                                    placeholder="Search history..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    style={{
                                        width: '100%',
                                        padding: '0.75rem 1rem 0.75rem 2.5rem',
                                        borderRadius: '12px',
                                        border: '1px solid #e2e8f0',
                                        fontSize: '0.9rem',
                                        outline: 'none'
                                    }}
                                />
                            </div>
                        </div>

                        {/* List */}
                        <div style={{ paddingBottom: '2rem' }}>
                            {historyItems.length === 0 ? (
                                <div className={styles.emptyState}>
                                    <History size={48} color="#cbd5e1" style={{ marginBottom: '1rem' }} />
                                    <h3>No History Found</h3>
                                    <p>Your timeline is clean.</p>
                                </div>
                            ) : (
                                historyItems.map(item => (
                                    <div key={item.id} className={styles.card} style={{ borderLeft: item.status === 'PAID' ? '4px solid #10b981' : '4px solid #cbd5e1' }}>
                                        <div className={styles.cardHeader}>
                                            <div>
                                                <div className={styles.cardTitle}>{item.description}</div>
                                                <div className={styles.cardDate}>{format(parseISO(item.date), 'MMM d, yyyy')}</div>
                                            </div>
                                            <div className={styles.cardAmount} style={{ color: item.amount_cents > 0 ? '#10b981' : '#0f172a' }}>
                                                {item.amount_cents > 0 ? '+' : ''}${(Math.abs(item.amount_cents) / 100).toFixed(2)}
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
};
