import { useCallback, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { selectAuth, selectPermissions } from './authSlice';
import { useLogoutMutation, useMeQuery } from './authApi';
import { sessionExpired } from '../../app/actions';

export function useAuth() {
  const { user, status } = useSelector(selectAuth);
  return { user, status, isAuthenticated: status === 'authenticated' };
}

/** Runs once when the dashboard opens: is the admin session cookie still valid? */
export function useSessionCheck() {
  const { status } = useSelector(selectAuth);
  useMeQuery(undefined, { skip: status !== 'checking' });
  return status;
}

/**
 * const { can, permissions } = usePermissions();
 * can(PERMISSIONS.FINANCE_READ) → true/false
 */
export function usePermissions() {
  const permissions = useSelector(selectPermissions);
  return useMemo(() => {
    const granted = new Set(permissions);
    return { permissions, can: (permission) => granted.has(permission) };
  }, [permissions]);
}

export function useLogout() {
  const [logout, { isLoading }] = useLogoutMutation();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const run = useCallback(async () => {
    try {
      await logout().unwrap();
    } catch {
      dispatch(sessionExpired());
    }
    toast.success('تم تسجيل الخروج');
    navigate('/login', { replace: true });
  }, [dispatch, logout, navigate]);

  return { logout: run, isLoggingOut: isLoading };
}
