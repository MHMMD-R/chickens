import { useState, useEffect, useMemo, useCallback } from 'react';
import {
    ArrowRight,
    BarChart3,
    Download,
    Filter,
    RotateCcw,
    TrendingUp,
    TrendingDown,
    Minus,
    AlertCircle,
    CheckCircle2,
    AlertTriangle,
    Wallet,
    Wheat,
    Home,
    ArrowUpRight,
    ArrowDownRight,
    FileText,
} from 'lucide-react';
import { getCurrentUserId, getCurrentFarmId } from '../../lib/data/auth';
import { subscribeToFields, type Field } from '../../lib/data/fields';
import { subscribeToLossRecords, type LossRecord } from '../../lib/data/losses';
import { subscribeToFeedRecords, type FeedRecord } from '../../lib/data/feeding';
import { subscribeToFinanceTransactions, type FinanceTransaction } from '../../lib/data/finance';
import {
    generateFieldPerformanceReports,
    generateFeedConsumptionReport,
    getCycleFinanceSummary,
    compareCycles,
    getDailyTrendData,
    getWeeklyFinancialData,
    exportFieldPerformanceToCSV,
    exportFeedConsumptionToCSV,
    exportCycleComparisonToCSV,
    formatNumber,
    formatCurrency,
    formatPercent,
} from '../../lib/data/reports';

const accent = "#F28B1A";

// ─── Mock Cycles ─────────────────────────────────────────────────────

interface Cycle {
    id: string;
    name: string;
    startDate: string;
    endDate?: string;
}

const MOCK_CYCLES: Cycle[] = [
    { id: "cycle_001", name: "الدورة الحالية - يناير 2026", startDate: "2026-01-01" },
    { id: "cycle_002", name: "الدورة السابقة - ديسمبر 2025", startDate: "2025-12-01", endDate: "2025-12-31" },
    { id: "cycle_003", name: "الدورة قبل السابقة - نوفمبر 2025", startDate: "2025-11-01", endDate: "2025-11-30" },
];

// ─── Simple Chart Components ─────────────────────────────────────────

