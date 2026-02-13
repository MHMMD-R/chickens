import { useState } from 'react';
import { AppLauncher } from './components/launcher/AppLauncher';
import { FieldsPage } from './components/pages/FieldsPage';
import { FeedingPage } from './components/pages/FeedingPage';
import { VaccinesPage } from './components/pages/VaccinesPage';
import { SalesPage } from './components/pages/SalesPage';

type Page = 'launcher' | 'fields' | 'feeding' | 'vaccines' | 'sales';

function App() {
  const [page, setPage] = useState<Page>('launcher');

  if (page === 'fields') {
    return <FieldsPage onBack={() => setPage('launcher')} />;
  }

  if (page === 'feeding') {
    return <FeedingPage onBack={() => setPage('launcher')} />;
  }

  if (page === 'vaccines') {
    return <VaccinesPage onBack={() => setPage('launcher')} />;
  }

  if (page === 'sales') {
    return <SalesPage onBack={() => setPage('launcher')} />;
  }

  return <AppLauncher onNavigate={(p) => setPage(p as Page)} />;
}

export default App;
