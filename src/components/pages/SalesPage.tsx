import { useState, useEffect } from 'react';
import { ArrowRight, Plus, X, Loader2, Pencil, Trash2, TrendingUp, Scale, FileText, Receipt, Calculator, Bird } from 'lucide-react';
import { getCurrentUserId, getCurrentFarmId } from '../../lib/data/auth';
import { subscribeToFields, type Field } from '../../lib/data/fields';
import {
    subscribeToSales,
    createSale,
    updateSale,
    deleteSale,
    type SaleRecord,
} from '../../lib/data/sales';

const accent = "#F28B1A"; // App-wide Orange

// Form Interface
interface SaleFormState {
    fieldId: string;
    date: string;
    customerName: string;
    customerPhone: string;
    quantity: string;
    totalWeightKg: string;
    pricePerKg: string;
    paymentMethod: 'cash' | 'transfer' | 'credit';
    notes: string;
}

const INITIAL_FORM: SaleFormState = {
    fieldId: "",
    date: new Date().toISOString().slice(0, 10),
    customerName: "",
    customerPhone: "",
    quantity: "",
    totalWeightKg: "",
    pricePerKg: "",
    paymentMethod: 'cash',
    notes: "",
};

export function SalesPage({ onBack }: { onBack: () => void }) {
    const userId = getCurrentUserId();
    const farmId = getCurrentFarmId();

    const [sales, setSales] = useState<SaleRecord[]>([]);
    const [fields, setFields] = useState<Field[]>([]);
    const [loading, setLoading] = useState(true);

    // Form States
    const [showForm, setShowForm] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
    const [form, setForm] = useState<SaleFormState>(INITIAL_FORM);
    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    // Invoice View State
    const [viewInvoice, setViewInvoice] = useState<SaleRecord | null>(null);

    // Data Subscription
    useEffect(() => {
        let loadedSales = false;
        let loadedFields = false;

        const checkLoading = () => {
            if (loadedSales && loadedFields) setLoading(false);
        };

        const unsubSales = subscribeToSales(userId, farmId, (data) => {
            setSales(data);
            loadedSales = true;
            checkLoading();
        }, (error) => {
            console.error("Sales subscription failed:", error);
            loadedSales = true; // Stop loading even if error
            checkLoading();
        });

        const unsubFields = subscribeToFields(userId, farmId, (data) => {
            setFields(data);
            loadedFields = true;
            checkLoading();
        });

        return () => {
            unsubSales();
            unsubFields();
        };
    }, [userId, farmId]);

    // Computed Values
    const totalSalesAmount = sales.reduce((sum, s) => sum + s.totalAmount, 0);
    const totalWeight = sales.reduce((sum, s) => sum + s.totalWeightKg, 0);
    const totalTransactions = sales.length;

    // Derived Form Values
    const calculatedTotal = (Number(form.totalWeightKg) || 0) * (Number(form.pricePerKg) || 0);

    // Handlers
    const openAdd = () => {
        setEditId(null);
        setForm(INITIAL_FORM);
        setFormError(null);
        setShowForm(true);
    };

    const openEdit = (sale: SaleRecord) => {
        setEditId(sale.id);
        setForm({
            fieldId: sale.fieldId || "",
            date: sale.date,
            customerName: sale.customerName,
            customerPhone: sale.customerPhone || "",
            quantity: String(sale.quantity),
            totalWeightKg: String(sale.totalWeightKg),
            pricePerKg: String(sale.pricePerKg),
            paymentMethod: sale.paymentMethod,
            notes: sale.notes || "",
        });
        setFormError(null);
        setShowForm(true);
    };

    const handleSave = async () => {
        if (!form.customerName) { setFormError("الرجاء إدخال اسم العميل"); return; }
        if (!form.quantity || Number(form.quantity) <= 0) { setFormError("العدد يجب أن يكون أكبر من 0"); return; }
        if (!form.totalWeightKg || Number(form.totalWeightKg) <= 0) { setFormError("الوزن يجب أن يكون أكبر من 0"); return; }
        if (!form.pricePerKg || Number(form.pricePerKg) <= 0) { setFormError("السعر يجب أن يكون أكبر من 0"); return; }

        setSaving(true);
        try {
            const fieldName = fields.find(f => f.id === form.fieldId)?.name || "غير محدد";
            const totalAmount = Number(form.totalWeightKg) * Number(form.pricePerKg);

            const data = {
                fieldId: form.fieldId,
                fieldName,
                date: form.date,
                customerName: form.customerName,
                customerPhone: form.customerPhone,
                quantity: Number(form.quantity),
                totalWeightKg: Number(form.totalWeightKg),
                pricePerKg: Number(form.pricePerKg),
                totalAmount,
                paymentMethod: form.paymentMethod,
                notes: form.notes,
            };

            if (editId) {
                await updateSale(userId, farmId, editId, data);
            } else {
                await createSale(userId, farmId, {
                    ...data,
                    invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
                    receiptNumber: `REC-${Date.now().toString().slice(-6)}`,
                });
            }
            setShowForm(false);
            setForm(INITIAL_FORM);
        } catch (e: any) {
            setFormError(e.message || "حدث خطأ أثناء الحفظ");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("هل أنت متأكد من حذف عملية البيع هذه؟")) return;
        try {
            await deleteSale(userId, farmId, id);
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
                            <h1 className="text-[15px] font-bold text-text-primary">إدارة المبيعات</h1>
                        </div>
                        <button onClick={openAdd} className="flex items-center gap-2 h-10 px-5 rounded-xl text-[13px] font-semibold text-white transition-all duration-200 hover:brightness-110 active:scale-[0.97]" style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)`, boxShadow: `0 4px 14px rgba(242,139,26,0.25)` }}>
                            <Plus size={14} strokeWidth={2.5} />
                            إضافة عملية بيع
                        </button>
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
                                    { label: "إجمالي المبيعات", value: `${totalSalesAmount.toLocaleString('ar-IQ')} دينار عراقي`, icon: TrendingUp, color: accent },
                                    { label: "إجمالي الوزن المباع", value: `${totalWeight.toLocaleString('ar-IQ')} كجم`, icon: Scale, color: "#22C55E" },
                                    { label: "عدد العمليات", value: totalTransactions, icon: Receipt, color: "#3B82F6" },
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

                            {/* Sales Table */}
                            <div className="bg-surface border border-border/50 overflow-hidden" style={{ borderRadius: '14px' }}>
                                <div className="grid grid-cols-8 gap-3 px-6 py-3 border-b border-border/40 bg-surfaceElevated/30 text-[11px] font-semibold text-text-muted">
                                    <span>التاريخ</span>
                                    <span className="col-span-2">العميل</span>
                                    <span>العدد / الوزن</span>
                                    <span>السعر</span>
                                    <span>الإجمالي</span>
                                    <span>الدفع</span>
                                    <span className="text-center">إجراءات</span>
                                </div>

                                {sales.length === 0 && (
                                    <div className="py-16 text-center text-text-muted text-[13px]">
                                        <Receipt size={32} className="mx-auto mb-3 opacity-30" />
                                        <p>لا توجد عمليات بيع مسجلة</p>
                                        <button onClick={openAdd} className="mt-2 text-accent hover:underline">أضف أول عملية بيع</button>
                                    </div>
                                )}

                                {sales.map((sale) => (
                                    <div key={sale.id} className="grid grid-cols-8 gap-3 px-6 py-4 border-b border-border/20 items-center hover:bg-surfaceElevated/20 transition-colors">
                                        <span className="text-[13px] tabular-nums text-text-muted">{sale.date}</span>

                                        <div className="col-span-2">
                                            <div className="text-[13px] font-medium text-text-primary">{sale.customerName}</div>
                                            {sale.fieldName && <div className="text-[11px] text-text-muted flex items-center gap-1"><Bird size={10} /> {sale.fieldName}</div>}
                                        </div>

                                        <div className="flex flex-col">
                                            <span className="text-[13px] tabular-nums text-text-primary">{sale.quantity} طير</span>
                                            <span className="text-[11px] tabular-nums text-text-muted">{sale.totalWeightKg} كجم total</span>
                                        </div>

                                        <div className="text-[13px] tabular-nums text-text-muted">
                                            {sale.pricePerKg.toLocaleString('ar-IQ')} د.ع/كجم
                                        </div>

                                        <div className="text-[13px] font-bold tabular-nums text-success">
                                            {sale.totalAmount.toLocaleString('ar-IQ')} د.ع
                                        </div>

                                        <div>
                                            <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-medium border ${sale.paymentMethod === 'cash' ? 'bg-success/10 text-success border-success/20' :
                                                sale.paymentMethod === 'transfer' ? 'bg-info/10 text-info border-info/20' :
                                                    'bg-warning/10 text-warning border-warning/20'
                                                }`}>
                                                {sale.paymentMethod === 'cash' ? 'نقدي' : sale.paymentMethod === 'transfer' ? 'تحويل' : 'مؤجل'}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-center gap-2">
                                            <button onClick={() => setViewInvoice(sale)} title="فاتورة" className="w-8 h-8 rounded-lg bg-surfaceElevated/50 border border-border/30 text-text-muted hover:text-accent hover:border-accent/30 flex items-center justify-center transition-colors">
                                                <FileText size={13} />
                                            </button>
                                            <button onClick={() => openEdit(sale)} className="w-8 h-8 rounded-lg bg-surfaceElevated/50 border border-border/30 text-text-muted hover:text-text-primary hover:border-accent/30 flex items-center justify-center transition-colors">
                                                <Pencil size={13} />
                                            </button>
                                            <button onClick={() => handleDelete(sale.id)} className="w-8 h-8 rounded-lg bg-surfaceElevated/50 border border-border/30 text-text-muted hover:text-danger hover:border-danger/30 flex items-center justify-center transition-colors">
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </main>
            </div>

            {/* ── Add/Edit Modal ── */}
            {showForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => !saving && setShowForm(false)} />
                    <div className="relative bg-surface border border-border/60 w-full max-w-lg overflow-hidden rounded-[14px] shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-border/40">
                            <h2 className="text-[15px] font-bold">{editId ? "تعديل العملية" : "تسجيل عملية بيع جديدة"}</h2>
                            <button onClick={() => !saving && setShowForm(false)} className="w-8 h-8 rounded-lg bg-surfaceElevated hover:bg-surfaceElevated/80 flex items-center justify-center transition-colors">
                                <X size={16} />
                            </button>
                        </div>

                        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                            {formError && (
                                <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-danger/10 border border-danger/20 text-[12px] text-danger font-medium">
                                    {formError}
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">التاريخ</label>
                                    <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent" />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">الحظيرة (مصدر الدجاج)</label>
                                    <select value={form.fieldId} onChange={e => setForm({ ...form, fieldId: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent">
                                        <option value="">اختر الحظيرة...</option>
                                        {fields.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">اسم العميل</label>
                                    <input type="text" value={form.customerName} onChange={e => setForm({ ...form, customerName: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent" placeholder="فلان الفلاني" />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-text-muted mb-1.5">رقم الهاتف (اختياري)</label>
                                    <input type="text" value={form.customerPhone} onChange={e => setForm({ ...form, customerPhone: e.target.value })} className="w-full h-10 px-3 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent" placeholder="05xxxxxxxx" />
                                </div>
                            </div>

                            <div className="p-4 bg-surfaceElevated/30 rounded-xl border border-border/30 space-y-4">
                                <div className="flex items-center gap-2 mb-2 text-accent">
                                    <Calculator size={14} />
                                    <span className="text-[12px] font-bold">تفاصيل البيع والحساب</span>
                                </div>

                                <div className="grid grid-cols-3 gap-3">
                                    <div>
                                        <label className="block text-[11px] text-text-muted mb-1">العدد (طير)</label>
                                        <input type="number" value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-surface border border-border/60 text-[13px] outline-none focus:border-accent tabular-nums" />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] text-text-muted mb-1">الوزن الإجمالي (كجم)</label>
                                        <input type="number" value={form.totalWeightKg} onChange={e => setForm({ ...form, totalWeightKg: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-surface border border-border/60 text-[13px] outline-none focus:border-accent tabular-nums" />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] text-text-muted mb-1">السعر / كجم</label>
                                        <input type="number" value={form.pricePerKg} onChange={e => setForm({ ...form, pricePerKg: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-surface border border-border/60 text-[13px] outline-none focus:border-accent tabular-nums" />
                                    </div>
                                </div>

                                <div className="flex justify-between items-center pt-2 border-t border-border/20">
                                    <span className="text-[12px] font-medium text-text-muted">الإجمالي النهائي:</span>
                                    <span className="text-[18px] font-bold text-success tabular-nums">{calculatedTotal.toLocaleString('ar-IQ')} دينار عراقي</span>
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-text-muted mb-1.5">طريقة الدفع</label>
                                <div className="flex gap-3">
                                    {[
                                        { id: 'cash', label: 'نقدي (Cash)' },
                                        { id: 'transfer', label: 'تحويل بنكي' },
                                        { id: 'credit', label: 'آجل / ذمم' }
                                    ].map(type => (
                                        <label key={type.id} className={`flex-1 cursor-pointer border rounded-lg p-3 text-center transition-all ${form.paymentMethod === type.id
                                            ? 'bg-accent/10 border-accent text-accent font-bold'
                                            : 'border-border/60 text-text-muted hover:border-border'
                                            }`}>
                                            <input type="radio" name="paymentType" className="hidden"
                                                checked={form.paymentMethod === type.id}
                                                onChange={() => setForm({ ...form, paymentMethod: type.id as any })}
                                            />
                                            <span className="text-[12px]">{type.label}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-text-muted mb-1.5">ملاحظات</label>
                                <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} className="w-full h-20 px-3 py-2 rounded-[10px] bg-surfaceElevated/50 border border-border/60 text-[13px] text-text-primary outline-none focus:border-accent resize-none" />
                            </div>

                            <button onClick={handleSave} disabled={saving} className="w-full h-10 rounded-[10px] text-[13px] font-bold text-white flex items-center justify-center gap-2 transition-all hover:brightness-110 active:scale-[0.98]" style={{ background: `linear-gradient(135deg, ${accent}, #E07A10)`, boxShadow: `0 4px 14px rgba(242,139,26,0.2)` }}>
                                {saving ? <Loader2 className="animate-spin" size={16} /> : (editId ? "حفظ التعديلات" : "إتمام العملية")}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Invoice Modal ── */}
            {viewInvoice && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setViewInvoice(null)} />
                    <div className="relative bg-white w-full max-w-sm rounded-xl overflow-hidden shadow-2xl text-black">
                        <div className="p-6 text-center border-b border-gray-100">
                            <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                                <Receipt className="text-black" size={24} />
                            </div>
                            <h2 className="text-xl font-bold mb-1">فاتورة بيع</h2>
                            <p className="text-sm text-gray-500">#{viewInvoice.invoiceNumber}</p>
                        </div>

                        <div className="p-6 space-y-4">
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-500">التاريخ</span>
                                <span className="font-medium">{viewInvoice.date}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-500">العميل</span>
                                <span className="font-medium">{viewInvoice.customerName}</span>
                            </div>
                            <div className="border-t border-dashed border-gray-200 my-4"></div>

                            <div className="space-y-2">
                                <div className="flex justify-between text-sm">
                                    <span className="text-gray-600">الكمية</span>
                                    <span>{viewInvoice.quantity} طير</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-gray-600">الوزن</span>
                                    <span>{viewInvoice.totalWeightKg} كجم</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-gray-600">السعر / كجم</span>
                                    <span>{viewInvoice.pricePerKg.toLocaleString('ar-IQ')} دينار عراقي</span>
                                </div>
                            </div>

                            <div className="border-t border-gray-200 pt-4 mt-4 flex justify-between items-center">
                                <span className="font-bold text-lg">الإجمالي</span>
                                <span className="font-bold text-xl">{viewInvoice.totalAmount.toLocaleString('ar-IQ')} دينار عراقي</span>
                            </div>
                        </div>

                        <div className="bg-gray-50 p-4 flex gap-3">
                            <button className="flex-1 h-10 bg-black text-white rounded-lg font-medium text-sm hover:opacity-90">طباعة</button>
                            <button onClick={() => setViewInvoice(null)} className="flex-1 h-10 bg-white border border-gray-200 text-black rounded-lg font-medium text-sm hover:bg-gray-50">إغلاق</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
