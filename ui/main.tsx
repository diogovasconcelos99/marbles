import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadSeedWorld, SEED_YEAR } from '../engine';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { teamOptions } from './driverOptions';
import { createGameStore } from './gameStore';
import { randomSeed } from './randomSeed';
import { indexedDbSaveSlot } from './saveSlot';
import { Crashed } from './screens/Crashed';
import './global.css';

/* Read once: the store starts careers from this world, and Choose driver lists its grid. */
const seedWorld = loadSeedWorld();
const store = createGameStore(seedWorld, randomSeed, indexedDbSaveSlot());
const teams = teamOptions(seedWorld, SEED_YEAR);
void store.load();

const container = document.querySelector<HTMLElement>('#app');
if (!container) throw new Error('Missing #app element');

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary fallback={<Crashed onReload={() => window.location.reload()} />}>
      <App store={store} teams={teams} />
    </ErrorBoundary>
  </StrictMode>,
);
