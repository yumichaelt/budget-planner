"use client";

import React, { useMemo, useState, useEffect } from 'react';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Area, AreaChart, ReferenceArea, Brush } from 'recharts';
import { format, subDays, startOfDay, parseISO, addWeeks, addMonths, isBefore, endOfDay, differenceInDays } from 'date-fns';
import { DailyBalance } from '@/logic/CashFlowEngine';
import clsx from 'clsx';
import styles from './TimeMachineChart.module.css';
import { Plane, AlertTriangle, CheckCircle, RotateCcw } from 'lucide-react';

interface TimeMachineChartProps {
    projection: DailyBalance[];
    history: DailyBalance[];
    safeBufferCents: number;
    dueDate: string | null;
    daysUntilBreach: number | null;
    view: PhaseView;
    onViewChange: (view: PhaseView) => void;
}

export type PhaseView = 'T1' | 'T2' | 'T3' | 'T4' | '1Y' | 'ALL';

export const TimeMachineChart: React.FC<TimeMachineChartProps> = ({
    projection,
    history,
    safeBufferCents,
    dueDate,
    daysUntilBreach,
    view,
    onViewChange
}) => {

    // 1. Calculations & Trimesters
    const trimesterRanges = useMemo(() => {
        if (!dueDate) return null;
        const due = parseISO(dueDate);

        // Conception approx 40 weeks before due
        const conception = subDays(due, 280);
        const t1End = addWeeks(conception, 12);
        const t2End = addWeeks(conception, 26); // End of Week 26
        const birth = due;
        const t4End = addMonths(due, 3); // 4th Trimester

        return { conception, t1End, t2End, birth, t4End };
    }, [dueDate]);

    // 2. Full Dataset Preparation
    const fullData = useMemo(() => {
        const combined = [...history, ...projection];
        return combined.map(d => ({
            ...d,
            balance: d.balanceCents / 100,
            timestamp: parseISO(d.date).getTime(), // Numeric Key
            dateLabel: format(parseISO(d.date), 'MMM d'),
        }));
    }, [history, projection]);

    // 3. Zoom State (The "Viewport" - Index Based)
    // We store INDEXES as the source of truth to prevent rounding loops with the Brush component
    const [brushSelection, setBrushSelection] = useState<{ startIndex: number, endIndex: number } | null>(null);

    // Sync View Props -> Brush Selection
    useEffect(() => {
        if (!fullData.length) return;

        // Helper to safe find index
        const findIndex = (time: number, type: 'start' | 'end') => {
            const idx = fullData.findIndex(d => d.timestamp >= time);
            if (idx !== -1) return idx;
            return type === 'start' ? 0 : fullData.length - 1;
        };

        // If view is ALL, reset to max bounds
        if (view === 'ALL') {
            setBrushSelection({ startIndex: 0, endIndex: fullData.length - 1 });
            return;
        }

        if (!trimesterRanges) return;

        const { conception, t1End, t2End, birth, t4End } = trimesterRanges;
        let start: Date, end: Date;

        switch (view) {
            case 'T1':
                start = conception; end = t1End;
                break;
            case 'T2':
                start = t1End; end = t2End;
                break;
            case 'T3':
                start = t2End; end = birth;
                break;
            case 'T4':
                start = birth; end = t4End;
                break;
            default: // 1Y or Fallback
                start = new Date();
                end = addMonths(new Date(), 12);
        }

        // Pad the view slightly 
        const startIdx = findIndex(start.getTime(), 'start');
        const endIdx = findIndex(end.getTime(), 'end');
        setBrushSelection({ startIndex: startIdx, endIndex: endIdx });

    }, [view, trimesterRanges, fullData.length]);


    // 4. Derived Domain (for Axis & Logic)
    const zoomDomain = useMemo(() => {
        if (!brushSelection || !fullData.length) return null;
        const startItem = fullData[brushSelection.startIndex];
        const endItem = fullData[brushSelection.endIndex];
        if (!startItem || !endItem) return null;
        return [startItem.timestamp, endItem.timestamp];
    }, [brushSelection, fullData]);


    // 5. Adaptive Formatters
    const formatDateTick = (tickItem: number) => {
        if (!zoomDomain) return format(new Date(tickItem), 'MMM d');

        const [start, end] = zoomDomain;
        const days = differenceInDays(end, start);

        if (days > 180) return format(new Date(tickItem), "MMM ''yy"); // Jan '26
        if (days < 32) return format(new Date(tickItem), 'EEE d');    // Mon 15
        return format(new Date(tickItem), 'MMM d');                   // Jan 15
    };

    // 6. Handle Brush Change (Manual Pan)
    const handleBrushChange = (newGap: any) => {
        if (!fullData.length) return;

        if (newGap && newGap.startIndex !== undefined && newGap.endIndex !== undefined) {
            setBrushSelection({ startIndex: newGap.startIndex, endIndex: newGap.endIndex });
        }
    };


    const bufferDollars = safeBufferCents / 100;

    // Financial Status Logic
    let statusStyle = styles.statusSafe;
    let statusText = 'Fully Funded';
    let StatusIcon = CheckCircle;

    if (daysUntilBreach !== null) {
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

    // Safety: If no data
    if (!fullData || fullData.length === 0) return <div className={styles.container}>Loading Data...</div>;

    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <div className={styles.titleGroup}>
                    <h2 className={styles.title}>Time Machine</h2>
                    <div className={clsx(styles.statusPill, statusStyle)}>
                        <StatusIcon size={14} />
                        {statusText}
                    </div>
                </div>

                <div className={styles.controlsRow}>
                    {/* Reset / All */}
                    <button
                        onClick={() => onViewChange('ALL')}
                        className={clsx(styles.iconButton, view === 'ALL' && styles.activeIcon)}
                        title="Reset View"
                    >
                        <RotateCcw size={14} />
                        <span>Reset</span>
                    </button>

                    {dueDate ? (
                        <div className={styles.toggles}>
                            {(['T1', 'T2', 'T3', 'T4'] as PhaseView[]).map((v) => (
                                <button
                                    key={v}
                                    onClick={() => onViewChange(v)}
                                    className={clsx(styles.toggle, view === v && styles.active)}
                                >
                                    {v}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <div className={styles.toggles}>
                            <span className={styles.hint}>Set Due Date to enable Phases</span>
                        </div>
                    )}
                </div>
            </div>

            <div className={styles.chartWrapper}>
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                        data={fullData}
                        margin={{ top: 10, right: 40, left: 10, bottom: 0 }}
                    >
                        <defs>
                            <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--color-green-primary)" stopOpacity={0.1} />
                                <stop offset="95%" stopColor="var(--color-green-primary)" stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />

                        <XAxis
                            dataKey="timestamp"
                            type="number"
                            domain={['dataMin', 'dataMax']}
                            tickFormatter={formatDateTick}
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: 'var(--color-text-secondary)', fontSize: 11 }}
                            minTickGap={40}
                            scale="time"
                        />

                        <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: 'var(--color-text-secondary)', fontSize: 11 }}
                            tickFormatter={(value) => `$${value}`}
                            domain={[(dataMin: number) => Math.floor(dataMin * 0.9), (dataMax: number) => Math.ceil(dataMax * 1.1)]}
                            width={50}
                        />

                        <Tooltip
                            labelFormatter={(label) => format(new Date(label), 'MMM d, yyyy')}
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                            formatter={(value: any) => [`$${Number(value).toFixed(2)}`, 'Balance']}
                            cursor={{ stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '4 4' }} // Crosshair style
                            animationDuration={200}
                        />

                        {/* SHADED ZONES for Trimesters - Clipped automatically by Axis Domain */}
                        {trimesterRanges && (
                            <>
                                <ReferenceArea x1={trimesterRanges.conception.getTime()} x2={trimesterRanges.t1End.getTime()}
                                    fill="#fce7f3" fillOpacity={0.15} strokeOpacity={0} />
                                <ReferenceArea x1={trimesterRanges.t1End.getTime()} x2={trimesterRanges.t2End.getTime()}
                                    fill="#e0f2fe" fillOpacity={0.15} strokeOpacity={0} />
                                <ReferenceArea x1={trimesterRanges.t2End.getTime()} x2={trimesterRanges.birth.getTime()}
                                    fill="#f0fdf4" fillOpacity={0.15} strokeOpacity={0} />
                            </>
                        )}

                        {/* Safety Net Line */}
                        <ReferenceLine y={bufferDollars} stroke="var(--color-yellow-primary)" strokeDasharray="3 3" />

                        <Area
                            type="monotone"
                            dataKey="balance"
                            stroke="var(--color-green-primary)"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#colorBalance)"
                            animationDuration={500}
                        />

                        {/* TODAY MARKER */}
                        <ReferenceLine x={startOfDay(new Date()).getTime()} stroke="#64748b" strokeDasharray="3 3" />

                        {/* INTERACTIVE ZOOM BRUSH */}
                        <Brush
                            dataKey="timestamp"
                            height={25}
                            stroke="#cbd5e1"
                            fill="#f8fafc"
                            tickFormatter={() => ''} // Hide ticks inside brush for cleaner look
                            startIndex={brushSelection?.startIndex}
                            endIndex={brushSelection?.endIndex}
                            onChange={handleBrushChange}
                            travellerWidth={10}
                        />

                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};
