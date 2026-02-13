import { useState, useEffect, useCallback } from 'react';
import { ArrowRight, Syringe, AlertTriangle, Calendar, Plus, X, Loader2, Pencil, Trash2, CheckCircle2, Stethoscope, Bird, Pill } from 'lucide-react';
import { getCurrentUserId, getCurrentFarmId } from '../../lib/data/auth';
import { subscribeToFields, type Field } from '../../lib/data/fields';
import {
    subscribeToVaccineSchedules,
    subscribeToMedicalRecords,
    createVaccineSchedule,
    updateVaccineSchedule,
    deleteVaccineSchedule,
    createMedicalRecord,
    deleteMedicalRecord,
    type VaccineSchedule,
    type MedicalRecord,
} from '../../lib/data/vaccines';

const accent = "#F28B1A"; // App-wide Orange

// Form Interfaces
interface ScheduleFormState {
    fieldId: string;
    vaccineName: string;
    medicine: string;
    dose: string;
    unit: string;
    method: string;
    scheduledDate: string;
    notes: string;
}

interface RecordFormState {
    fieldId: string;
    medicine: string;
    dose: string;
    unit: string;
    administeredDate: string;
    veterinarian: string;
    notes: string;
}

const INITIAL_SCHEDULE_FORM: ScheduleFormState = {
    fieldId: "",
    vaccineName: "",
    medicine: "",
    dose: "",
    unit: "ml",
    method: "ماء الشرب",
    scheduledDate: new Date().toISOString().slice(0, 10),
    notes: "",
};

const INITIAL_RECORD_FORM: RecordFormState = {
    fieldId: "",
    medicine: "",
    dose: "",
    unit: "ml",
    administeredDate: new Date().toISOString().slice(0, 10),
    veterinarian: "",
    notes: "",
};

