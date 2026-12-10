import { useState, useEffect } from 'react';
import { Outlet, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { LogOut, LayoutDashboard, Users, Clock, DollarSign, FileText, Truck, Tag, ShieldCheck, History, Menu, X, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getStoredToken, getStoredUser, clearAuthStorage } from '@/lib/storage';

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Close the mobile drawer whenever the route changes
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);
  
  const token = getStoredToken();
  const user = getStoredUser();

  // No token, or an unreadable session (corrupt user) — send them to login
  // instead of crashing the layout (which used to blank the whole page).
  if (!token || !user) {
    if (token) clearAuthStorage();
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const handleLogout = () => {
    clearAuthStorage();
    navigate('/login');
  };

  const menu = [
    { name: 'Dashboard', icon: LayoutDashboard, path: '/dashboard' },
    { name: 'Workers', icon: Users, path: '/workers' },
    { name: 'Products', icon: Tag, path: '/products' },
    { name: 'Attendance', icon: Clock, path: '/attendance' },
    { name: 'Work Entry', icon: Truck, path: '/work' },
    { name: 'Payments', icon: DollarSign, path: '/payments' },
    // Extra payments are for admins/managers only
    ...(user?.role !== 'EMPLOYEE' ? [{ name: 'Extra Payments', icon: Wallet, path: '/extras' }] : []),
    { name: 'Reports', icon: FileText, path: '/reports' },
    // User management is admin-only
    ...(user?.role === 'ADMIN' ? [{ name: 'Users', icon: ShieldCheck, path: '/users' }] : []),
    // Audit log is admin-only
    ...(user?.role === 'ADMIN' ? [{ name: 'Audit Log', icon: History, path: '/logs' }] : []),
  ];

  return (
    <div className="flex h-screen bg-slate-50/50">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-64 bg-white/90 backdrop-blur-xl border-r border-slate-200/60 shadow-[4px_0_24px_rgba(0,0,0,0.02)] flex flex-col",
          "transition-transform duration-300 ease-in-out lg:static lg:z-10 lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="p-6 border-b border-slate-100 flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200">
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h2 className="font-bold text-lg text-slate-800 tracking-tight">TrackLabours</h2>
          <button
            className="ml-auto p-2 -mr-2 rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          {menu.map(item => {
            const isActive =
              location.pathname === item.path ||
              location.pathname.startsWith(item.path + '/');
            return (
              <button 
                key={item.name}
                onClick={() => {
                  navigate(item.path);
                  setSidebarOpen(false);
                }}
                className={cn(
                  "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-medium text-sm group",
                  isActive 
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-200" 
                    : "text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
                )}
              >
                <item.icon className={cn(
                  "w-5 h-5 transition-colors",
                  isActive ? "text-indigo-100" : "text-slate-400 group-hover:text-indigo-600"
                )} />
                {item.name}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <div className="bg-slate-50/80 rounded-xl p-4 mb-4 border border-slate-100/80 shadow-inner">
            <p className="text-sm font-semibold text-slate-800 truncate">{user?.name || 'Admin User'}</p>
            <p className="text-xs text-slate-500 truncate mt-0.5">{user?.role || 'Administrator'}</p>
          </div>
          <Button variant="outline" className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50 border-red-100" onClick={handleLogout}>
            <LogOut className="w-4 h-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile top bar */}
        <header className="lg:hidden sticky top-0 z-20 flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-xl border-b border-slate-200/60">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-slate-800 tracking-tight">TrackLabours</span>
        </header>

        <main className="flex-1 overflow-auto relative">
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-[0.02] pointer-events-none" />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
