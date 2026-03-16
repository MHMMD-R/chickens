/**
 * Reports & Analysis Data Layer
 * Aggregation helpers for unified reporting across all farm data sources
 */

import type { Field } from "./fields";
import type { LossRecord } from "./losses";
import type { FeedRecord } from "./feeding";
import type { FinanceTransaction } from "./finance";

// ─── Types ──────────────────────────────────────────────────────────

export interface FieldPerformanceReport {
    fieldId: string;
    fieldName: string;
    avgDailyMortalityPercent: number;
    totalDeaths: number;
    avgFeedPerDay: number;
    totalFeedConsumed: number;
    feedConversionTrend: number; // feed per bird per day
    revenue: number;
    expenses: number;
    netProfit: number;
    efficiencyScore: number; // 0-100 composite metric
    status: "ممتاز" | "جيد" | "يحتاج متابعة";
}

export interface FeedConsumptionReport {
    fieldId: string;
    fieldName: string;
    dailyConsumption: number;
    cycleAverage: number;
    deviation: number; // percentage from average
    status: "أعلى" | "أقل" | "متوسط";
    anomalyFlag: boolean;
}

export interface CycleComparisonData {
    cycleId: string;
    cycleName: string;
    mortalityPercent: number;
    feedPerBird: number;
    totalExpenses: number;
    totalIncome: number;
    netResult: number;
}

export interface CycleComparisonResult {
    current: CycleComparisonData;
    previous: CycleComparisonData[];
    deltas: {
        mortalityDelta: number;
        mortalityDeltaPercent: number;
        feedDelta: number;
        feedDeltaPercent: number;
        expensesDelta: number;
        expensesDeltaPercent: number;
        incomeDelta: number;
        incomeDeltaPercent: number;
        netResultDelta: number;
        netResultDeltaPercent: number;
    };
    trend: "تحسن" | "تراجع" | "ثبات";
}

export interface FinanceSummary {
    totalIncome: number;
    totalExpenses: number;
    netProfit: number;
    debtsOwedToFarm: number;
    debtsOwedByFarm: number;
    netFinancialPosition: number;
}

export interface DailyTrendData {
    date: string;
    mortalityPercent: number;
    feedConsumption: number;
    deaths: number;
}

export interface WeeklyFinancialData {
    week: number;
    income: number;
    expenses: number;
    net: number;
}

// ─── Field Performance Calculations ─────────────────────────────────

/**
 * Calculate production efficiency score (0-100)
 * Formula:
 * - Mortality weight: 40% (lower is better, target < 3%)
 * - Feed efficiency weight: 30% (lower feed per bird is better)
 * - Financial weight: 30% (positive profit is better)
 */
export function calculateEfficiencyScore(
    mortalityPercent: number,
    feedPerBird: number,
    netProfitPerBird: number,
): number {
    // Mortality score (40%): 100 if < 1%, 0 if > 10%
    const mortalityScore = Math.max(0, 100 - (mortalityPercent * 10));

    // Feed score (30%): 100 if < 0.1kg/bird/day, 0 if > 0.3kg
    const feedScore = Math.max(0, 100 - ((feedPerBird - 0.1) * 500));

    // Financial score (30%): 100 if profit > 1000/bird, 50 if break-even, 0 if loss > 500
    let financialScore = 50;
    if (netProfitPerBird > 0) {
        financialScore = 50 + Math.min(50, netProfitPerBird / 20);
    } else {
        financialScore = Math.max(0, 50 + netProfitPerBird / 10);
    }

    const totalScore = (mortalityScore * 0.4) + (feedScore * 0.3) + (financialScore * 0.3);
    return Math.min(100, Math.max(0, totalScore));
}

export function getPerformanceStatus(score: number): "ممتاز" | "جيد" | "يحتاج متابعة" {
    if (score >= 80) return "ممتاز";
    if (score >= 60) return "جيد";
    return "يحتاج متابعة";
}

/**
 * Generate field performance reports
 */
