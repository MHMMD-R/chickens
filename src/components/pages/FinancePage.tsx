import { useState, useEffect, useMemo, useCallback } from 'react';
import {
    ArrowRight,
    Wallet,
    Plus,
    X,
    Loader2,
    Pencil,
    Trash2,
    TrendingUp,
    TrendingDown,
    BarChart3,
    Download,
    Filter,
    RotateCcw,
    DollarSign,
    ArrowUpCircle,
    ArrowDownCircle,
    AlertCircle,
    Receipt,
} from 'lucide-react';
import { getCurrentUserId, getCurrentFarmId } from '../../lib/data/auth';
import { subscribeToFields, type Field } from '../../lib/data/fields';
import {
    subscribeToFinanceTransactions,
    createFinanceTransaction,
    updateFinanceTransaction,
    deleteFinanceTransaction,
    calculateCycleFinancialSummary,
    getMonthlyReport,
    getYearlyReport,
    getDebtEntries,
    getDebtSummary,
    exportTransactionsToCSV,
    exportMonthlyReportToCSV,
    exportYearlyReportToCSV,
    validateFinanceTransaction,
    formatCurrency,
    EXPENSE_CATEGORIES,
    TRANSACTION_TYPES,
    PAYMENT_METHODS,
    type FinanceTransaction,
    type TransactionType,
    type ExpenseCategory,
    type PaymentMethod,
    type ValidationError,
} from '../../lib/data/finance';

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

interface TransactionFormState {
    date: string;
    cycleId: string;
    fieldId: string;
    type: TransactionType | "";
    category: ExpenseCategory | "";
    amount: string;
    paymentMethod: PaymentMethod | "";
    description: string;
    debtParty: string;
    relatedDebtId: string;
    notes: string;
}

const INITIAL_FORM_STATE: TransactionFormState = {
    date: new Date().toISOString().slice(0, 10),
    cycleId: "",
    fieldId: "",
    type: "",
    category: "",
    amount: "",
    paymentMethod: "",
    description: "",
    debtParty: "",
    relatedDebtId: "",
    notes: "",
};

// ─── Components ──────────────────────────────────────────────────────

