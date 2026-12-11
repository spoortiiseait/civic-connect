import api from './api';

export const aiService = {
  async analyzeIssue({ image, title = '', description = '', selectedCategory = '' }) {
    const formData = new FormData();
    if (image) formData.append('image', image);
    formData.append('title', title);
    formData.append('description', description);
    if (selectedCategory) formData.append('selected_category', selectedCategory);

    const { data } = await api.post('/ai/analyze', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async getStatus() {
    const { data } = await api.get('/ai/status');
    return data;
  },
};
