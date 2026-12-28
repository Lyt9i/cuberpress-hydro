import '@fontsource-variable/onest';
import './styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import logo from './assets/cuberpress.jpg';
import { App } from './ui/App.tsx';

const icon = document.createElement('link');
icon.rel = 'icon';
icon.href = logo;
document.head.append(icon);

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
