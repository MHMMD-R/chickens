/**
 * Protected Route component for role-based access control
 */
import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import type { UserRole } from "../types/auth";

interface ProtectedRouteProps {
    children: React.ReactNode;
    farmId?: string;
    requiredRoles?: UserRole[];
}

export function ProtectedRoute({
    children,
    farmId,
    requiredRoles,
}: ProtectedRouteProps) {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    height: "100vh",
                    background: "#0B0C0E",
                }}
            >
                <div style={{ color: "#F28B1A" }}>جاري التحميل...</div>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    // If specific farm and roles required, check them
    if (farmId && requiredRoles) {
        const hasRequiredRole = requiredRoles.some(
            (role) => user.farms[farmId]?.role === role
        );
        if (!hasRequiredRole) {
            return <Navigate to="/app" replace />;
        }
    }

    return <>{children}</>;
}
