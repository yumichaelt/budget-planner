"use client";

import React, { useState, useMemo } from 'react';
import { useLedgerStore } from '@/store/ledgerStore';
import { GoalBundle, GoalItem } from '@/types/ledger';
import styles from './PriorityStack.module.css';
import { ChevronDown, ChevronUp, GripVertical, Plus } from 'lucide-react';
import clsx from 'clsx';
import { v4 as uuidv4 } from 'uuid';

type Priority = 'ESSENTIAL' | 'IMPORTANT' | 'LUXURY';

interface PriorityStackProps {
    className?: string;
    onSelectGoal: (id: string) => void;
}

export const PriorityStack: React.FC<PriorityStackProps> = ({ className, onSelectGoal }) => {
    const { goals, updateGoal, addGoal, settings, currentBalanceCents } = useLedgerStore();
    // Removed expandedIds state


    // --- 1. Data Processing ---

    // Sort goals by date within columns
    const sortedGoals = useMemo(() => {
        return [...goals].sort((a, b) => new Date(a.target_date).getTime() - new Date(b.target_date).getTime());
    }, [goals]);

    const buckets = {
        ESSENTIAL: sortedGoals.filter(g => (g.priority || 'ESSENTIAL') === 'ESSENTIAL'),
        IMPORTANT: sortedGoals.filter(g => g.priority === 'IMPORTANT'),
        LUXURY: sortedGoals.filter(g => g.priority === 'LUXURY')
    };

    // --- 2. Waterline Logic ---
    const calculateCumulativeCost = (goalList: GoalBundle[]) => {
        return goalList.reduce((sum, g) => {
            const projectCost = g.items.reduce((s, i) => s + i.estimated_cost_cents, 0);
            return sum + projectCost;
        }, 0);
    };

    const costEssential = calculateCumulativeCost(buckets.ESSENTIAL);
    const costImportant = calculateCumulativeCost(buckets.IMPORTANT);
    // const costLuxury = calculateCumulativeCost(buckets.LUXURY); 

    // Available Funds = Current Balance - Safety Net
    const availableFunds = Math.max(0, currentBalanceCents - settings.safetyNetCents);

    // Determines where the "Line" falls. 
    // Logic: If Available > Essential, we cover Essential. 
    // Remaining covers Important. etc.
    // This is purely for visual cues, not strict enforcement.

    // --- 3. Interactions ---



    const handleDragStart = (e: React.DragEvent, id: string) => {
        e.dataTransfer.setData('goalId', id);
    };

    const handleDrop = (e: React.DragEvent, priority: Priority) => {
        e.preventDefault();
        const goalId = e.dataTransfer.getData('goalId');
        if (goalId) {
            updateGoal(goalId, { priority });
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault(); // allow drop
    };

    const handleAddProject = (priority: Priority) => {
        addGoal({
            id: uuidv4(),
            name: 'New Project',
            target_date: new Date().toISOString().split('T')[0],
            priority: priority,
            items: []
        });
    };

    // --- 4. Sub-Components (Inline for simplicity or split) ---

    // --- 4. Sub-Components ---
    // Moved ProjectCard render logic inline or effectively simplified since it's just a card now.

    const ProjectCard = ({ goal }: { goal: GoalBundle }) => {
        const total = goal.items.reduce((sum, i) => sum + i.estimated_cost_cents, 0);

        return (
            <div
                className={styles.card}
                draggable
                onDragStart={(e) => handleDragStart(e, goal.id)}
                onClick={() => onSelectGoal(goal.id)}
            >
                <div className={styles.cardHeader}>
                    <div className={styles.dragHandle}><GripVertical size={14} color="#ccc" /></div>
                    <div className={styles.leftGroup}>
                        <span className={styles.cardTitle}>{goal.name}</span>
                        <span className={styles.cardDate}>{goal.target_date}</span>
                    </div>
                    <div>
                        <div className={styles.cardMoney}>${(total / 100).toLocaleString()}</div>
                    </div>
                </div>
                {/* No inline items list anymore */}
            </div>
        );
    };

    return (
        <div className={clsx(styles.container, className)}>
            <div className={styles.header}>
                <div className={styles.titleGroup}>
                    <h2>Project Stack</h2>
                    <p className={styles.subtitle}>Drag to prioritize. Budget Waterline shows what's affordable.</p>
                </div>
                <div>
                    {/* Can add global actions here */}
                </div>
            </div>

            <div className={styles.stackGrid}>
                {/* COLUMN 1: ESSENTIAL */}
                <div
                    className={clsx(styles.column, styles.essential)}
                    onDrop={(e) => handleDrop(e, 'ESSENTIAL')}
                    onDragOver={handleDragOver}
                >
                    <div className={styles.columnHeader}>
                        <span className={styles.columnTitle}>Essential</span>
                        <div className={styles.columnMeta}>Cost: ${(costEssential / 100).toLocaleString()}</div>
                    </div>
                    {buckets.ESSENTIAL.map(g => <ProjectCard key={g.id} goal={g} />)}
                    <button className={styles.textBtn} onClick={() => handleAddProject('ESSENTIAL')}>+ Add Essential</button>
                </div>

                {/* COLUMN 2: IMPORTANT */}
                <div
                    className={clsx(styles.column, styles.important)}
                    onDrop={(e) => handleDrop(e, 'IMPORTANT')}
                    onDragOver={handleDragOver}
                >
                    <div className={styles.columnHeader}>
                        <span className={styles.columnTitle}>Important</span>
                        <div className={styles.columnMeta}>Cost: ${(costImportant / 100).toLocaleString()}</div>
                    </div>

                    {/* Waterline Logic for Col 2: If available funds < Essential, lines is at top. If > Essential but < Essential+Important, line is inside. */}
                    {availableFunds < costEssential && (
                        <div className={styles.waterlineOverflow} style={{ color: 'red' }}>
                            ⚠️ Safety Net Breached by ${((costEssential - availableFunds) / 100).toLocaleString()}
                        </div>
                    )}

                    {buckets.IMPORTANT.map(g => <ProjectCard key={g.id} goal={g} />)}
                    <button className={styles.textBtn} onClick={() => handleAddProject('IMPORTANT')}>+ Add Important</button>
                </div>

                {/* COLUMN 3: LUXURY */}
                <div
                    className={clsx(styles.column, styles.luxury)}
                    onDrop={(e) => handleDrop(e, 'LUXURY')}
                    onDragOver={handleDragOver}
                >
                    <div className={styles.columnHeader}>
                        <span className={styles.columnTitle}>Luxury</span>
                        {/* Simple Sum */}
                    </div>
                    {buckets.LUXURY.map(g => <ProjectCard key={g.id} goal={g} />)}
                    <button className={styles.textBtn} onClick={() => handleAddProject('LUXURY')}>+ Add Luxury</button>
                </div>
            </div>
        </div>
    );
};
