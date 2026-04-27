import { 
  Users as UsersIcon,
  RefreshCw,
  Plus,
  CheckCircle,
  AlertCircle,
  Info
} from 'lucide-react';
import Loader from './Loader';
import { UserProfile, SyncReport } from '../types';

interface WorkspaceHeaderProps {
    totalResponses: number;
    totalProjects: number;
    isAdmin: boolean;
    isSyncing: boolean;
    syncStatusText?: string;
    onSyncQualtrics: () => void;
    onOpenAdminModal: () => void;
    onNewProject: () => void;
    unassignedUsers?: UserProfile[];
    hasQualtricsProjects: boolean;
}

export function WorkspaceHeader({
    totalResponses,
    totalProjects,
    isAdmin,
    isSyncing,
    syncStatusText,
    onSyncQualtrics,
    onOpenAdminModal,
    onNewProject,
    unassignedUsers = [],
    hasQualtricsProjects
}: WorkspaceHeaderProps) {
    return (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
            <div>
                <h2 className="text-4xl font-black tracking-tighter text-slate-900 dark:text-white">Project Workspace</h2>
                <div className="flex items-center gap-6 mt-4">
                    <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Responses</p>
                        <p className="text-3xl font-black text-brand-500 tracking-tighter leading-none">{totalResponses.toLocaleString()}</p>
                    </div>
                    <div className="w-px h-8 bg-slate-400/20 dark:bg-slate-800"></div>
                    <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Projects</p>
                        <p className="text-3xl font-black text-slate-900 dark:text-white tracking-tighter leading-none">{totalProjects}</p>
                    </div>
                </div>
            </div>
            <div className="flex items-center gap-3">
                {hasQualtricsProjects && (
                    <div className="relative group/sync">
                        <button 
                            onClick={onSyncQualtrics} 
                            disabled={isSyncing} 
                            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm ${isSyncing ? 'bg-slate-100 dark:bg-slate-800 text-slate-400' : 'bg-white/50 dark:bg-brand-900/20 text-brand-600 dark:text-brand-400 border border-brand-100 dark:border-slate-800 hover:bg-white/80 dark:hover:bg-brand-900/30 transition-colors'}`}
                        >
                            {isSyncing ? <Loader minimal className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
                            {isSyncing ? (syncStatusText || 'Syncing...') : 'Sync Qualtrics'}
                        </button>
                    </div>
                )}
                {isAdmin && (
                    <div className="relative group/user">
                        <button 
                            onClick={onOpenAdminModal} 
                            className="bg-slate-800 dark:bg-slate-900 text-white px-4 py-2.5 rounded-full font-bold text-sm flex items-center gap-2 hover:bg-slate-900 transition-colors border border-slate-700 dark:border-slate-800 shadow-sm"
                        >
                            <UsersIcon className="w-4 h-4" /> Users
                        </button>
                        {unassignedUsers.length > 0 && (
                            <div className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 animate-bounce pointer-events-none">
                                {unassignedUsers.length}
                            </div>
                        )}
                        {/* Notification Dropdown on Hover */}
                        {unassignedUsers.length > 0 && (
                            <div className="absolute top-full right-0 mt-2 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 overflow-hidden opacity-0 invisible group-hover/user:opacity-100 group-hover/user:visible transition-all duration-200 translate-y-2 group-hover/user:translate-y-0 origin-top-right">
                                <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                                    <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">New Unassigned Users</p>
                                </div>
                                <div className="max-h-60 overflow-y-auto custom-scrollbar">
                                    {unassignedUsers.map((u, idx) => (
                                        <div key={u.uid || idx} className="p-3 border-b border-slate-50 dark:border-slate-800/50 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{u.fullName}</p>
                                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
                                        </div>
                                    ))}
                                </div>
                                <div className="p-2 bg-brand-50 dark:bg-brand-900/20 text-center">
                                    <p className="text-[9px] font-bold text-brand-600 dark:text-brand-400">Please assign projects in User Management</p>
                                </div>
                            </div>
                        )}
                    </div>
                )}
                {isAdmin && (
                    <button 
                        onClick={onNewProject} 
                        className="bg-brand-500 text-white px-6 py-2.5 rounded-full font-bold text-sm flex items-center gap-2 hover:bg-brand-600 transition-all shadow-md"
                    >
                        <Plus className="w-4 h-4" /> New Project
                    </button>
                )}
            </div>
        </div>
    );
}
