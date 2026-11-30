import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import '@/stores/themeStore';
import '@/i18n';
import { useAuthStore } from '@/stores/authStore';

// Sync-restore localStorage session before first paint; avoid desktop flash of marketing site before workspace
useAuthStore.getState().hydrate();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
