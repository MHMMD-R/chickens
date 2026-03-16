import { useState, useEffect } from 'react';
import { ChevronDown, Building2, Bell, User } from 'lucide-react';
import { subscribeToFarmNotifications } from '../../lib/data/notifications';
import { getCurrentFarmId, getCurrentUserId } from '../../lib/data/auth';

interface TopBarProps {
    onOpenNotifications?: () => void;
}

export function TopBar({ onOpenNotifications }: TopBarProps) {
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
        <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/60 border-b border-border/30" style={{ boxShadow: '0 1px 12px rgba(0,0,0,0.25)' }}>
            <div className="max-w-6xl mx-auto flex items-center justify-between px-6 h-16">

                {/* Right: Farm Selector */}
                <button className="flex items-center gap-2 h-10 px-4 rounded-full bg-surfaceElevated/40 border border-border/50 hover:border-accent/30 transition-all duration-200 group">
                    <Building2 size={13} className="text-accent" strokeWidth={1.8} />
                    <span className="text-[12px] font-medium text-text-primary">مزرعة التنهات — عنبر A</span>
                    <ChevronDown size={11} className="text-text-muted group-hover:text-accent transition-colors" />
                </button>

                {/* Left: Alerts + User */}
                <div className="flex items-center gap-1.5">
                    <button
                        onClick={onOpenNotifications}
                        className="relative w-10 h-10 rounded-xl bg-surfaceElevated/30 border border-border/40 flex items-center justify-center text-text-muted hover:text-accent hover:border-accent/30 transition-all duration-200"
                    >
                        <Bell size={18} strokeWidth={1.8} />
                        {alertCount > 0 && (
                            <span className="absolute top-0 right-0 min-w-[14px] h-[14px] px-0.5 bg-danger rounded-full text-[8px] font-bold text-white flex items-center justify-center ring-[1.5px] ring-background shadow-sm translate-x-1/4 -translate-y-1/4">
                                {alertCount > 9 ? '+9' : alertCount}
                            </span>
                        )}
                    </button>
                    <button className="flex items-center gap-2 h-10 px-3 rounded-xl bg-surfaceElevated/30 border border-border/40 hover:border-accent/30 transition-all duration-200">
                        <div className="w-6 h-6 rounded-md flex items-center justify-center text-accent" style={{ background: 'rgba(242,139,26,0.08)' }}>
                            <User size={13} strokeWidth={2} />
                        </div>
                        <span className="text-[12px] font-medium text-text-secondary hidden sm:inline">أحمد</span>
                    </button>
                </div>

            </div>
        </header>
    );
}

