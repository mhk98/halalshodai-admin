import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from './routes';
import { refreshSession } from './api/client';
import { useAuthStore } from './store/auth';
import { useUiStore } from './store/ui';
import { APP_NAME } from './lib/constants';

export default function App() {
  const lang = useUiStore((s) => s.lang);

  // Restore the session from the httpOnly refresh cookie on first load.
  useEffect(() => {
    useAuthStore.getState().setStatus('loading');
    refreshSession();
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = APP_NAME;
  }, [lang]);

  return <RouterProvider router={router} />;
}
