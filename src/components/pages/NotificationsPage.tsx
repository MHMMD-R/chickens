import { useState, useEffect } from 'react';
import { ChevronRight, Filter, AlertTriangle, AlertCircle, Calendar, Package, Skull } from 'lucide-react';
import { subscribeToFarmNotifications, type FarmNotification, type NotificationCategory, type NotificationSeverity } from '../../lib/data/notifications';
import { getCurrentFarmId, getCurrentUserId } from '../../lib/data/auth';

interface NotificationsPageProps {
    onBack: () => void;
}

export function NotificationsPage({ onBack }: NotificationsPageProps) {
    const [alerts, setAlerts] = useState<FarmNotification[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<'all' | NotificationSeverity>('all');

    useEffect(() => {
        const userId = getCurrentUserId();
        const farmId = getCurrentFarmId();

        const unsubscribe = subscribeToFarmNotifications(
            userId,
            farmId,
            (summary) => {
                setAlerts(summary.alerts);
                setLoading(false);
            },
            (err) => {
                console.error(err);
                setLoading(false);
            }
        );

        return () => unsubscribe();
    }, []);

    const filteredAlerts = filter === 'all'
        ? alerts
        : alerts.filter(a => a.severity === filter);

    const getIcon = (category: NotificationCategory) => {
        switch (category) {
            case 'vaccine': return <Calendar size={18} />;
            case 'stock': return <Package size={18} />;
            case 'mortality': return <Skull size={18} />;
            default: return <AlertCircle size={18} />;
        }
    };

    const getSeverityColor = (severity: NotificationSeverity) => {
        switch (severity) {
            case 'critical': return 'text-danger bg-danger/10 border-danger/20';
            case 'warning': return 'text-warning bg-warning/10 border-warning/20';
            case 'info': return 'text-info bg-info/10 border-info/20';
        }
    };

    return (
        <div className="min-h-screen bg-background font-sans text-text-primary">
            {/* Header */}
            <header className="sticky top-0 z-20 bg-surface/80 backdrop-blur-md border-b border-border/50 px-4 h-16 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <button
                        onClick={onBack}
                        className="w-10 h-10 rounded-full bg-surfaceElevated flex items-center justify-center text-text-muted hover:text-text-primary transition-colors"
                    >
                        <ChevronRight size={20} />
                    </button>
                    <h1 className="text-lg font-bold">التنبيهات</h1>
                </div>

                <div className="flex items-center gap-2">
                    <span className="text-xs text-text-muted bg-surfaceElevated px-2 py-1 rounded-md">
                        {alerts.length} تنبيه
                    </span>
                </div>
            </header>

            {/* Filters */}
            <div className="p-4 flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                <button
                    onClick={() => setFilter('all')}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium border transition-all whitespace-nowrap ${filter === 'all'
                        ? 'bg-primary/20 border-primary text-primary'
                        : 'bg-surfaceElevated border-border text-text-muted'
                        }`}
                >
                    <Filter size={14} />
                    الكل
                </button>
                <button
                    onClick={() => setFilter('critical')}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium border transition-all whitespace-nowrap ${filter === 'critical'
                        ? 'bg-danger/20 border-danger text-danger'
                        : 'bg-surfaceElevated border-border text-text-muted hover:text-danger'
                        }`}
                >
                    <AlertTriangle size={14} />
                    حرجة
                </button>
                <button
                    onClick={() => setFilter('warning')}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium border transition-all whitespace-nowrap ${filter === 'warning'
                        ? 'bg-warning/20 border-warning text-warning'
                        : 'bg-surfaceElevated border-border text-text-muted hover:text-warning'
                        }`}
                >
                    <AlertCircle size={14} />
                    تحذير
                </button>
            </div>

            {/* List */}
            <main className="px-4 pb-10 space-y-3">
                {loading ? (
                    <div className="text-center py-20 text-text-muted text-sm">جاري التحميل...</div>
                ) : filteredAlerts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="w-16 h-16 rounded-full bg-surfaceElevated flex items-center justify-center mb-4 text-text-muted">
                            <AlertCircle size={32} strokeWidth={1.5} />
                        </div>
                        <h3 className="text-text-primary font-medium mb-1">لا توجد تنبيهات</h3>
                        <p className="text-text-muted text-xs">كل الأنظمة تعمل بشكل طبيعي</p>
                    </div>
                ) : (
                    filteredAlerts.map(alert => (
                        <div
                            key={alert.id}
                            className={`relative p-4 rounded-xl border bg-surfaceElevated/50 flex gap-4 transition-all hover:bg-surfaceElevated ${alert.severity === 'critical' ? 'border-l-4 border-l-danger' :
                                alert.severity === 'warning' ? 'border-l-4 border-l-warning' :
                                    'border-l-4 border-l-info'
                                }`}
                        >
                            <div className={`w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center ${getSeverityColor(alert.severity)}`}>
                                {getIcon(alert.category)}
                            </div>

                            <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2 mb-1">
                                    <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-sm ${getSeverityColor(alert.severity)}`}>
                                        {alert.category}
                                    </span>
                                    <span className="text-[10px] text-text-muted dir-ltr font-mono">
                                        {alert.dateKey}
                                    </span>
                                </div>
                                <h3 className="font-bold text-sm text-text-primary mb-1">{alert.title}</h3>
                                <p className="text-xs text-text-secondary leading-relaxed line-clamp-2">
                                    {alert.message}
                                </p>
                            </div>
                        </div>
                    ))
                )}
            </main>
        </div>
    );
}
