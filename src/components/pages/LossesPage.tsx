import { useState, useEffect, useMemo, useCallback } from 'react';
import {
    ArrowRight,
    Skull,
    Plus,
    X,
    Loader2,
    Pencil,
    Trash2,
    AlertTriangle,
    TrendingUp,
    PieChart,
    BarChart3,
    Download,
    Filter,
    Calendar,
    MapPin,
    RotateCcw,
} from 'lucide-react';
import { getCurrentUserId, getCurrentFarmId } from '../../lib/data/auth';
import { subscribeToFields, type Field } from '../../lib/data/fields';
import {
    subscribeToLossRecords,
    createLossRecord,
    updateLossRecord,
    deleteLossRecord,
    calculateDailyMortalityPercent,
    calculateCycleMortalityPercent,
    calculateRemainingBirds,
    getCauseDistribution,
    getFieldMortalitySummary,
    getDailyTrendData,
    isHighMortalityDay,
    exportRecordsToCSV,
    validateLossRecord,
    CAUSE_CATEGORIES,
    type LossRecord,
    type CauseCategory,
    type ValidationError,
} from '../../lib/data/losses';

const accent = "#F28B1A";

// ─── Mock Cycles (until cycle management is implemented) ─────────────

interface Cycle {
    id: string;
    name: string;
    fieldId: string;
    initialBirds: number;
    startDate: string;
}

const MOCK_CYCLES: Cycle[] = [
    { id: "cycle_001", name: "الدورة 1 - حقل A", fieldId: "", initialBirds: 5000, startDate: "2026-01-01" },
    { id: "cycle_002", name: "الدورة 2 - حقل B", fieldId: "", initialBirds: 8000, startDate: "2026-01-15" },
    { id: "cycle_003", name: "الدورة 3 - حقل C", fieldId: "", initialBirds: 6000, startDate: "2026-02-01" },
];

// ─── Form State ──────────────────────────────────────────────────────

interface LossFormState {
    date: string;
    fieldId: string;
    cycleId: string;
    deathsCount: string;
    liveBirdsStartOfDay: string;
    causeCategory: CauseCategory | "";
    causeDetails: string;
    notes: string;
}

const INITIAL_FORM_STATE: LossFormState = {
    date: new Date().toISOString().slice(0, 10),
    fieldId: "",
    cycleId: "",
    deathsCount: "",
    liveBirdsStartOfDay: "",
    causeCategory: "",
    causeDetails: "",
    notes: "",
};

// ─── Components ──────────────────────────────────────────────────────

