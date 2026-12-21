import { createContext, useCallback, useEffect, useState } from 'react';
import { useLanguage } from '../hooks/useLanguage';
import { authService } from '../services/authService';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { setLanguage } = useLanguage();
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('civic_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('civic_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('civic_token')));

  const saveSession = useCallback(
    (nextToken, nextUser) => {
      localStorage.setItem('civic_token', nextToken);
      localStorage.setItem('civic_user', JSON.stringify(nextUser));
      setToken(nextToken);
      setUser(nextUser);
      if (nextUser?.preferred_language) {
        setLanguage(nextUser.preferred_language);
      }
    },
    [setLanguage]
  );

  const logout = useCallback(() => {
    localStorage.removeItem('civic_token');
    localStorage.removeItem('civic_user');
    setToken(null);
    setUser(null);
  }, []);

  const refreshMe = useCallback(async () => {
    if (!localStorage.getItem('civic_token')) {
      setLoading(false);
      return;
    }
    try {
      const me = await authService.getMe();
      setUser(me);
      localStorage.setItem('civic_user', JSON.stringify(me));
      if (me?.preferred_language && !localStorage.getItem('civic_lang')) {
        setLanguage(me.preferred_language);
      }
    } catch (err) {
      if (err?.response?.status === 401 || !localStorage.getItem('civic_token')) {
        logout();
      }
    } finally {
      setLoading(false);
    }
  }, [logout, setLanguage]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (credentials) => {
    const res = await authService.login(credentials);
    saveSession(res.access_token, res.user);
    return res.user;
  };

  const register = async (payload) => {
    const res = await authService.register(payload);
    saveSession(res.access_token, res.user);
    return res.user;
  };

  const updateUserLocal = (updatedUser) => {
    setUser(updatedUser);
    localStorage.setItem('civic_user', JSON.stringify(updatedUser));
    if (updatedUser?.preferred_language) {
      setLanguage(updatedUser.preferred_language);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        logout,
        refreshMe,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