export function generateFieldPerformanceReports(
    fields: Field[],
    lossRecords: LossRecord[],
    feedRecords: FeedRecord[],
    financeTransactions: FinanceTransaction[],
    cycleId: string,
): FieldPerformanceReport[] {
    return fields.map((field) => {
        // Filter data for this field and cycle
        const fieldLosses = lossRecords.filter(
            (r) => r.fieldId === field.id && r.cycleId === cycleId
        );
        const fieldFeed = feedRecords.filter(
            (r) => r.fieldName === field.name
        );
        const fieldFinance = financeTransactions.filter(
            (t) => t.fieldId === field.id && t.cycleId === cycleId
        );

        // Mortality calculations
        const totalDeaths = fieldLosses.reduce((sum, r) => sum + r.deathsCount, 0);
        const avgDailyMortality = fieldLosses.length > 0
            ? fieldLosses.reduce((sum, r) => sum + (r.deathsCount / r.liveBirdsStartOfDay * 100), 0) / fieldLosses.length
            : 0;

        // Feed calculations
        const totalFeed = fieldFeed.reduce((sum, r) => sum + r.todayKg, 0);
        const avgFeedPerDay = fieldFeed.length > 0 ? totalFeed / fieldFeed.length : 0;
        const feedPerBird = field.birds > 0 ? avgFeedPerDay / field.birds : 0;

        // Financial calculations
        const revenue = fieldFinance
            .filter((t) => t.type === "income")
            .reduce((sum, t) => sum + t.amount, 0);
        const expenses = fieldFinance
            .filter((t) => t.type === "expense")
            .reduce((sum, t) => sum + t.amount, 0);
        const netProfit = revenue - expenses;
        const netProfitPerBird = field.birds > 0 ? netProfit / field.birds : 0;

        // Efficiency score
        const efficiencyScore = calculateEfficiencyScore(
            avgDailyMortality,
            feedPerBird,
            netProfitPerBird
        );

        return {
            fieldId: field.id,
            fieldName: field.name,
            avgDailyMortalityPercent: avgDailyMortality,
            totalDeaths,
            avgFeedPerDay,
            totalFeedConsumed: totalFeed,
            feedConversionTrend: feedPerBird,
            revenue,
            expenses,
            netProfit,
            efficiencyScore,
            status: getPerformanceStatus(efficiencyScore),
        };
    }).sort((a, b) => b.efficiencyScore - a.efficiencyScore);
}

// ─── Feed Consumption Reports ────────────────────────────────────────

/**
 * Generate feed consumption report with anomaly detection
 */
export function generateFeedConsumptionReport(
    fields: Field[],
    feedRecords: FeedRecord[],
    dateFrom?: string,
    dateTo?: string,
): FeedConsumptionReport[] {
    // Filter by date range if provided
    let filteredRecords = feedRecords;
    if (dateFrom) {
        filteredRecords = filteredRecords.filter((r) => r.date >= dateFrom);
    }
    if (dateTo) {
        filteredRecords = filteredRecords.filter((r) => r.date <= dateTo);
    }

    // Calculate global average
    const allConsumption = filteredRecords.map((r) => r.todayKg);
    const globalAverage = allConsumption.length > 0
        ? allConsumption.reduce((a, b) => a + b, 0) / allConsumption.length
        : 0;

    // Calculate per field
    const fieldReports: FeedConsumptionReport[] = fields.map((field) => {
        const fieldRecords = filteredRecords.filter((r) => r.fieldName === field.name);
        const dailyConsumption = fieldRecords.length > 0
            ? fieldRecords.reduce((sum, r) => sum + r.todayKg, 0) / fieldRecords.length
            : 0;

        const deviation = globalAverage > 0
            ? ((dailyConsumption - globalAverage) / globalAverage) * 100
            : 0;

        // Anomaly detection: check for > 15% day-over-day change
        let anomalyFlag = false;
        const sortedRecords = [...fieldRecords].sort((a, b) => a.date.localeCompare(b.date));
        for (let i = 1; i < sortedRecords.length; i++) {
            const change = Math.abs(sortedRecords[i].todayKg - sortedRecords[i - 1].todayKg);
            const changePercent = sortedRecords[i - 1].todayKg > 0
                ? (change / sortedRecords[i - 1].todayKg) * 100
                : 0;
            if (changePercent > 15) {
                anomalyFlag = true;
                break;
            }
        }

        let status: "أعلى" | "أقل" | "متوسط" = "متوسط";
        if (deviation > 10) status = "أعلى";
        else if (deviation < -10) status = "أقل";

        return {
            fieldId: field.id,
            fieldName: field.name,
            dailyConsumption,
            cycleAverage: globalAverage,
            deviation,
            status,
            anomalyFlag,
        };
    });

    return fieldReports.sort((a, b) => b.dailyConsumption - a.dailyConsumption);
}

