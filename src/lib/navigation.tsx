import { useState, type ReactNode, createContext, useContext } from 'react';

type Page = 'HOME' | 'FARM_MGMT' | 'FLOCK_MGMT' | 'FEED' | 'HEALTH' | 'ENV' | 'REPORTS' | 'SETTINGS';

interface NavigationContextType {
    currentPage: Page;
    navigateTo: (page: Page) => void;
    goBack: () => void;
    history: Page[];
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

export function useNavigation() {
    const context = useContext(NavigationContext);
    if (!context) {
        throw new Error('useNavigation must be used within a NavigationProvider');
    }
    return context;
}

export function NavigationProvider({ children }: { children: ReactNode }) {
    const [history, setHistory] = useState<Page[]>(['HOME']);

    const currentPage = history[history.length - 1];

    const navigateTo = (page: Page) => {
        setHistory((prev) => [...prev, page]);
    };

    const goBack = () => {
        setHistory((prev) => {
            if (prev.length <= 1) return prev;
            return prev.slice(0, -1);
        });
    };

    return (
        <NavigationContext.Provider value={{ currentPage, navigateTo, goBack, history }}>
            {children}
        </NavigationContext.Provider>
    );
}
