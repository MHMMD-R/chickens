import { useState, useEffect } from "react";
import { db } from "../lib/firebase";
import { collection, query, orderBy, limit, getDocs, Timestamp } from "firebase/firestore";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Loader2, Download } from "lucide-react";

interface AuditLog {
    id: string;
    action: string;
    actorId: string;
    targetId?: string;
    details?: string;
    timestamp: Timestamp;
    metadata?: Record<string, unknown>;
}

export function AuditPage() {
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [loading, setLoading] = useState(true);

    // Filters
    const [limitCount] = useState(50);

    useEffect(() => {
        async function fetchLogs() {
            setLoading(true);
            try {
                const q = query(
                    collection(db, "auditLogs"),
                    orderBy("timestamp", "desc"),
                    limit(limitCount)
                );

                const snapshot = await getDocs(q);
                const fetchedLogs = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as AuditLog[];

                setLogs(fetchedLogs);
            } catch (error) {
                console.error("Error fetching audit logs", error);
            } finally {
                setLoading(false);
            }
        }

        fetchLogs();
    }, [limitCount]);

    const exportCSV = () => {
        const headers = ["ID", "Action", "Actor", "Target", "Time", "Details"];
        const rows = logs.map(log => [
            log.id,
            log.action,
            log.actorId,
            log.targetId || "",
            log.timestamp.toDate().toISOString(),
            JSON.stringify(log.metadata || {})
        ]);

        const csvContent = [
            headers.join(","),
            ...rows.map(r => r.join(","))
        ].join("\n");

        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", `audit_logs_${new Date().toISOString()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold text-text-primary">سجل التدقيق</h2>
                    <p className="text-text-muted text-sm mt-1">تتبع جميع الإجراءات في النظام</p>
                </div>
                <Button onClick={exportCSV} variant="outline" className="gap-2">
                    <Download className="w-4 h-4" />
                    تصدير CSV
                </Button>
            </div>

            <Card className="bg-surface border-border overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-right">
                        <thead className="bg-surface-elevated text-text-secondary text-sm">
                            <tr>
                                <th className="p-4 font-medium">الإجراء</th>
                                <th className="p-4 font-medium">المستخدم</th>
                                <th className="p-4 font-medium">الهدف</th>
                                <th className="p-4 font-medium">التاريخ</th>
                                <th className="p-4 font-medium">التفاصيل</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="p-8 text-center">
                                        <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                                    </td>
                                </tr>
                            ) : logs.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-8 text-center text-text-muted">
                                        لا توجد سجلات
                                    </td>
                                </tr>
                            ) : (
                                logs.map(log => (
                                    <tr key={log.id} className="text-text-secondary hover:bg-surface-elevated/50 transition-colors">
                                        <td className="p-4 font-medium text-text-primary">{log.action}</td>
                                        <td className="p-4 font-mono text-xs text-text-muted">{log.actorId}</td>
                                        <td className="p-4 font-mono text-xs text-text-muted">{log.targetId || "-"}</td>
                                        <td className="p-4 text-sm text-right text-text-secondary">
                                            {log.timestamp.toDate().toLocaleString('en-GB')}
                                        </td>
                                        <td className="p-4 text-xs text-text-muted max-w-xs truncate">
                                            {JSON.stringify(log.metadata)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>
        </div>
    );
}
