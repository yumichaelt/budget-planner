"use client";

import React from 'react';
import { format } from 'date-fns';
import { Plane, AlertTriangle, CheckCircle } from 'lucide-react';
import styles from './RunwayGauge.module.css';
import clsx from 'clsx';

interface RunwayGaugeProps {
    daysUntilBreach: number | null;
    breachDate: Date | null;
}

export const RunwayGauge: React.FC<RunwayGaugeProps> = ({ daysUntilBreach, breachDate }) => {
    if (daysUntilBreach === null) {
        return (
            <div className={styles.gaugeContainer}>
                <div className={styles.label}>Financial Runway</div>
                <div className={clsx(styles.value, styles.infinite)}>
                    <Plane size={20} className="rotate-icon" style={{ transform: 'rotate(-45deg)' }} />
                    <span>Infinite</span>
                </div>
                <div className={clsx(styles.pill, styles.safe)}>All Systems Go</div>
            </div>
        );
    }

    let status = 'safe';
    if (daysUntilBreach < 30) status = 'warn';
    if (daysUntilBreach < 7) status = 'critical';

    return (
        <div className={styles.gaugeContainer}>
            <div className={styles.label}>Safety Net Breach In</div>
            <div className={clsx(styles.value, styles[status === 'critical' ? 'danger' : 'warning'])}>
                <AlertTriangle size={20} />
                <span>{daysUntilBreach} Days</span>
            </div>
            <div className={clsx(styles.pill, styles[status])}>
                {breachDate ? format(breachDate, 'MMM d, yyyy') : 'projected'}
            </div>
        </div>
    );
};
