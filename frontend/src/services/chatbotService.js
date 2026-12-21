import api from './api';

export const chatbotService = {
  async ask(message, language = 'en') {
    const { data } = await api.post('/chatbot/ask', { message, language }, { timeout: 8000 });
    return data;
  },
};
