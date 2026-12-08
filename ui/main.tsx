import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './global.css';

const container = document.querySelector<HTMLElement>('#app');
if (!container) throw new Error('Missing #app element');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
