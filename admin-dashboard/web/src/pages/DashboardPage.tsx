import { useState, useEffect } from "react";
import { db } from "../lib/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";
import { Card } from "../components/ui/Card";
import { useAuth } from "../hooks/useAuth";
import { Users, Home, Activity, DollarSign, AlertCircle, Bird } from "lucide-react";

interface DashboardStats {
    totalBirds: number;
    activeFarms: number;
    todaysFeed: number;
    activeAlerts: number;
    todaysMortality: number;
    netIncome: number;
}

export function DashboardPage() {
    const { user } = useAuth();
    const [stats, setStats] = useState<DashboardStats>({
        totalBirds: 0,
        activeFarms: 0,
        todaysFeed: 0,
        activeAlerts: 0,
        todaysMortality: 0,
        netIncome: 0
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function fetchStats() {
            if (!user?.farms) return;
            const farmIds = Object.keys(user.farms);

            if (farmIds.length === 0) {
                setLoading(false);
                return;
            }

            try {
                // Parallel fetch for dashboard stats
                // Note: In a real large-scale app, these would be aggregated by a scheduled function
                // For this scale, client-side aggregation is acceptable


                // 1. Active Farms
                const activeFarmsCount = farmIds.length;

                // 2. Total Birds (Count from fields)
                // We aggregate 'birds' from all 'fields' in the user's farms
                // Note: Collection Group query is most efficient here but requires index
                // Fallback: Loop farms and subcollections if no CG index (we have CG index for some, check rules)
                // Actually, let's use the 'farms/{farmId}/fields' subcollection.
                // Since there might be many farms, we'll try a Collection Group query filtered by farmIds if possible,
                // but 'in' query limit is 10. For scalability, we'll loop or use parallel promises.

                let totalBirds = 0;
                let todaysFeed = 0;
                let todaysMortality = 0;
                let netIncome = 0;

                // Helper to fetch farm data
                // Limit concurrency if needed, but for < 10 farms Promise.all is fine
                const farmPromises = farmIds.map(async (farmId) => {
                    // Birds from Fields
                    const fieldsSnap = await getDocs(collection(db, `farms/${farmId}/fields`));
                    const birdsOnFarm = fieldsSnap.docs.reduce((acc, doc) => acc + (Number(doc.data().birds) || 0), 0);

                    // Daily records (Feed, Loss)
                    // Use local date for "Today"
                    const now = new Date();
                    const year = now.getFullYear();
                    const month = String(now.getMonth() + 1).padStart(2, '0');
                    const day = String(now.getDate()).padStart(2, '0');
                    const todayStr = `${year}-${month}-${day}`;

                    // Feed
                    const feedQuery = query(collection(db, `farms/${farmId}/feedRecords`), where("date", "==", todayStr));
                    const feedSnap = await getDocs(feedQuery);
                    const feedOnFarm = feedSnap.docs.reduce((acc, doc) => {
                        const d = doc.data();
                        return acc + (Number(d.todayKg) || Number(d.amount) || 0);
                    }, 0);

                    // Mortality
                    const lossQuery = query(collection(db, `farms/${farmId}/lossRecords`), where("date", "==", todayStr));
                    const lossSnap = await getDocs(lossQuery);
                    const deathOnFarm = lossSnap.docs.reduce((acc, doc) => acc + (Number(doc.data().deathsCount) || 0), 0);

                    // Income (Sales - Expenses)
                    // Assuming `sales` and `financeTransactions` (type=expense)
                    // This is complex calculate correctly without strict accounting periods, 
                    // but we'll do a simple "today" cash flow check.

                    // Sales
                    const salesQuery = query(collection(db, `farms/${farmId}/sales`), where("date", "==", todayStr));
                    const salesSnap = await getDocs(salesQuery);
                    const salesOnFarm = salesSnap.docs.reduce((acc, doc) => acc + (Number(doc.data().totalAmount) || 0), 0);

                    // Expenses
                    const expensesQuery = query(
                        collection(db, `farms/${farmId}/financeTransactions`),
                        where("date", "==", todayStr),
                        where("type", "==", "expense")
                    );
                    const expensesSnap = await getDocs(expensesQuery);
                    const expensesOnFarm = expensesSnap.docs.reduce((acc, doc) => acc + (Number(doc.data().amount) || 0), 0);

                    return {
                        birds: birdsOnFarm,
                        feed: feedOnFarm,
                        deaths: deathOnFarm,
                        net: salesOnFarm - expensesOnFarm
                    };
                });

                const farmResults = await Promise.all(farmPromises);

                farmResults.forEach(res => {
                    totalBirds += res.birds;
                    todaysFeed += res.feed;
                    todaysMortality += res.deaths;
                    netIncome += res.net;
                });

                // 3. Active Alerts
                const alertsPromises = farmIds.map(async (farmId) => {
                    const alertsQuery = query(
                        collection(db, "systemAlerts"),
                        where("farmId", "==", farmId),
                        where("status", "in", ["new", "acknowledged"])
                    );
                    const alertsSnap = await getDocs(alertsQuery);
                    return alertsSnap.size;
                });
                const alertCounts = await Promise.all(alertsPromises);
                const activeAlerts = alertCounts.reduce((acc, count) => acc + count, 0);

                setStats({
                    totalBirds,
                    activeFarms: activeFarmsCount,
                    todaysFeed,
                    activeAlerts,
                    todaysMortality,
                    netIncome
                });

            } catch (error) {
                console.error("Error fetching dashboard stats", error);
            } finally {
                setLoading(false);
            }
        }

        fetchStats();
    }, [user]);

    const statCards = [
        { label: "إجمالي الطيور", value: stats.totalBirds.toLocaleString(), icon: Bird, color: "text-info", bg: "bg-info/10" },
        { label: "الحظائر النشطة", value: stats.activeFarms, icon: Home, color: "text-success", bg: "bg-success/10" },
        { label: "استهلاك العلف (اليوم)", value: `${stats.todaysFeed} kg`, icon: Activity, color: "text-warning", bg: "bg-warning/10" },
        { label: "التنبيهات النشطة", value: stats.activeAlerts, icon: AlertCircle, color: "text-danger", bg: "bg-danger/10" },
        { label: "نفوق اليوم", value: stats.todaysMortality, icon: Users, color: "text-text-muted", bg: "bg-surface-elevated" }, // Using Users icon as generic for mortality if Skull not available
        { label: "صافي اليوم", value: `${stats.netIncome} SAR`, icon: DollarSign, color: "text-success", bg: "bg-success/10" },
    ];

    return (
        <div className="space-y-8">
            <div>
                <h2 className="text-2xl font-bold text-text-primary">لوحة القيادة</h2>
                <p className="text-text-muted text-sm mt-1">نظرة عامة على أداء المزارع</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {statCards.map((stat, idx) => (
                    <Card key={idx} className="p-6 flex items-center gap-4">
                        <div className={`p-3 rounded-lg ${stat.bg} ${stat.color}`}>
                            <stat.icon className="w-6 h-6" />
                        </div>
                        <div>
                            <p className="text-sm text-text-muted font-medium">{stat.label}</p>
                            <h3 className="text-2xl font-bold text-text-primary mt-1">{loading ? "..." : stat.value}</h3>
                        </div>
                    </Card>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Recent Activity / Charts Placeholder */}
                <Card className="p-6 min-h-[300px]">
                    <h3 className="text-lg font-bold text-text-primary mb-4">الأداء المالي (آخر 7 أيام)</h3>
                    <div className="h-full flex items-center justify-center text-text-muted text-sm">
                        سيتم إضافة الرسم البياني هنا
                    </div>
                </Card>

                <Card className="p-6 min-h-[300px]">
                    <h3 className="text-lg font-bold text-text-primary mb-4">استهلاك العلف (مقارنة)</h3>
                    <div className="h-full flex items-center justify-center text-text-muted text-sm">
                        سيتم إضافة الرسم البياني هنا
                    </div>
                </Card>
            </div>
        </div>
    );
}