export function LossesPage({ onBack }: { onBack: () => void }) {
    const userId = getCurrentUserId();
    const farmId = getCurrentFarmId();

    // Data states
    const [fields, setFields] = useState<Field[]>([]);
    const [lossRecords, setLossRecords] = useState<LossRecord[]>([]);
    const [cycles, setCycles] = useState<Cycle[]>([]);

    // Loading states
    const [loadingFields, setLoadingFields] = useState(true);
    const [loadingRecords, setLoadingRecords] = useState(true);
    const loading = loadingFields || loadingRecords;

    // Filters
    const [filterCycleId, setFilterCycleId] = useState<string>("");
    const [filterFieldId, setFilterFieldId] = useState<string>("");
    const [filterCause, setFilterCause] = useState<string>("");
    const [filterDateFrom, setFilterDateFrom] = useState<string>("");
    const [filterDateTo, setFilterDateTo] = useState<string>("");
    const mortalityThreshold = 1.5;

    // Modal states
    const [showForm, setShowForm] = useState(false);
    const [editRecordId, setEditRecordId] = useState<string | null>(null);
    const [formState, setFormState] = useState<LossFormState>(INITIAL_FORM_STATE);
    const [formErrors, setFormErrors] = useState<ValidationError[]>([]);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState<string | null>(null);

    // Active tab
    const [activeTab, setActiveTab] = useState<'records' | 'analysis' | 'causes'>('records');

    // Initialize cycles with field associations
    useEffect(() => {
        const updatedCycles = MOCK_CYCLES.map((cycle, index) => ({
            ...cycle,
            fieldId: fields[index % fields.length]?.id || "",
        }));
        setCycles(updatedCycles);
    }, [fields]);

    // Subscribe to data
    useEffect(() => {
        const unsubFields = subscribeToFields(userId, farmId, (data) => {
            setFields(data);
            setLoadingFields(false);
        });

        const unsubRecords = subscribeToLossRecords(userId, farmId, (data) => {
            setLossRecords(data);
            setLoadingRecords(false);
        });

        return () => {
            unsubFields();
            unsubRecords();
        };
    }, [userId, farmId]);

    // Filtered records
    const filteredRecords = useMemo(() => {
        return lossRecords.filter((record) => {
            if (filterCycleId && record.cycleId !== filterCycleId) return false;
            if (filterFieldId && record.fieldId !== filterFieldId) return false;
            if (filterCause && record.causeCategory !== filterCause) return false;
            if (filterDateFrom && record.date < filterDateFrom) return false;
            if (filterDateTo && record.date > filterDateTo) return false;
            return true;
        });
    }, [lossRecords, filterCycleId, filterFieldId, filterCause, filterDateFrom, filterDateTo]);

    // Calculated metrics
    const metrics = useMemo(() => {
        const totalDeaths = filteredRecords.reduce((sum, r) => sum + r.deathsCount, 0);
        const avgDailyMortality = filteredRecords.length > 0
            ? filteredRecords.reduce((sum, r) => sum + calculateDailyMortalityPercent(r.deathsCount, r.liveBirdsStartOfDay), 0) / filteredRecords.length
            : 0;
        const highMortalityDays = filteredRecords.filter((r) => isHighMortalityDay(r, mortalityThreshold)).length;

        // Get current cycle metrics if filtered by cycle
        let cycleMetrics = null;
        if (filterCycleId) {
            const cycle = cycles.find((c) => c.id === filterCycleId);
            if (cycle) {
                const cycleDeaths = filteredRecords
                    .filter((r) => r.cycleId === filterCycleId)
                    .reduce((sum, r) => sum + r.deathsCount, 0);
                cycleMetrics = {
                    totalDeaths: cycleDeaths,
                    remainingBirds: calculateRemainingBirds(cycle.initialBirds, cycleDeaths),
                    cycleMortalityPercent: calculateCycleMortalityPercent(cycleDeaths, cycle.initialBirds),
                };
            }
        }

        return {
            totalDeaths,
            avgDailyMortality,
            highMortalityDays,
            cycleMetrics,
        };
    }, [filteredRecords, cycles, filterCycleId, mortalityThreshold]);

    // Cause distribution
    const causeDistribution = useMemo(() => {
        return getCauseDistribution(filteredRecords);
    }, [filteredRecords]);

    // Field mortality summary
    const fieldSummary = useMemo(() => {
        return getFieldMortalitySummary(lossRecords, fields.map((f) => ({ id: f.id, name: f.name, birds: f.birds })));
    }, [lossRecords, fields]);

    // Daily trend data
    const trendData = useMemo(() => {
        return getDailyTrendData(filteredRecords);
    }, [filteredRecords]);

    // Form handlers
    const handleOpenForm = useCallback((record?: LossRecord) => {
        if (record) {
            setEditRecordId(record.id);
            setFormState({
                date: record.date,
                fieldId: record.fieldId,
                cycleId: record.cycleId,
                deathsCount: record.deathsCount.toString(),
                liveBirdsStartOfDay: record.liveBirdsStartOfDay.toString(),
                causeCategory: record.causeCategory,
                causeDetails: record.causeDetails,
                notes: record.notes || "",
            });
        } else {
            setEditRecordId(null);
            setFormState(INITIAL_FORM_STATE);
        }
        setFormErrors([]);
        setShowForm(true);
    }, []);

    const handleCloseForm = useCallback(() => {
        setShowForm(false);
        setEditRecordId(null);
        setFormState(INITIAL_FORM_STATE);
        setFormErrors([]);
    }, []);

    const handleSubmit = useCallback(async (e: React.FormEvent) => {
        e.preventDefault();
        setFormErrors([]);

        const data = {
            date: formState.date,
            fieldId: formState.fieldId,
            fieldName: fields.find((f) => f.id === formState.fieldId)?.name || "",
            cycleId: formState.cycleId,
            cycleName: cycles.find((c) => c.id === formState.cycleId)?.name || "",
            deathsCount: parseInt(formState.deathsCount) || 0,
            liveBirdsStartOfDay: parseInt(formState.liveBirdsStartOfDay) || 0,
            causeCategory: formState.causeCategory as CauseCategory,
            causeDetails: formState.causeDetails,
            notes: formState.notes,
        };

        const errors = validateLossRecord(data);
        if (errors.length > 0) {
            setFormErrors(errors);
            return;
        }

        setSaving(true);
        try {
            if (editRecordId) {
                await updateLossRecord(userId, farmId, editRecordId, data);
            } else {
                await createLossRecord(userId, farmId, data);
            }
            handleCloseForm();
        } catch (error) {
            console.error("Error saving record:", error);
            setFormErrors([{ field: "general", message: "حدث خطأ أثناء الحفظ" }]);
        } finally {
            setSaving(false);
        }
    }, [formState, fields, cycles, editRecordId, userId, farmId, handleCloseForm]);

    const handleDelete = useCallback(async (id: string) => {
        if (!confirm("هل أنت متأكد من حذف هذا السجل؟")) return;
        setDeleting(id);
        try {
            await deleteLossRecord(userId, farmId, id);
        } catch (error) {
            console.error("Error deleting record:", error);
        } finally {
            setDeleting(null);
        }
    }, [userId, farmId]);

    const handleExport = useCallback(() => {
        const csv = exportRecordsToCSV(filteredRecords);
        const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `losses_report_${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
    }, [filteredRecords]);

    const clearFilters = useCallback(() => {
        setFilterCycleId("");
        setFilterFieldId("");
        setFilterCause("");
        setFilterDateFrom("");
        setFilterDateTo("");
    }, []);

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
                                    <Skull size={20} />
                                </div>
                                <div>
                                    <h1 className="text-lg font-bold text-text-primary">إدارة النفوق</h1>
                                    <p className="text-xs text-text-muted">تسجيل وتحليل حالات النافق</p>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <button
                                onClick={handleExport}
                                disabled={filteredRecords.length === 0}
                                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white/5"
                                style={{ color: accent, border: `1px solid ${accent}30` }}
                            >
                                <Download size={16} />
                                تصدير
                            </button>
                            <button
                                onClick={() => handleOpenForm()}
                                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white transition-all hover:opacity-90"
                                style={{ background: accent }}
                            >
                                <Plus size={16} />
                                تسجيل نافق
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                {/* Filters */}
                <section className="mb-6 p-4 rounded-2xl bg-surface border border-border">
                    <div className="flex items-center gap-2 mb-4 text-text-primary">
                        <Filter size={18} style={{ color: accent }} />
                        <span className="font-medium">عوامل التصفية</span>
                        {(filterCycleId || filterFieldId || filterCause || filterDateFrom || filterDateTo) && (
                            <button
                                onClick={clearFilters}
                                className="mr-auto flex items-center gap-1 text-xs text-text-muted hover:text-accent transition-colors"
                            >
                                <RotateCcw size={12} />
                                إعادة ضبط
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                        <div>
                            <label className="block text-xs text-text-muted mb-1.5">الدورة</label>
                            <select
                                value={filterCycleId}
                                onChange={(e) => setFilterCycleId(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            >
                                <option value="">جميع الدورات</option>
                                {cycles.map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs text-text-muted mb-1.5">الحقل</label>
                            <select
                                value={filterFieldId}
                                onChange={(e) => setFilterFieldId(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            >
                                <option value="">جميع الحقول</option>
                                {fields.map((f) => (
                                    <option key={f.id} value={f.id}>{f.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs text-text-muted mb-1.5">سبب النافق</label>
                            <select
                                value={filterCause}
                                onChange={(e) => setFilterCause(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            >
                                <option value="">جميع الأسباب</option>
                                {CAUSE_CATEGORIES.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs text-text-muted mb-1.5">من تاريخ</label>
                            <input
                                type="date"
                                value={filterDateFrom}
                                onChange={(e) => setFilterDateFrom(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            />
                        </div>
                        <div>
                            <label className="block text-xs text-text-muted mb-1.5">إلى تاريخ</label>
                            <input
                                type="date"
                                value={filterDateTo}
                                onChange={(e) => setFilterDateTo(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            />
                        </div>
                    </div>
                </section>

                {/* KPI Cards */}
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">إجمالي النافق</span>
                            <Skull size={16} style={{ color: accent }} />
                        </div>
                        <div className="text-2xl font-bold text-text-primary tabular-nums">
                            {metrics.totalDeaths.toLocaleString()}
                        </div>
                        <div className="text-xs text-text-muted mt-1">طائر</div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">متوسط النفوق اليومي</span>
                            <TrendingUp size={16} style={{ color: accent }} />
                        </div>
                        <div className="text-2xl font-bold text-text-primary tabular-nums">
                            {metrics.avgDailyMortality.toFixed(2)}%
                        </div>
                        <div className="text-xs text-text-muted mt-1">من إجمالي الطيور</div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">أيام تجاوز الحد ({mortalityThreshold}%)</span>
                            <AlertTriangle size={16} className={metrics.highMortalityDays > 0 ? "text-red-500" : ""} style={{ color: metrics.highMortalityDays > 0 ? undefined : accent }} />
                        </div>
                        <div className={`text-2xl font-bold tabular-nums ${metrics.highMortalityDays > 0 ? 'text-red-500' : 'text-text-primary'}`}>
                            {metrics.highMortalityDays}
                        </div>
                        <div className="text-xs text-text-muted mt-1">يوم</div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">نسبة النفوق (الدورة المحددة)</span>
                            <PieChart size={16} style={{ color: accent }} />
                        </div>
                        <div className="text-2xl font-bold text-text-primary tabular-nums">
                            {metrics.cycleMetrics ? `${metrics.cycleMetrics.cycleMortalityPercent.toFixed(2)}%` : "—"}
                        </div>
                        <div className="text-xs text-text-muted mt-1">
                            {metrics.cycleMetrics ? `${metrics.cycleMetrics.remainingBirds.toLocaleString()} طائر متبقي` : "اختر دورة للعرض"}
                        </div>
                    </div>
                </section>

                {/* Tabs */}
                <div className="flex items-center gap-2 mb-4 border-b border-border">
                    {[
                        { id: 'records', label: 'سجلات النفوق', icon: Calendar },
                        { id: 'analysis', label: 'تحليل الدورة', icon: TrendingUp },
                        { id: 'causes', label: 'توزيع الأسباب', icon: PieChart },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as typeof activeTab)}
                            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 ${activeTab === tab.id
                                ? 'text-accent border-accent'
                                : 'text-text-muted border-transparent hover:text-text-primary'
                                }`}
                        >
                            <tab.icon size={16} />
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Tab Content */}
                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="animate-spin" size={32} style={{ color: accent }} />
                    </div>
                ) : (
                    <>
                        {/* Records Tab */}
                        {activeTab === 'records' && (
                            <section className="bg-surface rounded-2xl border border-border overflow-hidden">
                                {filteredRecords.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16 text-center">
                                        <div
                                            className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
                                            style={{ background: `${accent}10` }}
                                        >
                                            <Skull size={32} style={{ color: `${accent}60` }} />
                                        </div>
                                        <h3 className="text-text-primary font-medium mb-1">لا توجد سجلات نفوق</h3>
                                        <p className="text-text-muted text-sm">ابدأ بتسجيل حالات النافوق اليومية</p>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full">
                                            <thead className="bg-bg-primary border-b border-border">
                                                <tr>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">التاريخ</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الحقل / الدورة</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">عدد النافق</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">النسبة اليومية</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">السبب</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">ملاحظات</th>
                                                    <th className="px-4 py-3 text-center text-xs font-medium text-text-muted">إجراءات</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                                {filteredRecords.map((record) => {
                                                    const dailyPercent = calculateDailyMortalityPercent(record.deathsCount, record.liveBirdsStartOfDay);
                                                    const isHigh = isHighMortalityDay(record, mortalityThreshold);
                                                    return (
                                                        <tr key={record.id} className="hover:bg-white/5 transition-colors">
                                                            <td className="px-4 py-3 text-sm text-text-primary">{record.date}</td>
                                                            <td className="px-4 py-3">
                                                                <div className="text-sm text-text-primary">{record.fieldName}</div>
                                                                <div className="text-xs text-text-muted">{record.cycleName}</div>
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-primary tabular-nums">{record.deathsCount}</td>
                                                            <td className="px-4 py-3">
                                                                <span className={`text-sm tabular-nums ${isHigh ? 'text-red-500 font-medium' : 'text-text-primary'}`}>
                                                                    {dailyPercent.toFixed(2)}%
                                                                </span>
                                                                {isHigh && (
                                                                    <AlertTriangle size={14} className="inline mr-1 text-red-500" />
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <span
                                                                    className="inline-flex items-center px-2 py-1 rounded-lg text-xs"
                                                                    style={{ background: `${accent}15`, color: accent }}
                                                                >
                                                                    {record.causeCategory}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-muted max-w-xs truncate">{record.notes || '-'}</td>
                                                            <td className="px-4 py-3">
                                                                <div className="flex items-center justify-center gap-1">
                                                                    <button
                                                                        onClick={() => handleOpenForm(record)}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-text-muted hover:text-accent transition-colors"
                                                                    >
                                                                        <Pencil size={16} />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleDelete(record.id)}
                                                                        disabled={deleting === record.id}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-text-muted hover:text-red-500 transition-colors disabled:opacity-50"
                                                                    >
                                                                        {deleting === record.id ? (
                                                                            <Loader2 size={16} className="animate-spin" />
                                                                        ) : (
                                                                            <Trash2 size={16} />
                                                                        )}
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </section>
                        )}

                        {/* Analysis Tab */}
                        {activeTab === 'analysis' && (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                {/* Trend Chart */}
                                <section className="p-6 rounded-2xl bg-surface border border-border">
                                    <div className="flex items-center gap-2 mb-4">
                                        <TrendingUp size={18} style={{ color: accent }} />
                                        <h3 className="font-medium text-text-primary">اتجاه النفوق اليومي</h3>
                                    </div>
                                    {trendData.length === 0 ? (
                                        <div className="text-center py-8 text-text-muted text-sm">لا توجد بيانات كافية</div>
                                    ) : (
                                        <div className="space-y-2">
                                            {trendData.slice(-10).map((day, index) => (
                                                <div key={index} className="flex items-center gap-3">
                                                    <span className="text-xs text-text-muted w-20">{day.date}</span>
                                                    <div className="flex-1 h-6 bg-bg-primary rounded-lg overflow-hidden">
                                                        <div
                                                            className="h-full rounded-lg transition-all"
                                                            style={{
                                                                width: `${Math.min(day.mortalityPercent * 10, 100)}%`,
                                                                background: day.mortalityPercent > mortalityThreshold ? '#ef4444' : accent,
                                                            }}
                                                        />
                                                    </div>
                                                    <span className="text-xs text-text-primary tabular-nums w-16 text-left">
                                                        {day.mortalityPercent.toFixed(2)}%
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </section>

                                {/* Field Summary */}
                                <section className="p-6 rounded-2xl bg-surface border border-border">
                                    <div className="flex items-center gap-2 mb-4">
                                        <BarChart3 size={18} style={{ color: accent }} />
                                        <h3 className="font-medium text-text-primary">الحقول الأكثر نفوقاً</h3>
                                    </div>
                                    {fieldSummary.length === 0 ? (
                                        <div className="text-center py-8 text-text-muted text-sm">لا توجد بيانات كافية</div>
                                    ) : (
                                        <div className="space-y-3">
                                            {fieldSummary.slice(0, 5).map((field) => (
                                                <div key={field.fieldId} className="flex items-center gap-3">
                                                    <MapPin size={14} className="text-text-muted" />
                                                    <span className="text-sm text-text-primary flex-1">{field.fieldName}</span>
                                                    <span className="text-xs text-text-muted tabular-nums">{field.totalDeaths} طائر</span>
                                                    <span className={`text-xs tabular-nums w-16 text-left ${field.mortalityPercent > 5 ? 'text-red-500' : 'text-text-primary'}`}>
                                                        {field.mortalityPercent.toFixed(2)}%
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {/* Causes Tab */}
                        {activeTab === 'causes' && (
                            <section className="p-6 rounded-2xl bg-surface border border-border">
                                <div className="flex items-center gap-2 mb-6">
                                    <PieChart size={18} style={{ color: accent }} />
                                    <h3 className="font-medium text-text-primary">توزيع أسباب النافق</h3>
                                </div>
                                {causeDistribution.length === 0 ? (
                                    <div className="text-center py-8 text-text-muted text-sm">لا توجد بيانات كافية</div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        <div className="space-y-4">
                                            {causeDistribution.map((item) => (
                                                <div key={item.cause}>
                                                    <div className="flex items-center justify-between mb-1">
                                                        <span className="text-sm text-text-primary">{item.cause}</span>
                                                        <span className="text-xs text-text-muted tabular-nums">
                                                            {item.count} ({item.percentage.toFixed(1)}%)
                                                        </span>
                                                    </div>
                                                    <div className="h-3 bg-bg-primary rounded-lg overflow-hidden">
                                                        <div
                                                            className="h-full rounded-lg transition-all"
                                                            style={{
                                                                width: `${item.percentage}%`,
                                                                background: accent,
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="flex flex-wrap items-center justify-center gap-4">
                                            {causeDistribution.map((item) => (
                                                <div
                                                    key={item.cause}
                                                    className="flex flex-col items-center p-4 rounded-xl bg-bg-primary"
                                                >
                                                    <span className="text-2xl font-bold text-text-primary tabular-nums mb-1">
                                                        {item.count}
                                                    </span>
                                                    <span className="text-xs text-text-muted">{item.cause}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </section>
                        )}
                    </>
                )}
            </main>

            {/* Form Modal */}
            {showForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-border shadow-2xl">
                        {/* Modal Header */}
                        <div className="flex items-center justify-between p-4 border-b border-border">
                            <h2 className="text-lg font-bold text-text-primary">
                                {editRecordId ? 'تعديل سجل نفوق' : 'تسجيل نفوق جديد'}
                            </h2>
                            <button
                                onClick={handleCloseForm}
                                className="p-2 rounded-lg hover:bg-white/5 text-text-muted transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <form onSubmit={handleSubmit} className="p-4 space-y-4">
                            {formErrors.find((e) => e.field === "general") && (
                                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-sm">
                                    {formErrors.find((e) => e.field === "general")?.message}
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">التاريخ *</label>
                                    <input
                                        type="date"
                                        value={formState.date}
                                        onChange={(e) => setFormState((s) => ({ ...s, date: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    />
                                    {formErrors.find((e) => e.field === "date") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "date")?.message}
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">الحقل *</label>
                                    <select
                                        value={formState.fieldId}
                                        onChange={(e) => setFormState((s) => ({ ...s, fieldId: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    >
                                        <option value="">اختر الحقل</option>
                                        {fields.map((f) => (
                                            <option key={f.id} value={f.id}>{f.name}</option>
                                        ))}
                                    </select>
                                    {formErrors.find((e) => e.field === "fieldId") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "fieldId")?.message}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs text-text-muted mb-1.5">الدورة *</label>
                                <select
                                    value={formState.cycleId}
                                    onChange={(e) => setFormState((s) => ({ ...s, cycleId: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                >
                                    <option value="">اختر الدورة</option>
                                    {cycles.map((c) => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                                {formErrors.find((e) => e.field === "cycleId") && (
                                    <span className="text-xs text-red-500 mt-1 block">
                                        {formErrors.find((e) => e.field === "cycleId")?.message}
                                    </span>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">عدد النافق *</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={formState.deathsCount}
                                        onChange={(e) => setFormState((s) => ({ ...s, deathsCount: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50 tabular-nums"
                                        placeholder="0"
                                    />
                                    {formErrors.find((e) => e.field === "deathsCount") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "deathsCount")?.message}
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">الطيور الحية بداية اليوم *</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={formState.liveBirdsStartOfDay}
                                        onChange={(e) => setFormState((s) => ({ ...s, liveBirdsStartOfDay: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50 tabular-nums"
                                        placeholder="0"
                                    />
                                    {formErrors.find((e) => e.field === "liveBirdsStartOfDay") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "liveBirdsStartOfDay")?.message}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Auto-calculated percentage preview */}
                            {formState.deathsCount && formState.liveBirdsStartOfDay && (
                                <div className="p-3 rounded-xl bg-bg-primary border border-border">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs text-text-muted">نسبة النفوق المتوقعة:</span>
                                        <span className="text-sm font-medium text-text-primary tabular-nums">
                                            {calculateDailyMortalityPercent(
                                                parseInt(formState.deathsCount) || 0,
                                                parseInt(formState.liveBirdsStartOfDay) || 0
                                            ).toFixed(2)}%
                                        </span>
                                    </div>
                                </div>
                            )}

                            <div>
                                <label className="block text-xs text-text-muted mb-1.5">سبب النافق *</label>
                                <select
                                    value={formState.causeCategory}
                                    onChange={(e) => setFormState((s) => ({ ...s, causeCategory: e.target.value as CauseCategory }))}
                                    className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                >
                                    <option value="">اختر السبب</option>
                                    {CAUSE_CATEGORIES.map((c) => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                                {formErrors.find((e) => e.field === "causeCategory") && (
                                    <span className="text-xs text-red-500 mt-1 block">
                                        {formErrors.find((e) => e.field === "causeCategory")?.message}
                                    </span>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs text-text-muted mb-1.5">تفاصيل السبب</label>
                                <input
                                    type="text"
                                    value={formState.causeDetails}
                                    onChange={(e) => setFormState((s) => ({ ...s, causeDetails: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    placeholder="مثال: التهاب رئوي حاد"
                                />
                            </div>

                            <div>
                                <label className="block text-xs text-text-muted mb-1.5">ملاحظات</label>
                                <textarea
                                    value={formState.notes}
                                    onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
                                    rows={3}
                                    className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50 resize-none"
                                    placeholder="أي ملاحظات إضافية..."
                                />
                            </div>

                            {/* Modal Footer */}
                            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                                <button
                                    type="button"
                                    onClick={handleCloseForm}
                                    className="px-4 py-2 rounded-xl text-sm font-medium text-text-muted hover:text-text-primary hover:bg-white/5 transition-colors"
                                >
                                    إلغاء
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="flex items-center gap-2 px-6 py-2 rounded-xl text-sm font-medium text-white transition-all hover:opacity-90 disabled:opacity-50"
                                    style={{ background: accent }}
                                >
                                    {saving && <Loader2 size={16} className="animate-spin" />}
                                    {editRecordId ? 'حفظ التعديلات' : 'تسجيل النفوق'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
