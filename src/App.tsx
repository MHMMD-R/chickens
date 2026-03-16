import { useState } from 'react';
import { AppLauncher } from './components/launcher/AppLauncher';
import { FieldsPage } from './components/pages/FieldsPage';
import { FeedingPage } from './components/pages/FeedingPage';
import { VaccinesPage } from './components/pages/VaccinesPage';
import { SalesPage } from './components/pages/SalesPage';
import { LossesPage } from './components/pages/LossesPage';
import { FinancePage } from './components/pages/FinancePage';
import { ReportsAnalysisPage } from './components/pages/ReportsAnalysisPage';
import { WarehousePage } from './components/pages/WarehousePage';
import { NotificationsPage } from './components/pages/NotificationsPage';

type Page = 'launcher' | 'fields' | 'feeding' | 'vaccines' | 'sales' | 'losses' | 'finance' | 'reports' | 'warehouse' | 'notifications';

function App() {
  const [page, setPage] = useState<Page>('launcher');

  const renderPage = () => {
    switch (page) {
      case 'notifications':
        return <NotificationsPage onBack={() => setPage('launcher')} />;
      case 'fields':
        return <FieldsPage onBack={() => setPage('launcher')} />;
      case 'feeding':
        return <FeedingPage onBack={() => setPage('launcher')} />;
      case 'vaccines':
        return <VaccinesPage onBack={() => setPage('launcher')} />;
      case 'sales':
        return <SalesPage onBack={() => setPage('launcher')} />;
      case 'losses':
        return <LossesPage onBack={() => setPage('launcher')} />;
      case 'finance':
        return <FinancePage onBack={() => setPage('launcher')} />;
      case 'reports':
        return <ReportsAnalysisPage onBack={() => setPage('launcher')} onNavigateToFinance={() => setPage('finance')} />;
      case 'warehouse':
        return <WarehousePage onBack={() => setPage('launcher')} />;
      default:
        return <AppLauncher onNavigate={(p) => setPage(p as Page)} />;
    }
  };

  return renderPage();
}

export default App;