function LineChart({ data, color, label }: { data: { x: string; y: number }[]; color: string; label: string }) {
    if (data.length === 0) return <div className="text-center py-8 text-text-muted text-sm">لا توجد بيانات</div>;

    const maxValue = Math.max(...data.map((d) => d.y), 0.001);
    const minValue = Math.min(...data.map((d) => d.y), 0);
    const range = maxValue - minValue || 1;

    const points = data.map((d, i) => {
        const x = (i / (data.length - 1 || 1)) * 100;
        const y = 100 - ((d.y - minValue) / range) * 100;
        return `${x},${y}`;
    }).join(' ');

    return (
        <div className="w-full">
            <div className="text-xs text-text-muted mb-2">{label}</div>
            <svg viewBox="0 0 100 100" className="w-full h-48" preserveAspectRatio="none">
                {/* Grid lines */}
                {[0, 25, 50, 75, 100].map((y) => (
                    <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth="0.5" />
                ))}
                {/* Area fill */}
                <polygon
                    points={`0,100 ${points} 100,100`}
                    fill={color}
                    fillOpacity="0.1"
                />
                {/* Line */}
                <polyline
                    points={points}
                    fill="none"
                    stroke={color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                {/* Data points */}
                {data.map((d, i) => {
                    const x = (i / (data.length - 1 || 1)) * 100;
                    const y = 100 - ((d.y - minValue) / range) * 100;
                    return (
                        <circle
                            key={i}
                            cx={x}
                            cy={y}
                            r="1.5"
                            fill={color}
                        />
                    );
                })}
            </svg>
            <div className="flex justify-between text-xs text-text-muted mt-2">
                <span>{data[0]?.x}</span>
                <span>{data[data.length - 1]?.x}</span>
            </div>
        </div>
    );
}

function BarChart({ data, color }: { data: { label: string; value: number }[]; color: string }) {
    if (data.length === 0) return <div className="text-center py-8 text-text-muted text-sm">لا توجد بيانات</div>;

    const maxValue = Math.max(...data.map((d) => d.value), 0.001);

    return (
        <div className="w-full space-y-2">
            {data.map((item, index) => (
                <div key={index} className="flex items-center gap-3">
                    <span className="text-xs text-text-muted w-20 truncate text-right">{item.label}</span>
                    <div className="flex-1 h-6 bg-bg-primary rounded-lg overflow-hidden">
                        <div
                            className="h-full rounded-lg transition-all duration-500"
                            style={{
                                width: `${(item.value / maxValue) * 100}%`,
                                background: color,
                            }}
                        />
                    </div>
                    <span className="text-xs text-text-primary tabular-nums w-12 text-left">{formatNumber(item.value, 0)}</span>
                </div>
            ))}
        </div>
    );
}

function StackedBarChart({ data }: { data: { label: string; income: number; expenses: number }[] }) {
    if (data.length === 0) return <div className="text-center py-8 text-text-muted text-sm">لا توجد بيانات</div>;

    const maxValue = Math.max(...data.map((d) => d.income + d.expenses), 0.001);

    return (
        <div className="w-full space-y-2">
            {data.map((item, index) => (
                <div key={index} className="flex items-center gap-3">
                    <span className="text-xs text-text-muted w-12 truncate text-right">{item.label}</span>
                    <div className="flex-1 h-6 bg-bg-primary rounded-lg overflow-hidden flex">
                        <div
                            className="h-full bg-green-500 transition-all duration-500"
                            style={{ width: `${(item.income / maxValue) * 100}%` }}
                        />
                        <div
                            className="h-full bg-red-500 transition-all duration-500"
                            style={{ width: `${(item.expenses / maxValue) * 100}%` }}
                        />
                    </div>
                    <span className={`text-xs tabular-nums w-16 text-left ${item.income - item.expenses >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                        {formatNumber(item.income - item.expenses, 0)}
                    </span>
                </div>
            ))}
        </div>
    );
}

// ─── Components ──────────────────────────────────────────────────────

export function ReportsAnalysisPage({ onBack, onNavigateToFinance }: { onBack: () => void; onNavigateToFinance?: () => void }) {
    const userId = getCurrentUserId();
    const farmId = getCurrentFarmId();

    // Data states
    const [fields, setFields] = useState<Field[]>([]);
    const [lossRecords, setLossRecords] = useState<LossRecord[]>([]);
    const [feedRecords, setFeedRecords] = useState<FeedRecord[]>([]);
    const [financeTransactions, setFinanceTransactions] = useState<FinanceTransaction[]>([]);

    // Loading states
    const [loading, setLoading] = useState(true);

    // Filters
    const [selectedCycleId, setSelectedCycleId] = useState<string>(MOCK_CYCLES[0]?.id || "");
    const [selectedFieldId, setSelectedFieldId] = useState<string>("");
    const [dateFrom, setDateFrom] = useState<string>("");
    const [dateTo, setDateTo] = useState<string>("");

    // Active tab
    const [activeTab, setActiveTab] = useState<'overview' | 'fields' | 'feed' | 'finance' | 'comparison'>('overview');

    // Subscribe to all data sources
    useEffect(() => {
        setLoading(true);

        const unsubFields = subscribeToFields(userId, farmId, (data) => {
            setFields(data);
        });

        const unsubLosses = subscribeToLossRecords(userId, farmId, (data) => {
            setLossRecords(data);
        });

        const unsubFeed = subscribeToFeedRecords(userId, farmId, (data) => {
            setFeedRecords(data);
        });

        const unsubFinance = subscribeToFinanceTransactions(userId, farmId, (data) => {
            setFinanceTransactions(data);
            setLoading(false);
        });

        return () => {
            unsubFields();
            unsubLosses();
            unsubFeed();
            unsubFinance();
        };
    }, [userId, farmId]);

    // Filtered data based on selections
    const filteredData = useMemo(() => {
        let filteredLosses = lossRecords.filter((r) => r.cycleId === selectedCycleId);
        let filteredFeed = feedRecords;
        let filteredFinance = financeTransactions.filter((t) => t.cycleId === selectedCycleId);

        if (selectedFieldId) {
            filteredLosses = filteredLosses.filter((r) => r.fieldId === selectedFieldId);
            filteredFeed = filteredFeed.filter((r) => r.fieldName === fields.find((f) => f.id === selectedFieldId)?.name);
            filteredFinance = filteredFinance.filter((t) => t.fieldId === selectedFieldId);
        }

        if (dateFrom) {
            filteredLosses = filteredLosses.filter((r) => r.date >= dateFrom);
            filteredFeed = filteredFeed.filter((r) => r.date >= dateFrom);
            filteredFinance = filteredFinance.filter((t) => t.date >= dateFrom);
        }

        if (dateTo) {
            filteredLosses = filteredLosses.filter((r) => r.date <= dateTo);
            filteredFeed = filteredFeed.filter((r) => r.date <= dateTo);
            filteredFinance = filteredFinance.filter((t) => t.date <= dateTo);
        }

        return { losses: filteredLosses, feed: filteredFeed, finance: filteredFinance };
    }, [lossRecords, feedRecords, financeTransactions, selectedCycleId, selectedFieldId, dateFrom, dateTo, fields]);

    // Computed reports
    const fieldPerformance = useMemo(() => {
        return generateFieldPerformanceReports(
            selectedFieldId ? fields.filter((f) => f.id === selectedFieldId) : fields,
            filteredData.losses,
            filteredData.feed,
            filteredData.finance,
            selectedCycleId
        );
    }, [fields, filteredData, selectedCycleId, selectedFieldId]);

    const feedConsumption = useMemo(() => {
        return generateFeedConsumptionReport(
            selectedFieldId ? fields.filter((f) => f.id === selectedFieldId) : fields,
            filteredData.feed,
            dateFrom,
            dateTo
        );
    }, [fields, filteredData.feed, selectedFieldId, dateFrom, dateTo]);

    const financeSummary = useMemo(() => {
        return getCycleFinanceSummary(filteredData.finance, selectedCycleId);
    }, [filteredData.finance, selectedCycleId]);

    const cycleComparison = useMemo(() => {
        return compareCycles(
            selectedCycleId,
            MOCK_CYCLES.find((c) => c.id === selectedCycleId)?.name || "",
            MOCK_CYCLES,
            lossRecords,
            feedRecords,
            financeTransactions
        );
    }, [selectedCycleId, lossRecords, feedRecords, financeTransactions]);

    const dailyTrends = useMemo(() => {
        return getDailyTrendData(filteredData.losses, filteredData.feed, selectedCycleId);
    }, [filteredData, selectedCycleId]);

    const weeklyFinancial = useMemo(() => {
        return getWeeklyFinancialData(filteredData.finance, selectedCycleId);
    }, [filteredData.finance, selectedCycleId]);

    // Chart data preparation
    const mortalityChartData = useMemo(() => {
        return dailyTrends.map((d) => ({ x: d.date.slice(5), y: d.mortalityPercent }));
    }, [dailyTrends]);

    const feedChartData = useMemo(() => {
        return dailyTrends.map((d) => ({ x: d.date.slice(5), y: d.feedConsumption }));
    }, [dailyTrends]);

    const fieldScoreData = useMemo(() => {
        return fieldPerformance.slice(0, 5).map((f) => ({ label: f.fieldName, value: f.efficiencyScore }));
    }, [fieldPerformance]);

    // Export handlers
    const exportFieldReport = useCallback(() => {
        const csv = exportFieldPerformanceToCSV(fieldPerformance);
        const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `field_performance_${selectedCycleId}.csv`;
        link.click();
    }, [fieldPerformance, selectedCycleId]);

    const exportFeedReport = useCallback(() => {
        const csv = exportFeedConsumptionToCSV(feedConsumption);
        const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `feed_consumption_${selectedCycleId}.csv`;
        link.click();
    }, [feedConsumption, selectedCycleId]);

    const exportComparison = useCallback(() => {
        if (!cycleComparison) return;
        const csv = exportCycleComparisonToCSV(cycleComparison);
        const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `cycle_comparison_${selectedCycleId}.csv`;
        link.click();
    }, [cycleComparison, selectedCycleId]);

    const clearFilters = useCallback(() => {
        setSelectedFieldId("");
        setDateFrom("");
        setDateTo("");
    }, []);

    // Status badge component
    const StatusBadge = ({ status }: { status: string }) => {
        const styles = {
            "ممتاز": "bg-green-500/10 text-green-500",
            "جيد": "bg-text-muted/10 text-text-secondary",
            "يحتاج متابعة": "bg-red-500/10 text-red-500",
            "أعلى": "bg-red-500/10 text-red-500",
            "أقل": "bg-green-500/10 text-green-500",
            "متوسط": "bg-text-muted/10 text-text-secondary",
        };
        return (
            <span className={`inline-flex items-center px-2 py-1 rounded-lg text-xs ${styles[status as keyof typeof styles] || "bg-text-muted/10 text-text-muted"}`}>
                {status}
            </span>
        );
    };

    // Delta display component
    const DeltaDisplay = ({ value, percent }: { value: number; percent: number }) => {
        const isPositive = value > 0;
        const isNeutral = value === 0;
        return (
            <div className="flex items-center gap-1">
                {!isNeutral && (
                    isPositive ?
                        <ArrowUpRight size={14} className="text-green-500" /> :
                        <ArrowDownRight size={14} className="text-red-500" />
                )}
                {isNeutral && <Minus size={14} className="text-text-muted" />}
                <span className={`text-sm tabular-nums ${isPositive ? 'text-green-500' : isNeutral ? 'text-text-muted' : 'text-red-500'}`}>
                    {Math.abs(value).toFixed(1)} ({Math.abs(percent).toFixed(1)}%)
                </span>
            </div>
        );
    };

    // ─── Render ─────────────────────────────────────────────────────────

    return (
        <div className="min-h-screen bg-bg-primary" dir="rtl">
            {/* Header */}
            <header className="sticky top-0 z-30 bg-bg-primary/95 backdrop-blur-md border-b border-border">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <div className="flex items-center gap-4">
                            <button
                                onClick={onBack}
                                className="p-2 rounded-xl hover:bg-white/5 transition-colors"
                                style={{ color: accent }}
                            >
                                <ArrowRight size={22} />
                            </button>
                            <div className="flex items-center gap-3">
                                <div
                                    className="w-10 h-10 rounded-xl flex items-center justify-center"
                                    style={{ background: `${accent}15`, color: accent }}
                                >
                                    <BarChart3 size={20} />
                                </div>
                                <div>
                                    <h1 className="text-lg font-bold text-text-primary">التقارير والتحليلات</h1>
                                    <p className="text-xs text-text-muted">تحليل الأداء والمقارنات</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                {/* Global Filters */}
                <section className="mb-6 p-4 rounded-2xl bg-surface border border-border">
                    <div className="flex items-center gap-2 mb-4 text-text-primary">
                        <Filter size={18} style={{ color: accent }} />
                        <span className="font-medium">عوامل التصفية</span>
                        {(selectedFieldId || dateFrom || dateTo) && (
                            <button
                                onClick={clearFilters}
                                className="mr-auto flex items-center gap-1 text-xs text-text-muted hover:text-accent transition-colors"
                            >
                                <RotateCcw size={12} />
                                إعادة ضبط
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div>
                            <label className="block text-xs text-text-muted mb-1.5">الدورة *</label>
                            <select
                                value={selectedCycleId}
                                onChange={(e) => setSelectedCycleId(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            >
                                {MOCK_CYCLES.map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs text-text-muted mb-1.5">الحقل</label>
                            <select
                                value={selectedFieldId}
                                onChange={(e) => setSelectedFieldId(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            >
                                <option value="">جميع الحقول</option>
                                {fields.map((f) => (
                                    <option key={f.id} value={f.id}>{f.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs text-text-muted mb-1.5">من تاريخ</label>
                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => setDateFrom(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            />
                        </div>
                        <div>
                            <label className="block text-xs text-text-muted mb-1.5">إلى تاريخ</label>
                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => setDateTo(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            />
                        </div>
                    </div>
                </section>

                {/* Tabs */}
                <div className="flex items-center gap-2 mb-6 border-b border-border overflow-x-auto">
                    {[
                        { id: 'overview', label: 'نظرة عامة', icon: BarChart3 },
                        { id: 'fields', label: 'أداء الحظائر', icon: Home },
                        { id: 'feed', label: 'العلف', icon: Wheat },
                        { id: 'finance', label: 'المالية', icon: Wallet },
                        { id: 'comparison', label: 'مقارنة الدورات', icon: TrendingUp },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as typeof activeTab)}
                            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${activeTab === tab.id
                                ? 'text-accent border-accent'
                                : 'text-text-muted border-transparent hover:text-text-primary'
                                }`}
                        >
                            <tab.icon size={16} />
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Loading State */}
                {loading && (
                    <div className="flex items-center justify-center py-20">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: accent }} />
                    </div>
                )}

                {!loading && (
                    <>
                        {/* Overview Tab */}
                        {activeTab === 'overview' && (
                            <div className="space-y-6">
                                {/* KPI Cards */}
                                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                    <div className="p-4 rounded-2xl bg-surface border border-border">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs text-text-muted">متوسط النفوق اليومي</span>
                                            <AlertCircle size={16} className="text-text-muted" />
                                        </div>
                                        <div className="text-2xl font-bold text-text-primary tabular-nums">
                                            {formatPercent(fieldPerformance[0]?.avgDailyMortalityPercent || 0)}
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-2xl bg-surface border border-border">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs text-text-muted">إجمالي العلف المستهلك</span>
                                            <Wheat size={16} className="text-text-muted" />
                                        </div>
                                        <div className="text-2xl font-bold text-text-primary tabular-nums">
                                            {formatNumber(feedConsumption.reduce((sum, f) => sum + f.dailyConsumption, 0), 0)} كغ
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-2xl bg-surface border border-border">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs text-text-muted">صافي الربح</span>
                                            <TrendingUp size={16} className={financeSummary.netProfit >= 0 ? 'text-green-500' : 'text-red-500'} />
                                        </div>
                                        <div className={`text-2xl font-bold tabular-nums ${financeSummary.netProfit >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                            {formatCurrency(financeSummary.netProfit)}
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-2xl bg-surface border border-border">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs text-text-muted">أفضل حقل</span>
                                            <CheckCircle2 size={16} className="text-green-500" />
                                        </div>
                                        <div className="text-lg font-bold text-text-primary truncate">
                                            {fieldPerformance[0]?.fieldName || "—"}
                                        </div>
                                        <div className="text-xs text-text-muted">
                                            كفاءة: {formatNumber(fieldPerformance[0]?.efficiencyScore || 0, 0)}%
                                        </div>
                                    </div>
                                </section>

                                {/* Charts */}
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                    <section className="p-6 rounded-2xl bg-surface border border-border">
                                        <h3 className="font-medium text-text-primary mb-4">اتجاه النفوق اليومي</h3>
                                        <LineChart data={mortalityChartData} color="#ef4444" label="نسبة النفوق %" />
                                    </section>

                                    <section className="p-6 rounded-2xl bg-surface border border-border">
                                        <h3 className="font-medium text-text-primary mb-4">اتجاه استهلاك العلف</h3>
                                        <LineChart data={feedChartData} color="#F28B1A" label="الاستهلاك (كغ)" />
                                    </section>
                                </div>

                                {/* Field Performance Bar Chart */}
                                <section className="p-6 rounded-2xl bg-surface border border-border">
                                    <h3 className="font-medium text-text-primary mb-4">درجات كفاءة الحقول</h3>
                                    <BarChart data={fieldScoreData} color={accent} />
                                </section>
                            </div>
                        )}

                        {/* Fields Performance Tab */}
                        {activeTab === 'fields' && (
                            <div className="space-y-6">
                                <div className="flex items-center justify-between">
                                    <h2 className="text-lg font-medium text-text-primary">تقرير أداء الحظائر</h2>
                                    <button
                                        onClick={exportFieldReport}
                                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
                                        style={{ color: accent, border: `1px solid ${accent}30` }}
                                    >
                                        <Download size={16} />
                                        تصدير CSV
                                    </button>
                                </div>

                                <section className="bg-surface rounded-2xl border border-border overflow-hidden">
                                    {fieldPerformance.length === 0 ? (
                                        <div className="text-center py-16 text-text-muted">لا توجد بيانات</div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full">
                                                <thead className="bg-bg-primary border-b border-border">
                                                    <tr>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحقل</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">النفوق اليومي %</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">النافق الكلي</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">العلف/يوم</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الإيرادات</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الربح</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الكفاءة</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحالة</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-border">
                                                    {fieldPerformance.map((field) => (
                                                        <tr key={field.fieldId} className="hover:bg-white/5 transition-colors">
                                                            <td className="px-4 py-3 text-sm font-medium text-text-primary">{field.fieldName}</td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{formatPercent(field.avgDailyMortalityPercent)}</td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{field.totalDeaths}</td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{formatNumber(field.avgFeedPerDay, 1)} كغ</td>
                                                            <td className="px-4 py-3 text-sm text-green-500 tabular-nums">{formatCurrency(field.revenue)}</td>
                                                            <td className={`px-4 py-3 text-sm tabular-nums ${field.netProfit >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                                {formatCurrency(field.netProfit)}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{formatNumber(field.efficiencyScore, 0)}%</td>
                                                            <td className="px-4 py-3">
                                                                <StatusBadge status={field.status} />
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {/* Feed Tab */}
                        {activeTab === 'feed' && (
                            <div className="space-y-6">
                                <div className="flex items-center justify-between">
                                    <h2 className="text-lg font-medium text-text-primary">تقرير استهلاك العلف</h2>
                                    <button
                                        onClick={exportFeedReport}
                                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
                                        style={{ color: accent, border: `1px solid ${accent}30` }}
                                    >
                                        <Download size={16} />
                                        تصدير CSV
                                    </button>
                                </div>

                                <section className="bg-surface rounded-2xl border border-border overflow-hidden">
                                    {feedConsumption.length === 0 ? (
                                        <div className="text-center py-16 text-text-muted">لا توجد بيانات</div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full">
                                                <thead className="bg-bg-primary border-b border-border">
                                                    <tr>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحظيرة</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الاستهلاك اليومي</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">متوسط الدورة</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الانحراف</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحالة</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">تنبيه</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-border">
                                                    {feedConsumption.map((feed) => (
                                                        <tr key={feed.fieldId} className="hover:bg-white/5 transition-colors">
                                                            <td className="px-4 py-3 text-sm font-medium text-text-primary">{feed.fieldName}</td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{formatNumber(feed.dailyConsumption, 1)} كغ</td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{formatNumber(feed.cycleAverage, 1)} كغ</td>
                                                            <td className={`px-4 py-3 text-sm tabular-nums ${feed.deviation > 10 ? 'text-red-500' : feed.deviation < -10 ? 'text-green-500' : 'text-text-primary'}`}>
                                                                {feed.deviation > 0 ? '+' : ''}{formatNumber(feed.deviation, 1)}%
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <StatusBadge status={feed.status} />
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                {feed.anomalyFlag ? (
                                                                    <span className="flex items-center gap-1 text-xs text-red-500">
                                                                        <AlertTriangle size={14} />
                                                                        تغير حاد
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-xs text-text-muted">—</span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {/* Finance Tab */}
                        {activeTab === 'finance' && (
                            <div className="space-y-6">
                                {/* Finance Summary Cards */}
                                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                    <div className="p-4 rounded-2xl bg-surface border border-border">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs text-text-muted">إجمالي الإيرادات</span>
                                            <TrendingUp size={16} className="text-green-500" />
                                        </div>
                                        <div className="text-2xl font-bold text-green-500 tabular-nums">
                                            {formatCurrency(financeSummary.totalIncome)}
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-2xl bg-surface border border-border">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs text-text-muted">إجمالي المصروفات</span>
                                            <TrendingDown size={16} className="text-red-500" />
                                        </div>
                                        <div className="text-2xl font-bold text-red-500 tabular-nums">
                                            {formatCurrency(financeSummary.totalExpenses)}
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-2xl bg-surface border border-border">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs text-text-muted">صافي الربح</span>
                                            {financeSummary.netProfit >= 0 ? <TrendingUp size={16} className="text-green-500" /> : <TrendingDown size={16} className="text-red-500" />}
                                        </div>
                                        <div className={`text-2xl font-bold tabular-nums ${financeSummary.netProfit >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                            {formatCurrency(Math.abs(financeSummary.netProfit))}
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-2xl bg-surface border border-border">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs text-text-muted">الديون لك</span>
                                            <FileText size={16} className="text-green-500" />
                                        </div>
                                        <div className="text-2xl font-bold text-green-500 tabular-nums">
                                            {formatCurrency(financeSummary.debtsOwedToFarm)}
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-2xl bg-surface border border-border">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs text-text-muted">الديون عليك</span>
                                            <FileText size={16} className="text-red-500" />
                                        </div>
                                        <div className="text-2xl font-bold text-red-500 tabular-nums">
                                            {formatCurrency(financeSummary.debtsOwedByFarm)}
                                        </div>
                                    </div>

                                    <div className="p-4 rounded-2xl bg-surface border border-border">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-xs text-text-muted">المركز المالي الصافي</span>
                                            <Wallet size={16} className={financeSummary.netFinancialPosition >= 0 ? 'text-green-500' : 'text-red-500'} />
                                        </div>
                                        <div className={`text-2xl font-bold tabular-nums ${financeSummary.netFinancialPosition >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                            {formatCurrency(Math.abs(financeSummary.netFinancialPosition))}
                                        </div>
                                    </div>
                                </section>

                                {/* Weekly Financial Chart */}
                                <section className="p-6 rounded-2xl bg-surface border border-border">
                                    <h3 className="font-medium text-text-primary mb-4">الإيرادات vs المصروفات (أسبوعياً)</h3>
                                    <StackedBarChart data={weeklyFinancial.map((w) => ({ label: `أسبوع ${w.week}`, income: w.income, expenses: w.expenses }))} />
                                </section>

                                {/* Quick Actions */}
                                <section className="p-4 rounded-2xl bg-surface border border-border">
                                    <h3 className="font-medium text-text-primary mb-4">إجراءات سريعة</h3>
                                    <div className="flex flex-wrap gap-3">
                                        {onNavigateToFinance && (
                                            <button
                                                onClick={onNavigateToFinance}
                                                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white transition-all hover:opacity-90"
                                                style={{ background: accent }}
                                            >
                                                <Wallet size={16} />
                                                فتح صفحة الإدارة المالية
                                            </button>
                                        )}
                                        <button
                                            onClick={() => {
                                                const csv = `الإيرادات,${financeSummary.totalIncome}\nالمصروفات,${financeSummary.totalExpenses}\nصافي الربح,${financeSummary.netProfit}\nالديون لك,${financeSummary.debtsOwedToFarm}\nالديون عليك,${financeSummary.debtsOwedByFarm}\nالمركز المالي,${financeSummary.netFinancialPosition}`;
                                                const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
                                                const link = document.createElement("a");
                                                link.href = URL.createObjectURL(blob);
                                                link.download = `finance_summary_${selectedCycleId}.csv`;
                                                link.click();
                                            }}
                                            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
                                            style={{ color: accent, border: `1px solid ${accent}30` }}
                                        >
                                            <Download size={16} />
                                            تصدير تقرير مالي
                                        </button>
                                    </div>
                                </section>
                            </div>
                        )}

                        {/* Comparison Tab */}
                        {activeTab === 'comparison' && cycleComparison && (
                            <div className="space-y-6">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <h2 className="text-lg font-medium text-text-primary">مقارنة مع الدورات السابقة</h2>
                                        <span className={`px-3 py-1 rounded-lg text-sm ${cycleComparison.trend === 'تحسن' ? 'bg-green-500/10 text-green-500' :
                                            cycleComparison.trend === 'تراجع' ? 'bg-red-500/10 text-red-500' :
                                                'bg-text-muted/10 text-text-secondary'
                                            }`}>
                                            {cycleComparison.trend}
                                        </span>
                                    </div>
                                    <button
                                        onClick={exportComparison}
                                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
                                        style={{ color: accent, border: `1px solid ${accent}30` }}
                                    >
                                        <Download size={16} />
                                        تصدير CSV
                                    </button>
                                </div>

                                {/* Comparison Table */}
                                <section className="bg-surface rounded-2xl border border-border overflow-hidden">
                                    <div className="overflow-x-auto">
                                        <table className="w-full">
                                            <thead className="bg-bg-primary border-b border-border">
                                                <tr>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">المؤشر</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الدورة الحالية</th>
                                                    {cycleComparison.previous.map((p) => (
                                                        <th key={p.cycleId} className="px-4 py-3 text-right text-xs font-medium text-text-muted">{p.cycleName}</th>
                                                    ))}
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">التغير</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                                <tr className="hover:bg-white/5 transition-colors">
                                                    <td className="px-4 py-3 text-sm font-medium text-text-primary">نسبة النفوق</td>
                                                    <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{formatPercent(cycleComparison.current.mortalityPercent)}</td>
                                                    {cycleComparison.previous.map((p) => (
                                                        <td key={p.cycleId} className="px-4 py-3 text-sm text-text-muted tabular-nums">{formatPercent(p.mortalityPercent)}</td>
                                                    ))}
                                                    <td className="px-4 py-3">
                                                        <DeltaDisplay value={cycleComparison.deltas.mortalityDelta} percent={cycleComparison.deltas.mortalityDeltaPercent} />
                                                    </td>
                                                </tr>
                                                <tr className="hover:bg-white/5 transition-colors">
                                                    <td className="px-4 py-3 text-sm font-medium text-text-primary">العلف/طائر</td>
                                                    <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{formatNumber(cycleComparison.current.feedPerBird, 3)}</td>
                                                    {cycleComparison.previous.map((p) => (
                                                        <td key={p.cycleId} className="px-4 py-3 text-sm text-text-muted tabular-nums">{formatNumber(p.feedPerBird, 3)}</td>
                                                    ))}
                                                    <td className="px-4 py-3">
                                                        <DeltaDisplay value={cycleComparison.deltas.feedDelta} percent={cycleComparison.deltas.feedDeltaPercent} />
                                                    </td>
                                                </tr>
                                                <tr className="hover:bg-white/5 transition-colors">
                                                    <td className="px-4 py-3 text-sm font-medium text-text-primary">المصروفات</td>
                                                    <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{formatCurrency(cycleComparison.current.totalExpenses)}</td>
                                                    {cycleComparison.previous.map((p) => (
                                                        <td key={p.cycleId} className="px-4 py-3 text-sm text-text-muted tabular-nums">{formatCurrency(p.totalExpenses)}</td>
                                                    ))}
                                                    <td className="px-4 py-3">
                                                        <DeltaDisplay value={cycleComparison.deltas.expensesDelta} percent={cycleComparison.deltas.expensesDeltaPercent} />
                                                    </td>
                                                </tr>
                                                <tr className="hover:bg-white/5 transition-colors">
                                                    <td className="px-4 py-3 text-sm font-medium text-text-primary">الإيرادات</td>
                                                    <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{formatCurrency(cycleComparison.current.totalIncome)}</td>
                                                    {cycleComparison.previous.map((p) => (
                                                        <td key={p.cycleId} className="px-4 py-3 text-sm text-text-muted tabular-nums">{formatCurrency(p.totalIncome)}</td>
                                                    ))}
                                                    <td className="px-4 py-3">
                                                        <DeltaDisplay value={cycleComparison.deltas.incomeDelta} percent={cycleComparison.deltas.incomeDeltaPercent} />
                                                    </td>
                                                </tr>
                                                <tr className="hover:bg-white/5 transition-colors">
                                                    <td className="px-4 py-3 text-sm font-medium text-text-primary">صافي النتيجة</td>
                                                    <td className={`px-4 py-3 text-sm font-medium tabular-nums ${cycleComparison.current.netResult >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                        {formatCurrency(cycleComparison.current.netResult)}
                                                    </td>
                                                    {cycleComparison.previous.map((p) => (
                                                        <td key={p.cycleId} className={`px-4 py-3 text-sm tabular-nums ${p.netResult >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                            {formatCurrency(p.netResult)}
                                                        </td>
                                                    ))}
                                                    <td className="px-4 py-3">
                                                        <DeltaDisplay value={cycleComparison.deltas.netResultDelta} percent={cycleComparison.deltas.netResultDeltaPercent} />
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            </div>
                        )}
                    </>
                )}
            </main>
        </div>
    );
}
