import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadSeedWorld } from '../engine';
import { App } from './App';
import { createGameStore } from './gameStore';
import { randomSeed } from './randomSeed';
import { indexedDbSaveSlot } from './saveSlot';
import './global.css';

const store = createGameStore(loadSeedWorld(), randomSeed, indexedDbSaveSlot());
void store.load();

const container = document.querySelector<HTMLElement>('#app');
if (!container) throw new Error('Missing #app element');

createRoot(container).render(
  <StrictMode>
    <App store={store} />
  </StrictMode>,
);
