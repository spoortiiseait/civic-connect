import api from './api';

export const authService = {
  async register(payload) {
    const { data } = await api.post('/auth/register', payload);
    return data;
  },
  async login(payload) {
    const { data } = await api.post('/auth/login', payload);
    return data;
  },
  async refresh() {
    const { data } = await api.post('/auth/refresh');
    return data;
  },
  async changePassword(payload) {
    const { data } = await api.post('/auth/change-password', payload);
    return data;
  },
  async getMe() {
    const { data } = await api.get('/auth/me');
    return data;
  },
  async updateProfile(payload) {
    const { data } = await api.put('/auth/profile', payload);
    return data;
  },
};
