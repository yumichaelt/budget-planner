"use client";

import React from 'react';
import { X } from 'lucide-react';
import styles from './TransactionWizard.module.css'; // Reusing modal styles
import { TransactionLog } from './TransactionLog';
import { LedgerEvent, GoalBundle } from '@/types/ledger';

interface HistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    events: LedgerEvent[];
    allEvents: LedgerEvent[];
    goals: GoalBundle[];
    onEditGoal: (goal: GoalBundle) => void;
    onEditEvent: (event: LedgerEvent) => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
    isOpen,
    onClose,
    events,
    allEvents,
    goals,
    onEditGoal,
    onEditEvent
}) => {
    if (!isOpen) return null;

    return (
        <div className={styles.overlay} style={{ zIndex: 200 }}>
            <div className={styles.modal} style={{ maxWidth: '800px', width: '90%', height: '85vh', display: 'flex', flexDirection: 'column' }}>
                <div className={styles.header}>
                    <h2>Full History</h2>
                    <button className={styles.closeBtn} onClick={onClose}>
                        <X size={24} />
                    </button>
                </div>

                <div className={styles.body} style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <div style={{ flex: 1, overflowY: 'auto' }}>
                        <TransactionLog
                            events={events}
                            allEvents={allEvents}
                            goals={goals}
                            onApprove={() => { }}
                            onReject={() => { }}
                            onApproveAlert={() => { }}
                            onEditGoal={onEditGoal}
                            onEditEvent={onEditEvent}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};
