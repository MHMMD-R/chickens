/**
 * Users Management Page
 * Lists farm members and provides management actions (Invite, Role, Suspend)
 */
import { useState, useEffect } from "react";
import { useAuth } from "../hooks/useAuth";
import { db } from "../lib/firebase";
import { collectionGroup, query, where, getDocs, collection, documentId, Timestamp } from "firebase/firestore";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { Loader2, UserPlus, Shield, Ban } from "lucide-react";
import { UserRole } from "../types/auth";

interface RawMembership {
    id: string;
    userId: string;
    farmId: string;
    role: UserRole;
    status: "active" | "suspended" | "pending";
    createdAt?: Timestamp;
}

interface FarmMember {
    id: string; // membershipId
    userId: string;
    farmId: string;
    role: UserRole;
    status: "active" | "suspended" | "pending";
    email?: string; // Denormalized or fetched
    displayName?: string;
    joinedAt?: string;
}

export function UsersPage() {
    const { user } = useAuth();
    const [members, setMembers] = useState<FarmMember[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [filterRole, setFilterRole] = useState<string>("all");

    // Fetch members logic
    useEffect(() => {
        async function fetchMembers() {
            if (!user?.farms) return;

            const farmIds = Object.keys(user.farms);
            if (farmIds.length === 0) {
                setLoading(false);
                return;
            }

            try {
                // In a real app with many farms, we'd paginate or select specific farm.
                // For Phase 3, we fetch members for all accessible farms (limited scale).
                // Using collectionGroup on 'farmMemberships' requires index on farmId.
                const q = query(
                    collectionGroup(db, "farmMemberships"),
                    where("farmId", "in", farmIds.slice(0, 10)) // Firestore 'in' limit
                );

                const snapshot = await getDocs(q);
                const fetchedMembers: FarmMember[] = [];

                // We need to fetch user profiles to get emails/names
                // For efficiency, we could implement a callable `getFarmMembers`
                // But for now, client-side join is acceptable for MVP

                // TODO: For Phase 3 MVP, we display the membership data directly.
                // Email might be missing if not denormalized. 
                // We'll assume we can get it from member doc or it's just ID for now.
                // (Refinement: Cloud function `inviteUser` creates membership. 
                // Does it store email? Phase 1 schema says `userId` only.
                // WE might need to fetch profiles. Let's list IDs first.)

                const memberships = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as unknown as RawMembership[];

                // Fetch user profiles for these memberships
                const userIds = [...new Set(memberships.map((m) => m.userId))];
                const userProfiles: Record<string, unknown> = {};

                // Fetch in batches of 10 due to Firestore 'in' limit
                for (let i = 0; i < userIds.length; i += 10) {
                    const batchIds = userIds.slice(i, i + 10);
                    if (batchIds.length === 0) continue;

                    try {
                        // We access 'users' collection. 
                        // Ensure security rules allow this or use a callable if blocked.
                        // For Phase 3 verify, we assume admin has read access to users.
                        const usersQ = query(
                            collection(db, "users"),
                            where(documentId(), "in", batchIds)
                        );
                        const usersSnap = await getDocs(usersQ);
                        usersSnap.forEach(doc => {
                            userProfiles[doc.id] = doc.data();
                        });
                    } catch (err) {
                        console.warn("Could not fetch user profiles batch", err);
                    }
                }

                memberships.forEach((data) => {
                    const profile = userProfiles[data.userId] as { email?: string, displayName?: string } | undefined;
                    fetchedMembers.push({
                        id: data.id,
                        userId: data.userId,
                        farmId: data.farmId,
                        role: data.role,
                        status: data.status,
                        email: profile?.email || "N/A",
                        displayName: profile?.displayName || "Unknown",
                        joinedAt: data.createdAt?.toDate().toISOString(),
                    });
                });

                setMembers(fetchedMembers);
            } catch (err) {
                console.error("Error fetching members:", err);
                setError("فشل تحميل قائمة المستخدمين");
            } finally {
                setLoading(false);
            }
        }

        fetchMembers();
    }, [user]);

    const filteredMembers = members.filter(m =>
        filterRole === "all" || m.role === filterRole
    );

    if (loading) {
        return (
            <div className="flex justify-center items-center h-64">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold text-text-primary">إدارة المستخدمين</h2>
                    <p className="text-text-muted text-sm mt-1">عرض وإدارة أعضاء المزارع</p>
                </div>
                <Button className="gap-2 bg-primary hover:bg-primary-hover">
                    <UserPlus className="w-4 h-4" />
                    دعوة مستخدم
                </Button>
            </div>

            {/* Filters */}
            <div className="flex gap-2">
                {["all", "owner", "admin", "supervisor", "worker"].map(role => (
                    <Button
                        key={role}
                        variant={filterRole === role ? "default" : "outline"}
                        size="sm"
                        onClick={() => setFilterRole(role)}
                        className="capitalize"
                    >
                        {role === "all" ? "الكل" : role}
                    </Button>
                ))}
            </div>

            {/* Members List */}
            <div className="grid gap-4">
                {error && (
                    <div className="p-4 bg-danger/10 border border-danger/20 rounded text-danger">
                        {error}
                    </div>
                )}

                {filteredMembers.length === 0 ? (
                    <Card className="p-8 text-center bg-surface border-border">
                        <p className="text-text-muted">لا يوجد مستخدمين مطابقين</p>
                    </Card>
                ) : (
                    filteredMembers.map(member => (
                        <Card key={member.id} className="p-4 flex items-center justify-between bg-surface border-border">
                            <div className="flex items-center gap-4">
                                <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold">
                                    {member.role[0].toUpperCase()}
                                </div>
                                <div>
                                    <div className="font-medium text-text-primary">{member.userId}</div>
                                    <div className="text-sm text-text-secondary flex items-center gap-2">
                                        <span>Farm: {member.farmId}</span>
                                        <span>•</span>
                                        <Badge variant={member.status === "active" ? "success" : "destructive"}>
                                            {member.status}
                                        </Badge>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <Button variant="ghost" size="icon" title="تعديل الصلاحيات">
                                    <Shield className="w-4 h-4 text-text-secondary" />
                                </Button>
                                <Button variant="ghost" size="icon" title="تعليق الحساب" className="text-danger hover:text-danger/80">
                                    <Ban className="w-4 h-4" />
                                </Button>
                            </div>
                        </Card>
                    ))
                )}
            </div>
        </div>
    );
}