// ─── Finance Summary ────────────────────────────────────────────────

/**
 * Get finance summary for a cycle
 */
export function getCycleFinanceSummary(
    transactions: FinanceTransaction[],
    cycleId: string,
): FinanceSummary {
    const cycleTransactions = transactions.filter((t) => t.cycleId === cycleId);

    const totalIncome = cycleTransactions
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + t.amount, 0);

    const totalExpenses = cycleTransactions
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0);

    const debtsOwedToFarm = cycleTransactions
        .filter((t) => t.type === "debt_in")
        .reduce((sum, t) => sum + t.amount, 0);

    const debtsOwedByFarm = cycleTransactions
        .filter((t) => t.type === "debt_out")
        .reduce((sum, t) => sum + t.amount, 0);

    return {
        totalIncome,
        totalExpenses,
        netProfit: totalIncome - totalExpenses,
        debtsOwedToFarm,
        debtsOwedByFarm,
        netFinancialPosition: (totalIncome - totalExpenses) + (debtsOwedToFarm - debtsOwedByFarm),
    };
}

// ─── Cycle Comparison ───────────────────────────────────────────────

/**
 * Compare current cycle with previous cycles
 */
export function compareCycles(
    currentCycleId: string,
    currentCycleName: string,
    allCycles: { id: string; name: string }[],
    lossRecords: LossRecord[],
    feedRecords: FeedRecord[],
    financeTransactions: FinanceTransaction[],
): CycleComparisonResult | null {
    const currentData = getCycleData(currentCycleId, currentCycleName, lossRecords, feedRecords, financeTransactions);

    // Get last 2 previous cycles
    const currentIndex = allCycles.findIndex((c) => c.id === currentCycleId);
    const previousCycles = allCycles.slice(currentIndex + 1, currentIndex + 3);

    if (previousCycles.length === 0) {
        return {
            current: currentData,
            previous: [],
            deltas: {
                mortalityDelta: 0,
                mortalityDeltaPercent: 0,
                feedDelta: 0,
                feedDeltaPercent: 0,
                expensesDelta: 0,
                expensesDeltaPercent: 0,
                incomeDelta: 0,
                incomeDeltaPercent: 0,
                netResultDelta: 0,
                netResultDeltaPercent: 0,
            },
            trend: "ثبات",
        };
    }

    const previousData = previousCycles.map((c) =>
        getCycleData(c.id, c.name, lossRecords, feedRecords, financeTransactions)
    );

    // Calculate deltas against most recent previous cycle
    const lastCycle = previousData[0];
    const deltas = {
        mortalityDelta: currentData.mortalityPercent - lastCycle.mortalityPercent,
        mortalityDeltaPercent: lastCycle.mortalityPercent > 0
            ? ((currentData.mortalityPercent - lastCycle.mortalityPercent) / lastCycle.mortalityPercent) * 100
            : 0,
        feedDelta: currentData.feedPerBird - lastCycle.feedPerBird,
        feedDeltaPercent: lastCycle.feedPerBird > 0
            ? ((currentData.feedPerBird - lastCycle.feedPerBird) / lastCycle.feedPerBird) * 100
            : 0,
        expensesDelta: currentData.totalExpenses - lastCycle.totalExpenses,
        expensesDeltaPercent: lastCycle.totalExpenses > 0
            ? ((currentData.totalExpenses - lastCycle.totalExpenses) / lastCycle.totalExpenses) * 100
            : 0,
        incomeDelta: currentData.totalIncome - lastCycle.totalIncome,
        incomeDeltaPercent: lastCycle.totalIncome > 0
            ? ((currentData.totalIncome - lastCycle.totalIncome) / lastCycle.totalIncome) * 100
            : 0,
        netResultDelta: currentData.netResult - lastCycle.netResult,
        netResultDeltaPercent: lastCycle.netResult !== 0
            ? ((currentData.netResult - lastCycle.netResult) / Math.abs(lastCycle.netResult)) * 100
            : 0,
    };

    // Determine trend
    let trend: "تحسن" | "تراجع" | "ثبات" = "ثبات";
    const improvementScore = (deltas.mortalityDeltaPercent * -0.3) + // lower mortality is better
        (deltas.feedDeltaPercent * -0.2) + // lower feed is better
        (deltas.netResultDeltaPercent * 0.5); // higher profit is better

    if (improvementScore > 5) trend = "تحسن";
    else if (improvementScore < -5) trend = "تراجع";

    return {
        current: currentData,
        previous: previousData,
        deltas,
        trend,
    };
}

