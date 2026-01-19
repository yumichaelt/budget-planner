"use client";

import React, { useState, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { X, Check } from 'lucide-react';
import styles from './TransactionWizard.module.css';
import clsx from 'clsx';
import { format } from 'date-fns';

interface TransactionWizardProps {
    isOpen: boolean;
    onClose: () => void;
    onAdd: (event: LedgerEvent) => void;
    onUpdate?: (id: string, updates: Partial<LedgerEvent>) => void;
    onDelete?: (id: string) => void;
    goals?: GoalBundle[];
    editingEvent?: LedgerEvent | null;
}

export const TransactionWizard: React.FC<TransactionWizardProps> = ({
    isOpen,
    onClose,
    onAdd,
    onUpdate,
    onDelete,
    goals = [],
    editingEvent = null
}) => {
    // If editing, initialize from event
    const initialType = editingEvent ? editingEvent.type : 'EXPENSE';
    const initialAmount = editingEvent ? (Math.abs(editingEvent.amount_cents) / 100).toFixed(2) : '';
    const initialDesc = editingEvent ? editingEvent.description : '';
    const initialCategory = editingEvent ? editingEvent.category : '';
    const initialDate = editingEvent ? editingEvent.date : format(new Date(), 'yyyy-MM-dd');
    const initialRecurring = !!editingEvent?.recurrence_rule;
    const initialFreq = editingEvent?.recurrence_rule?.includes('WEEKLY') ? 'WEEKLY' : 'MONTHLY';
    const initialGoalId = editingEvent?.goal_id || '';

    const [type, setType] = useState<'INCOME' | 'EXPENSE'>(initialType as any);
    const [amountStr, setAmountStr] = useState(initialAmount);
    const [description, setDescription] = useState(initialDesc);
    const [category, setCategory] = useState(initialCategory);
    const [date, setDate] = useState(initialDate);
    const [isRecurring, setIsRecurring] = useState(initialRecurring);
    const [recurrenceFreq, setRecurrenceFreq] = useState<'MONTHLY' | 'WEEKLY'>(initialFreq);
    const [selectedGoalId, setSelectedGoalId] = useState<string>(initialGoalId);

    // Reset state when opening clean, or switching events
    useEffect(() => {
        if (isOpen) {
            if (editingEvent) {
                setType(editingEvent.type as any);
                setAmountStr((Math.abs(editingEvent.amount_cents) / 100).toFixed(2));
                setDescription(editingEvent.description);
                setCategory(editingEvent.category);
                setDate(editingEvent.date);
                setIsRecurring(!!editingEvent.recurrence_rule);
                setRecurrenceFreq(editingEvent.recurrence_rule?.includes('WEEKLY') ? 'WEEKLY' : 'MONTHLY');
                setSelectedGoalId(editingEvent.goal_id || '');
            } else {
                // Reset
                setAmountStr('');
                setDescription('');
                setCategory('');
                setDate(format(new Date(), 'yyyy-MM-dd'));
                setIsRecurring(false);
                setSelectedGoalId('');
            }
        }
    }, [isOpen, editingEvent]);

    if (!isOpen) return null;

    const handleSave = () => {
        if (!amountStr || !description || !category) return;

        const amountCents = Math.round(parseFloat(amountStr) * 100);
        const finalAmount = type === 'INCOME' ? Math.abs(amountCents) : -Math.abs(amountCents);
        const recurrenceRule = isRecurring
            ? `FREQ=${recurrenceFreq};BY${recurrenceFreq === 'MONTHLY' ? 'MONTHDAY' : 'DAY'}=${parseDay(date, recurrenceFreq)}`
            : undefined;

        const status = date > new Date().toISOString().split('T')[0] ? 'PROPOSED' : 'PAID';

        if (editingEvent && onUpdate) {
            // Update Existing
            onUpdate(editingEvent.id, {
                amount_cents: finalAmount,
                type,
                category,
                date,
                description,
                recurrence_rule: recurrenceRule,
                goal_id: type === 'EXPENSE' ? selectedGoalId : undefined,
                status: status // Helper logic: if user changes date to future, revert to PROPOSED? Yes.
            });
        } else {
            // Create New
            const newEvent: LedgerEvent = {
                id: uuidv4(),
                created_at: Date.now(),
                date: date,
                amount_cents: finalAmount,
                currency: 'USD',
                type: type,
                category: category,
                tags: [],
                is_projected: false,
                status: status,
                description: description,
                goal_id: type === 'EXPENSE' ? selectedGoalId : undefined,
                recurrence_rule: recurrenceRule
            };
            onAdd(newEvent);
        }

        onClose();
    };

    const handleDelete = () => {
        if (editingEvent && onDelete && confirm("Delete this transaction?")) {
            onDelete(editingEvent.id);
            onClose();
        }
    };

    // Helper to get day of month or day of week from date string
    const parseDay = (dateStr: string, freq: 'MONTHLY' | 'WEEKLY') => {
        const d = new Date(dateStr);
        // Correct for timezone offset if needed, or just use UTC components if input is YYYY-MM-DD
        // Simple approach: create date with time 12:00 to avoid rollover
        const parts = dateStr.split('-');
        const localDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));

        if (freq === 'MONTHLY') return localDate.getDate();
        if (freq === 'WEEKLY') {
            const days = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
            return days[localDate.getDay()];
        }
        return 1;
    };

    const categories = type === 'INCOME'
        ? ['Salary', 'Freelance', 'Gift', 'Investment', 'Other']
        : ['Groceries', 'Dining', 'Housing', 'Utilities', 'Baby', 'Medical', 'Transport', 'Shopping', 'Other'];

    return (
        <div className={styles.overlay}>
            <div className={styles.modal}>
                <div className={styles.header}>
                    <h2>{editingEvent ? 'Edit Transaction' : 'Log Transaction'}</h2>
                    <button className={styles.closeBtn} onClick={onClose}><X size={24} /></button>
                </div>

                <div className={styles.body}>
                    {/* Type Toggle */}
                    <div className={styles.typeToggle}>
                        <button
                            className={clsx(styles.typeBtn, type === 'EXPENSE' && styles.active)}
                            onClick={() => setType('EXPENSE')}
                        >
                            Expense
                        </button>
                        <button
                            className={clsx(styles.typeBtn, styles.income, type === 'INCOME' && styles.active)}
                            onClick={() => setType('INCOME')}
                        >
                            Income
                        </button>
                    </div>

                    {/* Amount */}
                    <div className={styles.inputGroup}>
                        <div className={styles.amountInputWrapper}>
                            <span className={styles.currency}>$</span>
                            <input
                                type="number"
                                className={styles.amountInput}
                                placeholder="0.00"
                                value={amountStr}
                                onChange={e => setAmountStr(e.target.value)}
                                autoFocus
                            />
                        </div>
                    </div>

                    {/* Description */}
                    <div className={styles.inputGroup}>
                        <label className={styles.label}>Description</label>
                        <input
                            className={styles.input}
                            placeholder={type === 'INCOME' ? "Paycheck..." : "Whole Foods..."}
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                        />
                    </div>

                    {/* Project Link (Optional) */}
                    {type === 'EXPENSE' && (
                        <div className={styles.inputGroup}>
                            <label className={styles.label}>Link to Project (Optional)</label>
                            <select
                                className={styles.select}
                                value={selectedGoalId}
                                onChange={e => setSelectedGoalId(e.target.value)}
                            >
                                <option value="">None</option>
                                {goals.map(g => (
                                    <option key={g.id} value={g.id}>{g.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {/* Category & Date Row */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div className={styles.inputGroup}>
                            <label className={styles.label}>Category</label>
                            <select
                                className={styles.select}
                                value={category}
                                onChange={e => setCategory(e.target.value)}
                            >
                                <option value="" disabled>Select...</option>
                                {categories.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>

                        <div className={styles.inputGroup}>
                            <label className={styles.label}>Date</label>
                            <input
                                type="date"
                                className={styles.input}
                                value={date}
                                onChange={e => setDate(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Recurrence */}
                    <div className={styles.inputGroup}>
                        <label className={styles.recurrenceToggle}>
                            <input
                                type="checkbox"
                                className={styles.checkbox}
                                checked={isRecurring}
                                onChange={e => setIsRecurring(e.target.checked)}
                            />
                            <span style={{ fontWeight: 500 }}>Make this recurring?</span>
                        </label>

                        {isRecurring && (
                            <div style={{ marginTop: '0.5rem', paddingLeft: '2rem' }}>
                                <select
                                    className={styles.select}
                                    value={recurrenceFreq}
                                    onChange={e => setRecurrenceFreq(e.target.value as any)}
                                >
                                    <option value="MONTHLY">Monthly</option>
                                    <option value="WEEKLY">Weekly</option>
                                </select>
                                <p style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
                                    Events will be projected forward automatically.
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                <div className={styles.footer}>
                    {editingEvent && onDelete && (
                        <button className={styles.deleteBtn} style={{ marginRight: 'auto', color: '#ef4444' }} onClick={handleDelete}>
                            Delete
                        </button>
                    )}
                    <button className={styles.cancelBtn} onClick={onClose}>Cancel</button>
                    <button className={styles.saveBtn} onClick={handleSave}>
                        {editingEvent ? 'Update' : 'Save Transaction'}
                    </button>
                </div>
            </div>
        </div>
    );
};
