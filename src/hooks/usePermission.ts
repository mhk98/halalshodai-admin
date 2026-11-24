import { hasPermission, useAuthStore } from '../store/auth';

export function usePermission(permission?: string | string[]) {
  const admin = useAuthStore((s) => s.admin);
  return hasPermission(admin, permission);
}
