import { Outlet } from 'react-router-dom';
import { ChatbotWidget } from '../components/ChatbotWidget';
import { Footer } from '../components/Footer';
import { Navbar } from '../components/Navbar';

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-slate-50 dark:bg-slate-950">
      <Navbar />
      <main className="flex-1 min-w-0">
        <Outlet />
      </main>
      <Footer />
      <ChatbotWidget />
    </div>
  );
}
