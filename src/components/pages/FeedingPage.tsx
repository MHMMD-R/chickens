import { useState, useEffect, useCallback } from 'react';
import { ArrowRight, Wheat, AlertTriangle, TrendingUp, TrendingDown, Plus, X, Loader2, Pencil, Trash2, Minus } from 'lucide-react';
import { getCurrentUserId, getCurrentFarmId } from '../../lib/data/auth';
import {
    subscribeToFeedRecords,
    createFeedRecord,
    updateFeedRecord,
    deleteFeedRecord,
    type FeedRecord,
} from '../../lib/data/feeding';

const accent = "#F28B1A";
const ALERT_THRESHOLD = 15; // ±15%

interface FormState {
    fieldName: string;
    todayKg: string;
    yesterdayKg: string;
    date: string;
}

const EMPTY_FORM: FormState = {
    fieldName: "",
    todayKg: "",
    yesterdayKg: "",
    date: new Date().toISOString().slice(0, 10),
};

function validate(form: FormState): string | null {
    if (!form.fieldName.trim()) return "اسم الحظيرة مطلوب";
    if (!form.todayKg || Number(form.todayKg) < 0) return "كمية العلف اليومية يجب أن تكون رقم موجب";
    if (!form.yesterdayKg || Number(form.yesterdayKg) < 0) return "كمية الأمس يجب أن تكون رقم موجب";
    if (!form.date) return "التاريخ مطلوب";
    return null;
}

interface ComputedRow extends FeedRecord {
    diffVsAvg: number;
    pctVsAvg: number;
    changeFromYesterday: number;
    pctChange: number;
    isAlert: boolean;
}

function computeStats(records: FeedRecord[]) {
    if (records.length === 0) return { totalToday: 0, avg: 0, rows: [] as ComputedRow[], alerts: [] as ComputedRow[] };

    const totalToday = records.reduce((s, r) => s + r.todayKg, 0);
    const avg = totalToday / records.length;

    const rows: ComputedRow[] = records.map((r) => {
        const diffVsAvg = r.todayKg - avg;
        const pctVsAvg = avg > 0 ? (diffVsAvg / avg) * 100 : 0;
        const changeFromYesterday = r.todayKg - r.yesterdayKg;
        const pctChange = r.yesterdayKg > 0 ? (changeFromYesterday / r.yesterdayKg) * 100 : 0;
        const isAlert = Math.abs(pctChange) >= ALERT_THRESHOLD;
        return { ...r, diffVsAvg, pctVsAvg, changeFromYesterday, pctChange, isAlert };
    });

    const alerts = rows.filter((r) => r.isAlert);
    return { totalToday, avg, rows, alerts };
}

