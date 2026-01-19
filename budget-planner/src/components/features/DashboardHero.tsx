"use client";

import React, { useState } from 'react';
import { TimeMachineChart, PhaseView } from './TimeMachineChart';
import { MonthlySankey } from './instruments/MonthlySankey';
import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { DailyBalance } from '@/logic/CashFlowEngine';
import styles from './DashboardHero.module.css';
import clsx from 'clsx';

interface DashboardHeroProps {
    chartData: DailyBalance[];
    historicalData: DailyBalance[];
    events: LedgerEvent[];
    goals: GoalBundle[];
    safeBufferCents: number;
    dueDate: string | null;
    daysUntilBreach: number | null;
}

export const DashboardHero: React.FC<DashboardHeroProps> = ({
    chartData,
    historicalData,
    events,
    goals,
    safeBufferCents,
    dueDate,
    daysUntilBreach
}) => {
    // Shared Phase State for Syncing (e.g. clicking 'Trim 1' updates both)
    // Note: Manual panning in Chart does NOT update this phase, keeping Sankey stable.
    const [phase, setPhase] = useState<PhaseView>('1Y');

    return (
        <div className={styles.container}>
            {/* 1. Top Section: Time Machine (Interactive) */}
            <div className={styles.chartSection}>
                <TimeMachineChart
                    projection={chartData}
                    history={historicalData}
                    safeBufferCents={safeBufferCents}
                    dueDate={dueDate}
                    daysUntilBreach={daysUntilBreach}
                    view={phase}
                    onViewChange={setPhase}
                />
            </div>

            {/* 2. Bottom Section: Monthly Sankey (Stable Context) */}
            <div className={styles.flowSection}>
                <MonthlySankey
                    events={events}
                    goals={goals}
                    dueDate={dueDate}
                    view={phase} // Listens to phase changes
                    chartData={chartData}
                    safeBufferCents={safeBufferCents}
                    daysUntilBreach={daysUntilBreach}
                />
            </div>
        </div>
    );
};
