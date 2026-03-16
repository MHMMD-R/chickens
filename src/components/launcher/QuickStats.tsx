import { useState, useEffect, useMemo } from 'react';
import { Bird, AlertTriangle, Layers, Activity, Loader2 } from 'lucide-react';
import { getCurrentUserId, getCurrentFarmId } from '../../lib/data/auth';
import { subscribeToQuickStats, formatNumber, formatFeedStatus, type DashboardQuickStats } from '../../lib/data/dashboard';

const accent = "#F28B1A";

/** Tiny inline sparkline bar \u2013 only renders if data exists */
function Sparkline({ data, color }: { data: number[] | null; color: string }) {
    if (!data || data.length === 0) return null;

    const max = Math.max(...data, 0.001); // Prevent divide by zero
    const min = Math.min(...data);
    const range = max - min || 1;

    return (
        <div className="flex items-end gap-[2px] h-5 mt-2">
            {data.map((v, i) => (
                <div
                    key={i}
                    className="rounded-sm w-[3px] transition-all"
                    style={{
                        height: `${((v - min) / range) * 100}%`,
                        backgroundColor: color,
                        opacity: i === data.length - 1 ? 1 : 0.35,
                        minHeight: '2px',
                    }}
                />
            ))}
        </div>
    );
}

export function QuickStats() {
    const userId = getCurrentUserId();
    const farmId = getCurrentFarmId();

    const [stats, setStats] = useState<DashboardQuickStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setLoading(true);
        setError(null);

        const unsubscribe = subscribeToQuickStats(
            userId,
            farmId,
            (data) => {
                setStats(data);
                setError(null); // Clear any previous transient error
                setLoading(false);
            },
            (err) => {
                console.error("[QuickStats] Error:", err);
                setError("\u0641\u0634\u0644 \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A");
                setLoading(false);
            }
        );

        return () => unsubscribe();
    }, [userId, farmId]);

    // Memoize stat cards configuration
    const statCards = useMemo(() => {
        if (!stats) return [];

        return [
            {
                label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0637\u064A\u0648\u0631",
                value: formatNumber(stats.totalBirds),
                sub: stats.activeFields > 0
                    ? `${formatNumber(stats.activeFields)} \u062D\u0638\u064A\u0631\u0629 \u0646\u0634\u0637\u0629`
                    : "\u0644\u0627 \u062A\u0648\u062C\u062F \u062D\u0638\u0627\u0626\u0631",
                icon: Bird,
                sparkline: stats.birdsSparkline,
            },
            {
                label: "\u0627\u0644\u062D\u0638\u0627\u0626\u0631 \u0627\u0644\u0646\u0634\u0637\u0629",
                value: formatNumber(stats.activeFields),
                sub: "\u062D\u0638\u064A\u0631\u0629",
                icon: Layers,
                sparkline: null, // No historical data for field count
            },
            {
                label: "\u0627\u0633\u062A\u0647\u0644\u0627\u0643 \u0627\u0644\u0639\u0644\u0641 \u0627\u0644\u064A\u0648\u0645",
                value: stats.todayFeedConsumption > 0 ? formatNumber(stats.todayFeedConsumption) : "0",
                sub: formatFeedStatus(stats.todayFeedConsumption),
                icon: Activity,
                sparkline: stats.feedSparkline,
            },
            {
                label: "\u0627\u0644\u062A\u0646\u0628\u064A\u0647\u0627\u062A \u0627\u0644\u0646\u0634\u0637\u0629",
                value: formatNumber(stats.activeAlerts),
                sub: stats.activeAlerts === 0
                    ? "\u0644\u0627 \u062A\u0648\u062C\u062F \u062A\u0646\u0628\u064A\u0647\u0627\u062A"
                    : stats.activeAlerts === 1
                        ? "\u062A\u0646\u0628\u064A\u0647 \u0648\u0627\u062D\u062F"
                        : "\u062A\u0646\u0628\u064A\u0647\u0627\u062A",
                icon: AlertTriangle,
                sparkline: stats.alertsSparkline,
                alertColor: stats.activeAlerts > 0,
            },
        ];
    }, [stats]);

    if (loading) {
        return (
            <section className="relative">
                <div className="flex items-center gap-3 mb-5">
                    <h2 className="text-[12px] font-semibold text-text-muted tracking-wide">
                        {"\u0646\u0638\u0631\u0629 \u0633\u0631\u064A\u0639\u0629"}
                    </h2>
                    <div className="h-px flex-1 bg-border/40" />
                </div>
                <div className="flex items-center justify-center py-12">
                    <Loader2 size={24} className="animate-spin" style={{ color: accent }} />
                </div>
            </section>
        );
    }

    if (error) {
        return (
            <section className="relative">
                <div className="flex items-center gap-3 mb-5">
                    <h2 className="text-[12px] font-semibold text-text-muted tracking-wide">
                        {"\u0646\u0638\u0631\u0629 \u0633\u0631\u064A\u0639\u0629"}
                    </h2>
                    <div className="h-px flex-1 bg-border/40" />
                </div>
                <div className="text-center py-8 text-text-muted">
                    <AlertTriangle size={32} className="mx-auto mb-2 opacity-50" />
                    <p className="text-sm">{error}</p>
                </div>
            </section>
        );
    }

    return (
        <section className="relative">
            {/* Radial highlight behind KPI row */}
            <div className="absolute inset-0 -top-8 pointer-events-none">
                <div className="mx-auto w-[60%] h-[140%] rounded-full blur-[90px]" style={{ background: 'rgba(242,139,26,0.025)' }} />
            </div>

            <div className="flex items-center gap-3 mb-5 relative">
                <h2 className="text-[12px] font-semibold text-text-muted tracking-wide">
                    {"\u0646\u0638\u0631\u0629 \u0633\u0631\u064A\u0639\u0629"}
                </h2>
                <div className="h-px flex-1 bg-border/40" />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 relative">
                {statCards.map((stat, i) => (
                    <div
                        key={i}
                        className="group bg-surface border border-border/50 hover:border-accent/30 transition-all duration-200 cursor-default"
                        style={{ borderRadius: '14px', boxShadow: i === 0 ? 'var(--shadow-elevated)' : 'var(--shadow-card)' }}
                    >
                        <div className="p-5">
                            {/* Header row */}
                            <div className="flex items-center justify-between mb-3">
                                <div
                                    className="w-8 h-8 rounded-[8px] flex items-center justify-center"
                                    style={{
                                        background: 'rgba(242,139,26,0.08)',
                                        color: 'alertColor' in stat && stat.alertColor ? '#ef4444' : accent,
                                    }}
                                >
                                    <stat.icon size={17} strokeWidth={1.8} />
                                </div>
                                <span className="text-[10px] text-text-muted font-medium tracking-wide">{stat.label}</span>
                            </div>

                            {/* Value */}
                            <div
                                className="text-[30px] font-bold tabular-nums leading-none mb-0.5 tracking-tight"
                                style={{ color: 'alertColor' in stat && stat.alertColor ? '#ef4444' : 'white' }}
                            >
                                {stat.value}
                            </div>
                            <div className="text-[11px] text-text-muted">{stat.sub}</div>

                            {/* Sparkline - only if data exists */}
                            <Sparkline data={stat.sparkline} color={accent} />
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}