export function VaccinesPage({ onBack }: { onBack: () => void }) {
    const userId = getCurrentUserId();
    const farmId = getCurrentFarmId();

    const [activeTab, setActiveTab] = useState<'schedule' | 'records'>('schedule');

    // Data States
    const [fields, setFields] = useState<Field[]>([]);
    const [schedules, setSchedules] = useState<VaccineSchedule[]>([]);
    const [records, setRecords] = useState<MedicalRecord[]>([]);

    // Loading States
    const [loadingFields, setLoadingFields] = useState(true);
    const [loadingSchedules, setLoadingSchedules] = useState(true);
    const [loadingRecords, setLoadingRecords] = useState(true);

    const loading = loadingFields || loadingSchedules || loadingRecords;

    // Modals
    const [showScheduleForm, setShowScheduleForm] = useState(false);
    const [showRecordForm, setShowRecordForm] = useState(false);
    const [editScheduleId, setEditScheduleId] = useState<string | null>(null);

    // Forms
    const [scheduleForm, setScheduleForm] = useState<ScheduleFormState>(INITIAL_SCHEDULE_FORM);
    const [recordForm, setRecordForm] = useState<RecordFormState>(INITIAL_RECORD_FORM);

    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    // Initial Data Fetch
    useEffect(() => {
        const unsubFields = subscribeToFields(userId, farmId, (data) => {
            setFields(data);
            setLoadingFields(false);
        });
        const unsubSchedules = subscribeToVaccineSchedules(userId, farmId, (data) => {
            setSchedules(data);
            setLoadingSchedules(false);
        });
        const unsubRecords = subscribeToMedicalRecords(userId, farmId, (data) => {
            setRecords(data);
            setLoadingRecords(false);
        });

        return () => {
            unsubFields();
            unsubSchedules();
            unsubRecords();
        };
    }, [userId, farmId]);

    // Computed Stats
    const totalScheduled = schedules.filter(s => s.status === 'scheduled').length;

    // Overdue: status is scheduled AND date is BEFORE today (ignoring time)
    const todayStr = new Date().toISOString().slice(0, 10);
    const overdue = schedules.filter(s => {
        if (s.status !== 'scheduled') return false;
        return s.scheduledDate < todayStr;
    }).length;

    // This Week: status is scheduled AND date is between today and today+7
    const nextWeekDate = new Date();
    nextWeekDate.setDate(nextWeekDate.getDate() + 7);
    const nextWeekStr = nextWeekDate.toISOString().slice(0, 10);

    const thisWeek = schedules.filter(s => {
        if (s.status !== 'scheduled') return false;
        return s.scheduledDate >= todayStr && s.scheduledDate <= nextWeekStr;
    }).length;

    // Handlers
    const openAddSchedule = useCallback(() => {
        setEditScheduleId(null);
        setScheduleForm(INITIAL_SCHEDULE_FORM);
        setFormError(null);
        setShowScheduleForm(true);
    }, []);

    const openEditSchedule = useCallback((s: VaccineSchedule) => {
        setEditScheduleId(s.id);
        // Explicit mapping to avoid polluting state with partial types
        setScheduleForm({
            fieldId: s.fieldId,
            vaccineName: s.vaccineName,
            medicine: s.medicine,
            dose: String(s.dose),
            unit: s.unit,
            method: s.method,
            scheduledDate: s.scheduledDate,
            notes: s.notes || "",
        });
        setFormError(null);
        setShowScheduleForm(true);
    }, []);

    const handleSaveSchedule = async () => {
        if (!scheduleForm.fieldId) { setFormError("الرجاء اختيار الحظيرة"); return; }
        if (!scheduleForm.vaccineName) { setFormError("الرجاء إدخال اسم اللقاح"); return; }
        if (!scheduleForm.scheduledDate) { setFormError("الرجاء تحديد التاريخ"); return; }

        setSaving(true);
        try {
            const fieldName = fields.find(f => f.id === scheduleForm.fieldId)?.name || "غير محدد";

            // Prepare base data
            const baseData = {
                fieldId: scheduleForm.fieldId,
                fieldName,
                vaccineName: scheduleForm.vaccineName,
                medicine: scheduleForm.medicine,
                dose: Number(scheduleForm.dose) || 0,
                unit: scheduleForm.unit,
                method: scheduleForm.method,
                scheduledDate: scheduleForm.scheduledDate,
                notes: scheduleForm.notes,
            };

            if (editScheduleId) {
                // When editing, do NOT overwrite status unless explicitly handled elsewhere
                // We only update the editable fields.
                await updateVaccineSchedule(userId, farmId, editScheduleId, baseData);
            } else {
                // New schedule defaults to 'scheduled'
                await createVaccineSchedule(userId, farmId, {
                    ...baseData,
                    status: 'scheduled',
                });
            }
            setShowScheduleForm(false);
            setEditScheduleId(null);
            setScheduleForm(INITIAL_SCHEDULE_FORM);
        } catch (e: any) {
            setFormError(e.message || "حدث خطأ غير متوقع");
        } finally {
            setSaving(false);
        }
    };

    const handleSaveRecord = async () => {
        if (!recordForm.fieldId) { setFormError("الرجاء اختيار الحظيرة"); return; }
        if (!recordForm.medicine) { setFormError("الرجاء إدخال اسم الدواء"); return; }

        setSaving(true);
        try {
            const fieldName = fields.find(f => f.id === recordForm.fieldId)?.name || "غير محدد";
            const data = {
                fieldId: recordForm.fieldId,
                fieldName,
                medicine: recordForm.medicine,
                dose: Number(recordForm.dose) || 0,
                unit: recordForm.unit,
                administeredDate: recordForm.administeredDate,
                veterinarian: recordForm.veterinarian,
                notes: recordForm.notes,
            };

            await createMedicalRecord(userId, farmId, data);
            setShowRecordForm(false);
            setRecordForm(INITIAL_RECORD_FORM);
        } catch (e: any) {
            setFormError(e.message || "حدث خطأ غير متوقع");
        } finally {
            setSaving(false);
        }
    };

    const markAsCompleted = async (s: VaccineSchedule) => {
        try {
            await updateVaccineSchedule(userId, farmId, s.id, { status: 'completed' });
        } catch (e) {
            console.error("Failed to mark completed", e);
        }
    };

    const handleDeleteSchedule = async (id: string) => {
        if (!confirm("هل أنت متأكد من حذف هذا الموعد؟")) return;
        try {
            await deleteVaccineSchedule(userId, farmId, id);
        } catch (e) { console.error(e); }
    };

    const handleDeleteRecord = async (id: string) => {
        if (!confirm("هل أنت متأكد من حذف هذا السجل؟")) return;
        try {
            await deleteMedicalRecord(userId, farmId, id);
        } catch (e) { console.error(e); }
    };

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
                            <h1 className="text-[15px] font-bold text-text-primary">إدارة التحصين واللقاحات</h1>
                        </div>
                    </div>
                </header>

                <main className="max-w-6xl mx-auto px-6 pt-10 pb-12">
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
                                    { label: "إجمالي المواعيد القادمة", value: totalScheduled, icon: Calendar, color: accent },
                                    { label: "مواعيد متأخرة", value: overdue, icon: AlertTriangle, color: "#EF4444" },
                                    { label: "مواعيد هذا الأسبوع", value: thisWeek, icon: Syringe, color: accent },
                                ].map((card, i) => (
                                    <div key={i} className="bg-surface border border-border/50 p-5" style={{ borderRadius: '14px', boxShadow: 'var(--shadow-card)' }}>
                                        <div className="flex items-center justify-between mb-3">
                                            <div className="w-8 h-8 rounded-[8px] flex items-center justify-center" style={{ background: `${card.color}15`, color: card.color }}>
                                                <card.icon size={17} strokeWidth={1.8} />
                                            </div>
                                            <span className="text-[10px] text-text-muted font-medium">{card.label}</span>
                                        </div>
                                        <div className="text-[26px] font-bold text-white tabular-nums leading-none">{card.value}</div>
                                    </div>
                                ))}
                            </div>

                            {/* Alert Panel */}
                            {overdue > 0 && (
                                <div className="bg-surface border border-danger/20 p-5 mb-8" style={{ borderRadius: '14px', boxShadow: '0 4px 20px rgba(240,84,84,0.08)' }}>
                                    <div className="flex items-center gap-2 mb-2">
                                        <AlertTriangle size={16} className="text-danger" />
                                        <h2 className="text-[13px] font-bold text-danger">تنبيه حرج: يوجد {overdue} مواعيد تحصين متأخرة</h2>
                                    </div>
                                    <p className="text-[12px] text-danger/80">يرجى مراجعة الجدول واتخاذ الإجراءات اللازمة للحفاظ على صحة القطيع.</p>
                                </div>
                            )}

                            {/* Tabs */}
                            <div className="flex gap-4 border-b border-border/40 mb-6">
                                <button
                                    onClick={() => setActiveTab('schedule')}
                                    className={`pb-3 text-[13px] font-semibold transition-colors ${activeTab === 'schedule' ? `text-[${accent}] border-b-2 border-[${accent}]` : 'text-text-muted'}`}
                                    style={{ color: activeTab === 'schedule' ? accent : undefined, borderColor: activeTab === 'schedule' ? accent : undefined }}
                                >
                                    جدول التحصينات
                                </button>
                                <button
                                    onClick={() => setActiveTab('records')}
                                    className={`pb-3 text-[13px] font-semibold transition-colors ${activeTab === 'records' ? `text-[${accent}] border-b-2 border-[${accent}]` : 'text-text-muted'}`}
                                    style={{ color: activeTab === 'records' ? accent : undefined, borderColor: activeTab === 'records' ? accent : undefined }}
                                >
                                    السجل الطبي
                                </button>
                            </div>

                            {/* Schedule Tab */}
                            {activeTab === 'schedule' && (
                                <div>
                                    <div className="flex justify-between items-center mb-4">
                                        <h2 className="text-[14px] font-bold">جدول التطعيمات المجدولة</h2>
                                        <button
                                            onClick={openAddSchedule}
                                            className="flex items-center gap-2 h-8 px-4 rounded-lg text-[12px] font-semibold text-white transition-all hover:brightness-110"
                                            style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)`, boxShadow: `0 4px 14px rgba(242,139,26,0.25)` }}
                                        >
                                            <Plus size={14} /> إضافة موعد
                                        </button>
                                    </div>

                                    <div className="bg-surface border border-border/50 overflow-hidden" style={{ borderRadius: '14px' }}>
                                        <div className="grid grid-cols-6 gap-3 px-6 py-3 border-b border-border/40 bg-surfaceElevated/30 text-[11px] font-semibold text-text-muted">
                                            <span>الحظيرة</span>
                                            <span>اللقاح / الدواء</span>
                                            <span>الجرعة</span>
                                            <span>التاريخ المحدد</span>
                                            <span>الحالة</span>
                                            <span className="text-center">الإجراءات</span>
                                        </div>

                                        {schedules.length === 0 && (
                                            <div className="py-12 flex flex-col items-center justify-center text-center">
                                                <div className="w-12 h-12 rounded-full bg-surfaceElevated flex items-center justify-center text-text-muted mb-3">
                                                    <Syringe size={20} strokeWidth={1.5} />
                                                </div>
                                                <p className="text-[14px] font-medium text-text-primary mb-1">لا توجد مواعيد تحصين</p>
                                                <p className="text-[12px] text-text-muted mb-4">أضف جدول التحصينات لتنبيهك في الموعد المحدد</p>
                                                <button
                                                    onClick={openAddSchedule}
                                                    className="text-[12px] font-semibold text-accent hover:underline"
                                                >
                                                    + إضافة أول موعد
                                                </button>
                                            </div>
                                        )}

                                        {schedules.map(s => {
                                            const isOverdue = s.status === 'scheduled' && s.scheduledDate < todayStr;
                                            return (
                                                <div key={s.id} className="grid grid-cols-6 gap-3 px-6 py-4 border-b border-border/20 items-center hover:bg-surfaceElevated/20 transition-colors">
                                                    <div className="flex items-center gap-2">
                                                        <Bird size={13} className="text-text-muted" />
                                                        <span className="text-[13px] font-medium">{s.fieldName}</span>
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-[13px] text-text-primary font-medium">{s.vaccineName}</span>
                                                        <span className="text-[11px] text-text-muted">{s.medicine} - {s.method}</span>
                                                    </div>
                                                    <span className="text-[13px] tabular-nums">{s.dose} {s.unit}</span>
                                                    <span className={`text-[13px] tabular-nums ${isOverdue ? 'text-danger font-bold' : ''}`}>
                                                        {s.scheduledDate} {isOverdue && "!"}
                                                    </span>
                                                    <div>
                                                        {s.status === 'completed' ? (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success/10 text-success text-[10px] font-bold border border-success/20">
                                                                <CheckCircle2 size={10} /> تم التحصين
                                                            </span>
                                                        ) : isOverdue ? (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-danger/10 text-danger text-[10px] font-bold border border-danger/20">
                                                                <AlertTriangle size={10} /> متأخر
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-info/10 text-info text-[10px] font-bold border border-info/20">
                                                                <Calendar size={10} /> مجدول
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center justify-center gap-2">
                                                        {s.status === 'scheduled' && (
                                                            <button onClick={() => markAsCompleted(s)} title="تسجيل كـ مكتمل" className="w-8 h-8 rounded-lg bg-success/10 text-success hover:bg-success/20 border border-success/20 flex items-center justify-center transition-colors">
                                                                <CheckCircle2 size={15} />
                                                            </button>
                                                        )}
                                                        <button onClick={() => openEditSchedule(s)} className="w-8 h-8 rounded-lg bg-surfaceElevated/50 border border-border/30 text-text-muted hover:text-text-primary hover:border-accent/30 flex items-center justify-center transition-colors">
                                                            <Pencil size={13} />
                                                        </button>
                                                        <button onClick={() => handleDeleteSchedule(s.id)} className="w-8 h-8 rounded-lg bg-surfaceElevated/50 border border-border/30 text-text-muted hover:text-danger hover:border-danger/30 flex items-center justify-center transition-colors">
                                                            <Trash2 size={13} />
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Medical Records Tab */}
                            {activeTab === 'records' && (
                                <div>
                                    <div className="flex justify-between items-center mb-4">
                                        <h2 className="text-[14px] font-bold">سجل العلاجات والأدوية</h2>
                                        <button
                                            onClick={() => { setShowRecordForm(true); setRecordForm(INITIAL_RECORD_FORM); setFormError(null); }}
                                            className="flex items-center gap-2 h-8 px-4 rounded-lg text-[12px] font-semibold text-white transition-all hover:brightness-110"
                                            style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)`, boxShadow: `0 4px 14px rgba(242,139,26,0.25)` }}
                                        >
                                            <Plus size={14} /> إضافة سجل
                                        </button>
                                    </div>

                                    <div className="space-y-3">
                                        {records.length === 0 && (
                                            <div className="py-16 text-center text-text-muted text-[13px] bg-surface border border-border/50 rounded-[14px]">
                                                <Stethoscope size={24} className="mx-auto mb-3 opacity-50" />
                                                <p>لا توجد سجلات طبية مسجلة</p>
                                                <p className="text-[11px] opacity-70 mt-1">يمكنك تسجيل الأدوية والعلاجات التي تم إعطاؤها للقطيع هنا</p>
                                            </div>
                                        )}
                                        {records.map(r => (
                                            <div key={r.id} className="bg-surface border border-border/50 p-4 rounded-[14px] hover:border-accent/30 transition-colors group">
                                                <div className="flex justify-between items-start">
                                                    <div className="flex gap-4">
                                                        <div className="w-10 h-10 rounded-xl bg-surfaceElevated flex items-center justify-center text-accent shadow-sm">
                                                            <Pill size={18} strokeWidth={1.5} />
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-2 mb-1">
                                                                <h3 className="text-[14px] font-bold text-text-primary">{r.medicine}</h3>
                                                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-surfaceElevated border border-border/40 text-text-muted">{r.fieldName}</span>
                                                            </div>
                                                            <p className="text-[12px] text-text-muted">
                                                                الجرعة: <span className="text-text-primary font-medium tabular-nums">{r.dose} {r.unit}</span> {' • '}
                                                                بواسطة: <span className="text-text-primary">{r.veterinarian || "غير محدد"}</span>
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="text-left">
                                                        <div className="text-[12px] tabular-nums font-semibold text-text-secondary mb-1 bg-surfaceElevated/50 px-2 py-1 rounded-md border border-border/30">
                                                            {r.administeredDate}
                                                        </div>
                                                    </div>
                                                </div>
                                                {r.notes && (
                                                    <div className="mt-3 text-[12px] text-text-secondary bg-surfaceElevated/30 p-2.5 rounded-lg border border-border/20 flex gap-2">
                                                        <span className="text-accent text-[10px] font-bold uppercase tracking-wider shrink-0 mt-0.5">ملاحظات</span>
                                                        {r.notes}
                                                    </div>
                                                )}
                                                <div className="mt-3 pt-3 border-t border-border/20 flex justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <button onClick={() => handleDeleteRecord(r.id)} className="flex items-center gap-1 text-[11px] text-danger hover:underline">
                                                        <Trash2 size={11} /> حذف السجل
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                        </>
                    )}
                </main>
            </div>

            {/* ── Schedule Modal ── */}
            {showScheduleForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => !saving && setShowScheduleForm(false)} />
                    <div className="relative bg-surface border border-border/60 w-full max-w-md overflow-hidden rounded-[14px] shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-border/40">
                            <h2 className="text-[15px] font-bold">{editScheduleId ? "تعديل الموعد" : "إضافة موعد تحصين"}</h2>
                            <button onClick={() => !saving && setShowScheduleForm(false)} className="w-8 h-8 rounded-lg bg-surfaceElevated hover:bg-surfaceElevated/80 flex items-center justify-center transition-colors">
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                            {formError && (
                                <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-danger/10 border border-danger/20 text-[12px] text-danger font-medium leading-relaxed">
                                    <AlertTriangle size={14} className="shrink-0" /> {formError}
                                </div>
                            )}

                            <div>
                                <label className="block text-[11px] font-semibold text-text-muted mb-1.5">الحظيرة</label>
                                <div className="relative">
                                    <select
                                        value={scheduleForm.fieldId}
                                        onChange={e => setScheduleForm({ ...scheduleForm, fieldId: e.target.value })}
                                        className="w-full h-10 px-3 pl-8 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent appearance-none"
                                    >
                                        <option value="">اختر الحظيرة...</option>
                                        {fields.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                                    </select>
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-text-muted">
                                        <Bird size={14} />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-4 pt-2 border-t border-border/20">
                                <div>
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">اسم اللقاح (المرض)</label>
                                    <input type="text" value={scheduleForm.vaccineName} onChange={e => setScheduleForm({ ...scheduleForm, vaccineName: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent placeholder:text-text-muted/50" placeholder="مثال: نيوكاسل، جمبورو" />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">المادة / الدواء المستخدم</label>
                                    <input type="text" value={scheduleForm.medicine} onChange={e => setScheduleForm({ ...scheduleForm, medicine: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent placeholder:text-text-muted/50" placeholder="اسم اللقاح التجاري" />
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-3">
                                <div className="col-span-1">
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">الجرعة</label>
                                    <input type="number" value={scheduleForm.dose} onChange={e => setScheduleForm({ ...scheduleForm, dose: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent tabular-nums" placeholder="0" />
                                </div>
                                <div className="col-span-1">
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">الوحدة</label>
                                    <select value={scheduleForm.unit} onChange={e => setScheduleForm({ ...scheduleForm, unit: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent">
                                        <option value="ml">مل (ml)</option>
                                        <option value="g">جم (g)</option>
                                        <option value="dose">جرعة</option>
                                        <option value="ampoule">أمبولة</option>
                                    </select>
                                </div>
                                <div className="col-span-1">
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">الطريقة</label>
                                    <select value={scheduleForm.method} onChange={e => setScheduleForm({ ...scheduleForm, method: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent">
                                        <option value="ماء الشرب">ماء الشرب</option>
                                        <option value="رش">رش</option>
                                        <option value="حقن">حقن</option>
                                        <option value="تقطير">تقطير</option>
                                        <option value="علف">مع العلف</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-text-muted mb-1.5">تاريخ الاستحقاق</label>
                                <input type="date" value={scheduleForm.scheduledDate} onChange={e => setScheduleForm({ ...scheduleForm, scheduledDate: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent" />
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-text-muted mb-1.5">ملاحظات إضافية (اختياري)</label>
                                <textarea value={scheduleForm.notes} onChange={e => setScheduleForm({ ...scheduleForm, notes: e.target.value })} className="w-full h-20 px-3 py-2 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent resize-none placeholder:text-text-muted/50" placeholder="أي تعليمات خاصة بالتحصين..." />
                            </div>

                            <div className="pt-2">
                                <button onClick={handleSaveSchedule} disabled={saving} className="w-full h-10 rounded-[10px] text-[13px] font-bold text-white flex items-center justify-center gap-2 transition-all hover:brightness-110 active:scale-[0.98]" style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)`, boxShadow: `0 4px 14px rgba(242,139,26,0.2)` }}>
                                    {saving ? <Loader2 className="animate-spin" size={16} /> : (editScheduleId ? "حفظ التعديلات" : "إضافة الموعد")}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Record Modal ── */}
            {showRecordForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => !saving && setShowRecordForm(false)} />
                    <div className="relative bg-surface border border-border/60 w-full max-w-md overflow-hidden rounded-[14px] shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-border/40">
                            <h2 className="text-[15px] font-bold">إضافة سجل طبي / علاجي</h2>
                            <button onClick={() => !saving && setShowRecordForm(false)} className="w-8 h-8 rounded-lg bg-surfaceElevated hover:bg-surfaceElevated/80 flex items-center justify-center transition-colors">
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                            {formError && (
                                <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-danger/10 border border-danger/20 text-[12px] text-danger font-medium leading-relaxed">
                                    <AlertTriangle size={14} className="shrink-0" /> {formError}
                                </div>
                            )}

                            <div>
                                <label className="block text-[11px] font-semibold text-text-muted mb-1.5">الحظيرة</label>
                                <div className="relative">
                                    <select
                                        value={recordForm.fieldId}
                                        onChange={e => setRecordForm({ ...recordForm, fieldId: e.target.value })}
                                        className="w-full h-10 px-3 pl-8 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent appearance-none"
                                    >
                                        <option value="">اختر الحظيرة...</option>
                                        {fields.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                                    </select>
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-text-muted">
                                        <Bird size={14} />
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-text-muted mb-1.5">اسم الدواء / الإجراء الطبي</label>
                                <input type="text" value={recordForm.medicine} onChange={e => setRecordForm({ ...recordForm, medicine: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent placeholder:text-text-muted/50" placeholder="مثال: مضاد حيوي (Enrofloxacin)" />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">الجرعة المعطاة</label>
                                    <input type="number" value={recordForm.dose} onChange={e => setRecordForm({ ...recordForm, dose: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent tabular-nums" />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">الوحدة</label>
                                    <select value={recordForm.unit} onChange={e => setRecordForm({ ...recordForm, unit: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent">
                                        <option value="ml">مل (ml)</option>
                                        <option value="g">جم (g)</option>
                                        <option value="dose">جرعة</option>
                                        <option value="ampoule">أمبولة</option>
                                        <option value="mg">ملجم (mg)</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">تاريخ الإعطاء</label>
                                    <input type="date" value={recordForm.administeredDate} onChange={e => setRecordForm({ ...recordForm, administeredDate: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent" />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">المُشرف / الطبيب</label>
                                    <input type="text" value={recordForm.veterinarian} onChange={e => setRecordForm({ ...recordForm, veterinarian: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent" placeholder="اسم المسؤول" />
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-text-muted mb-1.5">ملاحظات (الأعراض، النتيجة...)</label>
                                <textarea value={recordForm.notes} onChange={e => setRecordForm({ ...recordForm, notes: e.target.value })} className="w-full h-20 px-3 py-2 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent resize-none placeholder:text-text-muted/50" />
                            </div>

                            <div className="pt-2">
                                <button onClick={handleSaveRecord} disabled={saving} className="w-full h-10 rounded-[10px] text-[13px] font-bold text-white flex items-center justify-center gap-2 transition-all hover:brightness-110 active:scale-[0.98]" style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)`, boxShadow: `0 4px 14px rgba(242,139,26,0.2)` }}>
                                    {saving ? <Loader2 className="animate-spin" size={16} /> : "تسجيل في السجل الطبي"}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
