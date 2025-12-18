import { ReactNode, useState, useEffect } from 'react';
import { LayoutDashboard, Calendar, CheckSquare, Users, Settings, LogOut, Folder, Phone, FileText, Clock, Video, Sparkles, Menu, X, Inbox } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/database.types';

interface LayoutProps {
  children: ReactNode;
  currentPage: string;
  onNavigate: (page: string) => void;
}

type Call = Database['public']['Tables']['calls']['Row'];
type Client = Database['public']['Tables']['clients']['Row'];
type DailyQuote = Database['public']['Tables']['daily_quotes']['Row'];

interface NextCallWithClient extends Call {
  client: Client | null;
}

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: Folder },
  { id: 'calls', label: 'Upcoming Calls', icon: Calendar },
  { id: 'call-history', label: 'Call History', icon: Phone },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'task-inbox', label: 'Task Inbox', icon: Inbox },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Layout({ children, currentPage, onNavigate }: LayoutProps) {
  const { signOut } = useAuth();
  const [nextCall, setNextCall] = useState<NextCallWithClient | null>(null);
  const [timeToCall, setTimeToCall] = useState<string>('');
  const [dailyQuote, setDailyQuote] = useState<DailyQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    loadNextCall();
    loadDailyQuote();
    const interval = setInterval(loadNextCall, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!nextCall) {
      setTimeToCall('');
      return;
    }

    const updateCountdown = () => {
      const now = new Date();
      const callTime = new Date(nextCall.start_time);
      const diff = callTime.getTime() - now.getTime();

      if (diff < 0) {
        setTimeToCall('In progress');
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

      if (days > 0) {
        setTimeToCall(`${days}d ${hours}h`);
      } else if (hours > 0) {
        setTimeToCall(`${hours}h ${minutes}m`);
      } else {
        setTimeToCall(`${minutes}m`);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [nextCall]);

  const loadNextCall = async () => {
    const now = new Date().toISOString();
    const { data: calls } = await supabase
      .from('calls')
      .select('*')
      .gte('start_time', now)
      .order('start_time', { ascending: true })
      .limit(1);

    if (calls && calls.length > 0) {
      const call = calls[0];
      if (call.client_id) {
        const { data: client } = await supabase
          .from('clients')
          .select('*')
          .eq('id', call.client_id)
          .maybeSingle();

        setNextCall({ ...call, client: client || null });
      } else {
        setNextCall({ ...call, client: null });
      }
    } else {
      setNextCall(null);
    }
  };

  const loadDailyQuote = async () => {
    try {
      setQuoteLoading(true);
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/fetch-daily-quote`;
      const response = await fetch(apiUrl, {
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const quote = await response.json();
        setDailyQuote(quote);
      }
    } catch (error) {
      console.error('Error loading daily quote:', error);
    } finally {
      setQuoteLoading(false);
    }
  };

  const formatCallTime = (startTime: string) => {
    const date = new Date(startTime);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const isToday = date.toDateString() === today.toDateString();
    const isTomorrow = date.toDateString() === tomorrow.toDateString();

    const time = date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });

    if (isToday) {
      return `Today at ${time}`;
    } else if (isTomorrow) {
      return `Tomorrow at ${time}`;
    } else {
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    }
  };

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Mobile menu button */}
      <button
        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 bg-white rounded-lg shadow-lg border border-gray-200"
      >
        {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black bg-opacity-50 z-30"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        w-64 bg-white border-r border-gray-200 flex flex-col print:hidden
        fixed lg:static inset-y-0 left-0 z-40
        transform transition-transform duration-300 ease-in-out
        ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="p-6 border-b border-gray-200">
          <h1 className="text-xl font-bold text-gray-900">Selworthy</h1>
          <p className="text-xs text-gray-500 mt-1">Command Center</p>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 font-medium'
                    : 'text-gray-700 hover:bg-gray-50'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {dailyQuote && !quoteLoading && (
          <div className="p-4 border-t border-gray-200">
            <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-lg p-4 space-y-2">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span className="text-xs font-medium text-amber-900 uppercase tracking-wide">Daily Inspiration</span>
              </div>
              <p className="text-sm text-gray-800 leading-relaxed italic">"{dailyQuote.quote}"</p>
              <p className="text-xs text-amber-700 font-medium text-right">— {dailyQuote.author}</p>
            </div>
          </div>
        )}

        {nextCall && (
          <div className="p-4 border-t border-gray-200">
            <div className="bg-blue-50 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-blue-900 uppercase tracking-wide">Next Call</span>
                <div className="flex items-center gap-1 text-blue-700">
                  <Clock className="w-3.5 h-3.5" />
                  <span className="text-sm font-semibold">{timeToCall}</span>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-900 line-clamp-2">{nextCall.title}</h3>

                {nextCall.client && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-blue-700">{nextCall.client.name}</span>
                    {nextCall.client.internal_code && (
                      <span className="text-xs text-gray-600 bg-white px-1.5 py-0.5 rounded">
                        {nextCall.client.internal_code}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5 text-xs text-gray-600">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{formatCallTime(nextCall.start_time)}</span>
                </div>

                {nextCall.meeting_link && (
                  <a
                    href={nextCall.meeting_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors mt-2"
                  >
                    <Video className="w-3.5 h-3.5" />
                    Join Meeting
                  </a>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="p-4 border-t border-gray-200">
          <button
            onClick={signOut}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8 print:p-0 print:overflow-visible">
        {children}
      </main>
    </div>
  );
}
