import api from './api';

export const chatbotService = {
  async ask(message, language = 'en') {
    const { data } = await api.post('/chatbot/ask', { message, language });
    return data;
  },
};
