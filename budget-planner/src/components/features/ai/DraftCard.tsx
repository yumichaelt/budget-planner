
import React from 'react';
import { GoalBundle } from '@/types/ledger';
import { Check, X } from 'lucide-react';
import styles from '../CommandBar.module.css';

interface DraftCardProps {
    draft: GoalBundle;
    isUpdate?: boolean;
    onCommit: () => void;
    onDiscard: () => void;
}

export const DraftCard: React.FC<DraftCardProps> = ({ draft, isUpdate, onCommit, onDiscard }) => {
    return (
        <div className={styles.draftCard}>
            <div className={styles.draftHeader}>
                <div className={styles.draftTitle}>🏗️ {draft.name}</div>
                <div className={styles.draftTotal}>${(draft.budget_limit_cents || 0) / 100}</div>
            </div>

            <div className={styles.draftItems}>
                {draft.items.map((item, i) => (
                    <div key={i} className={styles.draftRow}>
                        <span>{item.name}</span>
                        <span>${item.estimated_cost_cents / 100}</span>
                    </div>
                ))}
            </div>

            <div className={styles.draftActions}>
                <button className={styles.primaryBtn} onClick={onCommit}>
                    <Check size={14} style={{ marginRight: 4 }} />
                    {isUpdate ? "Update Project" : "Create Project"}
                </button>
                <button className={styles.secondaryBtn} onClick={onDiscard}>
                    <X size={14} style={{ marginRight: 4 }} />
                    Discard
                </button>
            </div>

            <div className="text-xs text-blue-300 mt-2 text-center opacity-80">
                You can say "Change X to $Y" to update this draft.
            </div>
        </div>
    );
};