function getCycleData(
    cycleId: string,
    cycleName: string,
    lossRecords: LossRecord[],
    feedRecords: FeedRecord[],
    financeTransactions: FinanceTransaction[],
): CycleComparisonData {
    const cycleLosses = lossRecords.filter((r) => r.cycleId === cycleId);
    const cycleFeed = feedRecords.filter((r) =>
        cycleLosses.some((l) => l.fieldName === r.fieldName)
    );
    const cycleFinance = financeTransactions.filter((t) => t.cycleId === cycleId);

    const totalDeaths = cycleLosses.reduce((sum, r) => sum + r.deathsCount, 0);
    const totalLiveBirds = cycleLosses.reduce((sum, r) => sum + r.liveBirdsStartOfDay, 0);
    const mortalityPercent = totalLiveBirds > 0 ? (totalDeaths / totalLiveBirds) * 100 : 0;

    const totalFeed = cycleFeed.reduce((sum, r) => sum + r.todayKg, 0);
    const feedPerBird = totalLiveBirds > 0 ? totalFeed / totalLiveBirds : 0;

    const totalExpenses = cycleFinance
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0);
    const totalIncome = cycleFinance
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + t.amount, 0);

    return {
        cycleId,
        cycleName,
        mortalityPercent,
        feedPerBird,
        totalExpenses,
        totalIncome,
        netResult: totalIncome - totalExpenses,
    };
}

// ─── Trend Data ─────────────────────────────────────────────────────

/**
 * Get daily trend data for charts
 */
export function getDailyTrendData(
    lossRecords: LossRecord[],
    feedRecords: FeedRecord[],
    cycleId: string,
): DailyTrendData[] {
    const cycleLosses = lossRecords.filter((r) => r.cycleId === cycleId);
    const dates = [...new Set(cycleLosses.map((r) => r.date))].sort();

    return dates.map((date) => {
        const dayLosses = cycleLosses.filter((r) => r.date === date);
        const dayFeed = feedRecords.filter((r) => r.date === date);

        const deaths = dayLosses.reduce((sum, r) => sum + r.deathsCount, 0);
        const liveBirds = dayLosses.reduce((sum, r) => sum + r.liveBirdsStartOfDay, 0);
        const mortalityPercent = liveBirds > 0 ? (deaths / liveBirds) * 100 : 0;

        const feedConsumption = dayFeed.reduce((sum, r) => sum + r.todayKg, 0);

        return {
            date,
            mortalityPercent,
            feedConsumption,
            deaths,
        };
    });
}

/**
 * Get weekly financial data for charts
 */
