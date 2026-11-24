import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuthStore } from '../store/auth';
import { usePermission } from '../hooks/usePermission';
import { PageLoader } from '../components/ui';
import { useT } from '../i18n';

/** Requires an authenticated admin; otherwise redirects to /login (remembering the target). */
export function RequireAuth() {
  const status = useAuthStore((s) => s.status);
  const location = useLocation();
  if (status === 'idle' || status === 'loading') return <PageLoader />;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

/** Renders children only when the admin has the permission(s). */
export function RequirePermission({ permission, children }: { permission?: string | string[]; children: ReactNode }) {
  const allowed = usePermission(permission);
  const { t } = useT();
  if (allowed) return <>{children}</>;
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <ShieldAlert className="mb-3 h-12 w-12 text-amber-500" />
      <h1 className="text-lg font-semibold text-gray-800">{t('error.forbiddenTitle')}</h1>
      <p className="mt-1 text-sm text-gray-500">{t('error.forbiddenText')}</p>
    </div>
  );
}
