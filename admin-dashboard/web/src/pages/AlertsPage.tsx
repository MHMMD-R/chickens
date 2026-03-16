import { useState, useEffect } from "react";
import { db, functions } from "../lib/firebase";
import { collection, query, where, orderBy, onSnapshot, Timestamp } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Loader2, CheckCircle, AlertTriangle, Package, Skull, Calendar } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { subscribeToOperationalAlerts, type OperationalAlert } from "../lib/operationalAlerts";

interface SystemAlert {
    id: string;
    title: string;
    message: string;
    severity: "info" | "warning" | "critical";
    status: "new" | "acknowledged" | "resolved";
    createdAt: Timestamp;
    farmId?: string;
}

// Union type for display
type DisplayAlert =
    | (SystemAlert & { type: 'system' })
    | (OperationalAlert & { type: 'operational', status: 'new' });

export function AlertsPage() {
    const { user } = useAuth();
    const [systemAlerts, setSystemAlerts] = useState<SystemAlert[]>([]);
    const [opAlerts, setOpAlerts] = useState<OperationalAlert[]>([]);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState<string | null>(null);

    useEffect(() => {
        // 1. System Alerts
        const unsubscribers: (() => void)[] = [];
        const farmAlertsData: Record<string, SystemAlert[]> = {};

        const updateSystemAlerts = () => {
            let allSystemAlerts: SystemAlert[] = [];
            Object.values(farmAlertsData).forEach(alerts => {
                allSystemAlerts = [...allSystemAlerts, ...alerts];
            });
            setSystemAlerts(allSystemAlerts);
        };

        if (user?.farms) {
            const farmIds = Object.keys(user.farms);
            farmIds.forEach(farmId => {
                const q = query(
                    collection(db, "systemAlerts"),
                    where("farmId", "==", farmId),
                    where("status", "in", ["new", "acknowledged"]),
                    orderBy("createdAt", "desc")
                );

                const unsub = onSnapshot(q, (snapshot) => {
                    farmAlertsData[farmId] = snapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    })) as SystemAlert[];
                    updateSystemAlerts();
                }, (error) => {
                    console.error(`System alerts error for farm ${farmId}`, error);
                });
                unsubscribers.push(unsub);
            });
        }

        const unsubSystem = () => unsubscribers.forEach(u => u());

        // 2. Operational Alerts
        let unsubOp = () => { };
        if (user) {
            const farmIds = Object.keys(user.farms ?? {});
            if (farmIds.length > 0) {
                unsubOp = subscribeToOperationalAlerts(farmIds, (alerts) => {
                    setOpAlerts(alerts);
                    setLoading(false);
                }, (error) => {
                    console.error("Operational alerts subscription error:", error);
                    setLoading(false);
                });
            } else {
                setLoading(false);
            }
        } else {
            setLoading(false);
        }

        return () => {
            unsubSystem();
            unsubOp();
        };
    }, [user]);

    const handleAcknowledge = async (alertId: string) => {
        setActionLoading(alertId);
        try {
            const acknowledgeAlert = httpsCallable(functions, 'acknowledgeAlert');
            await acknowledgeAlert({ alertId });
        } catch (error) {
            console.error("Error acknowledging alert", error);
            alert("فشل تحديث التنبيه");
        } finally {
            setActionLoading(null);
        }
    };

    const handleResolve = async (alertId: string) => {
        setActionLoading(alertId);
        try {
            const resolveAlert = httpsCallable(functions, 'resolveAlert');
            await resolveAlert({ alertId });
        } catch (error) {
            console.error("Error resolving alert", error);
            alert("فشل حل التنبيه");
        } finally {
            setActionLoading(null);
        }
    };

    if (loading) return <div className="flex justify-center p-12"><Loader2 className="animate-spin text-primary" /></div>;

    // Merge and Sort
    const allAlerts: DisplayAlert[] = [
        ...systemAlerts.map(a => ({ ...a, type: 'system' as const })),
        ...opAlerts.map(a => ({ ...a, type: 'operational' as const, status: 'new' as const }))
    ].sort((a, b) => {
        // Critical first
        if (a.severity === 'critical' && b.severity !== 'critical') return -1;
        if (a.severity !== 'critical' && b.severity === 'critical') return 1;

        // Then date
        const dateA = a.type === 'system' ? a.createdAt.toMillis() : a.createdAt;
        const dateB = b.type === 'system' ? b.createdAt.toMillis() : b.createdAt;
        return dateB - dateA;
    });

    const getIcon = (alert: DisplayAlert) => {
        if (alert.type === 'operational') {
            switch (alert.category) {
                case 'vaccine': return <Calendar className="w-6 h-6" />;
                case 'stock': return <Package className="w-6 h-6" />;
                case 'mortality': return <Skull className="w-6 h-6" />;
            }
        }
        return <AlertTriangle className="w-6 h-6" />;
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold text-text-primary">التنبيهات</h2>
                    <p className="text-text-muted text-sm mt-1">مراقبة التنبيهات التشغيلية والنظام</p>
                </div>
            </div>

            <div className="grid gap-4">
                {allAlerts.length === 0 ? (
                    <Card className="p-12 text-center bg-surface border-border">
                        <CheckCircle className="w-12 h-12 text-success mx-auto mb-4 opacity-50" />
                        <h3 className="text-lg font-medium text-text-primary">كل الأنظمة مستقرة</h3>
                        <p className="text-text-muted">لا توجد تنبيهات نشطة حالياً</p>
                    </Card>
                ) : (
                    allAlerts.map(alert => (
                        <Card key={alert.id} className={`p-4 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center border-l-4 ${alert.severity === 'critical' ? 'border-l-danger bg-danger/5' :
                            alert.severity === 'warning' ? 'border-l-warning bg-warning/5' :
                                'border-l-info bg-info/5'
                            }`}>
                            <div className="flex gap-4">
                                <div className={`p-2 rounded-full ${alert.severity === 'critical' ? 'bg-danger/20 text-danger' :
                                    alert.severity === 'warning' ? 'bg-warning/20 text-warning' :
                                        'bg-info/20 text-info'
                                    }`}>
                                    {getIcon(alert)}
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        {alert.type === 'operational' && (
                                            <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-sm bg-surface-elevated text-text-muted border border-border">
                                                {alert.category === 'vaccine' ? 'لقاحات' : alert.category === 'stock' ? 'مخزون' : 'نفوق'}
                                            </span>
                                        )}
                                        <h4 className="font-bold text-text-primary text-lg">{alert.title}</h4>
                                    </div>
                                    <p className="text-text-secondary">{alert.message}</p>
                                    <div className="flex gap-2 mt-2 text-xs text-text-muted">
                                        <span>
                                            {new Date(alert.type === 'system' ? alert.createdAt.toMillis() : alert.createdAt).toLocaleString('ar-EG')}
                                        </span>
                                        <span>•</span>
                                        <span>
                                            {alert.type === 'operational' ? alert.farmName : (alert.farmId || "نظام عام")}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-2 w-full md:w-auto">
                                {alert.type === 'system' && (
                                    <>
                                        {alert.status === "new" && (
                                            <Button
                                                onClick={() => handleAcknowledge(alert.id)}
                                                variant="outline"
                                                className="flex-1 md:flex-none"
                                                disabled={actionLoading === alert.id}
                                            >
                                                {actionLoading === alert.id ? <Loader2 className="w-4 h-4 animate-spin" /> : "استلام"}
                                            </Button>
                                        )}
                                        <Button
                                            onClick={() => handleResolve(alert.id)}
                                            variant="default"
                                            className="flex-1 md:flex-none"
                                            disabled={actionLoading === alert.id}
                                        >
                                            {actionLoading === alert.id ? <Loader2 className="w-4 h-4 animate-spin" /> : "حل المشكلة"}
                                        </Button>
                                    </>
                                )}
                                {alert.type === 'operational' && (
                                    <Button variant="ghost" className="text-text-muted cursor-default hover:bg-transparent">
                                        تنبيه تشغيلي
                                    </Button>
                                )}
                            </div>
                        </Card>
                    ))
                )}
            </div>
        </div>
    );
}
