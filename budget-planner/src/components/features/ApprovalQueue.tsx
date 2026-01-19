"use client";

import React from 'react';
import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { Check, X, AlertOctagon } from 'lucide-react';
import styles from './ApprovalQueue.module.css';

interface ApprovalQueueProps {
    events: LedgerEvent[]; // ONLY Proposed events
    alerts: { goal: GoalBundle; variance: number }[];
    onApprove: (event: LedgerEvent) => void;
    onReject: (event: LedgerEvent) => void;
    onApproveAlert: (goal: GoalBundle, variance: number) => void;
}

export const ApprovalQueue: React.FC<ApprovalQueueProps> = ({
    events,
    alerts,
    onApprove,
    onReject,
    onApproveAlert
}) => {
    if (events.length === 0 && alerts.length === 0) return null;

    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <AlertOctagon size={18} />
                <span className={styles.title}>Action Required ({events.length + alerts.length})</span>
            </div>

            <div className={styles.list}>
                {/* 1. Alerts */}
                {alerts.map((alert) => (
                    <div key={alert.goal.id} className={styles.item} style={{ background: '#fffbeb' }}>
                        <div className={styles.itemMain}>
                            <div>
                                <strong>Budget Alert:</strong> {alert.goal.name} is over budget by ${Math.abs(alert.variance / 100).toLocaleString()}.
                            </div>
                        </div>
                        <div className={styles.actions}>
                            <button className={styles.actionBtn} onClick={() => onApproveAlert(alert.goal, alert.variance)}>
                                Dismiss
                            </button>
                        </div>
                    </div>
                ))}

                {/* 2. Proposed Events */}
                {events.map((event) => (
                    <div key={event.id} className={styles.item}>
                        <div className={styles.itemMain}>
                            <div>
                                <div><strong>{event.description}</strong></div>
                                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                    {event.date.split('T')[0]} • {event.category}
                                </div>
                            </div>
                            <div style={{ fontWeight: 600, color: event.amount_cents > 0 ? 'var(--color-green-primary)' : 'var(--color-text-primary)' }}>
                                {event.amount_cents > 0 ? '+' : ''}${Math.abs(event.amount_cents / 100)}
                            </div>
                        </div>
                        <div className={styles.actions}>
                            <button className={styles.actionBtn + ' ' + styles.approve} onClick={() => onApprove(event)}>
                                <Check size={16} />
                            </button>
                            <button className={styles.actionBtn + ' ' + styles.reject} onClick={() => onReject(event)}>
                                <X size={16} />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};