export function getWeeklyFinancialData(
    transactions: FinanceTransaction[],
    cycleId: string,
): WeeklyFinancialData[] {
    const cycleTransactions = transactions.filter((t) => t.cycleId === cycleId);

    // Group by week (simplified: divide by 7 days from start)
    const weeks = new Map<number, { income: number; expenses: number }>();

    cycleTransactions.forEach((t) => {
        const date = new Date(t.date);
        const weekNumber = Math.floor(date.getTime() / (7 * 24 * 60 * 60 * 1000));

        if (!weeks.has(weekNumber)) {
            weeks.set(weekNumber, { income: 0, expenses: 0 });
        }

        const week = weeks.get(weekNumber)!;
        if (t.type === "income") {
            week.income += t.amount;
        } else if (t.type === "expense") {
            week.expenses += t.amount;
        }
    });

    return Array.from(weeks.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, data], index) => ({
            week: index + 1,
            income: data.income,
            expenses: data.expenses,
            net: data.income - data.expenses,
        }));
}

// ─── Export Functions ───────────────────────────────────────────────

/**
 * Export field performance to CSV
 */
export function exportFieldPerformanceToCSV(reports: FieldPerformanceReport[]): string {
    const headers = [
        "الحقل",
        "متوسط النفوق اليومي %",
        "إجمالي النافق",
        "متوسط العلف/يوم",
        "إجمالي العلف",
        "الإيرادات",
        "المصروفات",
        "صافي الربح",
        "درجة الكفاءة",
        "الحالة",
    ];

    const rows = reports.map((r) => [
        r.fieldName,
        r.avgDailyMortalityPercent.toFixed(2),
        r.totalDeaths,
        r.avgFeedPerDay.toFixed(2),
        r.totalFeedConsumed.toFixed(2),
        r.revenue.toFixed(2),
        r.expenses.toFixed(2),
        r.netProfit.toFixed(2),
        r.efficiencyScore.toFixed(0),
        r.status,
    ]);

    return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

/**
 * Export feed consumption to CSV
 */
export function exportFeedConsumptionToCSV(reports: FeedConsumptionReport[]): string {
    const headers = [
        "الحقل",
        "الاستهلاك اليومي",
        "متوسط الدورة",
        "الانحراف %",
        "الحالة",
        "تنبيه شاذ",
    ];

    const rows = reports.map((r) => [
        r.fieldName,
        r.dailyConsumption.toFixed(2),
        r.cycleAverage.toFixed(2),
        r.deviation.toFixed(2),
        r.status,
        r.anomalyFlag ? "نعم" : "لا",
    ]);

    return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

/**
 * Export cycle comparison to CSV
 */
export function exportCycleComparisonToCSV(comparison: CycleComparisonResult): string {
    const headers = [
        "الدورة",
        "نسبة النفوق %",
        "العلف/طائر",
        "المصروفات",
        "الإيرادات",
        "صافي النتيجة",
    ];

    const rows = [
        [
            comparison.current.cycleName,
            comparison.current.mortalityPercent.toFixed(2),
            comparison.current.feedPerBird.toFixed(3),
            comparison.current.totalExpenses.toFixed(2),
            comparison.current.totalIncome.toFixed(2),
            comparison.current.netResult.toFixed(2),
        ],
        ...comparison.previous.map((p) => [
            p.cycleName,
            p.mortalityPercent.toFixed(2),
            p.feedPerBird.toFixed(3),
            p.totalExpenses.toFixed(2),
            p.totalIncome.toFixed(2),
            p.netResult.toFixed(2),
        ]),
    ];

    const deltaRow = [
        "التغير",
        `${comparison.deltas.mortalityDeltaPercent.toFixed(1)}%`,
        `${comparison.deltas.feedDeltaPercent.toFixed(1)}%`,
        `${comparison.deltas.expensesDeltaPercent.toFixed(1)}%`,
        `${comparison.deltas.incomeDeltaPercent.toFixed(1)}%`,
        `${comparison.deltas.netResultDeltaPercent.toFixed(1)}%`,
    ];

    return [headers.join(","), ...rows.map((row) => row.join(",")), deltaRow.join(",")].join("\n");
}

// ─── Formatting Helpers ─────────────────────────────────────────────

export function formatNumber(num: number, decimals = 0): string {
    return num.toLocaleString("ar-IQ", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    });
}

export function formatCurrency(amount: number): string {
    return amount.toLocaleString("ar-IQ", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }) + " د.ع";
}

export function formatPercent(value: number): string {
    return value.toFixed(2) + "%";
}
