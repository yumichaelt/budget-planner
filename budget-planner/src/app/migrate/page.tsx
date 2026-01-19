
'use client';

import { useState } from 'react';
import { migrateDataToSupabase } from '@/logic/migration';

export default function MigratePage() {
    const [status, setStatus] = useState('IDLE');
    const [logs, setLogs] = useState<string[]>([]);

    const handleMigrate = async () => {
        setStatus('RUNNING');
        setLogs(prev => [...prev, 'Starting migration...']);
        try {
            const result = await migrateDataToSupabase();
            setLogs(prev => [...prev, `Success! Migrated ${result.bundles} bundles and ${result.events} events.`]);
            setStatus('DONE');
        } catch (e: any) {
            setLogs(prev => [...prev, `Error: ${e.message}`]);
            setStatus('ERROR');
        }
    };

    return (
        <div className="p-8 max-w-2xl mx-auto">
            <h1 className="text-2xl font-bold mb-4">Data Migration</h1>
            <p className="mb-4">
                Migrate your local data to Supabase.
                <br />
                <strong>WARNING:</strong> Ensure you have run the SQL Schema in Supabase Dashboard first.
            </p>

            <div className="mb-4">
                <button
                    onClick={handleMigrate}
                    disabled={status === 'RUNNING' || status === 'DONE'}
                    className="px-4 py-2 bg-blue-600 text-white rounded disabled:opacity-50"
                >
                    {status === 'RUNNING' ? 'Migrating...' : 'Start Migration'}
                </button>
            </div>

            <div className="bg-gray-100 p-4 rounded h-64 overflow-auto font-mono text-sm border">
                {logs.map((log, i) => (
                    <div key={i}>{log}</div>
                ))}
            </div>
        </div>
    );
}
