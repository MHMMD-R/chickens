/**
 * App Shell with sidebar and topbar for admin dashboard
 * RTL-compatible layout
 */
import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

const navItems = [
    { path: "/app", label: "الرئيسية", icon: "🏠" },
    { path: "/app/farms", label: "المزارع", icon: "🌾" },
    { path: "/app/users", label: "المستخدمين", icon: "👥" },
    { path: "/app/alerts", label: "التنبيهات", icon: "🔔" },
    { path: "/app/audit", label: "سجل التدقيق", icon: "📋" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [sidebarOpen, setSidebarOpen] = useState(true);

    const handleLogout = async () => {
        await logout();
        navigate("/login");
    };

    return (
        <div className="flex min-h-screen bg-background font-sans text-text-primary">
            {/* Sidebar */}
            <aside
                className={`
                    flex flex-col bg-surface border-l border-border transition-all duration-200 ease-in-out
                    ${sidebarOpen ? "w-[240px]" : "w-[64px]"}
                `}
            >
                {/* Logo */}
                <div className="p-5 border-b border-border flex items-center gap-3">
                    <div className="w-8 h-8 bg-primary rounded-md flex items-center justify-center font-bold text-white shrink-0">
                        A
                    </div>
                    {sidebarOpen && (
                        <span className="text-text-primary font-semibold text-base whitespace-nowrap overflow-hidden">
                            إدارة المزارع
                        </span>
                    )}
                </div>

                {/* Nav Items */}
                <nav className="p-3 flex-1 overflow-y-auto">
                    {navItems.map((item) => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            className={({ isActive }) => `
                                flex items-center gap-3 px-4 py-3 rounded-md mb-1 transition-all duration-150
                                ${isActive
                                    ? "bg-primary/10 text-primary"
                                    : "text-text-secondary hover:bg-surface-elevated hover:text-text-primary"
                                }
                            `}
                        >
                            <span className="text-lg shrink-0 w-6 text-center">{item.icon}</span>
                            {sidebarOpen && (
                                <span className="text-sm font-medium whitespace-nowrap overflow-hidden">{item.label}</span>
                            )}
                        </NavLink>
                    ))}
                </nav>

                {/* Toggle Button */}
                <button
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    className="p-3 bg-transparent border-none border-t border-border text-text-muted hover:text-text-primary cursor-pointer transition-colors"
                >
                    {sidebarOpen ? "◀" : "▶"}
                </button>
            </aside>

            {/* Main Content */}
            <div className="flex-1 flex flex-col min-w-0">
                {/* Topbar */}
                <header className="h-16 bg-surface border-b border-border flex items-center justify-between px-6">
                    <h1 className="text-text-primary text-lg font-semibold m-0 truncate">
                        لوحة الإدارة
                    </h1>

                    <div className="flex items-center gap-4">
                        {user && (
                            <>
                                <span className="text-text-secondary text-sm hidden sm:inline-block">
                                    {user.email}
                                </span>
                                <button
                                    onClick={handleLogout}
                                    className="px-4 py-2 bg-transparent border border-border rounded-md text-text-secondary hover:text-text-primary hover:border-border-hover cursor-pointer text-sm transition-colors"
                                >
                                    تسجيل الخروج
                                </button>
                            </>
                        )}
                    </div>
                </header>

                {/* Page Content */}
                <main className="flex-1 p-6 overflow-auto">
                    {children}
                </main>
            </div>
        </div>
    );
}
