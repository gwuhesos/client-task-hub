import { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Calls from './pages/Calls';
import CallHistory from './pages/CallHistory';
import Tasks from './pages/Tasks';
import TaskInbox from './pages/TaskInbox';
import Clients from './pages/Clients';
import Settings from './pages/Settings';
import Reports from './pages/Reports';
import { Projects } from './pages/Projects';
import { ProjectDetail } from './pages/ProjectDetail';

function AppContent() {
  const { user, loading } = useAuth();
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  const handleNavigateToCall = (callId: string) => {
    setSelectedCallId(callId);
    setCurrentPage('calls');
  };

  const handleNavigateToProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setCurrentPage('projects');
  };

  const handleNavigateToTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    setCurrentPage('tasks');
  };

  const handleNavigate = (page: string) => {
    if (page !== 'calls') {
      setSelectedCallId(null);
    }
    if (page !== 'projects') {
      setSelectedProjectId(null);
    }
    if (page !== 'tasks') {
      setSelectedTaskId(null);
    }
    setCurrentPage(page);
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard onNavigateToCall={handleNavigateToCall} onNavigateToProject={handleNavigateToProject} onNavigateToTask={handleNavigateToTask} />;
      case 'calls':
        return <Calls initialCallId={selectedCallId} />;
      case 'call-history':
        return <CallHistory />;
      case 'tasks':
        return <Tasks initialTaskId={selectedTaskId} />;
      case 'task-inbox':
        return <TaskInbox />;
      case 'clients':
        return <Clients onNavigateToProject={handleNavigateToProject} onNavigateToTask={handleNavigateToTask} />;
      case 'projects':
        if (selectedProjectId) {
          return (
            <ProjectDetail
              projectId={selectedProjectId}
              onBack={() => setSelectedProjectId(null)}
            />
          );
        }
        return <Projects onProjectSelect={setSelectedProjectId} />;
      case 'reports':
        return <Reports />;
      case 'settings':
        return <Settings />;
      default:
        return <Dashboard onNavigateToCall={handleNavigateToCall} onNavigateToProject={handleNavigateToProject} onNavigateToTask={handleNavigateToTask} />;
    }
  };

  return (
    <Layout currentPage={currentPage} onNavigate={handleNavigate}>
      {renderPage()}
    </Layout>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