export function FeedingPage({ onBack }: { onBack: () => void }) {
    const [records, setRecords] = useState<FeedRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
    const [form, setForm] = useState<FormState>(EMPTY_FORM);
    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const userId = getCurrentUserId();
    const farmId = getCurrentFarmId();

    // Real-time subscription with auto-retry
    useEffect(() => {
        let unsub: (() => void) | null = null;
        let retryTimeout: ReturnType<typeof setTimeout>;
        let retries = 0;

        function subscribe() {
            unsub = subscribeToFeedRecords(
                userId, farmId,
                (data) => { setRecords(data); setLoading(false); retries = 0; },
                (err) => {
                    console.error("[FeedingPage] sub error:", err);
                    setLoading(false);
                    if (retries < 5) { retries++; retryTimeout = setTimeout(subscribe, 3000); }
                },
            );
        }
        subscribe();
        return () => { unsub?.(); clearTimeout(retryTimeout); };
    }, [userId, farmId]);

    const openAdd = useCallback(() => {
        setEditId(null);
        setForm(EMPTY_FORM);
        setFormError(null);
        setShowForm(true);
    }, []);

    const openEdit = useCallback((rec: FeedRecord) => {
        setEditId(rec.id);
        setForm({
            fieldName: rec.fieldName,
            todayKg: String(rec.todayKg),
            yesterdayKg: String(rec.yesterdayKg),
            date: rec.date,
        });
        setFormError(null);
        setShowForm(true);
    }, []);

    async function handleSave() {
        const err = validate(form);
        if (err) { setFormError(err); return; }
        setSaving(true);
        setFormError(null);
        try {
            const data = {
                fieldName: form.fieldName.trim(),
                todayKg: Number(form.todayKg),
                yesterdayKg: Number(form.yesterdayKg),
                date: form.date,
            };
            if (editId) {
                await updateFeedRecord(userId, farmId, editId, data);
            } else {
                await createFeedRecord(userId, farmId, data);
            }
            setShowForm(false);
            setForm(EMPTY_FORM);
            setEditId(null);
        } catch (e: any) {
            setFormError(e.message || "حدث خطأ أثناء الحفظ");
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(id: string) {
        try { await deleteFeedRecord(userId, farmId, id); } catch (e) { console.error(e); }
    }

    const { totalToday, avg, rows, alerts } = computeStats(records);

    return (
        <div className="min-h-screen font-sans text-text-primary relative" style={{ background: 'linear-gradient(180deg, #0B0C0E 0%, #0F1114 50%, #101316 100%)' }}>
            <div className="fixed inset-0 bg-noise pointer-events-none opacity-30" />

            <div className="relative z-10">
                {/* Header */}
                <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/60 border-b border-border/30" style={{ boxShadow: '0 1px 12px rgba(0,0,0,0.25)' }}>
                    <div className="max-w-6xl mx-auto flex items-center justify-between px-6 h-16">
                        <div className="flex items-center gap-3">
                            <button onClick={onBack} className="flex items-center gap-2 h-10 px-4 rounded-xl bg-surfaceElevated/30 border border-border/40 hover:border-accent/30 text-text-muted hover:text-accent transition-all duration-200">
                                <ArrowRight size={15} />
                                <span className="text-[12px] font-medium">رجوع</span>
                            </button>
                            <h1 className="text-[15px] font-bold text-text-primary">إدارة التغذية</h1>
                        </div>
                        <button onClick={openAdd} className="flex items-center gap-2 h-10 px-5 rounded-xl text-[13px] font-semibold text-white transition-all duration-200 hover:brightness-110 active:scale-[0.97]" style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)`, boxShadow: `0 4px 14px rgba(242,139,26,0.25)` }}>
                            <Plus size={14} strokeWidth={2.5} />
                            إضافة سجل تغذية
                        </button>
                    </div>
                </header>

                <main className="max-w-6xl mx-auto px-6 pt-10 pb-12">

                    {/* Loading */}
                    {loading && (
                        <div className="flex items-center justify-center py-20">
                            <Loader2 size={28} className="animate-spin text-accent" />
                        </div>
                    )}

                    {!loading && (
                        <>
                            {/* Summary Cards */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
                                {[
                                    { label: "متوسط الاستهلاك اليومي", value: records.length > 0 ? `${avg.toFixed(0)} كجم` : "—", icon: Wheat },
                                    { label: "إجمالي الاستهلاك اليومي", value: records.length > 0 ? `${totalToday.toLocaleString('ar-SA')} كجم` : "—", icon: TrendingUp },
                                    { label: "عدد الحظائر", value: `${records.length}`, icon: Minus },
                                ].map((card, i) => (
                                    <div key={i} className="bg-surface border border-border/50 p-5" style={{ borderRadius: '14px', boxShadow: 'var(--shadow-card)' }}>
                                        <div className="flex items-center justify-between mb-3">
                                            <div className="w-8 h-8 rounded-[8px] flex items-center justify-center" style={{ background: 'rgba(242,139,26,0.08)', color: accent }}>
                                                <card.icon size={17} strokeWidth={1.8} />
                                            </div>
                                            <span className="text-[10px] text-text-muted font-medium">{card.label}</span>
                                        </div>
                                        <div className="text-[26px] font-bold text-white tabular-nums leading-none">{card.value}</div>
                                    </div>
                                ))}
                            </div>

                            {/* Alerts Panel */}
                            {alerts.length > 0 && (
                                <div className="bg-surface border border-danger/20 p-5 mb-8" style={{ borderRadius: '14px', boxShadow: '0 4px 20px rgba(240,84,84,0.08)' }}>
                                    <div className="flex items-center gap-2 mb-4">
                                        <AlertTriangle size={16} className="text-danger" />
                                        <h2 className="text-[13px] font-bold text-danger">تنبيهات الاستهلاك ({alerts.length})</h2>
                                    </div>
                                    <div className="space-y-2">
                                        {alerts.map((a) => (
                                            <div key={a.id} className="flex items-center gap-3 px-4 py-2.5 rounded-lg bg-danger/5 border border-danger/10">
                                                <span className="text-[13px] font-semibold text-text-primary flex-1">{a.fieldName}</span>
                                                <span className="text-[12px] text-danger tabular-nums font-medium">
                                                    {a.pctChange > 0 ? "+" : ""}{a.pctChange.toFixed(1)}% مقارنة بالأمس
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Empty state */}
                            {records.length === 0 && (
                                <div className="bg-surface border border-border/50 text-center py-16" style={{ borderRadius: '14px', boxShadow: 'var(--shadow-card)' }}>
                                    <Wheat size={40} className="mx-auto text-text-muted mb-4" strokeWidth={1.2} />
                                    <p className="text-[15px] text-text-secondary mb-2">لا توجد سجلات تغذية</p>
                                    <p className="text-[12px] text-text-muted mb-6">أضف أول سجل لبدء تتبع استهلاك العلف</p>
                                    <button onClick={openAdd} className="inline-flex items-center gap-2 h-9 px-5 rounded-lg text-[12px] font-semibold text-white hover:brightness-110" style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)` }}>
                                        <Plus size={14} strokeWidth={2.5} />
                                        إضافة سجل
                                    </button>
                                </div>
                            )}

                            {/* Table */}
                            {rows.length > 0 && (
                                <>
                                    <div className="flex items-center gap-3 mb-5">
                                        <h2 className="text-[12px] font-semibold text-text-muted tracking-wide">تفاصيل الاستهلاك</h2>
                                        <div className="h-px flex-1 bg-border/40" />
                                    </div>

                                    <div className="bg-surface border border-border/50 overflow-hidden" style={{ borderRadius: '14px', boxShadow: 'var(--shadow-card)' }}>
                                        <div className="grid grid-cols-7 gap-3 px-6 py-3 border-b border-border/40 bg-surfaceElevated/30">
                                            <span className="text-[11px] font-semibold text-text-muted">اسم الحظيرة</span>
                                            <span className="text-[11px] font-semibold text-text-muted">اليوم (كجم)</span>
                                            <span className="text-[11px] font-semibold text-text-muted">الأمس (كجم)</span>
                                            <span className="text-[11px] font-semibold text-text-muted">مقارنة المتوسط</span>
                                            <span className="text-[11px] font-semibold text-text-muted">تغير اليوم</span>
                                            <span className="text-[11px] font-semibold text-text-muted text-center">الحالة</span>
                                            <span className="text-[11px] font-semibold text-text-muted text-center">إجراءات</span>
                                        </div>

                                        {rows.map((row) => (
                                            <div key={row.id} className="grid grid-cols-7 gap-3 px-6 py-4 border-b border-border/20 last:border-b-0 hover:bg-surfaceElevated/20 transition-colors duration-150 items-center">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0" style={{ background: 'rgba(242,139,26,0.08)', color: accent }}>
                                                        <Wheat size={14} strokeWidth={1.8} />
                                                    </div>
                                                    <span className="text-[13px] font-semibold text-text-primary truncate">{row.fieldName}</span>
                                                </div>
                                                <span className="text-[13px] text-text-primary tabular-nums font-medium">{row.todayKg} كجم</span>
                                                <span className="text-[13px] text-text-muted tabular-nums">{row.yesterdayKg} كجم</span>
                                                <div className="flex items-center gap-1">
                                                    {row.diffVsAvg >= 0 ? <TrendingUp size={13} style={{ color: accent }} /> : <TrendingDown size={13} className="text-info" />}
                                                    <span className="text-[12px] tabular-nums" style={{ color: row.diffVsAvg >= 0 ? accent : '#5B9CF6' }}>
                                                        {row.pctVsAvg > 0 ? "+" : ""}{row.pctVsAvg.toFixed(1)}%
                                                    </span>
                                                </div>
                                                <span className="text-[12px] tabular-nums" style={{ color: row.isAlert ? '#F05454' : row.changeFromYesterday >= 0 ? '#26C281' : '#9AA4AF' }}>
                                                    {row.changeFromYesterday >= 0 ? "+" : ""}{row.changeFromYesterday} كجم ({row.pctChange >= 0 ? "+" : ""}{row.pctChange.toFixed(1)}%)
                                                </span>
                                                <div className="flex items-center justify-center">
                                                    {row.isAlert ? (
                                                        <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-[10px] font-bold bg-danger/10 text-danger border border-danger/20">
                                                            <AlertTriangle size={10} /> تنبيه
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center h-6 px-2.5 rounded-full text-[10px] font-bold bg-success/10 text-success border border-success/20">طبيعي</span>
                                                    )}
                                                </div>
                                                <div className="flex items-center justify-center gap-1">
                                                    <button onClick={() => openEdit(row)} className="w-7 h-7 rounded-md bg-surfaceElevated/40 border border-border/30 flex items-center justify-center text-text-muted hover:text-accent hover:border-accent/30 transition-all">
                                                        <Pencil size={12} />
                                                    </button>
                                                    <button onClick={() => handleDelete(row.id)} className="w-7 h-7 rounded-md bg-surfaceElevated/40 border border-border/30 flex items-center justify-center text-text-muted hover:text-danger hover:border-danger/30 transition-all">
                                                        <Trash2 size={12} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            )}
                        </>
                    )}
                </main>
            </div>

            {/* ── Add / Edit Modal ── */}
            {showForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => !saving && setShowForm(false)} />
                    <div className="relative bg-surface border border-border/60 w-full max-w-md mx-4 overflow-hidden" style={{ borderRadius: '14px', boxShadow: 'var(--shadow-elevated)' }}>
                        <div className="flex items-center justify-between px-6 py-4 border-b border-border/40">
                            <h2 className="text-[15px] font-bold text-text-primary">{editId ? "تعديل سجل التغذية" : "إضافة سجل تغذية"}</h2>
                            <button onClick={() => !saving && setShowForm(false)} className="w-7 h-7 rounded-md bg-surfaceElevated/50 flex items-center justify-center text-text-muted hover:text-text-primary transition-colors">
                                <X size={14} />
                            </button>
                        </div>

                        <div className="px-6 py-5 space-y-4">
                            {formError && (
                                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-danger/10 border border-danger/20 text-[12px] text-danger font-medium">
                                    <AlertTriangle size={13} /> {formError}
                                </div>
                            )}
                            {([
                                { key: "fieldName", label: "اسم الحظيرة", placeholder: "مثال: حظيرة A-1", type: "text" },
                                { key: "todayKg", label: "كمية العلف اليومية (كجم)", placeholder: "مثال: 625", type: "number" },
                                { key: "yesterdayKg", label: "كمية العلف بالأمس (كجم)", placeholder: "مثال: 600", type: "number" },
                                { key: "date", label: "التاريخ", placeholder: "", type: "date" },
                            ] as const).map((f) => (
                                <div key={f.key}>
                                    <label className="block text-[12px] font-medium text-text-muted mb-1.5">{f.label}</label>
                                    <input
                                        type={f.type}
                                        value={form[f.key as keyof FormState]}
                                        onChange={(e) => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                                        placeholder={f.placeholder}
                                        disabled={saving}
                                        min={f.type === "number" ? "0" : undefined}
                                        className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:border-accent/50 transition-colors disabled:opacity-50"
                                    />
                                </div>
                            ))}
                        </div>

                        <div className="flex items-center gap-3 px-6 py-4 border-t border-border/40">
                            <button onClick={handleSave} disabled={saving} className="flex-1 h-10 rounded-[10px] text-[13px] font-semibold text-white transition-all duration-200 hover:brightness-110 active:scale-[0.97] disabled:opacity-50 flex items-center justify-center gap-2" style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)`, boxShadow: `0 4px 14px rgba(242,139,26,0.20)` }}>
                                {saving && <Loader2 size={14} className="animate-spin" />}
                                {editId ? "تحديث" : "حفظ"}
                            </button>
                            <button onClick={() => !saving && setShowForm(false)} disabled={saving} className="flex-1 h-10 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] font-medium text-text-secondary hover:text-text-primary hover:border-border transition-all duration-200 disabled:opacity-50">
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
