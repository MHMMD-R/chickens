/**
 * Authentication hook for Admin Dashboard
 * Provides real Firebase Auth integration with role-based claims
 */
import React, { useState, useEffect, useCallback, createContext, useContext, type ReactNode, type ReactElement } from "react";
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut,
    type User as FirebaseUser,
} from "firebase/auth";
import { auth } from "../lib/firebase";
import type { AuthUser, AuthState, LoginCredentials, UserRole } from "../types/auth";

interface AuthContextValue extends AuthState {
    login: (credentials: LoginCredentials) => Promise<void>;
    logout: () => Promise<void>;
    hasRole: (farmId: string, roles: UserRole[]) => boolean;
    isMember: (farmId: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function mapFirebaseUser(fbUser: FirebaseUser): Promise<AuthUser> {
    try {
        const tokenResult = await fbUser.getIdTokenResult();
        const claims = tokenResult.claims;

        // Safe casting with default values fallback
        const rawFarms = (claims.farms || {}) as Record<string, { role: UserRole; app?: boolean; dashboard?: boolean; status?: "active" | "suspended" | "pending" }>;
        const farms: AuthUser['farms'] = {};

        Object.entries(rawFarms).forEach(([farmId, data]) => {
            farms[farmId] = {
                role: data.role,
                app: data.app ?? true, // Default to true if missing (backward compat)
                dashboard: data.dashboard ?? false,
                status: data.status ?? "active"
            };
        });

        return {
            uid: fbUser.uid,
            email: fbUser.email,
            displayName: fbUser.displayName,
            farms,
        };
    } catch (e) {
        console.error("Failed to get token result", e);
        return {
            uid: fbUser.uid,
            email: fbUser.email,
            displayName: fbUser.displayName,
            farms: {},
        };
    }
}

export function AuthProvider({ children }: { children: ReactNode }): ReactElement {
    const [state, setState] = useState<AuthState>({
        user: null,
        loading: true,
        error: null,
    });

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(
            auth,
            async (fbUser) => {
                if (fbUser) {
                    try {
                        const user = await mapFirebaseUser(fbUser);
                        setState({
                            user,
                            loading: false,
                            error: null,
                        });
                    } catch {
                        setState({
                            user: null,
                            loading: false,
                            error: "Failed to load user profile",
                        });
                    }
                } else {
                    setState({
                        user: null,
                        loading: false,
                        error: null,
                    });
                }
            },
            (error) => {
                setState({
                    user: null,
                    loading: false,
                    error: error.message,
                });
            }
        );

        return () => unsubscribe();
    }, []);

    const login = useCallback(async (credentials: LoginCredentials) => {
        setState((prev) => ({ ...prev, loading: true, error: null }));
        try {
            const result = await signInWithEmailAndPassword(
                auth,
                credentials.email,
                credentials.password
            );
            // Force token refresh to get custom claims
            await result.user.getIdToken(true);
            const user = await mapFirebaseUser(result.user);
            setState({
                user,
                loading: false,
                error: null,
            });
        } catch (error) {
            setState((prev) => ({
                ...prev,
                loading: false,
                error: error instanceof Error ? error.message : "فشل تسجيل الدخول",
            }));
            throw error;
        }
    }, []);

    const logout = useCallback(async () => {
        await signOut(auth);
        setState({
            user: null,
            loading: false,
            error: null,
        });
    }, []);

    const hasRole = useCallback(
        (farmId: string, roles: UserRole[]): boolean => {
            if (!state.user) return false;
            const userRole = state.user.farms[farmId]?.role;
            return userRole ? roles.includes(userRole) : false;
        },
        [state.user]
    );

    const isMember = useCallback(
        (farmId: string): boolean => {
            if (!state.user) return false;
            return state.user.farms[farmId] !== undefined;
        },
        [state.user]
    );

    const value: AuthContextValue = {
        ...state,
        login,
        logout,
        hasRole,
        isMember,
    };

    return React.createElement(AuthContext.Provider, { value }, children);
}

export function useAuth(): AuthContextValue {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within AuthProvider");
    }
    return context;
}

export function useAuthUser(): AuthUser | null {
    return useAuth().user;
}

export function useRoleGuard(farmId: string, roles: UserRole[]): boolean {
    return useAuth().hasRole(farmId, roles);
}
