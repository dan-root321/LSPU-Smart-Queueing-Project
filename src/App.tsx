import React, { useState, useEffect, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { 
  QrCode, 
  Printer, 
  ChevronRight, 
  Users, 
  Clock, 
  CheckCircle2, 
  LayoutDashboard, 
  Smartphone, 
  ShieldCheck, 
  MonitorPlay,
  ArrowLeft,
  Loader2,
  LogOut,
  FileSpreadsheet,
  Download
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { GoogleGenAI, Modality } from "@google/genai";
import { PROCESS_TYPES, QueueItem } from './types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

interface Admin {
  id: number;
  username: string;
  window_number: number;
}

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Socket instance (initialized outside or in App)
let socket: Socket | null = null;

// --- Sub-components ---

const LandingView = ({ setView }: { setView: (v: any) => void }) => (
  <div className="min-h-screen bg-stone-50 flex flex-col items-center justify-center p-4 sm:p-8 lg:p-12">
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-5xl w-full text-center space-y-8 sm:space-y-16"
    >
      <div className="space-y-4 sm:space-y-6">
        <h1 className="text-4xl sm:text-6xl lg:text-8xl font-black tracking-tighter text-stone-900 leading-[0.9] sm:leading-none">LSPU Smart Queueing</h1>
        <p className="text-lg sm:text-2xl lg:text-3xl text-stone-500 font-medium max-w-2xl mx-auto">Laguna State Polytechnic University Registrar Services</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-8">
        {[
          { id: 'kiosk', label: 'Student Kiosk', icon: LayoutDashboard, desc: 'Register and get your queue number', color: 'bg-blue-600' },
          { id: 'admin', label: 'Admin Panel', icon: ShieldCheck, desc: 'Manage transactions and stations', color: 'bg-amber-600' },
          { id: 'live', label: 'Live Feed', icon: MonitorPlay, desc: 'Public display of queue status', color: 'bg-rose-600' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setView(item.id as any)}
            className="group relative bg-white p-8 sm:p-10 rounded-[2.5rem] sm:rounded-[3rem] shadow-sm border border-stone-200 hover:border-stone-900 hover:shadow-2xl hover:shadow-stone-900/5 transition-all duration-500 text-left flex flex-col h-full"
          >
            <div className={cn("w-14 h-14 sm:w-16 sm:h-16 rounded-2xl sm:rounded-3xl flex items-center justify-center mb-8 text-white transition-transform group-hover:scale-110", item.color)}>
              <item.icon size={28} className="sm:size-32" />
            </div>
            <h3 className="text-2xl sm:text-3xl font-black text-stone-900 mb-3 tracking-tight">{item.label}</h3>
            <p className="text-sm sm:text-base text-stone-500 mb-10 leading-relaxed">{item.desc}</p>
            <div className="mt-auto flex items-center text-stone-900 font-bold text-base sm:text-lg">
              Open View <ChevronRight size={20} className="ml-2 group-hover:translate-x-2 transition-transform" />
            </div>
          </button>
        ))}
      </div>
    </motion.div>
  </div>
);

const KioskView = ({ 
  setView, 
  queueStatus, 
  selectedProcess, 
  setSelectedProcess, 
  handleJoinQueue, 
  isProcessing, 
  queueResult, 
  handlePrint, 
  isPrinting, 
  countdown, 
  resetKiosk 
}: any) => (
  <div className="min-h-screen bg-white flex flex-col">
    {/* Header */}
    <header className="p-4 sm:p-8 border-b border-stone-100 flex justify-between items-center">
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="w-10 h-10 sm:w-12 sm:h-12 bg-stone-900 rounded-xl flex items-center justify-center text-white">
          <LayoutDashboard size={20} className="sm:w-6 sm:h-6" />
        </div>
        <div>
          <h2 className="text-lg sm:text-2xl font-bold text-stone-900">LSPU Registrar</h2>
          <p className="text-stone-500 text-xs sm:text-sm">Please select your transaction</p>
        </div>
      </div>
      {!queueStatus.isUiLocked && (
        <button onClick={() => setView('landing')} className="text-stone-400 hover:text-stone-900 transition-colors p-2">
          <ArrowLeft size={20} className="sm:w-6 sm:h-6" />
        </button>
      )}
    </header>

    <main className="flex-1 max-w-6xl mx-auto w-full p-4 sm:p-8">
      {queueStatus.isClosed ? (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="h-full flex flex-col items-center justify-center text-center space-y-6 sm:space-y-8 py-12 sm:py-20"
        >
          <div className="w-24 h-24 sm:w-32 sm:h-32 bg-rose-100 text-rose-600 rounded-[2.5rem] sm:rounded-[3rem] flex items-center justify-center shadow-xl shadow-rose-500/10">
            <Clock size={48} className="sm:w-16 sm:h-16" />
          </div>
          <div className="space-y-3 sm:space-y-4">
            <h2 className="text-3xl sm:text-5xl font-black text-stone-900 tracking-tighter">Office is Closed</h2>
            <p className="text-base sm:text-xl text-stone-500 max-w-md mx-auto px-4">
              The registrar queue is currently disabled because the office is closed. Please check back during office hours.
            </p>
          </div>
        </motion.div>
      ) : (
        <AnimatePresence mode="wait">
        {!selectedProcess ? (
          <motion.div 
            key="selection"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6"
          >
            {PROCESS_TYPES.map((process) => (
              <button
                key={process.id}
                onClick={() => setSelectedProcess(process)}
                className="group bg-stone-50 p-6 sm:p-8 rounded-[2rem] sm:rounded-[2.5rem] text-left hover:bg-stone-900 hover:text-white transition-all duration-500 flex flex-col h-full border border-transparent hover:border-stone-900"
              >
                <div className={cn("w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center mb-6 sm:mb-8 text-white", process.color)}>
                  <Users size={24} className="sm:size-7" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold mb-2 sm:mb-3">{process.name}</h3>
                <p className="text-stone-500 group-hover:text-stone-300 text-xs sm:text-sm leading-relaxed mb-6 sm:mb-8">
                  {process.description}
                </p>
                <div className="mt-auto flex items-center font-bold text-base sm:text-lg">
                  Select <ChevronRight size={18} className="ml-2 group-hover:translate-x-2 transition-transform sm:size-5" />
                </div>
              </button>
            ))}
          </motion.div>
        ) : !queueResult ? (
          <motion.div 
            key="confirm"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="max-w-2xl mx-auto text-center py-8 sm:py-12"
          >
            <div className={cn("w-20 h-20 sm:w-24 sm:h-24 rounded-3xl flex items-center justify-center mx-auto mb-6 sm:mb-8 text-white", selectedProcess.color)}>
              <Users size={36} className="sm:size-12" />
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold text-stone-900 mb-3 sm:mb-4">Confirm Transaction</h2>
            <p className="text-lg sm:text-xl text-stone-500 mb-8 sm:mb-12 px-4">You are queueing for <span className="font-bold text-stone-900">{selectedProcess.name}</span>. Would you like to proceed?</p>
            
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center px-4">
              <button 
                onClick={() => setSelectedProcess(null)}
                className="w-full sm:w-auto px-8 py-4 sm:px-10 sm:py-5 rounded-2xl border-2 border-stone-200 text-stone-600 font-bold text-base sm:text-lg hover:bg-stone-50 transition-colors"
              >
                Go Back
              </button>
              <button 
                onClick={() => handleJoinQueue(selectedProcess.id)}
                disabled={isProcessing}
                className="w-full sm:w-auto px-8 py-4 sm:px-10 sm:py-5 rounded-2xl bg-stone-900 text-white font-bold text-base sm:text-lg hover:bg-stone-800 transition-colors flex items-center justify-center min-w-[200px]"
              >
                {isProcessing ? <Loader2 className="animate-spin mr-2" /> : 'Get Queue Number'}
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="result"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-4xl mx-auto bg-stone-900 rounded-[3rem] text-white overflow-hidden shadow-2xl"
          >
            <div className="p-12 text-center">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 rounded-full text-white/60 text-sm font-medium mb-8">
                <CheckCircle2 size={16} className="text-emerald-400" />
                Successfully Registered
              </div>
              
              <h3 className="text-stone-400 font-medium uppercase tracking-widest text-sm mb-4">Your Queue Number</h3>
              <div className="text-9xl font-black tracking-tighter mb-8">{queueResult.number}</div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-12">
                <div className="bg-white/5 p-8 rounded-3xl border border-white/10 flex flex-col items-center">
                  <div className="bg-white p-4 rounded-2xl mb-6">
                    <QRCodeSVG value={`${window.location.origin}/?view=mobile&id=${queueResult.id}`} size={160} />
                  </div>
                  <h4 className="font-bold text-xl mb-2">Scan for Mobile</h4>
                  <p className="text-white/50 text-sm">Monitor your status from your phone</p>
                </div>
                
                <div className="bg-white/5 p-8 rounded-3xl border border-white/10 flex flex-col items-center justify-center">
                  <div className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center mb-6 shadow-lg shadow-emerald-500/20">
                    <Printer size={32} />
                  </div>
                  <h4 className="font-bold text-xl mb-2">Print Receipt</h4>
                  <p className="text-white/50 text-sm mb-8">Get a physical copy of your number</p>
                  <button 
                    onClick={handlePrint}
                    disabled={isPrinting || countdown !== null}
                    className="w-full py-4 bg-white text-stone-900 rounded-2xl font-bold hover:bg-stone-100 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isPrinting ? (
                      <>
                        <Loader2 className="animate-spin" size={20} />
                        Now Printing...
                      </>
                    ) : countdown !== null ? (
                      <>
                        <CheckCircle2 className="text-emerald-500" size={20} />
                        Printed! Returning in {countdown}s
                      </>
                    ) : (
                      'Print Now'
                    )}
                  </button>
                </div>
              </div>

              <button 
                onClick={resetKiosk}
                className="mt-12 text-white/40 hover:text-white transition-colors font-medium"
              >
                Done, back to home
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    )}
  </main>

    <footer className="p-8 bg-stone-50 border-t border-stone-100">
      <div className="max-w-6xl mx-auto flex justify-between items-center text-stone-400 text-sm">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Users size={16} />
            <span>Waiting: <span className="text-stone-900 font-bold">{queueStatus.waiting.length}</span></span>
          </div>
          <div className="flex items-center gap-2">
            <Clock size={16} />
            <span>Est. Wait: <span className="text-stone-900 font-bold">{queueStatus.waiting.length * 5} mins</span></span>
          </div>
        </div>
        <p>© 2024 LSPU Smart Queueing System</p>
      </div>
    </footer>
  </div>
);

const AdminLoginView = ({ setLoggedInAdmin, setView }: any) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [windowNumber, setWindowNumber] = useState('1');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const body = mode === 'login' 
        ? { username, password } 
        : { username, password, windowNumber: parseInt(windowNumber) };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok) {
        setLoggedInAdmin(data.admin);
      } else {
        setError(data.error || `${mode === 'login' ? 'Login' : 'Sign up'} failed`);
      }
    } catch (err) {
      setError('Network error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-md w-full bg-white p-6 sm:p-10 rounded-[2rem] sm:rounded-[2.5rem] shadow-xl border border-stone-200"
      >
        <div className="flex flex-col items-center mb-8 sm:mb-10">
          <div className="w-12 h-12 sm:w-16 sm:h-16 bg-amber-500 rounded-2xl flex items-center justify-center text-white mb-4 sm:mb-6 shadow-lg">
            <ShieldCheck size={28} className="sm:size-32" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tighter text-stone-900">
            {mode === 'login' ? 'Admin Login' : 'Create Account'}
          </h2>
          <p className="text-stone-500 font-medium mt-1 sm:mt-2 text-sm sm:text-base">LSPU Smart Queueing System</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
          {error && (
            <div className="p-3 sm:p-4 bg-rose-50 border border-rose-100 text-rose-600 text-xs sm:text-sm font-bold rounded-xl sm:rounded-2xl text-center">
              {error}
            </div>
          )}
          <div className="space-y-1 sm:space-y-2">
            <label className="text-[10px] sm:text-xs font-bold text-stone-400 uppercase tracking-widest ml-1">Username</label>
            <input 
              type="text" 
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full p-3 sm:p-4 bg-stone-50 border border-stone-200 rounded-xl sm:rounded-2xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-sm sm:text-base"
              placeholder="Enter username"
              required
            />
          </div>
          <div className="space-y-1 sm:space-y-2">
            <label className="text-[10px] sm:text-xs font-bold text-stone-400 uppercase tracking-widest ml-1">Password</label>
            <input 
              type="password" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full p-3 sm:p-4 bg-stone-50 border border-stone-200 rounded-xl sm:rounded-2xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-sm sm:text-base"
              placeholder="Enter password"
              required
            />
          </div>
          {mode === 'signup' && (
            <div className="space-y-1 sm:space-y-2">
              <label className="text-[10px] sm:text-xs font-bold text-stone-400 uppercase tracking-widest ml-1">Assigned Window</label>
              <select 
                value={windowNumber}
                onChange={(e) => setWindowNumber(e.target.value)}
                className="w-full p-3 sm:p-4 bg-stone-50 border border-stone-200 rounded-xl sm:rounded-2xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium appearance-none text-sm sm:text-base"
                required
              >
                {[1, 2, 3, 4, 5, 6].map(n => (
                  <option key={n} value={n}>Window 0{n}</option>
                ))}
              </select>
            </div>
          )}
          <button 
            type="submit"
            disabled={isLoading}
            className="w-full py-4 sm:py-5 bg-stone-900 text-white rounded-xl sm:rounded-2xl font-bold text-base sm:text-lg hover:bg-stone-800 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isLoading ? <Loader2 className="animate-spin" size={20} /> : <ShieldCheck size={20} />}
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 sm:mt-8 text-center">
          <p className="text-stone-500 text-xs sm:text-sm font-medium">
            {mode === 'login' ? "Don't have an account?" : "Already have an account?"}
            <button 
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
                setError('');
              }}
              className="ml-2 text-amber-600 font-bold hover:text-amber-700 transition-colors"
            >
              {mode === 'login' ? 'Sign up here' : 'Login here'}
            </button>
          </p>
        </div>

        <button 
          onClick={() => setView('landing')}
          className="w-full mt-4 sm:mt-6 py-2 text-stone-400 font-bold text-xs sm:text-sm hover:text-stone-900 transition-colors flex items-center justify-center gap-2"
        >
          <ArrowLeft size={14} />
          Back to Home
        </button>
      </motion.div>
    </div>
  );
};

