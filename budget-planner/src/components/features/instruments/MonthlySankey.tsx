import React, { useMemo, useState, useEffect } from 'react';
import { ResponsiveContainer, Sankey, Tooltip, Layer, Rectangle } from 'recharts';
import { LedgerEvent, GoalBundle } from '@/types/ledger';
import { startOfMonth, endOfMonth, isWithinInterval, parseISO, addMonths, subMonths, format, subDays, addWeeks } from 'date-fns';
import { ChevronLeft, ChevronRight, CheckCircle, AlertTriangle } from 'lucide-react';
import styles from './MonthlySankey.module.css';
import { PhaseView } from '../TimeMachineChart';
import clsx from 'clsx';

import { DailyBalance } from '@/logic/CashFlowEngine';

interface MonthlySankeyProps {
    events: LedgerEvent[];
    goals: GoalBundle[];
    dueDate: string | null;
    view: PhaseView;
    chartData?: DailyBalance[];
    safeBufferCents?: number;
    daysUntilBreach?: number | null;
}

export const MonthlySankey: React.FC<MonthlySankeyProps> = ({ events, goals, dueDate, view, chartData, safeBufferCents = 0, daysUntilBreach = null }) => {
    const [targetDate, setTargetDate] = useState(new Date());

    // 1. Calculate Current Trimester Label for targetDate
    const trimesterLabel = useMemo(() => {
        if (!dueDate) return null;
        const due = parseISO(dueDate);
        const conception = subDays(due, 280);
        const t1End = addWeeks(conception, 12);
        const t2End = addWeeks(conception, 26);
        const birth = due;

        const current = targetDate;
        if (current < t1End) return { label: 'Trimester 1', color: '#db2777', bg: '#fce7f3' };
        if (current < t2End) return { label: 'Trimester 2', color: '#0284c7', bg: '#e0f2fe' };
        if (current < birth) return { label: 'Trimester 3', color: '#16a34a', bg: '#f0fdf4' };
        return { label: 'Post Partum', color: '#7c3aed', bg: '#f3e8ff' };
    }, [dueDate, targetDate]);

    // 2. Global Status Logic (Reused from TimeMachine)
    let statusStyle = styles.statusSafe;
    let statusText = 'Fully Funded';
    let StatusIcon = CheckCircle;

    if (daysUntilBreach !== null && daysUntilBreach !== undefined) {
        if (daysUntilBreach < 30) {
            statusStyle = styles.statusWarn;
            statusText = `${daysUntilBreach} Days Runway`;
            StatusIcon = AlertTriangle;
        }
        if (daysUntilBreach < 7) {
            statusStyle = styles.statusCritical;
            statusText = 'Critical Runway';
            StatusIcon = AlertTriangle;
        }
    }

    // Linked Navigation Effect
    useEffect(() => {
        if (!dueDate) return;
        const due = parseISO(dueDate);
        const conception = subDays(due, 280);

        let newDate = new Date(); // Default to now

        switch (view) {
            case 'T1':
                newDate = conception;
                break;
            case 'T2':
                newDate = addWeeks(conception, 12);
                break;
            case 'T3':
                newDate = addWeeks(conception, 26);
                break;
            case 'T4': // Post Partum starts at birth
                newDate = due;
                break;
            case '1Y':
                newDate = new Date();
                break;
            case 'ALL': // Default to current date for Sankey when showing full history
                newDate = new Date();
                break;
        }

        // Only update if significantly different (month level) to avoid loops if we added 2-way binding later
        if (startOfMonth(newDate).getTime() !== startOfMonth(targetDate).getTime()) {
            setTargetDate(newDate);
        }
    }, [view, dueDate]); // Deliberately excluding targetDate from deps to avoid loops

    // Process Data for Sankey
    const data = useMemo(() => {
        const start = startOfMonth(targetDate);
        const end = endOfMonth(targetDate);

        const monthlyEvents = events.filter(e => {
            const date = parseISO(e.date);
            return isWithinInterval(date, { start, end }) && e.status !== 'REJECTED';
        });

        // 1. Calculate Totals
        const incomeEvents = monthlyEvents.filter(e => e.amount_cents > 0 && e.type === 'INCOME');
        const totalIncome = incomeEvents.reduce((sum, e) => sum + e.amount_cents, 0);

        const expenseEvents = monthlyEvents.filter(e => e.amount_cents < 0);
        const totalExpenses = expenseEvents.reduce((sum, e) => sum + Math.abs(e.amount_cents), 0);

        // 2. Determine Financial State (Surplus vs Deficit)
        const netFlow = totalIncome - totalExpenses;

        // 3. Define Core Nodes
        // Node 0: Income
        // Node 1: Budget Pool (The Hub) - where money mixes
        const nodes = [
            { name: 'Income' },      // 0
            { name: 'Total Funds' }  // 1
        ];
        const links: any[] = [];

        // 4. Source Links (Into Hub)
        // A. Income -> Hub
        if (totalIncome > 0) {
            links.push({
                source: 0,
                target: 1,
                value: totalIncome / 100
            });
        }

        // B. Deficit Handling (From Savings -> Hub)
        if (netFlow < 0) {
            nodes.push({ name: 'From Savings' }); // Node 2 (if exists)
            const deficitNodeIndex = nodes.length - 1;
            links.push({
                source: deficitNodeIndex,
                target: 1,
                value: Math.abs(netFlow) / 100
            });
        }

        // 5. Destination Links (Out of Hub)
        // A. Categorized Expenses (Hub -> Category)
        const categoryMap = new Map<string, number>();
        expenseEvents.forEach(e => {
            const cost = Math.abs(e.amount_cents);
            let label = e.category || 'Uncategorized';
            if (e.goal_id) {
                const goal = goals.find(g => g.id === e.goal_id);
                if (goal) label = `Goal: ${goal.name}`;
            }
            categoryMap.set(label, (categoryMap.get(label) || 0) + cost);
        });

        Array.from(categoryMap.entries()).forEach(([name, value]) => {
            nodes.push({ name });
            const targetIndex = nodes.length - 1;
            links.push({
                source: 1, // From Hub
                target: targetIndex,
                value: value / 100
            });
        });

        // B. Surplus Handling (Hub -> To Savings)
        if (netFlow > 0) {
            nodes.push({ name: 'To Savings' });
            links.push({
                source: 1, // From Hub
                target: nodes.length - 1,
                value: netFlow / 100
            });
        }

        return { nodes, links };

    }, [events, goals, targetDate]);

    // Custom Tooltip with Context
    const CustomTooltip = ({ active, payload }: any) => {
        if (!active || !payload || !payload.length) return null;

        const data = payload[0];
        const name = data.name || data.payload?.name;
        const value = data.value;

        // Context Logic
        let context = null;

        if ((name === 'From Savings' || name === 'Total Funds' || name === 'To Savings') && chartData) {
            // Robust Matching: Find the last available data point for this specific month/year
            // This avoids issues where 'endOfMonth' might not match the exact generated date in chartData
            const targetMonth = targetDate.getMonth();
            const targetYear = targetDate.getFullYear();

            const monthData = chartData.filter(d => {
                const dDate = parseISO(d.date);
                return dDate.getMonth() === targetMonth && dDate.getFullYear() === targetYear;
            });

            // Get the last data point (closest to end of month)
            const balancePoint = monthData.length > 0 ? monthData[monthData.length - 1] : null;

            if (balancePoint) {
                const totalBalance = balancePoint.balanceCents / 100;
                const safetyNet = safeBufferCents / 100;
                const surplus = totalBalance - safetyNet;

                const isSafe = surplus >= 0;

                context = (
                    <div style={{ marginTop: '0.75rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b' }}>
                            <span>Proj. Month-End Balance:</span>
                            <span style={{ fontWeight: '600', color: '#1e293b' }}>${totalBalance.toLocaleString()}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b' }}>
                            <span>Safety Net Target:</span>
                            <span style={{ fontWeight: '600', color: '#1e293b' }}>${safetyNet.toLocaleString()}</span>
                        </div>

                        <div style={{
                            marginTop: '0.25rem',
                            padding: '0.25rem 0.5rem',
                            borderRadius: '6px',
                            background: isSafe ? '#f0fdf4' : '#fef2f2',
                            color: isSafe ? '#166534' : '#991b1b',
                            fontSize: '0.75rem',
                            fontWeight: '600',
                            textAlign: 'center',
                            border: `1px solid ${isSafe ? '#bbf7d0' : '#fecaca'}`
                        }}>
                            {isSafe
                                ? `✅ $${surplus.toLocaleString()} Above Safety Net`
                                : `⚠️ $${Math.abs(surplus).toLocaleString()} Below Safety Net`}
                        </div>
                    </div>
                );
            }
        }

        return (
            <div className={styles.tooltip}>
                <div style={{ fontSize: '0.8rem', fontWeight: '600', color: '#1e293b', marginBottom: '0.2rem' }}>{name}</div>
                <div style={{ fontSize: '1rem', fontWeight: 'bold', color: '#3b82f6' }}>
                    ${value.toLocaleString()}
                </div>
                {context}
            </div>
        );
    };

    // Custom Node Renderer
    const renderCustomNode = ({ x, y, width, height, index, payload, containerWidth }: any) => {
        // Safety Guard: Recharts sometimes passes NaN during transitions or resize
        if (isNaN(x) || isNaN(y) || isNaN(width) || isNaN(height)) return null;

        const isOut = x + width + 6 > containerWidth / 2;
        const value = payload.value;

        // Colors
        let fill = '#94a3b8'; // default gray
        if (payload.name === 'Income') fill = '#3b82f6'; // Blue for source
        else if (payload.name === 'From Savings') fill = '#f59e0b'; // Amber for Deficit Source
        else if (payload.name === 'To Savings') fill = '#22c55e'; // Green for Surplus Target
        else if (payload.name === 'Total Funds') fill = '#64748b'; // Slate for Hub
        else if (payload.name.includes('Goal:')) fill = '#a855f7'; // Purple for Goals
        else fill = '#ef4444'; // Red for expenses

        return (
            <Layer key={`custom-node-${index}`}>
                <Rectangle x={x} y={y} width={width} height={height} fill={fill} fillOpacity="1" />
                <text
                    x={isOut ? x - 6 : x + width + 6}
                    y={y + height / 2}
                    textAnchor={isOut ? 'end' : 'start'}
                    fontSize="12"
                    fill="#1e293b"
                    fontWeight="600"
                >
                    {payload.name}
                </text>
                <text
                    x={isOut ? x - 6 : x + width + 6}
                    y={y + height / 2 + 14}
                    textAnchor={isOut ? 'end' : 'start'}
                    fontSize="11"
                    fill="#64748b"
                >
                    ${value.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </text>
            </Layer>
        );
    };

    const handlePrevMonth = () => setTargetDate(prev => subMonths(prev, 1));
    const handleNextMonth = () => setTargetDate(prev => addMonths(prev, 1));

    if (data.nodes.length <= 1) {
        return (
            <div className={styles.container}>
                <div className={styles.header}>
                    <div className={styles.titleGroup}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <h2 className={styles.title}>Cash Flow</h2>
                            {/* Global Status Pill */}
                            <div className={clsx(styles.statusPill, statusStyle)}>
                                <StatusIcon size={12} />
                                <span style={{ whiteSpace: 'nowrap' }}>{statusText}</span>
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                            <span className={styles.subtitle}>{format(targetDate, 'MMMM yyyy')}</span>
                            {/* Trimester Badge */}
                            {trimesterLabel && (
                                <span style={{
                                    fontSize: '0.65rem',
                                    padding: '0.1rem 0.4rem',
                                    borderRadius: '8px',
                                    background: trimesterLabel.bg,
                                    color: trimesterLabel.color,
                                    fontWeight: '600',
                                    marginTop: '0.1rem'
                                }}>
                                    {trimesterLabel.label}
                                </span>
                            )}
                        </div>
                        <div className={styles.controls}>
                            <button onClick={handlePrevMonth} className={styles.navButton}><ChevronLeft size={16} /></button>
                            <button onClick={handleNextMonth} className={styles.navButton}><ChevronRight size={16} /></button>
                        </div>
                    </div>
                </div>
                <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                    No income or expenses found for {format(targetDate, 'MMMM yyyy')}.
                </div>
            </div>
        );
    }

    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <div className={styles.titleGroup}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <h2 className={styles.title}>Cash Flow</h2>
                        {/* Global Status Pill */}
                        <div className={clsx(styles.statusPill, statusStyle)}>
                            <StatusIcon size={12} />
                            <span style={{ whiteSpace: 'nowrap' }}>{statusText}</span>
                        </div>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                        <span className={styles.subtitle}>{format(targetDate, 'MMMM yyyy')}</span>
                        {/* Trimester Badge */}
                        {trimesterLabel && (
                            <span style={{
                                fontSize: '0.65rem',
                                padding: '0.1rem 0.4rem',
                                borderRadius: '8px',
                                background: trimesterLabel.bg,
                                color: trimesterLabel.color,
                                fontWeight: '600',
                                marginTop: '0.1rem'
                            }}>
                                {trimesterLabel.label}
                            </span>
                        )}
                    </div>
                    <div className={styles.controls}>
                        <button onClick={handlePrevMonth} className={styles.navButton}><ChevronLeft size={16} /></button>
                        <button onClick={handleNextMonth} className={styles.navButton}><ChevronRight size={16} /></button>
                    </div>
                </div>
            </div>
            <div className={styles.chartWrapper}>
                <ResponsiveContainer width="100%" height="100%">
                    <Sankey
                        data={data}
                        node={renderCustomNode}
                        nodePadding={50}
                        margin={{ left: 20, right: 100, top: 20, bottom: 20 }} // Increased right margin for labels
                        link={{ stroke: '#cbd5e1' }}
                    >
                        <Tooltip content={<CustomTooltip />} />
                    </Sankey>
                </ResponsiveContainer>
            </div>
        </div>
    );
};
