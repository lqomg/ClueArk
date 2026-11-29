import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import '@/stores/themeStore';
import '@/i18n';
import { useAuthStore } from '@/stores/authStore';

// 首屏前同步恢复 localStorage 会话，避免桌面端先闪官网再进工作台
useAuthStore.getState().hydrate();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
