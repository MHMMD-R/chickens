/**
 * Authentication and RBAC types for Admin Dashboard
 */

export type UserRole = "owner" | "admin" | "supervisor" | "worker";

export interface FarmMembership {
    farmId: string;
    role: UserRole;
    name: string;
    canUseApp: boolean;
    canUseDashboard: boolean;
    status: "active" | "suspended" | "pending";
}

export interface AuthUser {
    uid: string;
    email: string | null;
    displayName: string | null;
    farms: Record<string, {
        role: UserRole;
        app: boolean;
        dashboard: boolean;
        status: "active" | "suspended" | "pending";
    }>;
}

export interface AuthState {
    user: AuthUser | null;
    loading: boolean;
    error: string | null;
}

export interface LoginCredentials {
    email: string;
    password: string;
}
