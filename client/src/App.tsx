import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { HomePage } from './pages/HomePage.tsx';
import { JoinPage } from './pages/JoinPage.tsx';
import { PlayPage } from './pages/PlayPage.tsx';
import { HostPage } from './pages/HostPage.tsx';
import { ScreenPage } from './pages/ScreenPage.tsx';
import { CollectionsPage } from './pages/CollectionsPage.tsx';
import { ErrorScreen } from './components/ui.tsx';
import { t, useLang } from './lib/i18n.ts';

export function App() {
  // Re-render every page when the language changes (pages re-attach to their room, like a quick reload).
  const lang = useLang();
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || undefined}>
      <Routes key={lang}>
        <Route path="/" element={<HomePage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/join/:code" element={<JoinPage />} />
        <Route path="/play/:code" element={<PlayPage />} />
        <Route path="/host/:code" element={<HostPage />} />
        <Route path="/screen/:code" element={<ScreenPage />} />
        <Route path="/collections" element={<CollectionsPage />} />
        <Route path="*" element={<ErrorScreen title={t('Page not found')} />} />
      </Routes>
    </BrowserRouter>
  );
}
