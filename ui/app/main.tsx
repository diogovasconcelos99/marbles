import './zodConfig';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadSeedWorld, SEED_YEAR } from '../../engine';
import { randomSeed, teamOptions } from '../features/new-career';
import { indexedDbSaveSlot } from '../save';
import { App } from './App';
import { Crashed } from './Crashed';
import { ErrorBoundary } from './ErrorBoundary';
import { createGameStore } from './gameStore';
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
