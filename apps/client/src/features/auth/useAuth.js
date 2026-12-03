import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { selectAuth } from './authSlice';
import { useLogoutMutation, useMeQuery } from './authApi';
import { sessionExpired } from '../../app/actions';

/** Current user + auth status from the store. */
export function useAuth() {
  const { user, status } = useSelector(selectAuth);
  return { user, status, isAuthenticated: status === 'authenticated' };
}

/** Runs once when the app opens: asks the API whether the session cookie is still valid. */
export function useSessionCheck() {
  const { status } = useSelector(selectAuth);
  useMeQuery(undefined, { skip: status !== 'checking' });
  return status;
}

export function useLogout() {
  const [logout, { isLoading }] = useLogoutMutation();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const run = useCallback(async () => {
    try {
      await logout().unwrap();
    } catch {
      dispatch(sessionExpired()); // offline? sign out locally anyway
    }
    toast.success('تم تسجيل الخروج');
    navigate('/login', { replace: true });
  }, [dispatch, logout, navigate]);

  return { logout: run, isLoggingOut: isLoading };
}
