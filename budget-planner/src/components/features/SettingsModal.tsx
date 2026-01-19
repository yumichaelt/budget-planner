"use client";

import React, { useState, useEffect } from 'react';
import { X, Trash2, AlertTriangle, Save } from 'lucide-react';
import clsx from 'clsx';
import styles from './TransactionWizard.module.css'; // Reuse wizard styles for consistency

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentBalanceCents: number;
    safetyNetCents: number;
    onSetBalance: (cents: number) => void;
    onUpdateSetting: (key: string, value: any) => void;
    onClearAll: () => void;
    dueDate: string | null;
    onSetDueDate: (date: string | null) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
    isOpen, onClose, currentBalanceCents, safetyNetCents, onSetBalance, onUpdateSetting, onClearAll, dueDate, onSetDueDate
}) => {
    const [balanceStr, setBalanceStr] = useState('');
    const [safetyNetStr, setSafetyNetStr] = useState('');
    const [dueDateStr, setDueDateStr] = useState('');
    useEffect(() => {
        if (isOpen) {
            setBalanceStr((currentBalanceCents / 100).toFixed(2));
            setSafetyNetStr((safetyNetCents / 100).toFixed(2));
            setDueDateStr(dueDate || '');
        }
    }, [isOpen, currentBalanceCents, safetyNetCents, dueDate]);

    if (!isOpen) return null;

    const handleSave = () => {
        const balanceCents = Math.round(parseFloat(balanceStr) * 100);
        const safetyCents = Math.round(parseFloat(safetyNetStr) * 100);

        let close = false;

        if (!isNaN(balanceCents)) {
            onSetBalance(balanceCents);
            close = true;
        }

        if (!isNaN(safetyCents)) {
            onUpdateSetting('safety_net_cents', safetyCents);
            close = true;
        }

        // Save Due Date (Allow clearing it if empty)
        if (dueDateStr !== (dueDate || '')) {
            onSetDueDate(dueDateStr || null);
            close = true;
        }

        if (close) onClose();
    };

    const handleClear = () => {
        if (confirm("Are you sure? This will delete ALL transactions and goals. This cannot be undone.")) {
            onClearAll();
            onClose();
        }
    };

    return (
        <div className={styles.overlay}>
            <div className={styles.modal}>
                <div className={styles.header}>
                    <h2>Settings</h2>
                    <button className={styles.closeBtn} onClick={onClose}><X size={24} /></button>
                </div>

                <div className={styles.body}>
                    {/* Current Balance */}
                    <div className={styles.inputGroup}>
                        <label className={styles.label}>Current Balance</label>
                        <div className={styles.amountInputWrapper}>
                            <span className={styles.currency}>$</span>
                            <input
                                type="number"
                                className={styles.amountInput}
                                value={balanceStr}
                                onChange={e => setBalanceStr(e.target.value)}
                            />
                        </div>
                        <p style={{ fontSize: '0.875rem', color: '#64748b', marginTop: '0.5rem' }}>
                            Adjust this to match your actual bank balance.
                        </p>
                    </div>

                    <div style={{ height: '1px', background: '#e2e8f0', margin: '1rem 0' }} />

                    {/* Safety Net */}
                    <div className={styles.inputGroup}>
                        <label className={styles.label}>Safety Net Threshold</label>
                        <div className={styles.amountInputWrapper}>
                            <span className={styles.currency}>$</span>
                            <input
                                type="number"
                                className={styles.amountInput}
                                value={safetyNetStr}
                                onChange={e => setSafetyNetStr(e.target.value)}
                            />
                        </div>
                        <p style={{ fontSize: '0.875rem', color: '#64748b', marginTop: '0.5rem' }}>
                            Minimum balance you want to maintain. We'll warn you if you dip below this.
                        </p>
                    </div>

                    <div style={{ height: '1px', background: '#e2e8f0', margin: '1rem 0' }} />

                    {/* Due Date */}
                    <div className={styles.inputGroup}>
                        <label className={styles.label}>Baby's Due Date</label>
                        <div className={styles.amountInputWrapper}>
                            <input
                                type="date"
                                className={styles.amountInput}
                                value={dueDateStr}
                                onChange={e => setDueDateStr(e.target.value)}
                                style={{ paddingLeft: '1rem' }} // No currency symbol needed
                            />
                        </div>
                        <p style={{ fontSize: '0.875rem', color: '#64748b', marginTop: '0.5rem' }}>
                            Set this to unlock Trimester View on the Time Machine.
                        </p>
                    </div>

                    <div style={{ height: '1px', background: '#e2e8f0', margin: '1rem 0' }} />

                    {/* Danger Zone */}
                    <div className={styles.inputGroup}>
                        <label className={styles.label} style={{ color: '#ef4444' }}>Danger Zone</label>
                        <button
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '12px',
                                border: '1px solid #fee2e2',
                                background: '#fef2f2',
                                color: '#ef4444',
                                borderRadius: '12px',
                                cursor: 'pointer',
                                fontWeight: 600
                            }}
                            onClick={handleClear}
                        >
                            <Trash2 size={20} />
                            Reset All Data
                        </button>
                        <p style={{ fontSize: '0.875rem', color: '#94a3b8', marginTop: '0.5rem' }}>
                            Clear all transactions, goals, and history. useful if you're seeing sample data.
                        </p>
                    </div>
                </div>

                <div className={styles.footer}>
                    <button className={styles.cancelBtn} onClick={onClose}>Cancel</button>
                    <button className={styles.saveBtn} onClick={handleSave}>Save Settings</button>
                </div>
            </div>
        </div>
    );
};
