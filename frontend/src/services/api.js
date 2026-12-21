import axios from 'axios';
import { normalizeApiOrigin } from '../utils/formatters';

const rawApiOrigin = normalizeApiOrigin(import.meta.env?.VITE_API_BASE_URL);
const isProductionBuild = Boolean(import.meta.env?.PROD);
const isGitHubPagesHost =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');

export const API_ORIGIN = rawApiOrigin;
export const IS_API_CONFIGURED = !((isProductionBuild || isGitHubPagesHost) && !rawApiOrigin);

const baseURL = rawApiOrigin ? `${rawApiOrigin}/api` : '/api';

const api = axios.create({
  baseURL,
  timeout: 25000,
});

api.interceptors.request.use((config) => {
  if (!IS_API_CONFIGURED) {
    const err = new Error(
      'Backend API URL (VITE_API_BASE_URL) is not configured for this deployed site.'
    );
    err.code = 'ERR_API_NOT_CONFIGURED';
    err.friendlyMessage =
      'Backend server is not connected yet. Configure VITE_API_BASE_URL with your hosted FastAPI URL and redeploy.';
    return Promise.reject(err);
  }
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
      error.friendlyMessage =
        error.friendlyMessage ||
        (IS_API_CONFIGURED
          ? 'Backend server is currently unreachable. Please check that the API service is running and retry.'
          : 'Backend API URL is not configured yet.');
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
