import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initLocalDb } from './lib/localdb/db'
import { startSyncEngine } from './lib/sync/syncEngine'

async function bootstrap() {
  try {
    await initLocalDb();
    startSyncEngine();
  } catch (error) {
    console.error("Failed to initialize local DB:", error);
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

bootstrap();
