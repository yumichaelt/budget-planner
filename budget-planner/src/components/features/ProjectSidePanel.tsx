"use client";

import React, { useState } from 'react';
import { useLedgerStore } from '@/store/ledgerStore';
import { GoalBundle, GoalItem } from '@/types/ledger';
import styles from './ProjectSidePanel.module.css';
import { X, Trash2, Plus, Calendar } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import clsx from 'clsx';

interface ProjectSidePanelProps {
    goalId: string | null;
    onClose: () => void;
}

export const ProjectSidePanel: React.FC<ProjectSidePanelProps> = ({ goalId, onClose }) => {
    const { goals, updateGoal, deleteGoal, addGoalItem, updateGoalItem, deleteGoalItem } = useLedgerStore();
    const goal = goals.find(g => g.id === goalId);

    // Local state for the "Add Item" input to allow rapid entry
    const [newItemName, setNewItemName] = useState('');

    if (!goalId) return <div className={styles.panel} />; // Render closed panel

    if (!goal) return null; // Should ideally close if goal not found

    const totalCost = goal.items.reduce((sum, i) => sum + i.estimated_cost_cents, 0);

    const handleUpdate = (updates: Partial<GoalBundle>) => {
        updateGoal(goal.id, updates);
    };

    const handleUpdateItem = (itemId: string, updates: Partial<GoalItem>) => {
        updateGoalItem(goal.id, itemId, updates);
    };

    const handleDeleteItem = (itemId: string) => {
        deleteGoalItem(goal.id, itemId);
    };

    const handleAddItem = (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!newItemName.trim()) return;

        const newItem: GoalItem = {
            id: uuidv4(),
            name: newItemName,
            estimated_cost_cents: 0,
            status: 'PLANNED',
            date: undefined
        };

        addGoalItem(goal.id, newItem);
        setNewItemName('');
    };

    const handleDeleteProject = () => {
        if (confirm('Are you sure you want to delete this entire project? This cannot be undone.')) {
            deleteGoal(goal.id);
            onClose();
        }
    };

    return (
        <div className={clsx(styles.panel, styles.open)}>
            <div className={styles.header}>
                <div className={styles.headerTop}>
                    <input
                        className={styles.titleInput}
                        value={goal.name}
                        onChange={(e) => handleUpdate({ name: e.target.value })}
                        placeholder="Project Name"
                    />
                    <button className={styles.closeBtn} onClick={onClose}><X size={20} /></button>
                </div>

                <div className={styles.metaRow}>
                    <div className={styles.metaField}>
                        <span className={styles.metaLabel}>Target Date</span>
                        <input
                            type="date"
                            className={styles.dateInput}
                            value={goal.target_date || ''} // Expects YYYY-MM-DD
                            onChange={(e) => handleUpdate({ target_date: e.target.value })}
                        />
                    </div>
                    <div className={styles.metaField}>
                        <span className={styles.metaLabel}>Priority</span>
                        <select
                            className={styles.prioritySelect}
                            value={goal.priority || 'ESSENTIAL'}
                            onChange={(e) => handleUpdate({ priority: e.target.value as any })}
                        >
                            <option value="ESSENTIAL">Essential</option>
                            <option value="IMPORTANT">Important</option>
                            <option value="LUXURY">Luxury</option>
                        </select>
                    </div>
                    <div className={styles.metaField}>
                        <span className={styles.metaLabel}>Total Cost</span>
                        <span style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                            ${(totalCost / 100).toLocaleString()}
                        </span>
                    </div>
                </div>
            </div>

            <div className={styles.content}>
                <div className={styles.sectionTitle}>
                    <span>Breakdown</span>
                    <span>{goal.items.length} items</span>
                </div>

                <table className={styles.itemsTable}>
                    <thead>
                        <tr>
                            <th style={{ width: '40%' }}>Item</th>
                            <th style={{ width: '20%', textAlign: 'right' }}>Cost</th>
                            <th style={{ width: '20%' }}>Status</th>
                            <th style={{ width: '15%' }}>Date</th>
                            <th style={{ width: '5%' }}></th>
                        </tr>
                    </thead>
                    <tbody>
                        {goal.items.map(item => (
                            <tr key={item.id}>
                                <td>
                                    <input
                                        className={styles.itemInput}
                                        value={item.name}
                                        onChange={(e) => handleUpdateItem(item.id, { name: e.target.value })}
                                        placeholder="Name"
                                    />
                                </td>
                                <td>
                                    <input
                                        type="number"
                                        className={clsx(styles.itemInput, styles.costInput)}
                                        value={item.estimated_cost_cents / 100}
                                        onChange={(e) => {
                                            const val = parseFloat(e.target.value);
                                            const cents = isNaN(val) ? 0 : Math.round(val * 100);
                                            handleUpdateItem(item.id, { estimated_cost_cents: cents });
                                        }}
                                        placeholder="0.00"
                                    />
                                </td>
                                <td>
                                    <select
                                        className={styles.statusSelect}
                                        value={item.status}
                                        onChange={(e) => handleUpdateItem(item.id, { status: e.target.value as any })}
                                    >
                                        <option value="PLANNED">Planned</option>
                                        <option value="ACTIVE">Active</option>
                                        <option value="PURCHASED">Purchased</option>
                                        <option value="PAUSED">Paused</option>
                                    </select>
                                </td>
                                <td>
                                    <input
                                        type="date"
                                        className={styles.itemInput}
                                        value={item.date || ''}
                                        onChange={(e) => handleUpdateItem(item.id, { date: e.target.value || undefined })}
                                        style={{ fontSize: '0.7rem' }}
                                    />
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                    <button className={styles.deleteBtn} onClick={() => handleDeleteItem(item.id)}>
                                        <X size={14} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                <form className={styles.addItemRow} onSubmit={handleAddItem}>
                    <input
                        className={styles.addItemInput}
                        placeholder="Add new item..."
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                    />
                    <button type="submit" className={styles.addItemBtn}>
                        <Plus size={16} />
                    </button>
                </form>
            </div>

            <div className={styles.footer}>
                <button className={styles.deleteProjectBtn} onClick={handleDeleteProject}>
                    <Trash2 size={16} />
                    Delete Project
                </button>
            </div>
        </div>
    );
};