export function FinancePage({ onBack }: { onBack: () => void }) {
    const userId = getCurrentUserId();
    const farmId = getCurrentFarmId();

    // Data states
    const [fields, setFields] = useState<Field[]>([]);
    const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
    const [cycles, setCycles] = useState<Cycle[]>([]);

    // Loading states
    const [loadingFields, setLoadingFields] = useState(true);
    const [loadingTransactions, setLoadingTransactions] = useState(true);
    const loading = loadingFields || loadingTransactions;

    // Filters
    const [filterCycleId, setFilterCycleId] = useState<string>("");
    const [filterFieldId, setFilterFieldId] = useState<string>("");
    const [filterType, setFilterType] = useState<string>("");
    const [filterCategory, setFilterCategory] = useState<string>("");
    const [filterDateFrom, setFilterDateFrom] = useState<string>("");
    const [filterDateTo, setFilterDateTo] = useState<string>("");

    // Report filters
    const [reportYear, setReportYear] = useState<number>(new Date().getFullYear());
    const [reportMonth, setReportMonth] = useState<number>(new Date().getMonth() + 1);

    // Modal states
    const [showForm, setShowForm] = useState(false);
    const [editTransactionId, setEditTransactionId] = useState<string | null>(null);
    const [formState, setFormState] = useState<TransactionFormState>(INITIAL_FORM_STATE);
    const [formErrors, setFormErrors] = useState<ValidationError[]>([]);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState<string | null>(null);

    // Active tab
    const [activeTab, setActiveTab] = useState<'transactions' | 'debts' | 'reports'>('transactions');
    const [reportTab, setReportTab] = useState<'monthly' | 'yearly'>('monthly');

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

        const unsubTransactions = subscribeToFinanceTransactions(userId, farmId, (data) => {
            setTransactions(data);
            setLoadingTransactions(false);
        });

        return () => {
            unsubFields();
            unsubTransactions();
        };
    }, [userId, farmId]);

    // Filtered transactions
    const filteredTransactions = useMemo(() => {
        return transactions.filter((t) => {
            if (filterCycleId && t.cycleId !== filterCycleId) return false;
            if (filterFieldId && t.fieldId !== filterFieldId) return false;
            if (filterType && t.type !== filterType) return false;
            if (filterCategory && t.category !== filterCategory) return false;
            if (filterDateFrom && t.date < filterDateFrom) return false;
            if (filterDateTo && t.date > filterDateTo) return false;
            return true;
        });
    }, [transactions, filterCycleId, filterFieldId, filterType, filterCategory, filterDateFrom, filterDateTo]);

    // Financial metrics
    const metrics = useMemo(() => {
        const totalExpenses = filteredTransactions
            .filter((t) => t.type === "expense")
            .reduce((sum, t) => sum + t.amount, 0);

        const totalIncome = filteredTransactions
            .filter((t) => t.type === "income")
            .reduce((sum, t) => sum + t.amount, 0);

        const netProfit = totalIncome - totalExpenses;

        const debtSummary = getDebtSummary(filteredTransactions);

        // Cycle metrics if filtered by cycle
        let cycleMetrics = null;
        if (filterCycleId) {
            const cycle = cycles.find((c) => c.id === filterCycleId);
            if (cycle) {
                cycleMetrics = calculateCycleFinancialSummary(filterCycleId, cycle.name, filteredTransactions);
            }
        }

        return {
            totalExpenses,
            totalIncome,
            netProfit,
            isProfit: netProfit >= 0,
            debtsOwedToFarm: debtSummary.totalOwedToFarm,
            debtsOwedByFarm: debtSummary.totalOwedByFarm,
            netDebtPosition: debtSummary.netDebtPosition,
            cycleMetrics,
        };
    }, [filteredTransactions, cycles, filterCycleId]);

    // Debt entries
    const debtEntries = useMemo(() => {
        return getDebtEntries(transactions);
    }, [transactions]);

    // Reports
    const monthlyReport = useMemo(() => {
        return getMonthlyReport(transactions, reportYear, reportMonth);
    }, [transactions, reportYear, reportMonth]);

    const yearlyReport = useMemo(() => {
        return getYearlyReport(transactions, reportYear);
    }, [transactions, reportYear]);

    // Form handlers
    const handleOpenForm = useCallback((transaction?: FinanceTransaction) => {
        if (transaction) {
            setEditTransactionId(transaction.id);
            setFormState({
                date: transaction.date,
                cycleId: transaction.cycleId,
                fieldId: transaction.fieldId || "",
                type: transaction.type,
                category: transaction.category,
                amount: transaction.amount.toString(),
                paymentMethod: transaction.paymentMethod,
                description: transaction.description,
                debtParty: transaction.debtParty || "",
                relatedDebtId: transaction.relatedDebtId || "",
                notes: transaction.notes || "",
            });
        } else {
            setEditTransactionId(null);
            setFormState(INITIAL_FORM_STATE);
        }
        setFormErrors([]);
        setShowForm(true);
    }, []);

    const handleCloseForm = useCallback(() => {
        setShowForm(false);
        setEditTransactionId(null);
        setFormState(INITIAL_FORM_STATE);
        setFormErrors([]);
    }, []);

    const handleSubmit = useCallback(async (e: React.FormEvent) => {
        e.preventDefault();
        setFormErrors([]);

        const data = {
            date: formState.date,
            cycleId: formState.cycleId,
            cycleName: cycles.find((c) => c.id === formState.cycleId)?.name || "",
            fieldId: formState.fieldId || undefined,
            fieldName: formState.fieldId ? fields.find((f) => f.id === formState.fieldId)?.name : undefined,
            type: formState.type as TransactionType,
            category: formState.category as ExpenseCategory,
            amount: parseFloat(formState.amount) || 0,
            paymentMethod: formState.paymentMethod as PaymentMethod,
            description: formState.description,
            debtParty: formState.debtParty || undefined,
            relatedDebtId: formState.relatedDebtId || undefined,
            notes: formState.notes,
        };

        const errors = validateFinanceTransaction(data);
        if (errors.length > 0) {
            setFormErrors(errors);
            return;
        }

        setSaving(true);
        try {
            if (editTransactionId) {
                await updateFinanceTransaction(userId, farmId, editTransactionId, data);
            } else {
                await createFinanceTransaction(userId, farmId, data);
            }
            handleCloseForm();
        } catch (error) {
            console.error("Error saving transaction:", error);
            setFormErrors([{ field: "general", message: "حدث خطأ أثناء الحفظ" }]);
        } finally {
            setSaving(false);
        }
    }, [formState, cycles, fields, editTransactionId, userId, farmId, handleCloseForm]);

    const handleDelete = useCallback(async (id: string) => {
        if (!confirm("هل أنت متأكد من حذف هذه المعاملة؟")) return;
        setDeleting(id);
        try {
            await deleteFinanceTransaction(userId, farmId, id);
        } catch (error) {
            console.error("Error deleting transaction:", error);
        } finally {
            setDeleting(null);
        }
    }, [userId, farmId]);

    const handleExport = useCallback(() => {
        const csv = exportTransactionsToCSV(filteredTransactions);
        const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `finance_report_${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
    }, [filteredTransactions]);

    const handleExportReport = useCallback(() => {
        let csv: string;
        let filename: string;

        if (reportTab === 'monthly') {
            csv = exportMonthlyReportToCSV(monthlyReport);
            filename = `monthly_report_${reportYear}_${reportMonth}.csv`;
        } else {
            csv = exportYearlyReportToCSV(yearlyReport);
            filename = `yearly_report_${reportYear}.csv`;
        }

        const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
    }, [reportTab, monthlyReport, yearlyReport, reportYear, reportMonth]);

    const clearFilters = useCallback(() => {
        setFilterCycleId("");
        setFilterFieldId("");
        setFilterType("");
        setFilterCategory("");
        setFilterDateFrom("");
        setFilterDateTo("");
    }, []);

    const getTransactionTypeLabel = (type: TransactionType): string => {
        const found = TRANSACTION_TYPES.find((t) => t.value === type);
        return found?.label || type;
    };

    const getTransactionTypeStyles = (type: TransactionType): { bg: string; text: string; amount: string } => {
        switch (type) {
            case 'income':
                return { bg: 'bg-green-500/10', text: 'text-green-500', amount: 'text-green-500' };
            case 'expense':
                return { bg: 'bg-red-500/10', text: 'text-red-500', amount: 'text-red-500' };
            case 'debt_in':
            case 'debt_out':
            case 'debt_payment':
            default:
                return { bg: 'bg-text-muted/10', text: 'text-text-muted', amount: 'text-text-primary' };
        }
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
                                    <Wallet size={20} />
                                </div>
                                <div>
                                    <h1 className="text-lg font-bold text-text-primary">الإدارة المالية</h1>
                                    <p className="text-xs text-text-muted">المعاملات المالية والتقارير</p>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <button
                                onClick={handleExport}
                                disabled={filteredTransactions.length === 0}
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
                                معاملة جديدة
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
                        {(filterCycleId || filterFieldId || filterType || filterCategory || filterDateFrom || filterDateTo) && (
                            <button
                                onClick={clearFilters}
                                className="mr-auto flex items-center gap-1 text-xs text-text-muted hover:text-accent transition-colors"
                            >
                                <RotateCcw size={12} />
                                إعادة ضبط
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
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
                            <label className="block text-xs text-text-muted mb-1.5">النوع</label>
                            <select
                                value={filterType}
                                onChange={(e) => setFilterType(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            >
                                <option value="">جميع الأنواع</option>
                                {TRANSACTION_TYPES.map((t) => (
                                    <option key={t.value} value={t.value}>{t.label}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs text-text-muted mb-1.5">الفئة</label>
                            <select
                                value={filterCategory}
                                onChange={(e) => setFilterCategory(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                            >
                                <option value="">جميع الفئات</option>
                                {EXPENSE_CATEGORIES.map((c) => (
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
                            <span className="text-xs text-text-muted">إجمالي الإيرادات</span>
                            <ArrowUpCircle size={16} className="text-green-500" />
                        </div>
                        <div className="text-2xl font-bold text-green-500 tabular-nums">
                            {formatCurrency(metrics.totalIncome)}
                        </div>
                        <div className="text-xs text-text-muted mt-1">دينار عراقي</div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">إجمالي المصروفات</span>
                            <ArrowDownCircle size={16} className="text-red-500" />
                        </div>
                        <div className="text-2xl font-bold text-red-500 tabular-nums">
                            {formatCurrency(metrics.totalExpenses)}
                        </div>
                        <div className="text-xs text-text-muted mt-1">دينار عراقي</div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">صافي الربح</span>
                            {metrics.isProfit ? <TrendingUp size={16} className="text-green-500" /> : <TrendingDown size={16} className="text-red-500" />}
                        </div>
                        <div className={`text-2xl font-bold tabular-nums ${metrics.isProfit ? 'text-green-500' : 'text-red-500'}`}>
                            {formatCurrency(Math.abs(metrics.netProfit))}
                        </div>
                        <div className={`text-xs mt-1 ${metrics.isProfit ? 'text-green-500' : 'text-red-500'}`}>
                            {metrics.isProfit ? 'ربح' : 'خسارة'}
                        </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface border border-border">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted">المركز المالي الصافي</span>
                            <DollarSign size={16} className={metrics.netDebtPosition >= 0 ? 'text-green-500' : 'text-red-500'} />
                        </div>
                        <div className={`text-2xl font-bold tabular-nums ${metrics.netDebtPosition >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                            {formatCurrency(Math.abs(metrics.netDebtPosition))}
                        </div>
                        <div className="text-xs text-text-muted mt-1">
                            ديون لك: {formatCurrency(metrics.debtsOwedToFarm)} / عليك: {formatCurrency(metrics.debtsOwedByFarm)}
                        </div>
                    </div>
                </section>

                {/* Tabs */}
                <div className="flex items-center gap-2 mb-4 border-b border-border">
                    {[
                        { id: 'transactions', label: 'المعاملات', icon: Receipt },
                        { id: 'debts', label: 'الديون', icon: AlertCircle },
                        { id: 'reports', label: 'التقارير', icon: BarChart3 },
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
                        {/* Transactions Tab */}
                        {activeTab === 'transactions' && (
                            <section className="bg-surface rounded-2xl border border-border overflow-hidden">
                                {filteredTransactions.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16 text-center">
                                        <div
                                            className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
                                            style={{ background: `${accent}10` }}
                                        >
                                            <Receipt size={32} style={{ color: `${accent}60` }} />
                                        </div>
                                        <h3 className="text-text-primary font-medium mb-1">لا توجد معاملات</h3>
                                        <p className="text-text-muted text-sm">ابدأ بإضافة معاملة مالية جديدة</p>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full">
                                            <thead className="bg-bg-primary border-b border-border">
                                                <tr>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">التاريخ</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">النوع</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الفئة</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">المبلغ</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الدورة / الحقل</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الوصف</th>
                                                    <th className="px-4 py-3 text-center text-xs font-medium text-text-muted">إجراءات</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                                {filteredTransactions.map((transaction) => {
                                                    const typeStyles = getTransactionTypeStyles(transaction.type);
                                                    return (
                                                        <tr key={transaction.id} className="hover:bg-white/5 transition-colors">
                                                            <td className="px-4 py-3 text-sm text-text-primary">{transaction.date}</td>
                                                            <td className="px-4 py-3">
                                                                <span className={`inline-flex items-center px-2 py-1 rounded-lg text-xs ${typeStyles.bg} ${typeStyles.text}`}>
                                                                    {getTransactionTypeLabel(transaction.type)}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-primary">{transaction.category}</td>
                                                            <td className={`px-4 py-3 text-sm font-medium tabular-nums ${typeStyles.amount}`}>
                                                                {formatCurrency(transaction.amount)}
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <div className="text-sm text-text-primary">{transaction.cycleName}</div>
                                                                {transaction.fieldName && (
                                                                    <div className="text-xs text-text-muted">{transaction.fieldName}</div>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-text-muted max-w-xs truncate">{transaction.description}</td>
                                                            <td className="px-4 py-3">
                                                                <div className="flex items-center justify-center gap-1">
                                                                    <button
                                                                        onClick={() => handleOpenForm(transaction)}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-text-muted hover:text-accent transition-colors"
                                                                    >
                                                                        <Pencil size={16} />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleDelete(transaction.id)}
                                                                        disabled={deleting === transaction.id}
                                                                        className="p-1.5 rounded-lg hover:bg-white/10 text-text-muted hover:text-red-500 transition-colors disabled:opacity-50"
                                                                    >
                                                                        {deleting === transaction.id ? (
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

                        {/* Debts Tab */}
                        {activeTab === 'debts' && (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                {/* Debts Owed to Farm */}
                                <section className="p-6 rounded-2xl bg-surface border border-border">
                                    <div className="flex items-center gap-2 mb-4">
                                        <ArrowUpCircle size={18} className="text-green-500" />
                                        <h3 className="font-medium text-text-primary">ديون لك (مستحقة)</h3>
                                        <span className="mr-auto text-lg font-bold text-green-500 tabular-nums">
                                            {formatCurrency(metrics.debtsOwedToFarm)}
                                        </span>
                                    </div>
                                    {debtEntries.filter((d) => d.type === "in").length === 0 ? (
                                        <div className="text-center py-8 text-text-muted text-sm">لا توجد ديون مستحقة لك</div>
                                    ) : (
                                        <div className="space-y-3">
                                            {debtEntries
                                                .filter((d) => d.type === "in")
                                                .map((debt) => (
                                                    <div key={debt.transactionId} className="p-3 rounded-xl bg-bg-primary">
                                                        <div className="flex items-center justify-between mb-1">
                                                            <span className="font-medium text-text-primary">{debt.party}</span>
                                                            <span className="text-sm text-green-500 tabular-nums">{formatCurrency(debt.remainingAmount)}</span>
                                                        </div>
                                                        <div className="flex items-center justify-between text-xs text-text-muted">
                                                            <span>{debt.date}</span>
                                                            <span>من أصل {formatCurrency(debt.originalAmount)}</span>
                                                        </div>
                                                        {debt.paidAmount > 0 && (
                                                            <div className="mt-2 text-xs text-text-secondary">
                                                                تم سداد: {formatCurrency(debt.paidAmount)}
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                        </div>
                                    )}
                                </section>

                                {/* Debts Owed by Farm */}
                                <section className="p-6 rounded-2xl bg-surface border border-border">
                                    <div className="flex items-center gap-2 mb-4">
                                        <ArrowDownCircle size={18} className="text-red-500" />
                                        <h3 className="font-medium text-text-primary">ديون عليك (مستحقة)</h3>
                                        <span className="mr-auto text-lg font-bold text-red-500 tabular-nums">
                                            {formatCurrency(metrics.debtsOwedByFarm)}
                                        </span>
                                    </div>
                                    {debtEntries.filter((d) => d.type === "out").length === 0 ? (
                                        <div className="text-center py-8 text-text-muted text-sm">لا توجد ديون عليك</div>
                                    ) : (
                                        <div className="space-y-3">
                                            {debtEntries
                                                .filter((d) => d.type === "out")
                                                .map((debt) => (
                                                    <div key={debt.transactionId} className="p-3 rounded-xl bg-bg-primary">
                                                        <div className="flex items-center justify-between mb-1">
                                                            <span className="font-medium text-text-primary">{debt.party}</span>
                                                            <span className="text-sm text-red-500 tabular-nums">{formatCurrency(debt.remainingAmount)}</span>
                                                        </div>
                                                        <div className="flex items-center justify-between text-xs text-text-muted">
                                                            <span>{debt.date}</span>
                                                            <span>من أصل {formatCurrency(debt.originalAmount)}</span>
                                                        </div>
                                                        {debt.paidAmount > 0 && (
                                                            <div className="mt-2 text-xs text-text-secondary">
                                                                تم سداد: {formatCurrency(debt.paidAmount)}
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {/* Reports Tab */}
                        {activeTab === 'reports' && (
                            <div className="space-y-6">
                                {/* Report Controls */}
                                <section className="p-4 rounded-2xl bg-surface border border-border">
                                    <div className="flex flex-wrap items-center gap-4">
                                        <div className="flex items-center gap-2">
                                            <button
                                                onClick={() => setReportTab('monthly')}
                                                className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${reportTab === 'monthly'
                                                    ? 'text-white'
                                                    : 'text-text-muted hover:text-text-primary'
                                                    }`}
                                                style={{ background: reportTab === 'monthly' ? accent : undefined }}
                                            >
                                                التقرير الشهري
                                            </button>
                                            <button
                                                onClick={() => setReportTab('yearly')}
                                                className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${reportTab === 'yearly'
                                                    ? 'text-white'
                                                    : 'text-text-muted hover:text-text-primary'
                                                    }`}
                                                style={{ background: reportTab === 'yearly' ? accent : undefined }}
                                            >
                                                التقرير السنوي
                                            </button>
                                        </div>
                                        <div className="flex items-center gap-3 mr-auto">
                                            {reportTab === 'monthly' && (
                                                <>
                                                    <select
                                                        value={reportMonth}
                                                        onChange={(e) => setReportMonth(parseInt(e.target.value))}
                                                        className="px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                                    >
                                                        {Array.from({ length: 12 }, (_, i) => (
                                                            <option key={i + 1} value={i + 1}>
                                                                {['يناير', 'فبراير', 'مارس', 'إبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'][i]}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </>
                                            )}
                                            <select
                                                value={reportYear}
                                                onChange={(e) => setReportYear(parseInt(e.target.value))}
                                                className="px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                            >
                                                {[2024, 2025, 2026, 2027].map((year) => (
                                                    <option key={year} value={year}>{year}</option>
                                                ))}
                                            </select>
                                            <button
                                                onClick={handleExportReport}
                                                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
                                                style={{ color: accent, border: `1px solid ${accent}30` }}
                                            >
                                                <Download size={16} />
                                                تصدير التقرير
                                            </button>
                                        </div>
                                    </div>
                                </section>

                                {/* Monthly Report */}
                                {reportTab === 'monthly' && (
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        <section className="p-6 rounded-2xl bg-surface border border-border">
                                            <h3 className="font-medium text-text-primary mb-4">ملخص الشهر</h3>
                                            <div className="space-y-4">
                                                <div className="flex items-center justify-between p-3 rounded-xl bg-bg-primary">
                                                    <span className="text-text-muted">الإيرادات</span>
                                                    <span className="text-green-500 font-bold tabular-nums">{formatCurrency(monthlyReport.totalIncome)}</span>
                                                </div>
                                                <div className="flex items-center justify-between p-3 rounded-xl bg-bg-primary">
                                                    <span className="text-text-muted">المصروفات</span>
                                                    <span className="text-red-500 font-bold tabular-nums">{formatCurrency(monthlyReport.totalExpenses)}</span>
                                                </div>
                                                <div className="flex items-center justify-between p-3 rounded-xl bg-bg-primary">
                                                    <span className="text-text-muted">صافي الربح</span>
                                                    <span className={`font-bold tabular-nums ${monthlyReport.netResult >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                        {formatCurrency(Math.abs(monthlyReport.netResult))}
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-between p-3 rounded-xl bg-bg-primary">
                                                    <span className="text-text-muted">ديون لك</span>
                                                    <span className="text-green-500 font-bold tabular-nums">{formatCurrency(monthlyReport.debtsIn)}</span>
                                                </div>
                                                <div className="flex items-center justify-between p-3 rounded-xl bg-bg-primary">
                                                    <span className="text-text-muted">ديون عليك</span>
                                                    <span className="text-red-500 font-bold tabular-nums">{formatCurrency(monthlyReport.debtsOut)}</span>
                                                </div>
                                            </div>
                                        </section>

                                        <section className="p-6 rounded-2xl bg-surface border border-border">
                                            <h3 className="font-medium text-text-primary mb-4">توزيع حسب الفئة</h3>
                                            {Object.entries(monthlyReport.categoryBreakdown).length === 0 ? (
                                                <div className="text-center py-8 text-text-muted text-sm">لا توجد بيانات</div>
                                            ) : (
                                                <div className="space-y-3">
                                                    {Object.entries(monthlyReport.categoryBreakdown)
                                                        .sort(([, a], [, b]) => b - a)
                                                        .map(([category, amount]) => (
                                                            <div key={category}>
                                                                <div className="flex items-center justify-between mb-1">
                                                                    <span className="text-sm text-text-primary">{category}</span>
                                                                    <span className="text-xs text-text-muted tabular-nums">{formatCurrency(amount)}</span>
                                                                </div>
                                                                <div className="h-2 bg-bg-primary rounded-lg overflow-hidden">
                                                                    <div
                                                                        className="h-full rounded-lg transition-all"
                                                                        style={{
                                                                            width: `${Math.min((amount / (monthlyReport.totalIncome + monthlyReport.totalExpenses || 1)) * 100, 100)}%`,
                                                                            background: accent,
                                                                        }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        ))}
                                                </div>
                                            )}
                                        </section>
                                    </div>
                                )}

                                {/* Yearly Report */}
                                {reportTab === 'yearly' && (
                                    <section className="p-6 rounded-2xl bg-surface border border-border overflow-hidden">
                                        <div className="overflow-x-auto">
                                            <table className="w-full">
                                                <thead className="bg-bg-primary border-b border-border">
                                                    <tr>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الشهر</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">الإيرادات</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">المصروفات</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">صافي الربح</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">ديون لك</th>
                                                        <th className="px-4 py-3 text-right text-xs font-medium text-text-muted">ديون عليك</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-border">
                                                    {yearlyReport.months.map((month) => (
                                                        <tr key={month.month} className="hover:bg-white/5 transition-colors">
                                                            <td className="px-4 py-3 text-sm text-text-primary">{month.monthName}</td>
                                                            <td className="px-4 py-3 text-sm text-green-500 tabular-nums">{formatCurrency(month.totalIncome)}</td>
                                                            <td className="px-4 py-3 text-sm text-red-500 tabular-nums">{formatCurrency(month.totalExpenses)}</td>
                                                            <td className={`px-4 py-3 text-sm font-medium tabular-nums ${month.netResult >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                                {formatCurrency(Math.abs(month.netResult))}
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-green-500 tabular-nums">{formatCurrency(month.debtsIn)}</td>
                                                            <td className="px-4 py-3 text-sm text-red-500 tabular-nums">{formatCurrency(month.debtsOut)}</td>
                                                        </tr>
                                                    ))}
                                                    <tr className="bg-bg-primary font-bold">
                                                        <td className="px-4 py-3 text-sm text-text-primary">المجموع السنوي</td>
                                                        <td className="px-4 py-3 text-sm text-green-500 tabular-nums">{formatCurrency(yearlyReport.yearlyTotalIncome)}</td>
                                                        <td className="px-4 py-3 text-sm text-red-500 tabular-nums">{formatCurrency(yearlyReport.yearlyTotalExpenses)}</td>
                                                        <td className={`px-4 py-3 text-sm tabular-nums ${yearlyReport.yearlyNetResult >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                            {formatCurrency(Math.abs(yearlyReport.yearlyNetResult))}
                                                        </td>
                                                        <td className="px-4 py-3 text-sm text-green-500 tabular-nums">{formatCurrency(yearlyReport.yearlyDebtsIn)}</td>
                                                        <td className="px-4 py-3 text-sm text-red-500 tabular-nums">{formatCurrency(yearlyReport.yearlyDebtsOut)}</td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                        </div>
                                    </section>
                                )}
                            </div>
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
                                {editTransactionId ? 'تعديل معاملة' : 'معاملة مالية جديدة'}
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
                                    <label className="block text-xs text-text-muted mb-1.5">نوع المعاملة *</label>
                                    <select
                                        value={formState.type}
                                        onChange={(e) => setFormState((s) => ({ ...s, type: e.target.value as TransactionType }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    >
                                        <option value="">اختر النوع</option>
                                        {TRANSACTION_TYPES.map((t) => (
                                            <option key={t.value} value={t.value}>{t.label}</option>
                                        ))}
                                    </select>
                                    {formErrors.find((e) => e.field === "type") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "type")?.message}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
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
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">الحقل (اختياري)</label>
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
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">الفئة *</label>
                                    <select
                                        value={formState.category}
                                        onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value as ExpenseCategory }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    >
                                        <option value="">اختر الفئة</option>
                                        {EXPENSE_CATEGORIES.map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                        ))}
                                    </select>
                                    {formErrors.find((e) => e.field === "category") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "category")?.message}
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">المبلغ *</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={formState.amount}
                                        onChange={(e) => setFormState((s) => ({ ...s, amount: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50 tabular-nums"
                                        placeholder="0.00"
                                    />
                                    {formErrors.find((e) => e.field === "amount") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "amount")?.message}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs text-text-muted mb-1.5">طريقة الدفع *</label>
                                    <select
                                        value={formState.paymentMethod}
                                        onChange={(e) => setFormState((s) => ({ ...s, paymentMethod: e.target.value as PaymentMethod }))}
                                        className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    >
                                        <option value="">اختر الطريقة</option>
                                        {PAYMENT_METHODS.map((m) => (
                                            <option key={m} value={m}>{m}</option>
                                        ))}
                                    </select>
                                    {formErrors.find((e) => e.field === "paymentMethod") && (
                                        <span className="text-xs text-red-500 mt-1 block">
                                            {formErrors.find((e) => e.field === "paymentMethod")?.message}
                                        </span>
                                    )}
                                </div>
                                {(formState.type === 'debt_in' || formState.type === 'debt_out') && (
                                    <div>
                                        <label className="block text-xs text-text-muted mb-1.5">الجهة *</label>
                                        <input
                                            type="text"
                                            value={formState.debtParty}
                                            onChange={(e) => setFormState((s) => ({ ...s, debtParty: e.target.value }))}
                                            className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                            placeholder="اسم الجهة"
                                        />
                                        {formErrors.find((e) => e.field === "debtParty") && (
                                            <span className="text-xs text-red-500 mt-1 block">
                                                {formErrors.find((e) => e.field === "debtParty")?.message}
                                            </span>
                                        )}
                                    </div>
                                )}
                                {formState.type === 'debt_payment' && (
                                    <div>
                                        <label className="block text-xs text-text-muted mb-1.5">الدين المرتبط *</label>
                                        <select
                                            value={formState.relatedDebtId}
                                            onChange={(e) => setFormState((s) => ({ ...s, relatedDebtId: e.target.value }))}
                                            className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                        >
                                            <option value="">اختر الدين</option>
                                            {debtEntries
                                                .filter((d) => d.remainingAmount > 0)
                                                .map((d) => (
                                                    <option key={d.transactionId} value={d.transactionId}>
                                                        {d.party} - متبقي {formatCurrency(d.remainingAmount)}
                                                    </option>
                                                ))}
                                        </select>
                                        {formErrors.find((e) => e.field === "relatedDebtId") && (
                                            <span className="text-xs text-red-500 mt-1 block">
                                                {formErrors.find((e) => e.field === "relatedDebtId")?.message}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs text-text-muted mb-1.5">الوصف *</label>
                                <input
                                    type="text"
                                    value={formState.description}
                                    onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-sm focus:outline-none focus:border-accent/50"
                                    placeholder="وصف المعاملة"
                                />
                                {formErrors.find((e) => e.field === "description") && (
                                    <span className="text-xs text-red-500 mt-1 block">
                                        {formErrors.find((e) => e.field === "description")?.message}
                                    </span>
                                )}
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
                                    {editTransactionId ? 'حفظ التعديلات' : 'إضافة المعاملة'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
