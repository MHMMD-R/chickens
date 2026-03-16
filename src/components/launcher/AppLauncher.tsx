import { useState, useEffect } from 'react';
import { TopBar } from './TopBar';
import { QuickStats } from './QuickStats';
import { NavGrid } from './NavGrid';
import { AlertTriangle } from 'lucide-react';
import { subscribeToFarmNotifications } from '../../lib/data/notifications';
import { getCurrentFarmId, getCurrentUserId } from '../../lib/data/auth';

interface AppLauncherProps {
    onNavigate?: (page: string) => void;
}

export function AppLauncher({ onNavigate }: AppLauncherProps) {
    const [alertCount, setAlertCount] = useState(0);

    useEffect(() => {
        const userId = getCurrentUserId();
        const farmId = getCurrentFarmId();

        const unsubscribe = subscribeToFarmNotifications(userId, farmId, (summary) => {
            setAlertCount(summary.activeCount);
        });

        return () => unsubscribe();
    }, []);

    return (
        <div className="min-h-screen font-sans text-text-primary relative overflow-x-hidden" style={{ background: 'linear-gradient(180deg, #0B0C0E 0%, #0F1114 50%, #101316 100%)' }}>
            <div className="fixed inset-0 bg-noise pointer-events-none opacity-30" />

            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-[-25%] right-[10%] w-[600px] h-[600px] rounded-full blur-[180px]" style={{ background: 'rgba(242,139,26,0.035)' }} />
                <div className="absolute bottom-[-20%] left-[5%] w-[450px] h-[450px] rounded-full blur-[140px]" style={{ background: 'rgba(242,139,26,0.02)' }} />
            </div>

            <div className="relative z-10">
                <TopBar onOpenNotifications={() => onNavigate?.('notifications')} />

                <main className="max-w-6xl mx-auto px-6 pt-10 pb-20">
                    <section className="relative mb-12">
                        <div className="absolute -top-16 right-0 w-[400px] h-[200px] rounded-full blur-[100px] pointer-events-none" style={{ background: 'rgba(242,139,26,0.06)' }} />
                        <div className="relative">
                            <h1 className="text-[28px] font-bold text-text-primary leading-snug mb-2">مرحباً أحمد 👋</h1>
                            <p className="text-[15px] text-text-muted leading-relaxed mb-6">تابع حالة المزرعة أو اختر قسماً من الأقسام أدناه</p>
                            <button
                                onClick={() => onNavigate?.('notifications')}
                                className="inline-flex items-center gap-2.5 h-10 px-5 rounded-[10px] text-[13px] font-semibold text-white transition-all duration-200 hover:brightness-110 active:scale-[0.97]"
                                style={{ background: 'linear-gradient(135deg, #F28B1A 0%, #E07A10 100%)', boxShadow: '0 4px 16px rgba(242,139,26,0.30)' }}
                            >
                                <AlertTriangle size={15} strokeWidth={2} />
                                عرض التنبيهات
                                {alertCount > 0 && (
                                    <span className="w-5 h-5 rounded-full bg-white/20 text-[10px] font-bold flex items-center justify-center">
                                        {alertCount}
                                    </span>
                                )}
                            </button>
                        </div>
                    </section>

                    <QuickStats />
                    <div className="h-10" />
                    <NavGrid onNavigate={onNavigate} />
                </main>
            </div>
        </div>
    );
}
