import { Home, Warehouse, Wheat, Stethoscope, Fan, FileText, Settings, Skull, Wallet, BarChart3, Boxes } from 'lucide-react';

interface NavGridProps {
    onNavigate?: (page: string) => void;
}

export function NavGrid({ onNavigate }: NavGridProps) {
    const accent = "#F28B1A";

    const menuItems = [
        { title: "إدارة الحظائر", desc: "إدارة الحظائر والقطعان والطيور", icon: Warehouse, primary: true, page: "fields" },
        { title: "إدارة المزارع", desc: "نظرة شاملة على المواقع والعنابر", icon: Home, primary: true },
        { title: "إدارة المبيعات", desc: "الفواتير، العملاء، التقارير المالية", icon: FileText, page: "sales" },
        { title: "الإدارة المالية", desc: "المصروفات، الإيرادات، الديون، والتقارير", icon: Wallet, page: "finance" },
        { title: "العلف والتغذية", desc: "مراقبة الاستهلاك والمخزون اليومي", icon: Wheat, page: "feeding" },
        { title: "الصحة والتحصين", desc: "جداول التحصين وسجلات العلاج", icon: Stethoscope, page: "vaccines" },
        { title: "إدارة النفوق", desc: "تسجيل وتحليل حالات النافق والوفيات", icon: Skull, page: "losses" },
        { title: "التقارير والتحليلات", desc: "تحليل الأداء ومقارنة الدورات", icon: BarChart3, page: "reports" },
        { title: "إدارة المخزون", desc: "متابعة المخزون والتحركات والتنبيهات", icon: Boxes, page: "warehouse" },
        { title: "البيئة والمرافق", desc: "الحرارة، الرطوبة، التهوية، والإنارة", icon: Fan },
        { title: "الإعدادات", desc: "إعدادات النظام والمستخدمين والصلاحيات", icon: Settings },
    ];

    return (
        <section>
            <div className="flex items-center gap-3 mb-5">
                <h2 className="text-[12px] font-semibold text-text-muted tracking-wide">الأقسام الرئيسية</h2>
                <div className="h-px flex-1 bg-border/40" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {menuItems.map((item, i) => (
                    <button
                        key={i}
                        onClick={() => item.page && onNavigate?.(item.page)}
                        className="group relative text-right transition-all duration-200 overflow-hidden hover:-translate-y-[2px]"
                        style={{
                            borderRadius: '14px',
                            background: '#14181D',
                            border: '1px solid rgba(35,42,49,0.6)',
                            boxShadow: item.primary ? 'var(--shadow-elevated)' : 'var(--shadow-card)',
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.borderColor = `rgba(242, 139, 26, 0.30)`;
                            e.currentTarget.style.boxShadow = 'var(--shadow-card-hover)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = 'rgba(35,42,49,0.6)';
                            e.currentTarget.style.boxShadow = item.primary ? 'var(--shadow-elevated)' : 'var(--shadow-card)';
                        }}
                    >
                        {/* Hover gradient */}
                        <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" style={{ background: `radial - gradient(ellipse at top right, rgba(242, 139, 26, 0.06) 0 %, transparent 70 %)` }} />

                        <div className="relative p-6">
                            {/* Icon */}
                            <div
                                className="w-11 h-11 rounded-xl flex items-center justify-center mb-5 transition-transform duration-200 group-hover:scale-110"
                                style={{ background: `rgba(242, 139, 26, 0.08)`, color: accent, boxShadow: `0 0 0 1px rgba(242, 139, 26, 0.08)` }}
                            >
                                <item.icon size={22} strokeWidth={1.6} />
                            </div>

                            {/* Text */}
                            <h3 className="text-[15px] font-bold text-text-primary mb-1.5 group-hover:text-accent transition-colors duration-200">{item.title}</h3>
                            <p className="text-[12px] text-text-muted leading-[1.8]">{item.desc}</p>
                        </div>

                        {/* Inner glow */}
                        <div className="absolute inset-0 rounded-[14px] opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none" style={{ boxShadow: `inset 0 1px 0 rgba(242, 139, 26, 0.08)` }} />
                    </button>
                ))}
            </div>
        </section>
    );
}
