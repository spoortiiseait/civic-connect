import axios from 'axios';

const baseURL = import.meta.env?.VITE_API_BASE_URL
  ? `${import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '')}/api`
  : '/api';

const api = axios.create({
  baseURL,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('civic_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || '';
    if (!error.response) {
      error.friendlyMessage = 'Backend server is unavailable. Ensure FastAPI is running.';
    } else if (error.response.status === 401) {
      if (!url.includes('/auth/login') && !url.includes('/auth/register')) {
        localStorage.removeItem('civic_token');
        localStorage.removeItem('civic_user');
        error.friendlyMessage = 'Session expired. Please sign in again.';
      }
    } else if (error.response.status === 503) {
      error.friendlyMessage = 'Database service is temporarily unavailable.';
    }
    return Promise.reject(error);
  }
);

export default api;
