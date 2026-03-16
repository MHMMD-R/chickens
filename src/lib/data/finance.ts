/**
 * Financial Management Data Layer
 * Firestore CRUD + real-time subscriptions for farm financial transactions
 */

import {
    collection,
    doc,
    addDoc,
    updateDoc,
    deleteDoc,
    query,
    orderBy,
    where,
    onSnapshot,
    type Unsubscribe,
} from "firebase/firestore";
import { db } from "../../config/firebase";

const FIRESTORE_SYNC_ENABLED = import.meta.env.VITE_ENABLE_FIRESTORE_SYNC === "true";

// ─── Types ──────────────────────────────────────────────────────────

export type TransactionType = "expense" | "income" | "debt_in" | "debt_out" | "debt_payment";

export type ExpenseCategory =
    | "علف"
    | "أدوية"
    | "رواتب"
    | "كهرباء"
    | "ماء"
    | "نقل"
    | "صيانة"
    | "مبيعات"
    | "أخرى";

export type PaymentMethod = "نقدي" | "تحويل" | "آجل";

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
    "علف",
    "أدوية",
    "رواتب",
    "كهرباء",
    "ماء",
    "نقل",
    "صيانة",
    "مبيعات",
    "أخرى",
];

export const TRANSACTION_TYPES: { value: TransactionType; label: string }[] = [
    { value: "expense", label: "مصروف" },
    { value: "income", label: "إيراد" },
    { value: "debt_in", label: "دين لك" },
    { value: "debt_out", label: "دين عليك" },
    { value: "debt_payment", label: "سداد دين" },
];

export const PAYMENT_METHODS: PaymentMethod[] = ["نقدي", "تحويل", "آجل"];

export interface FinanceTransaction {
    id: string;
    date: string; // ISO date string YYYY-MM-DD
    cycleId: string;
    cycleName: string;
    fieldId?: string;
    fieldName?: string;
    type: TransactionType;
    category: ExpenseCategory;
    amount: number;
    paymentMethod: PaymentMethod;
    description: string;
    notes?: string;
    // For debt tracking
    debtParty?: string;
    relatedDebtId?: string;
    createdAt: number;
    updatedAt: number;
}

export type CreateFinanceTransactionData = Omit<FinanceTransaction, "id" | "createdAt" | "updatedAt">;
export type UpdateFinanceTransactionData = Partial<CreateFinanceTransactionData>;

export interface CycleFinancialSummary {
    cycleId: string;
    cycleName: string;
    totalExpenses: number;
    totalIncome: number;
    netProfit: number;
    debtsOwedToFarm: number;
    debtsOwedByFarm: number;
    netFinancialPosition: number;
    isProfit: boolean;
}

export interface MonthlyReport {
    year: number;
    month: number;
    monthName: string;
    totalExpenses: number;
    totalIncome: number;
    netResult: number;
    debtsIn: number;
    debtsOut: number;
    categoryBreakdown: Record<string, number>;
}

export interface YearlyReport {
    year: number;
    months: MonthlyReport[];
    yearlyTotalExpenses: number;
    yearlyTotalIncome: number;
    yearlyNetResult: number;
    yearlyDebtsIn: number;
    yearlyDebtsOut: number;
}

export interface DebtEntry {
    transactionId: string;
    date: string;
    party: string;
    originalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    type: "in" | "out";
    description: string;
}

// ─── Path helpers ───────────────────────────────────────────────────

function financeCollection(_userId: string, farmId: string) {
    return collection(db, "farms", farmId, "financeTransactions");
}

function financeDoc(_userId: string, farmId: string, id: string) {
    return doc(db, "farms", farmId, "financeTransactions", id);
}

// ─── Real-time listeners ────────────────────────────────────────────

/**
 * Subscribe to all finance transactions for a farm
 */
export function subscribeToFinanceTransactions(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    onData: (transactions: FinanceTransaction[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    if (!FIRESTORE_SYNC_ENABLED) {
        onData([]);
        return () => { };
    }

    const q = query(
        financeCollection(_userId, farmId),
        orderBy("date", "desc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const transactions: FinanceTransaction[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...d.data(),
            })) as FinanceTransaction[];
            onData(transactions);
        },
        (error) => {
            console.error("[finance] Snapshot error:", error.message);
            onError?.(error);
        },
    );
}

/**
 * Subscribe to transactions filtered by cycle
 */
