"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Settings } from 'lucide-react';
import styles from './NavBar.module.css';
import clsx from 'clsx';
import { BalanceManager } from './features/BalanceManager';

export const NavBar: React.FC = () => {
    const pathname = usePathname();

    return (
        <nav className={styles.navbar}>
            <div className={styles.logo}>
                <div className={styles.logoIcon}>
                    <span className={styles.logoText}>B</span>
                </div>
                <span className={styles.brandName}>BabyBudget</span>
            </div>

            <div className={styles.navLinks}>
                <Link
                    href="/"
                    className={clsx(styles.link, pathname === '/' && styles.active)}
                >
                    <LayoutDashboard size={20} />
                    <span>Dashboard</span>
                </Link>
            </div>

            <div className={styles.actions}>
                <BalanceManager />
                <button className={styles.settingsBtn}>
                    <Settings size={20} />
                </button>
                <div className={styles.avatar}>MY</div>
            </div>
        </nav>
    );
};
