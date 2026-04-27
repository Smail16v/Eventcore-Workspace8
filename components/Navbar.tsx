
import React, { useState, useRef, useEffect } from 'react';
import { User, LogOut, LogIn, Sun, Moon, Globe, Shield, BarChart2, Clock, MoreVertical, Database, Image as ImageIcon, Bell, Download } from 'lucide-react';
import { User as FirebaseUser } from '../services/firebase';
import { logoutUser } from '../services/firebase';
import { UserProfile } from '../types';

interface NavbarProps {
  user: FirebaseUser | null;
  userProfile: UserProfile | null;
  onAuthClick: () => void;
  onProfileClick: () => void;
  onGeoSettingsClick?: () => void;
  onActivityLogClick?: () => void;
  onCompareClick?: () => void;
  onHomeClick?: () => void;
  onHistoryClick?: () => void;
  onProtocolViewClick?: () => void;
  onIconLibraryClick?: () => void;
  onDownloadAllSchemasClick?: () => void;
  unassignedUsers?: UserProfile[];
  isDark: boolean;
  toggleTheme: () => void;
}

const Navbar: React.FC<NavbarProps> = ({ user, userProfile, unassignedUsers = [], onAuthClick, onProfileClick, onGeoSettingsClick, onActivityLogClick, onCompareClick, onHomeClick, onHistoryClick, onProtocolViewClick, onIconLibraryClick, onDownloadAllSchemasClick, isDark, toggleTheme }) => {
  const displayName = userProfile?.fullName || user?.displayName || user?.email || 'Welcome';
  const displayCompany = userProfile?.companyName || 'Eventcore Member';
  const isSuperAdmin = userProfile?.accessLevel === 'super-admin';
  const isAdmin = isSuperAdmin || userProfile?.accessLevel === 'all';

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
            setIsMenuOpen(false);
        }
    };
    if (isMenuOpen) {
        document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMenuOpen]);

  return (
    <nav className="h-20 bg-white/95 backdrop-blur dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-50 pt-safe transition-colors">
      <div className="max-w-7xl mx-auto w-full px-6 md:px-10 h-full flex items-center justify-between">
        <div 
          onClick={onHomeClick}
          className={`flex items-center gap-6 ${onHomeClick ? 'cursor-pointer group/nav transition-all active:scale-[0.98]' : ''}`}
        >
          <img 
            src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Eventcore-logo.svg?alt=media&token=68dbed9c-d471-41fe-8c2a-2443ba78226e" 
            alt="Eventcore" 
            className="h-10 w-auto object-contain dark:brightness-0 dark:invert group-hover/nav:scale-105 transition-transform" 
          />
          <div className="h-10 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>
          <div>
            <h1 className="font-black text-xl tracking-tighter text-slate-900 dark:text-white leading-none group-hover/nav:text-brand-500 transition-colors">Intelligence Hub</h1>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest mt-1">Workspace</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {user && isAdmin && (
            <div className="relative" ref={menuRef}>
                <button 
                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                    className={`p-2.5 rounded-full transition-all ${isMenuOpen ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/20 dark:text-brand-400' : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:text-brand-400 dark:hover:bg-brand-900/20'}`}
                    title="More Options"
                >
                    <MoreVertical className="w-4 h-4" />
                </button>

                {isMenuOpen && (
                    <div className="absolute top-full right-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 origin-top-right">
                        <div className="p-1.5 flex flex-col gap-0.5">
                            {onCompareClick && (
                                <button 
                                    onClick={() => { onCompareClick(); setIsMenuOpen(false); }}
                                    className="w-full text-left px-3 py-3 text-xs font-bold rounded-lg transition-colors flex items-center gap-3 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                    <div className="p-1.5 bg-brand-50 dark:bg-brand-900/20 rounded-md text-brand-600 dark:text-brand-400">
                                        <BarChart2 className="w-4 h-4" />
                                    </div>
                                    Questionnaire Comparison
                                </button>
                            )}
                            
                            {onGeoSettingsClick && (
                                <button 
                                    onClick={() => { onGeoSettingsClick(); setIsMenuOpen(false); }}
                                    className="w-full text-left px-3 py-3 text-xs font-bold rounded-lg transition-colors flex items-center gap-3 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                    <div className="p-1.5 bg-blue-50 dark:bg-blue-900/20 rounded-md text-blue-600 dark:text-blue-400">
                                        <Globe className="w-4 h-4" />
                                    </div>
                                    Geographic Intelligence Center
                                </button>
                            )}

                            {onProtocolViewClick && (
                                <button 
                                    onClick={() => { onProtocolViewClick(); setIsMenuOpen(false); }}
                                    className="w-full text-left px-3 py-3 text-xs font-bold rounded-lg transition-colors flex items-center gap-3 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                    <div className="p-1.5 bg-indigo-50 dark:bg-indigo-900/20 rounded-md text-indigo-600 dark:text-indigo-400">
                                        <Database className="w-4 h-4" />
                                    </div>
                                    Protocol AI View
                                </button>
                            )}

                            {isAdmin && onIconLibraryClick && (
                                <button 
                                    onClick={() => { onIconLibraryClick(); setIsMenuOpen(false); }}
                                    className="w-full text-left px-3 py-3 text-xs font-bold rounded-lg transition-colors flex items-center gap-3 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                    <div className="p-1.5 bg-emerald-50 dark:bg-emerald-900/20 rounded-md text-emerald-600 dark:text-emerald-400">
                                        <ImageIcon className="w-4 h-4" />
                                    </div>
                                    Icon Library
                                </button>
                            )}

                            {isAdmin && onHistoryClick && (
                                <button 
                                    onClick={() => { onHistoryClick(); setIsMenuOpen(false); }}
                                    className="w-full text-left px-3 py-3 text-xs font-bold rounded-lg transition-colors flex items-center gap-3 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                    <div className="p-1.5 bg-orange-50 dark:bg-orange-900/20 rounded-md text-orange-600 dark:text-orange-400">
                                        <Clock className="w-4 h-4" />
                                    </div>
                                    History Record
                                </button>
                            )}

                            {isSuperAdmin && onActivityLogClick && (
                                <button 
                                    onClick={() => { onActivityLogClick(); setIsMenuOpen(false); }}
                                    className="w-full text-left px-3 py-3 text-xs font-bold rounded-lg transition-colors flex items-center gap-3 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                    <div className="p-1.5 bg-red-50 dark:bg-red-900/20 rounded-md text-red-600 dark:text-red-400">
                                        <Shield className="w-4 h-4" />
                                    </div>
                                    Super Admin Activity Log
                                </button>
                            )}

                            {isSuperAdmin && onDownloadAllSchemasClick && (
                                <button 
                                    onClick={() => { onDownloadAllSchemasClick(); setIsMenuOpen(false); }}
                                    className="w-full text-left px-3 py-3 text-xs font-bold rounded-lg transition-colors flex items-center gap-3 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                    <div className="p-1.5 bg-purple-50 dark:bg-purple-900/20 rounded-md text-purple-600 dark:text-purple-400">
                                        <Download className="w-4 h-4" />
                                    </div>
                                    Download All Schemas
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <Sun className={`w-4 h-4 transition-colors ${!isDark ? 'text-amber-500' : 'text-slate-500'}`} />
            <button 
              onClick={toggleTheme}
              className="relative w-12 h-6 rounded-full bg-slate-200 dark:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              title="Toggle Theme"
            >
              <span 
                className={`absolute top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white dark:bg-slate-950 shadow-md transition-all duration-300 ease-in-out ${isDark ? 'left-6' : 'left-0.5'}`}
              />
            </button>
            <Moon className={`w-4 h-4 transition-colors ${isDark ? 'text-indigo-400' : 'text-slate-500'}`} />
          </div>

          <div className="h-8 w-px bg-slate-100 dark:bg-slate-800 hidden sm:block"></div>

          <div className="text-right hidden sm:block">
             <p className="text-sm font-black text-slate-900 dark:text-white tracking-tight leading-none">
               {displayName}
             </p>
             <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest mt-1">
               {displayCompany}
             </p>
          </div>
          
          {!user ? (
             <button 
               onClick={onAuthClick}
               className="flex items-center gap-2 px-6 py-2.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-xs font-black uppercase tracking-widest hover:opacity-90 transition-all shadow-lg"
             >
               <LogIn className="w-4 h-4" /> Sign In
             </button>
          ) : (
               <div className="flex items-center gap-3">
               <div className="relative group/user">
                  <div 
                     onClick={onProfileClick}
                     className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-center overflow-hidden cursor-pointer hover:border-brand-500 transition-colors relative"
                     title="Edit Profile"
                  >
                     <User className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                  </div>
               </div>
               <button 
                  onClick={logoutUser}
                  className="p-2.5 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-900/20 transition-all"
                  title="Sign Out"
               >
                  <LogOut className="w-5 h-5" />
               </button>
             </div>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