export function subscribeToTransactionsByCycle(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    cycleId: string,
    onData: (transactions: FinanceTransaction[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    if (!FIRESTORE_SYNC_ENABLED) {
        onData([]);
        return () => { };
    }

    const q = query(
        financeCollection(_userId, farmId),
        where("cycleId", "==", cycleId),
        orderBy("date", "desc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const transactions: FinanceTransaction[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...d.data(),
            })) as FinanceTransaction[];
            onData(transactions);
        },
        (error) => {
            console.error("[finance] Cycle filter snapshot error:", error.message);
            onError?.(error);
        },
    );
}

/**
 * Subscribe to transactions filtered by type
 */
export function subscribeToTransactionsByType(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    type: TransactionType,
    onData: (transactions: FinanceTransaction[]) => void,
    onError?: (error: Error) => void,
): Unsubscribe {
    if (!FIRESTORE_SYNC_ENABLED) {
        onData([]);
        return () => { };
    }

    const q = query(
        financeCollection(_userId, farmId),
        where("type", "==", type),
        orderBy("date", "desc"),
    );

    return onSnapshot(
        q,
        { includeMetadataChanges: false },
        (snapshot) => {
            const transactions: FinanceTransaction[] = snapshot.docs.map((d) => ({
                id: d.id,
                ...d.data(),
            })) as FinanceTransaction[];
            onData(transactions);
        },
        (error) => {
            console.error("[finance] Type filter snapshot error:", error.message);
            onError?.(error);
        },
    );
}

// ─── CRUD Operations ────────────────────────────────────────────────

/**
 * Create a new finance transaction
 */
export async function createFinanceTransaction(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    data: CreateFinanceTransactionData,
): Promise<string> {
    if (!FIRESTORE_SYNC_ENABLED) {
        throw new Error("Local mode: Finance writes are not supported yet.");
    }

    const now = Date.now();
    const ref = await addDoc(financeCollection(_userId, farmId), {
        ...data,
        createdAt: now,
        updatedAt: now,
    });
    return ref.id;
}

/**
 * Update an existing finance transaction
 */
export async function updateFinanceTransaction(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    id: string,
    data: UpdateFinanceTransactionData,
): Promise<void> {
    if (!FIRESTORE_SYNC_ENABLED) {
        throw new Error("Local mode: Finance writes are not supported yet.");
    }

    await updateDoc(financeDoc(_userId, farmId, id), {
        ...data,
        updatedAt: Date.now(),
    });
}

/**
 * Delete a finance transaction
 */
export async function deleteFinanceTransaction(
    _userId: string, // TODO: Remove in Phase 2 cleanup
    farmId: string,
    id: string,
): Promise<void> {
    if (!FIRESTORE_SYNC_ENABLED) {
        throw new Error("Local mode: Finance writes are not supported yet.");
    }

    await deleteDoc(financeDoc(_userId, farmId, id));
}

// ─── Calculations ───────────────────────────────────────────────────

/**
 * Calculate cycle financial summary
 */
export function calculateCycleFinancialSummary(
    cycleId: string,
    cycleName: string,
    transactions: FinanceTransaction[],
): CycleFinancialSummary {
    const cycleTransactions = transactions.filter((t) => t.cycleId === cycleId);

    const totalExpenses = cycleTransactions
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0);

    const totalIncome = cycleTransactions
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + t.amount, 0);

    const debtsOwedToFarm = cycleTransactions
        .filter((t) => t.type === "debt_in")
        .reduce((sum, t) => sum + t.amount, 0);

    const debtsOwedByFarm = cycleTransactions
        .filter((t) => t.type === "debt_out")
        .reduce((sum, t) => sum + t.amount, 0);

    const debtPaymentsIn = cycleTransactions
        .filter((t) => t.type === "debt_payment" && t.relatedDebtId)
        .reduce((sum, t) => sum + t.amount, 0);

    const netProfit = totalIncome - totalExpenses;
    const netFinancialPosition = netProfit + (debtsOwedToFarm - debtsOwedByFarm);

    return {
        cycleId,
        cycleName,
        totalExpenses,
        totalIncome,
        netProfit,
        debtsOwedToFarm: debtsOwedToFarm - debtPaymentsIn,
        debtsOwedByFarm,
        netFinancialPosition,
        isProfit: netFinancialPosition >= 0,
    };
}

/**
 * Get monthly report for a specific month/year
 */