const AdminView = ({ loggedInAdmin, handleLogout, queueStatus }: any) => {
  const [isCalling, setIsCalling] = useState(false);
  const [isTogglingClosed, setIsTogglingClosed] = useState(false);
  const [isTogglingUiLock, setIsTogglingUiLock] = useState(false);
  const [selectedWindow] = useState<number>(loggedInAdmin?.window_number || 1);
  const [reportDates, setReportDates] = useState<{ report_date: string }[]>([]);
  const [isLoadingReports, setIsLoadingReports] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    setIsLoadingReports(true);
    try {
      const res = await fetch('/api/admin/reports');
      if (res.ok) {
        const data = await res.json();
        setReportDates(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingReports(false);
    }
  };

  const handleDownloadReport = (date: string) => {
    window.open(`/api/admin/reports/download?date=${date}`, '_blank');
  };

  const handleCallNext = async () => {
    setIsCalling(true);
    try {
      const res = await fetch('/api/queue/call-next', { 
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ windowNumber: selectedWindow })
      });
      if (!res.ok) {
        const err = await res.json();
        alert(err.error || "Failed to call next");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsCalling(false);
    }
  };

  const handleToggleClosed = async () => {
    setIsTogglingClosed(true);
    try {
      const res = await fetch('/api/admin/toggle-closed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ closed: !queueStatus.isClosed }),
      });
      if (!res.ok) throw new Error("Failed to toggle status");
    } catch (err) {
      console.error(err);
      alert("Failed to update kiosk status");
    } finally {
      setIsTogglingClosed(false);
    }
  };

  const handleToggleUiLock = async () => {
    setIsTogglingUiLock(true);
    try {
      const res = await fetch('/api/admin/toggle-ui-lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locked: !queueStatus.isUiLocked }),
      });
      if (!res.ok) throw new Error("Failed to toggle UI lock");
    } catch (err) {
      console.error(err);
      alert("Failed to update kiosk UI lock");
    } finally {
      setIsTogglingUiLock(false);
    }
  };

  const handleComplete = async (id: number) => {
    try {
      await fetch('/api/queue/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, windowNumber: selectedWindow }),
      });
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden bg-white border-b border-stone-200 p-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-stone-900 rounded-lg flex items-center justify-center text-white">
            <ShieldCheck size={18} />
          </div>
          <h1 className="font-bold text-stone-900">Admin Panel</h1>
        </div>
        <button 
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="p-2 text-stone-500 hover:bg-stone-100 rounded-lg transition-colors"
        >
          {isSidebarOpen ? <ArrowLeft size={20} /> : <LayoutDashboard size={20} />}
        </button>
      </header>

      {/* Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-72 sm:w-80 bg-white border-r border-stone-200 p-6 sm:p-8 flex flex-col transition-transform duration-300 lg:relative lg:translate-x-0 lg:z-0",
        isSidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="hidden lg:flex items-center gap-4 mb-12">
          <div className="w-12 h-12 bg-stone-900 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-stone-900/10">
            <ShieldCheck size={24} />
          </div>
          <div>
            <h1 className="text-xl font-black text-stone-900 tracking-tighter">Admin Panel</h1>
            <p className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">Registrar Station</p>
          </div>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto custom-scrollbar pr-2">
          <div className="bg-stone-50 p-6 rounded-[2rem] border border-stone-100">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-stone-900 shadow-sm">
                <Users size={20} />
              </div>
              <div>
                <p className="text-xs font-bold text-stone-400 uppercase tracking-widest">Active Station</p>
                <p className="font-black text-stone-900">Window 0{selectedWindow}</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3, 4, 5, 6].map(n => (
                <button
                  key={n}
                  disabled={loggedInAdmin?.window_number !== n}
                  className={cn(
                    "py-2 rounded-lg font-bold text-xs transition-all",
                    selectedWindow === n 
                      ? "bg-stone-900 text-white shadow-lg shadow-stone-900/20" 
                      : "bg-white text-stone-400 hover:bg-stone-100 border border-stone-100 opacity-40 cursor-not-allowed"
                  )}
                >
                  W{n}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white p-6 rounded-[2rem] border border-stone-200 shadow-sm">
            <h3 className="text-stone-400 text-[10px] font-bold uppercase tracking-widest mb-4">System Controls</h3>
            <div className="space-y-3">
              <button 
                onClick={handleToggleClosed}
                disabled={isTogglingClosed}
                className={cn(
                  "w-full p-4 rounded-2xl font-bold text-sm transition-all flex items-center justify-between group",
                  queueStatus.isClosed 
                    ? "bg-emerald-50 text-emerald-600 border border-emerald-100" 
                    : "bg-rose-50 text-rose-600 border border-rose-100"
                )}
              >
                <div className="flex items-center gap-3">
                  <Clock size={18} />
                  <span>{queueStatus.isClosed ? "Open Kiosk" : "Close Kiosk"}</span>
                </div>
                {isTogglingClosed && <Loader2 className="animate-spin" size={16} />}
              </button>

              <div className="p-4 bg-stone-50 rounded-2xl border border-stone-100">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={16} className={queueStatus.isUiLocked ? "text-rose-500" : "text-emerald-500"} />
                    <span className="text-xs font-bold text-stone-600">{queueStatus.isUiLocked ? "Locked" : "Unlocked"}</span>
                  </div>
                  <button 
                    onClick={handleToggleUiLock}
                    disabled={isTogglingUiLock}
                    className="text-[10px] font-black uppercase text-amber-600 hover:text-amber-700"
                  >
                    {isTogglingUiLock ? "..." : "Toggle"}
                  </button>
                </div>
                <p className="text-[10px] text-stone-400 leading-relaxed">Prevents students from navigating back to the home screen.</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-[2rem] border border-stone-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-stone-400 text-[10px] font-bold uppercase tracking-widest">Daily Reports</h3>
              <button onClick={fetchReports} className="text-stone-400 hover:text-stone-900 transition-colors">
                <Loader2 size={12} className={cn(isLoadingReports && "animate-spin")} />
              </button>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
              {reportDates.length === 0 ? (
                <p className="text-[10px] text-stone-400 italic">No reports yet.</p>
              ) : (
                reportDates.map(r => (
                  <button
                    key={r.report_date}
                    onClick={() => handleDownloadReport(r.report_date)}
                    className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-stone-50 border border-transparent hover:border-stone-100 transition-all group"
                  >
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet size={14} className="text-emerald-600" />
                      <span className="text-xs font-bold text-stone-600">{new Date(r.report_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                    </div>
                    <Download size={12} className="text-stone-300 group-hover:text-stone-600" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 pt-6 border-t border-stone-100">
          <button 
            onClick={handleLogout}
            className="w-full p-4 bg-stone-50 text-stone-400 hover:bg-rose-50 hover:text-rose-600 rounded-2xl font-bold text-sm transition-all flex items-center justify-center gap-3 group"
          >
            <LogOut size={18} className="group-hover:-translate-x-1 transition-transform" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-8 lg:p-12 overflow-y-auto">
        <div className="max-w-6xl mx-auto space-y-8 sm:space-y-12">
          {/* Stats Header */}
          <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div>
              <h2 className="text-3xl sm:text-5xl font-black text-stone-900 tracking-tighter mb-2">Hello, {loggedInAdmin?.username}!</h2>
              <p className="text-stone-500 font-medium text-lg">You are currently managing <span className="text-stone-900 font-bold">Window 0{selectedWindow}</span></p>
            </div>
            <button 
              onClick={handleCallNext}
              disabled={isCalling || queueStatus.waiting.length === 0 || queueStatus.calling.some((c: any) => c.window_number === selectedWindow)}
              className="w-full sm:w-auto px-8 py-4 sm:py-6 bg-emerald-500 text-white rounded-2xl sm:rounded-3xl font-black text-lg sm:text-xl hover:bg-emerald-600 transition-all shadow-xl shadow-emerald-500/20 disabled:opacity-50 disabled:shadow-none flex items-center justify-center gap-3 group"
            >
              {isCalling ? <Loader2 className="animate-spin" size={24} /> : (
                <>
                  <MonitorPlay size={24} className="group-hover:scale-110 transition-transform" />
                  {queueStatus.calling.some((c: any) => c.window_number === selectedWindow) ? "Complete Current First" : "Call Next Student"}
                </>
              )}
            </button>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Active Calls & Waiting List */}
            <div className="lg:col-span-2 space-y-8">
              {/* Active Calls */}
              <section className="space-y-4">
                <h3 className="text-stone-900 font-bold text-lg flex items-center gap-2">
                  <MonitorPlay size={20} className="text-emerald-500" />
                  Currently Calling
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <AnimatePresence mode="popLayout">
                    {queueStatus.calling
                      .filter((item: any) => item.window_number === selectedWindow)
                      .map((item: any) => (
                        <motion.div 
                          key={item.id}
                          layout
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          className="bg-white p-6 rounded-3xl border border-emerald-100 shadow-sm flex flex-col justify-between"
                        >
                          <div className="flex justify-between items-start mb-4">
                            <div>
                              <p className="text-emerald-500 text-[10px] font-bold uppercase tracking-wider mb-1">Active Now</p>
                              <h4 className="text-4xl font-black text-stone-900 tracking-tighter">{item.number}</h4>
                              <p className="text-stone-400 text-[10px] font-bold uppercase mt-1">Assigned to Window {item.window_number}</p>
                            </div>
                            <div className={cn("px-3 py-1 rounded-full text-[10px] font-bold text-white uppercase", PROCESS_TYPES.find(p => p.id === item.process_type)?.color)}>
                              {PROCESS_TYPES.find(p => p.id === item.process_type)?.name}
                            </div>
                          </div>
                          <button 
                            onClick={() => handleComplete(item.id)}
                            className="w-full py-3 bg-stone-900 text-white rounded-xl font-bold text-sm hover:bg-stone-800 transition-colors flex items-center justify-center gap-2"
                          >
                            <CheckCircle2 size={16} />
                            Complete Transaction
                          </button>
                        </motion.div>
                      ))}
                  </AnimatePresence>
                  {queueStatus.calling.filter((item: any) => item.window_number === selectedWindow).length === 0 && (
                    <div className="col-span-full bg-stone-50 border-2 border-dashed border-stone-200 rounded-3xl p-8 sm:p-12 text-center">
                      <p className="text-stone-400 font-medium">No active calls. Click "Call Next" to start serving.</p>
                    </div>
                  )}
                </div>
              </section>

              {/* Waiting List */}
              <section className="space-y-4">
                <h3 className="text-stone-900 font-bold text-lg flex items-center gap-2">
                  <Clock size={20} className="text-stone-400" />
                  Waiting List
                </h3>
                <div className="bg-white rounded-3xl border border-stone-200 overflow-hidden shadow-sm overflow-x-auto">
                  <table className="w-full text-left min-w-[500px]">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-100">
                        <th className="px-6 py-4 text-[10px] font-bold text-stone-400 uppercase tracking-widest">Number</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-stone-400 uppercase tracking-widest">Process</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-stone-400 uppercase tracking-widest text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-50">
                      {queueStatus.waiting.map((item: any, idx: number) => (
                        <tr key={item.id} className="hover:bg-stone-50 transition-colors">
                          <td className="px-6 py-4 font-black text-stone-900">{item.number}</td>
                          <td className="px-6 py-4">
                            <span className={cn("px-2 py-1 rounded-md text-[10px] font-bold text-white uppercase", PROCESS_TYPES.find(p => p.id === item.process_type)?.color)}>
                              {PROCESS_TYPES.find(p => p.id === item.process_type)?.name}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            {idx === 0 && (
                              <button 
                                onClick={handleCallNext}
                                className="text-emerald-500 font-bold text-xs hover:underline"
                              >
                                Call Now
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {queueStatus.waiting.length === 0 && (
                        <tr>
                          <td colSpan={3} className="px-6 py-12 text-center text-stone-400 italic">
                            Waiting list is empty
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            {/* Stats Sidebar */}
            <div className="space-y-8">
              <div className="bg-white p-8 rounded-[2.5rem] border border-stone-200 shadow-sm">
                <h3 className="text-stone-400 text-xs font-bold uppercase tracking-widest mb-6">Process Breakdown</h3>
                <div className="space-y-4">
                  {PROCESS_TYPES.map(p => {
                    const count = queueStatus.waiting.filter(i => i.process_type === p.id).length;
                    return (
                      <div key={p.id} className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={cn("w-2 h-2 rounded-full", p.color)} />
                          <span className="text-sm font-bold text-stone-600">{p.name}</span>
                        </div>
                        <span className="text-sm font-black text-stone-900">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

const LiveView = ({ setView, queueStatus, socket }: any) => {
  const [flash, setFlash] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const speak = useCallback(async (text: string) => {
    if (isSpeaking) return;
    setIsSpeaking(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        const audioSrc = `data:audio/wav;base64,${base64Audio}`;
        const audio = new Audio(audioSrc);
        await audio.play();
      }
    } catch (err) {
      console.error("TTS Error:", err);
    } finally {
      setIsSpeaking(false);
    }
  }, [isSpeaking]);

  useEffect(() => {
    if (!socket) return;

    const handleCalled = (item: QueueItem) => {
      setFlash(true);
      
      // Play chime first
      const chime = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
      chime.play().catch(() => {});
      
      // Voice call out after a short delay
      setTimeout(() => {
        const processName = PROCESS_TYPES.find(p => p.id === item.process_type)?.name || "transaction";
        const text = `Now calling number ${item.number.split('').join(' ')}. Please proceed to window ${item.window_number}. For ${processName}.`;
        speak(text);
      }, 1500);
      
      setTimeout(() => setFlash(false), 3000);
    };

    socket.on('queue:called', handleCalled);
    return () => {
      socket.off('queue:called', handleCalled);
    };
  }, [socket, speak]);

  return (
    <div className={cn(
      "min-h-screen bg-stone-900 text-white flex flex-col transition-colors duration-500",
      flash ? "bg-emerald-900" : "bg-stone-900"
    )}>
      {/* Header */}
      <header className="p-4 sm:p-10 border-b border-white/10 flex flex-col sm:flex-row justify-between items-center gap-6">
        <div className="flex items-center gap-4 sm:gap-6 w-full sm:w-auto">
          <button onClick={() => setView('landing')} className="p-2 sm:p-3 bg-white/5 hover:bg-white/10 rounded-xl sm:rounded-2xl text-white/40 hover:text-white transition-all border border-white/10">
            <ArrowLeft size={20} />
          </button>
          <div className="w-12 h-12 sm:w-16 sm:h-16 bg-white rounded-xl sm:rounded-2xl flex items-center justify-center text-stone-900 shadow-2xl">
            <MonitorPlay size={24} className="sm:size-32" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tighter">LSPU Registrar</h1>
            <p className="text-white/40 font-bold uppercase tracking-widest text-[10px] sm:text-sm">Live Queue Status</p>
          </div>
        </div>
        <div className="text-center sm:text-right w-full sm:w-auto">
          <div className="text-3xl sm:text-5xl font-black tracking-tighter tabular-nums">
            {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
          <p className="text-white/40 font-bold uppercase tracking-widest text-[10px] sm:text-xs mt-1">
            {new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
        </div>
      </header>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-0 overflow-hidden">
        {/* Now Calling Section */}
        <div className="lg:col-span-8 p-6 sm:p-12 flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-white/10 overflow-y-auto">
          <div className="mb-8 sm:mb-12">
            <h2 className="text-white/40 font-bold uppercase tracking-[0.3em] text-sm sm:text-xl mb-4">Now Calling</h2>
            <div className="h-1 w-16 sm:w-24 bg-emerald-500 rounded-full" />
          </div>

          <div className="space-y-8 sm:space-y-12">
            {queueStatus.calling.length > 0 ? (
              <div className="grid grid-cols-1 gap-8 sm:gap-12">
                <AnimatePresence mode="popLayout">
                  {queueStatus.calling.slice(0, 1).map((item: any) => (
                    <motion.div 
                      key={item.id}
                      initial={{ opacity: 0, y: 50 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex flex-col items-center text-center"
                    >
                      <div className="text-[10rem] sm:text-[15rem] lg:text-[20rem] font-black leading-none tracking-tighter text-emerald-400 drop-shadow-[0_0_80px_rgba(52,211,153,0.4)]">
                        {item.number}
                      </div>
                      <div className="mt-4 sm:mt-8 space-y-2 sm:space-y-4">
                        <div className="text-4xl sm:text-6xl lg:text-8xl font-black text-white tracking-tight">WINDOW 0{item.window_number}</div>
                        <div className={cn(
                          "inline-block px-4 sm:px-8 py-2 sm:py-3 rounded-full text-sm sm:text-2xl font-bold uppercase tracking-[0.2em] border-2",
                          PROCESS_TYPES.find(p => p.id === item.process_type)?.color.replace('bg-', 'text-').replace('500', '400') || 'text-stone-400',
                          PROCESS_TYPES.find(p => p.id === item.process_type)?.color.replace('bg-', 'border-').replace('500', '400/30') || 'border-stone-700'
                        )}>
                          {PROCESS_TYPES.find(p => p.id === item.process_type)?.name}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            ) : (
              <div className="py-12 sm:py-20 text-center">
                <p className="text-white/20 text-2xl sm:text-4xl font-bold italic">Waiting for next student...</p>
              </div>
            )}

            {/* Secondary Calls */}
            {queueStatus.calling.length > 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 pt-8 sm:pt-12 border-t border-white/10">
                {queueStatus.calling.slice(1, 3).map((item: any) => (
                    <div key={item.id} className="flex flex-col items-center p-4 sm:p-8 bg-white/5 rounded-2xl sm:rounded-[2rem] border border-white/10 opacity-60">
                      <div className="text-4xl sm:text-7xl font-black tracking-tighter text-white mb-2">
                        {item.number}
                      </div>
                      <div className="text-center">
                        <div className="text-lg sm:text-xl font-bold text-emerald-400">Window 0{item.window_number}</div>
                        <div className="text-[8px] sm:text-[10px] text-white/40 font-bold uppercase tracking-widest">{PROCESS_TYPES.find(p => p.id === item.process_type)?.name}</div>
                      </div>
                    </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Waiting List Section */}
        <div className="lg:col-span-4 bg-black/20 p-6 sm:p-12 flex flex-col overflow-y-auto">
          <div className="mb-8 sm:mb-12 flex justify-between items-end">
            <div>
              <h2 className="text-white/40 font-bold uppercase tracking-[0.2em] text-xs sm:text-sm mb-2">Next in Line</h2>
              <div className="h-1 w-8 sm:w-12 bg-white/20 rounded-full" />
            </div>
            <div className="text-white/40 text-xs sm:text-sm font-bold">
              Total Waiting: <span className="text-white">{queueStatus.waiting.length}</span>
            </div>
          </div>

          <div className="flex-1 space-y-3 sm:space-y-4">
            <AnimatePresence mode="popLayout">
              {queueStatus.waiting.slice(0, 8).map((item: any, idx: number) => (
                <motion.div 
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="bg-white/5 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-white/5 flex justify-between items-center group hover:bg-white/10 transition-colors"
                >
                  <div className="flex items-center gap-4 sm:gap-6">
                    <span className="text-white/20 font-black text-xl sm:text-2xl tabular-nums">{(idx + 1).toString().padStart(2, '0')}</span>
                    <span className="text-xl sm:text-3xl font-black tracking-tighter group-hover:text-emerald-400 transition-colors">{item.number}</span>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] sm:text-xs font-bold text-white/40 uppercase tracking-wider">
                      {PROCESS_TYPES.find(p => p.id === item.process_type)?.name}
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {queueStatus.waiting.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-white/10 space-y-4 py-12">
                <Users size={48} className="sm:size-64" />
                <p className="text-lg sm:text-xl font-bold italic">Queue is empty</p>
              </div>
            )}
          </div>

          <div className="mt-8 sm:mt-12 pt-6 sm:pt-8 border-t border-white/10">
            <div className="bg-emerald-500/10 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-emerald-500/20 flex items-center gap-4">
              <div className="w-8 h-8 sm:w-10 sm:h-10 bg-emerald-500 rounded-lg sm:rounded-xl flex items-center justify-center text-white animate-pulse">
                <Smartphone size={16} className="sm:size-20" />
              </div>
              <div>
                <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-emerald-400">Mobile Tracking</p>
                <p className="text-xs sm:text-sm text-white/60">Scan your QR code to monitor status on your phone.</p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer Ticker */}
      <footer className="bg-emerald-500 p-3 sm:p-4 overflow-hidden whitespace-nowrap">
        <motion.div 
          animate={{ x: [0, -1000] }}
          transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
          className="inline-block text-stone-900 font-bold uppercase tracking-[0.5em] text-[10px] sm:text-sm"
        >
          Welcome to the LSPU Registrar • Please have your documents ready • Scan QR code to track your queue status • Enrollment is now ongoing • Welcome to the LSPU Registrar • Please have your documents ready • Scan QR code to track your queue status • Enrollment is now ongoing
        </motion.div>
      </footer>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [view, setView] = useState<'landing' | 'kiosk' | 'admin' | 'live'>('landing');
  const [selectedProcess, setSelectedProcess] = useState<typeof PROCESS_TYPES[0] | null>(null);
  const [queueResult, setQueueResult] = useState<QueueItem | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [queueStatus, setQueueStatus] = useState<{ waiting: QueueItem[], calling: QueueItem[], isClosed: boolean, isUiLocked: boolean }>({ waiting: [], calling: [], isClosed: false, isUiLocked: false });
  const [loggedInAdmin, setLoggedInAdmin] = useState<Admin | null>(null);
  const [currentSocket, setCurrentSocket] = useState<Socket | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/queue/status');
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const data = await res.json();
      setQueueStatus(data);
    } catch (err) {
      console.error("Failed to fetch status", err);
    }
  }, []);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      resetKiosk();
      return;
    }
    const timer = setTimeout(() => {
      setCountdown(countdown - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  useEffect(() => {
    const s = io();
    setCurrentSocket(s);
    socket = s; // Keep global ref for convenience if needed, but prefer state
    
    s.on('queue:updated', fetchStatus);
    s.on('queue:called', () => {
      fetchStatus();
    });

    fetchStatus();

    return () => {
      s.disconnect();
    };
  }, [fetchStatus]);

  const handleJoinQueue = async (processId: string) => {
    setIsProcessing(true);
    try {
      const res = await fetch('/api/queue/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ processType: processId }),
      });
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const data = await res.json();
      setQueueResult(data);
    } catch (err) {
      console.error("Failed to join queue", err);
    } finally {
      setIsProcessing(false);
    }
  };

  const resetKiosk = () => {
    setSelectedProcess(null);
    setQueueResult(null);
    setIsPrinting(false);
    setCountdown(null);
  };

  const handlePrint = () => {
    setIsPrinting(true);
    setTimeout(() => {
      setIsPrinting(false);
      setCountdown(5);
    }, 3000);
  };

  const handleLogout = () => {
    setLoggedInAdmin(null);
  };

  return (
    <div className="font-sans antialiased">
      {view === 'landing' && <LandingView setView={setView} />}
      {view === 'kiosk' && (
        <KioskView 
          setView={setView}
          queueStatus={queueStatus}
          selectedProcess={selectedProcess}
          setSelectedProcess={setSelectedProcess}
          handleJoinQueue={handleJoinQueue}
          isProcessing={isProcessing}
          queueResult={queueResult}
          handlePrint={handlePrint}
          isPrinting={isPrinting}
          countdown={countdown}
          resetKiosk={resetKiosk}
        />
      )}
      {view === 'admin' && (
        loggedInAdmin ? (
          <AdminView 
            loggedInAdmin={loggedInAdmin} 
            handleLogout={handleLogout} 
            queueStatus={queueStatus} 
          />
        ) : (
          <AdminLoginView setLoggedInAdmin={setLoggedInAdmin} setView={setView} />
        )
      )}
      {view === 'live' && (
        <LiveView 
          setView={setView} 
          queueStatus={queueStatus} 
          socket={currentSocket} 
        />
      )}
    </div>
  );
}
