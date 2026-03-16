import { useState, useEffect } from 'react';
import { ArrowRight, Plus, X, Bird, Calendar, Tag, MapPin, Loader2 } from 'lucide-react';
import { getCurrentUserId, getCurrentFarmId } from '../../lib/data/auth';
import { subscribeToFields, createField, deleteField } from '../../lib/data/fields';
import type { Field } from '../../lib/data/types';

const EMPTY_FORM = { name: "", birds: "", avgAge: "", breed: "", source: "" };

export function FieldsPage({ onBack }: { onBack: () => void }) {
    const [fields, setFields] = useState<Field[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);

    const accent = "#F28B1A";
    const userId = getCurrentUserId();
    const farmId = getCurrentFarmId();

    // Real-time subscription with auto-retry on error
    useEffect(() => {
        let unsub: (() => void) | null = null;
        let retryTimeout: ReturnType<typeof setTimeout>;
        let retries = 0;
        const MAX_RETRIES = 5;

        function subscribe() {
            unsub = subscribeToFields(
                userId,
                farmId,
                (data) => {
                    setFields(data);
                    setLoading(false);
                    retries = 0; // reset on success
                },
                (err) => {
                    console.error("[FieldsPage] subscription error:", err);
                    setLoading(false);
                    // Auto-retry after delay
                    if (retries < MAX_RETRIES) {
                        retries++;
                        console.log(`[FieldsPage] retrying subscription (${retries}/${MAX_RETRIES})...`);
                        retryTimeout = setTimeout(subscribe, 3000);
                    }
                },
            );
        }

        subscribe();

        return () => {
            unsub?.();
            clearTimeout(retryTimeout);
        };
    }, [userId, farmId]);

    async function handleSave() {
        if (!form.name || !form.birds) return;
        setSaving(true);
        try {
            await createField(userId, farmId, {
                name: form.name,
                birds: Number(form.birds),
                avgAge: Number(form.avgAge) || 0,
                breed: form.breed,
                source: form.source,
            });
            setForm(EMPTY_FORM);
            setShowForm(false);
        } catch (e) {
            console.error("[FieldsPage] save error:", e);
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(fieldId: string) {
        try {
            await deleteField(userId, farmId, fieldId);
        } catch (e) {
            console.error("[FieldsPage] delete error:", e);
        }
    }

    return (
        <div className="min-h-screen font-sans text-text-primary relative" style={{ background: 'linear-gradient(180deg, #0B0C0E 0%, #0F1114 50%, #101316 100%)' }}>
            <div className="fixed inset-0 bg-noise pointer-events-none opacity-30" />

            <div className="relative z-10">
                {/* Page Header */}
                <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/60 border-b border-border/30" style={{ boxShadow: '0 1px 12px rgba(0,0,0,0.25)' }}>
                    <div className="max-w-6xl mx-auto flex items-center justify-between px-6 h-16">
                        <div className="flex items-center gap-3">
                            <button
                                onClick={onBack}
                                className="flex items-center gap-2 h-10 px-4 rounded-xl bg-surfaceElevated/30 border border-border/40 hover:border-accent/30 text-text-muted hover:text-accent transition-all duration-200"
                            >
                                <ArrowRight size={15} />
                                <span className="text-[12px] font-medium">رجوع</span>
                            </button>
                            <h1 className="text-[15px] font-bold text-text-primary">إدارة الحظائر</h1>
                        </div>

                        <button
                            onClick={() => setShowForm(true)}
                            className="flex items-center gap-2 h-10 px-5 rounded-xl text-[13px] font-semibold text-white transition-all duration-200 hover:brightness-110 active:scale-[0.97]"
                            style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)`, boxShadow: `0 4px 14px rgba(242,139,26,0.25)` }}
                        >
                            <Plus size={14} strokeWidth={2.5} />
                            إضافة حظيرة جديدة
                        </button>
                    </div>
                </header>

                {/* Content */}
                <main className="max-w-6xl mx-auto px-6 pt-10 pb-12">
                    <div className="mb-6">
                        <p className="text-[13px] text-text-muted">
                            {loading ? "جاري التحميل..." : `${fields.length} حظائر مسجلة`}
                        </p>
                    </div>

                    {/* Loading state */}
                    {loading && (
                        <div className="flex items-center justify-center py-20">
                            <Loader2 size={28} className="animate-spin text-accent" />
                        </div>
                    )}

                    {/* Empty state */}
                    {!loading && fields.length === 0 && (
                        <div className="bg-surface border border-border/50 text-center py-16" style={{ borderRadius: '14px', boxShadow: 'var(--shadow-card)' }}>
                            <Bird size={40} className="mx-auto text-text-muted mb-4" strokeWidth={1.2} />
                            <p className="text-[15px] text-text-secondary mb-2">لا توجد حظائر مسجلة</p>
                            <p className="text-[12px] text-text-muted mb-6">أضف أول حظيرة للبدء في إدارة المزرعة</p>
                            <button
                                onClick={() => setShowForm(true)}
                                className="inline-flex items-center gap-2 h-9 px-5 rounded-lg text-[12px] font-semibold text-white transition-all duration-200 hover:brightness-110"
                                style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)` }}
                            >
                                <Plus size={14} strokeWidth={2.5} />
                                إضافة حظيرة
                            </button>
                        </div>
                    )}

                    {/* Table */}
                    {!loading && fields.length > 0 && (
                        <div className="bg-surface border border-border/50 overflow-hidden" style={{ borderRadius: '14px', boxShadow: 'var(--shadow-card)' }}>
                            {/* Table Header */}
                            <div className="grid grid-cols-6 gap-4 px-6 py-3 border-b border-border/40 bg-surfaceElevated/30">
                                <span className="text-[11px] font-semibold text-text-muted">اسم الحظيرة</span>
                                <span className="text-[11px] font-semibold text-text-muted">عدد الطيور</span>
                                <span className="text-[11px] font-semibold text-text-muted">متوسط العمر</span>
                                <span className="text-[11px] font-semibold text-text-muted">النوع (السلالة)</span>
                                <span className="text-[11px] font-semibold text-text-muted">المصدر</span>
                                <span className="text-[11px] font-semibold text-text-muted text-center">إجراءات</span>
                            </div>

                            {/* Rows */}
                            {fields.map((field) => (
                                <div
                                    key={field.id}
                                    className="grid grid-cols-6 gap-4 px-6 py-4 border-b border-border/20 last:border-b-0 hover:bg-surfaceElevated/20 transition-colors duration-150"
                                >
                                    <div className="flex items-center gap-2">
                                        <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0" style={{ background: `rgba(242,139,26,0.08)`, color: accent }}>
                                            <Bird size={14} strokeWidth={1.8} />
                                        </div>
                                        <span className="text-[13px] font-semibold text-text-primary">{field.name}</span>
                                    </div>
                                    <span className="text-[13px] text-text-primary tabular-nums self-center">{field.birds.toLocaleString('ar-IQ')}</span>
                                    <div className="flex items-center gap-1.5 self-center">
                                        <Calendar size={12} className="text-text-muted" />
                                        <span className="text-[13px] text-text-secondary tabular-nums">{field.avgAge} يوم</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 self-center">
                                        <Tag size={12} className="text-text-muted" />
                                        <span className="text-[13px] text-text-secondary">{field.breed}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 self-center">
                                        <MapPin size={12} className="text-text-muted" />
                                        <span className="text-[13px] text-text-secondary">{field.source}</span>
                                    </div>
                                    <div className="flex items-center justify-center self-center">
                                        <button
                                            onClick={() => handleDelete(field.id)}
                                            className="text-[11px] text-text-muted hover:text-danger transition-colors px-2 py-1 rounded"
                                        >
                                            حذف
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </main>
            </div>

            {/* ── Add Form Modal ── */}
            {showForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => !saving && setShowForm(false)} />
                    <div className="relative bg-surface border border-border/60 w-full max-w-md mx-4 overflow-hidden" style={{ borderRadius: '14px', boxShadow: 'var(--shadow-elevated)' }}>
                        <div className="flex items-center justify-between px-6 py-4 border-b border-border/40">
                            <h2 className="text-[15px] font-bold text-text-primary">إضافة حظيرة جديدة</h2>
                            <button onClick={() => !saving && setShowForm(false)} className="w-7 h-7 rounded-md bg-surfaceElevated/50 flex items-center justify-center text-text-muted hover:text-text-primary transition-colors">
                                <X size={14} />
                            </button>
                        </div>

                        <div className="px-6 py-5 space-y-4">
                            {([
                                { key: "name", label: "اسم الحظيرة", placeholder: "مثال: حظيرة C-1" },
                                { key: "birds", label: "عدد الطيور", placeholder: "مثال: 12000", type: "number" },
                                { key: "avgAge", label: "العمر (بالأيام)", placeholder: "مثال: 14", type: "number" },
                                { key: "breed", label: "النوع (السلالة)", placeholder: "مثال: كوب 500" },
                                { key: "source", label: "المصدر", placeholder: "مثال: مفقس الرياض" },
                            ] as const).map((f) => (
                                <div key={f.key}>
                                    <label className="block text-[12px] font-medium text-text-muted mb-1.5">{f.label}</label>
                                    <input
                                        type={'type' in f ? f.type : 'text'}
                                        value={form[f.key as keyof typeof form]}
                                        onChange={(e) => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                                        placeholder={f.placeholder}
                                        disabled={saving}
                                        className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:border-accent/50 transition-colors disabled:opacity-50"
                                    />
                                </div>
                            ))}
                        </div>

                        <div className="flex items-center gap-3 px-6 py-4 border-t border-border/40">
                            <button
                                onClick={handleSave}
                                disabled={saving || !form.name || !form.birds}
                                className="flex-1 h-10 rounded-[10px] text-[13px] font-semibold text-white transition-all duration-200 hover:brightness-110 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)`, boxShadow: `0 4px 14px rgba(242,139,26,0.20)` }}
                            >
                                {saving && <Loader2 size={14} className="animate-spin" />}
                                حفظ
                            </button>
                            <button
                                onClick={() => !saving && setShowForm(false)}
                                disabled={saving}
                                className="flex-1 h-10 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] font-medium text-text-secondary hover:text-text-primary hover:border-border transition-all duration-200 disabled:opacity-50"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
