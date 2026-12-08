import { createGameState } from '../engine';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app element');

const state = createGameState(1);

const heading = document.createElement('h1');
heading.textContent = 'Marbles';

const status = document.createElement('p');
status.textContent = `Engine ready (seed ${state.seed}, schema v${state.schemaVersion}).`;

app.replaceChildren(heading, status);