export function getMonthlyReport(
    transactions: FinanceTransaction[],
    year: number,
    month: number,
): MonthlyReport {
    const monthNames = [
        "يناير", "فبراير", "مارس", "إبريل", "مايو", "يونيو",
        "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
    ];

    const monthTransactions = transactions.filter((t) => {
        const date = new Date(t.date);
        return date.getFullYear() === year && date.getMonth() === month - 1;
    });

    const totalExpenses = monthTransactions
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0);

    const totalIncome = monthTransactions
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + t.amount, 0);

    const debtsIn = monthTransactions
        .filter((t) => t.type === "debt_in")
        .reduce((sum, t) => sum + t.amount, 0);

    const debtsOut = monthTransactions
        .filter((t) => t.type === "debt_out")
        .reduce((sum, t) => sum + t.amount, 0);

    const categoryBreakdown: Record<string, number> = {};
    monthTransactions.forEach((t) => {
        if (t.type === "expense" || t.type === "income") {
            categoryBreakdown[t.category] = (categoryBreakdown[t.category] || 0) + t.amount;
        }
    });

    return {
        year,
        month,
        monthName: monthNames[month - 1],
        totalExpenses,
        totalIncome,
        netResult: totalIncome - totalExpenses,
        debtsIn,
        debtsOut,
        categoryBreakdown,
    };
}

/**
 * Get yearly report with month-by-month breakdown
 */
export function getYearlyReport(
    transactions: FinanceTransaction[],
    year: number,
): YearlyReport {
    const months: MonthlyReport[] = [];

    for (let month = 1; month <= 12; month++) {
        months.push(getMonthlyReport(transactions, year, month));
    }

    return {
        year,
        months,
        yearlyTotalExpenses: months.reduce((sum, m) => sum + m.totalExpenses, 0),
        yearlyTotalIncome: months.reduce((sum, m) => sum + m.totalIncome, 0),
        yearlyNetResult: months.reduce((sum, m) => sum + m.netResult, 0),
        yearlyDebtsIn: months.reduce((sum, m) => sum + m.debtsIn, 0),
        yearlyDebtsOut: months.reduce((sum, m) => sum + m.debtsOut, 0),
    };
}

/**
 * Get debt entries with remaining balances
 */
export function getDebtEntries(transactions: FinanceTransaction[]): DebtEntry[] {
    const debts = transactions.filter(
        (t) => t.type === "debt_in" || t.type === "debt_out"
    );

    const payments = transactions.filter(
        (t) => t.type === "debt_payment" && t.relatedDebtId
    );

    return debts.map((debt) => {
        const debtPayments = payments
            .filter((p) => p.relatedDebtId === debt.id)
            .reduce((sum, p) => sum + p.amount, 0);

        return {
            transactionId: debt.id,
            date: debt.date,
            party: debt.debtParty || "غير محدد",
            originalAmount: debt.amount,
            paidAmount: debtPayments,
            remainingAmount: Math.max(0, debt.amount - debtPayments),
            type: debt.type === "debt_in" ? "in" : "out",
            description: debt.description,
        };
    });
}

/**
 * Get total debt summary
 */
export function getDebtSummary(transactions: FinanceTransaction[]) {
    const debtsIn = transactions
        .filter((t) => t.type === "debt_in")
        .reduce((sum, t) => sum + t.amount, 0);

    const debtsOut = transactions
        .filter((t) => t.type === "debt_out")
        .reduce((sum, t) => sum + t.amount, 0);

    const paymentsIn = transactions
        .filter((t) => t.type === "debt_payment" && t.relatedDebtId && t.type === "debt_payment")
        .reduce((sum, t) => {
            const parentDebt = transactions.find((pt) => pt.id === t.relatedDebtId);
            return parentDebt?.type === "debt_in" ? sum + t.amount : sum;
        }, 0);

    const paymentsOut = transactions
        .filter((t) => t.type === "debt_payment" && t.relatedDebtId)
        .reduce((sum, t) => {
            const parentDebt = transactions.find((pt) => pt.id === t.relatedDebtId);
            return parentDebt?.type === "debt_out" ? sum + t.amount : sum;
        }, 0);

    return {
        totalOwedToFarm: debtsIn - paymentsIn,
        totalOwedByFarm: debtsOut - paymentsOut,
        netDebtPosition: (debtsIn - paymentsIn) - (debtsOut - paymentsOut),
    };
}

// ─── Export Functions ───────────────────────────────────────────────

/**
 * Export transactions to CSV-ready format
 */
