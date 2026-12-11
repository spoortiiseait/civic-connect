import api from './api';

export const complaintService = {
  async list(params = {}) {
    const { data } = await api.get('/complaints', { params });
    return data;
  },
  async getCommunityFeed(params = {}) {
    const { data } = await api.get('/complaints/community', { params });
    return data;
  },
  async getMapMarkers(params = {}) {
    const { data } = await api.get('/complaints/map', { params });
    return data;
  },
  async getHeatmap(params = {}) {
    const { data } = await api.get('/complaints/heatmap', { params });
    return data;
  },
  async trackById(trackingId) {
    const { data } = await api.get(`/complaints/track/${encodeURIComponent(trackingId)}`);
    return data;
  },
  async getById(id) {
    const { data } = await api.get(`/complaints/${id}`);
    return data;
  },
  async checkDuplicate(payload) {
    const { data } = await api.post('/complaints/check-duplicate', payload);
    return data;
  },
  async create(formData) {
    const { data } = await api.post('/complaints', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async support(id) {
    const { data } = await api.post(`/complaints/${id}/support`);
    return data;
  },
  async flag(id, payload) {
    const { data } = await api.post(`/complaints/${id}/flag`, payload);
    return data;
  },
  async getComments(id) {
    const { data } = await api.get(`/complaints/${id}/comments`);
    return data;
  },
  async addComment(id, payload) {
    const { data } = await api.post(`/complaints/${id}/comments`, payload);
    return data;
  },
  async requestReassignment(id, payload) {
    const { data } = await api.post(`/complaints/${id}/request-reassignment`, payload);
    return data;
  },
  async accept(id, remarks) {
    const { data } = await api.post(`/complaints/${id}/accept`, { remarks });
    return data;
  },
  async reject(id, reason) {
    const { data } = await api.post(`/complaints/${id}/reject`, { reason });
    return data;
  },
  async resolveWithProof(id, formData) {
    const { data } = await api.post(`/complaints/${id}/resolve`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async submitFeedback(id, payload) {
    const { data } = await api.post(`/complaints/${id}/feedback`, payload);
    return data;
  },
  async updateStatus(id, payload) {
    const { data } = await api.patch(`/complaints/${id}/status`, payload);
    return data;
  },
  async replacePhoto(id, formData) {
    const { data } = await api.post(`/complaints/${id}/photo`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async deleteComplaint(id) {
    const { data } = await api.delete(`/complaints/${id}`);
    return data;
  },
};
