import { Bird, AlertTriangle, Layers, Activity } from 'lucide-react';

/** Tiny inline sparkline bar */
function Sparkline({ data, color }: { data: number[]; color: string }) {
    const max = Math.max(...data);
    return (
        <div className="flex items-end gap-[2px] h-5 mt-2">
            {data.map((v, i) => (
                <div
                    key={i}
                    className="rounded-sm w-[3px] transition-all"
                    style={{
                        height: `${(v / max) * 100}%`,
                        backgroundColor: color,
                        opacity: i === data.length - 1 ? 1 : 0.35,
                    }}
                />
            ))}
        </div>
    );
}

export function QuickStats() {
    const stats = [
        {
            label: "إجمالي الطيور", value: "48,250", sub: "طير نشط",
            icon: Bird, sparkData: [30, 42, 38, 45, 50, 48, 55],
        },
        {
            label: "القطعان النشطة", value: "4", sub: "قطعان",
            icon: Layers, sparkData: [3, 3, 4, 4, 4, 4, 4],
        },
        {
            label: "حالة العلف", value: "جيد", sub: "يكفي ٣ أيام",
            icon: Activity, sparkData: [80, 72, 65, 60, 55, 50, 45],
        },
        {
            label: "التنبيهات", value: "2", sub: "تحذير نشط",
            icon: AlertTriangle, sparkData: [1, 0, 2, 1, 3, 1, 2],
        },
    ];

    const accent = "#F28B1A";

    return (
        <section className="relative">
            {/* Radial highlight behind KPI row */}
            <div className="absolute inset-0 -top-8 pointer-events-none">
                <div className="mx-auto w-[60%] h-[140%] rounded-full blur-[90px]" style={{ background: 'rgba(242,139,26,0.025)' }} />
            </div>

            <div className="flex items-center gap-3 mb-5 relative">
                <h2 className="text-[12px] font-semibold text-text-muted tracking-wide">نظرة سريعة</h2>
                <div className="h-px flex-1 bg-border/40" />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 relative">
                {stats.map((stat, i) => (
                    <div
                        key={i}
                        className="group bg-surface border border-border/50 hover:border-accent/30 transition-all duration-200 cursor-default"
                        style={{ borderRadius: '14px', boxShadow: i === 0 ? 'var(--shadow-elevated)' : 'var(--shadow-card)' }}
                    >
                        <div className="p-5">
                            {/* Header row */}
                            <div className="flex items-center justify-between mb-3">
                                <div className="w-8 h-8 rounded-[8px] flex items-center justify-center" style={{ background: 'rgba(242,139,26,0.08)', color: accent }}>
                                    <stat.icon size={17} strokeWidth={1.8} />
                                </div>
                                <span className="text-[10px] text-text-muted font-medium tracking-wide">{stat.label}</span>
                            </div>

                            {/* Value */}
                            <div className="text-[30px] font-bold text-white tabular-nums leading-none mb-0.5 tracking-tight">{stat.value}</div>
                            <div className="text-[11px] text-text-muted">{stat.sub}</div>

                            {/* Sparkline */}
                            <Sparkline data={stat.sparkData} color={accent} />
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}