export function exportTransactionsToCSV(transactions: FinanceTransaction[]): string {
    const headers = [
        "التاريخ",
        "الدورة",
        "الحقل",
        "النوع",
        "الفئة",
        "المبلغ",
        "طريقة الدفع",
        "الوصف",
        "الجهة",
        "ملاحظات",
    ];

    const typeLabels: Record<TransactionType, string> = {
        expense: "مصروف",
        income: "إيراد",
        debt_in: "دين لك",
        debt_out: "دين عليك",
        debt_payment: "سداد دين",
    };

    const rows = transactions.map((t) => [
        t.date,
        t.cycleName,
        t.fieldName || "",
        typeLabels[t.type],
        t.category,
        t.amount.toFixed(2),
        t.paymentMethod,
        t.description,
        t.debtParty || "",
        t.notes || "",
    ]);

    return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

/**
 * Export monthly report to CSV
 */
export function exportMonthlyReportToCSV(report: MonthlyReport): string {
    const headers = ["البند", "المبلغ"];
    const rows = [
        ["الإيرادات", report.totalIncome.toFixed(2)],
        ["المصروفات", report.totalExpenses.toFixed(2)],
        ["صافي الربح", report.netResult.toFixed(2)],
        ["ديون لك", report.debtsIn.toFixed(2)],
        ["ديون عليك", report.debtsOut.toFixed(2)],
        ["", ""],
        ["تفصيل حسب الفئة", ""],
        ...Object.entries(report.categoryBreakdown).map(([category, amount]) => [
            category,
            amount.toFixed(2),
        ]),
    ];

    return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

/**
 * Export yearly report to CSV
 */
export function exportYearlyReportToCSV(report: YearlyReport): string {
    const headers = [
        "الشهر",
        "الإيرادات",
        "المصروفات",
        "صافي الربح",
        "ديون لك",
        "ديون عليك",
    ];

    const rows = report.months.map((m) => [
        m.monthName,
        m.totalIncome.toFixed(2),
        m.totalExpenses.toFixed(2),
        m.netResult.toFixed(2),
        m.debtsIn.toFixed(2),
        m.debtsOut.toFixed(2),
    ]);

    const totals = [
        "",
        "",
        "",
        "",
        "",
        "",
    ];

    return [headers.join(","), ...rows.map((row) => row.join(",")), totals.join(",")].join("\n");
}

// ─── Validation ─────────────────────────────────────────────────────

export interface ValidationError {
    field: string;
    message: string;
}

/**
 * Validate finance transaction data before creation/update
 */
export function validateFinanceTransaction(data: Partial<CreateFinanceTransactionData>): ValidationError[] {
    const errors: ValidationError[] = [];

    if (!data.date) {
        errors.push({ field: "date", message: "التاريخ مطلوب" });
    } else {
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(data.date)) {
            errors.push({ field: "date", message: "صيغة التاريخ غير صحيحة" });
        }
    }

    if (!data.cycleId) {
        errors.push({ field: "cycleId", message: "الدورة مطلوبة" });
    }

    if (!data.type) {
        errors.push({ field: "type", message: "نوع المعاملة مطلوب" });
    }

    if (!data.category) {
        errors.push({ field: "category", message: "الفئة مطلوبة" });
    }

    if (data.amount === undefined || data.amount === null) {
        errors.push({ field: "amount", message: "المبلغ مطلوب" });
    } else if (data.amount <= 0) {
        errors.push({ field: "amount", message: "المبلغ يجب أن يكون أكبر من صفر" });
    }

    if (!data.paymentMethod) {
        errors.push({ field: "paymentMethod", message: "طريقة الدفع مطلوبة" });
    }

    if (!data.description || data.description.trim() === "") {
        errors.push({ field: "description", message: "الوصف مطلوب" });
    }

    // Validate debt-specific fields
    if (data.type === "debt_in" || data.type === "debt_out") {
        if (!data.debtParty || data.debtParty.trim() === "") {
            errors.push({ field: "debtParty", message: "اسم الجهة مطلوب للديون" });
        }
    }

    if (data.type === "debt_payment" && !data.relatedDebtId) {
        errors.push({ field: "relatedDebtId", message: "يجب تحديد الدين المرتبط بالسداد" });
    }

    return errors;
}

/**
 * Format currency for display
 */
export function formatCurrency(amount: number): string {
    return amount.toLocaleString("ar-IQ", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    });
}

/**
 * Format currency with decimal places
 */
export function formatCurrencyPrecise(amount: number): string {
    return amount.toLocaleString("ar-IQ", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}
