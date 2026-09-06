import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { createMockBridge } from './mock-bridge.ts';
import './styles.css';

// RNF-VM-1 / RF-IPC-3 — em produção, window.metar já vem do preload; fora do Electron
// (`vite` sozinho, num navegador comum), usamos um bridge de exemplo só para dev.
if (window.metar === undefined) {
  window.metar = createMockBridge();
}

const container = document.getElementById('root');
if (container === null) throw new Error('elemento #root não encontrado');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
