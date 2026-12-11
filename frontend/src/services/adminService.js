import api from './api';

export const adminService = {
  async getPublicStats() {
    const { data } = await api.get('/public/stats');
    return data;
  },
  async getHealth() {
    const { data } = await api.get('/health');
    return data;
  },
  async getAnalytics() {
    const { data } = await api.get('/admin/analytics');
    return data;
  },
  async listUsers() {
    const { data } = await api.get('/admin/users');
    return data;
  },
  async updateUser(userId, payload) {
    const { data } = await api.patch(`/admin/users/${userId}`, payload);
    return data;
  },
  async listDepartments() {
    const { data } = await api.get('/departments');
    return data;
  },
  async listOfficers() {
    const { data } = await api.get('/departments/officers');
    return data;
  },
  async createDepartment(payload) {
    const { data } = await api.post('/departments', payload);
    return data;
  },
  async updateDepartment(deptId, payload) {
    const { data } = await api.patch(`/departments/${deptId}`, payload);
    return data;
  },
  async getAuditLogs(params = {}) {
    const { data } = await api.get('/admin/audit-logs', { params });
    return data;
  },
  async escalateOverdue() {
    const { data } = await api.post('/admin/escalate-overdue');
    return data;
  },
  async getSettings() {
    const { data } = await api.get('/admin/settings');
    return data;
  },
  async updateSettings(settingsMap) {
    const { data } = await api.put('/admin/settings', { settings: settingsMap });
    return data;
  },
  async exportCsv(statusFilter = '') {
    const response = await api.get('/admin/export/csv', {
      params: statusFilter ? { status: statusFilter } : {},
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'civic_connect_complaints.csv');
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
