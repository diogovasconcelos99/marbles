import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadSeedWorld } from '../engine';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { createGameStore } from './gameStore';
import { randomSeed } from './randomSeed';
import { indexedDbSaveSlot } from './saveSlot';
import { Crashed } from './screens/Crashed';
import './global.css';

const store = createGameStore(loadSeedWorld(), randomSeed, indexedDbSaveSlot());
void store.load();

const container = document.querySelector<HTMLElement>('#app');
if (!container) throw new Error('Missing #app element');

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary fallback={<Crashed onReload={() => window.location.reload()} />}>
      <App store={store} />
    </ErrorBoundary>
  </StrictMode>,
);
