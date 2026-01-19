"use client";

import React, { useState, useRef, useEffect } from 'react';
import { useLedgerStore } from '@/store/ledgerStore';
import { History, X, Check, TrendingUp, TrendingDown } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { format, parseISO } from 'date-fns';
import styles from './BalanceManager.module.css';
import { LedgerEvent } from '@/types/ledger';

export const BalanceManager: React.FC = () => {
    const { currentBalanceCents, setBalance, addEvent, events } = useLedgerStore();
    const [isOpen, setIsOpen] = useState(false);
    const [editValue, setEditValue] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleOpen = () => {
        setEditValue((currentBalanceCents / 100).toFixed(2));
        setIsOpen(true);
    };

    const handleSave = () => {
        const newBalanceCents = Math.round(parseFloat(editValue) * 100);
        if (isNaN(newBalanceCents)) return;

        const diff = newBalanceCents - currentBalanceCents;

        // update store balance
        setBalance(newBalanceCents);

        setIsOpen(false);
    };

    const adjustments = events
        .filter(e => e.type === 'BALANCE_ADJUSTMENT')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return (
        <div className={styles.wrapper} ref={containerRef}>
            <button className={styles.triggerBtn} onClick={handleOpen}>
                <div className={styles.label}>Current Balance</div>
                <div className={styles.value}>${(currentBalanceCents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
            </button>

            {isOpen && (
                <div className={styles.popover}>
                    <div className={styles.popoverHeader}>
                        <h3>Update Balance</h3>
                        <button onClick={() => setIsOpen(false)} className={styles.closeBtn}><X size={16} /></button>
                    </div>

                    <div className={styles.inputGroup}>
                        <span className={styles.currency}>$</span>
                        <input
                            type="number"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            className={styles.input}
                            autoFocus
                        />
                        <button onClick={handleSave} className={styles.saveBtn}>
                            <Check size={18} />
                        </button>
                    </div>

                    {adjustments.length > 0 && (
                        <div className={styles.history}>
                            <h4>History</h4>
                            <div className={styles.historyList}>
                                {adjustments.map(adj => (
                                    <div key={adj.id} className={styles.historyItem}>
                                        <div className={styles.historyMeta}>
                                            <span className={styles.historyDate}>{format(parseISO(adj.date), 'MMM d')}</span>
                                            {adj.amount_cents > 0 ? <TrendingUp size={12} className={styles.trendUp} /> : <TrendingDown size={12} className={styles.trendDown} />}
                                        </div>
                                        <span className={styles.historyAmount}>
                                            {adj.amount_cents > 0 ? '+' : ''}${(adj.amount_cents / 100).toFixed(2)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
