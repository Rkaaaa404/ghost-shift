import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { createBrowserDeps } from './ui/app-deps';
import './ui/theme/app.css';

const root = document.getElementById('root');
if (root === null) throw new Error('Missing #root element.');

createRoot(root).render(
  <StrictMode>
    <App deps={createBrowserDeps()} />
  </StrictMode>,
);
