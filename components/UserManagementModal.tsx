
import React, { useState, useMemo } from 'react';
import { X, Search, Shield, User, Check, AlertTriangle, Eye, EyeOff, Settings, Loader2, Download, Users as UsersIcon, Building, ChevronDown, ChevronRight, Folder, FileSpreadsheet, List, Edit2 } from 'lucide-react';
import { UserProfile, Project } from '../types';
import { auth } from '../services/firebase';
import Loader from './Loader';
import VisibilitySettingsModal from './VisibilitySettingsModal';
import { useUserDirectory } from '../hooks/useUserDirectory';

interface UserManagementModalProps {
  onClose: () => void;
  availableProjects: Project[];
}

const UserManagementModal: React.FC<UserManagementModalProps> = ({ onClose, availableProjects }) => {
  const { state, setters, actions } = useUserDirectory();
  const { 
    loading, error, searchTerm, updatingId, editingVisibility, 
    filteredUsers, adminUsers, customerUsers, metrics 
  } = state;
  const { setSearchTerm, setEditingVisibility } = setters;
  const { 
    loadUsers, handleToggleAdmin, handleTogglePII, 
    handleToggleProject, handleSaveVisibility, handleToggleExportPermission, handleUpdateAlias 
  } = actions;

  const [activeTab, setActiveTab] = useState<'users' | 'admins'>('users');
  const [pivotMode, setPivotMode] = useState<'company' | 'alias' | 'project' | 'list'>('company');
  const [projectAssignmentFilter, setProjectAssignmentFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [editingAliasUser, setEditingAliasUser] = useState<UserProfile | null>(null);
  const [aliasInput, setAliasInput] = useState('');

  const displayedUsers = activeTab === 'users' ? customerUsers : adminUsers;

  const filteredProjects = useMemo(() => {
      return availableProjects.filter(p => {
          const matchesSearch = (p.name || '').toLowerCase().includes(searchTerm.toLowerCase());
          if (!matchesSearch) return false;
          
          const usersWithAccess = displayedUsers.filter(u => {
              const isSuperAdmin = u.accessLevel === 'super-admin';
              const isAdmin = u.accessLevel === 'all' || isSuperAdmin;
              if (isAdmin) return true;
              const rawAccess = u.accessLevel as string | string[];
              const accessList = Array.isArray(rawAccess) ? rawAccess : (typeof rawAccess === 'string' && rawAccess !== 'all' && rawAccess !== 'super-admin' ? rawAccess.split(',') : []);
              return accessList.includes(p.id!);
          });

          if (projectAssignmentFilter === 'assigned') return usersWithAccess.length > 0;
          if (projectAssignmentFilter === 'unassigned') return usersWithAccess.length === 0;
          return true;
      });
  }, [availableProjects, searchTerm, displayedUsers, projectAssignmentFilter]);

  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const handleSaveAlias = async () => {
      if (editingAliasUser) {
          await handleUpdateAlias(editingAliasUser, aliasInput);
          setEditingAliasUser(null);
      }
  };

  const handleExportAudit = () => {
      // 1. Create Headers: Name, Email, Company, Role, [Project Names...]
      const headers = ['Name', 'Email', 'Company', 'Role'];
      const projectNames = availableProjects.map(p => p.name || 'Untitled Project');
      headers.push(...projectNames);

      // 2. Create Rows
      const rows = state.users.map(user => {
          const isSuperAdmin = user.accessLevel === 'super-admin';
          const isAdmin = user.accessLevel === 'all' || isSuperAdmin;
          const role = isSuperAdmin ? 'Super Admin' : (isAdmin ? 'Admin' : 'Customer');
          
          const rawAccess = user.accessLevel as string | string[];
          const accessList = Array.isArray(rawAccess) ? rawAccess : (typeof rawAccess === 'string' && rawAccess !== 'all' && rawAccess !== 'super-admin' ? rawAccess.split(',') : []);

          const rowData = [
              `"${user.fullName || 'Unknown'}"`,
              `"${user.email || ''}"`,
              `"${user.companyName || ''}"`,
              `"${role}"`
          ];

          // Check access for each project
          availableProjects.forEach(project => {
              const hasAccess = isAdmin || accessList.includes(project.id!);
              rowData.push(hasAccess ? '"X"' : '""');
          });

          return rowData.join(',');
      });

      // 3. Combine and Download
      const csvContent = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Eventcore_Access_Audit_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  const toggleGroup = (company: string) => {
      setExpandedGroups(prev => {
          const next = new Set(prev);
          if (next.has(company)) next.delete(company);
          else next.add(company);
          return next;
      });
  };

  const groupedUsers = useMemo(() => {
      const groups: Record<string, UserProfile[]> = {};
      displayedUsers.forEach(user => {
          let company = 'Unknown';
          
          if (pivotMode === 'alias') {
              company = user.alias?.trim() || 'No Alias';
          } else {
              // company mode
              company = user.companyName?.trim() || '';
              if (!company && user.email) {
                  const domain = user.email.split('@')[1];
                  if (domain) {
                      const publicDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'aol.com', 'icloud.com'];
                      if (publicDomains.includes(domain.toLowerCase())) {
                          company = 'Individual Accounts';
                      } else {
                          company = domain.toLowerCase();
                      }
                  }
              }
              if (!company) company = 'Unknown';
          }
          
          if (!groups[company]) groups[company] = [];
          groups[company].push(user);
      });
      
      return Object.keys(groups).sort((a, b) => {
          if (a === 'No Alias') return 1;
          if (b === 'No Alias') return -1;
          if (a === 'Individual Accounts') return 1;
          if (b === 'Individual Accounts') return -1;
          if (a === 'Unknown') return 1;
          if (b === 'Unknown') return -1;
          return a.localeCompare(b);
      }).map(company => ({
          company,
          users: groups[company]
      }));
  }, [displayedUsers, pivotMode]);

  const navigateToUserInCompanyView = (user: UserProfile) => {
      // Find the company group this user belongs to
      let targetCompany = user.companyName?.trim() || '';
      if (!targetCompany && user.email) {
          const domain = user.email.split('@')[1];
          if (domain) {
              const publicDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'aol.com', 'icloud.com'];
              if (publicDomains.includes(domain.toLowerCase())) {
                  targetCompany = 'Individual Accounts';
              } else {
                  targetCompany = domain.toLowerCase();
              }
          }
      }
      if (!targetCompany) targetCompany = 'Unknown';

      // Switch tab and expand the company group
      setPivotMode('company');
      setSearchTerm('');
      setExpandedGroups(new Set([targetCompany]));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose}></div>
      
      <div className="relative bg-white dark:bg-slate-900 w-full max-w-5xl rounded-[32px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 transition-colors flex flex-col max-h-[90vh] border border-transparent dark:border-slate-800">
         {/* Header & Metrics Dashboard */}
         <div className="p-6 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-slate-50/30 dark:bg-slate-800/30">
             <div className="flex items-center justify-between mb-6">
                 <div>
                     <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                        <Shield className="w-6 h-6 text-brand-600 dark:text-brand-400" /> Access Management
                     </h2>
                     <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Manage roles, visibility, and project assignments.</p>
                 </div>
                 <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"><X className="w-5 h-5 text-slate-400 dark:text-slate-500" /></button>
             </div>

             {/* Top-Level Metrics Dashboard */}
             <div className="grid grid-cols-5 gap-4">
                 <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
                     <div className="w-12 h-12 rounded-full bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
                         <UsersIcon className="w-6 h-6" />
                     </div>
                     <div>
                         <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Total Users</p>
                         <p className="text-2xl font-black text-slate-900 dark:text-white leading-none mt-1">{metrics.total}</p>
                     </div>
                 </div>
                 <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
                     <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                         <User className="w-6 h-6" />
                     </div>
                     <div>
                         <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Users</p>
                         <p className="text-2xl font-black text-slate-900 dark:text-white leading-none mt-1">{metrics.customers}</p>
                     </div>
                 </div>
                 <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
                     <div className="w-12 h-12 rounded-full bg-purple-50 dark:bg-purple-900/20 flex items-center justify-center text-purple-600 dark:text-purple-400">
                         <Shield className="w-6 h-6" />
                     </div>
                     <div>
                         <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Admins</p>
                         <p className="text-2xl font-black text-slate-900 dark:text-white leading-none mt-1">{metrics.admins}</p>
                     </div>
                 </div>
                 <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
                     <div className="w-12 h-12 rounded-full bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
                         <AlertTriangle className="w-6 h-6" />
                     </div>
                     <div>
                         <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Unassigned</p>
                         <p className="text-2xl font-black text-slate-900 dark:text-white leading-none mt-1">{metrics.unassigned}</p>
                     </div>
                 </div>
                 <div 
                    onClick={handleExportAudit}
                    className="bg-brand-50 dark:bg-brand-900/20 border border-brand-200 dark:border-brand-800 rounded-2xl p-4 flex flex-col items-center justify-center gap-2 shadow-sm cursor-pointer hover:bg-brand-100 dark:hover:bg-brand-900/40 transition-colors group"
                 >
                     <FileSpreadsheet className="w-6 h-6 text-brand-600 dark:text-brand-400 group-hover:scale-110 transition-transform" />
                     <p className="text-xs font-bold text-brand-700 dark:text-brand-300 text-center">Export Audit<br/>Matrix (CSV)</p>
                 </div>
             </div>
         </div>

         {/* Tabs & Search */}
         <div className="px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 shrink-0 flex flex-col gap-4">
             <div className="flex items-center justify-between gap-4">
                 <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                     <button 
                        onClick={() => setActiveTab('users')}
                        className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'users' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                     >
                         Users ({metrics.customers})
                     </button>
                     <button 
                        onClick={() => setActiveTab('admins')}
                        className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'admins' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                     >
                         Admins ({metrics.admins})
                     </button>
                 </div>
                 
                 <div className="hidden md:flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                     <button 
                        onClick={() => setPivotMode('company')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 ${pivotMode === 'company' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                     >
                         <Building className="w-4 h-4" /> By Company
                     </button>
                     <button 
                        onClick={() => setPivotMode('alias')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 ${pivotMode === 'alias' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                     >
                         <User className="w-4 h-4" /> By Nickname
                     </button>
                     <button 
                        onClick={() => setPivotMode('project')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 ${pivotMode === 'project' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                     >
                         <Folder className="w-4 h-4" /> By Project
                     </button>
                     <button 
                        onClick={() => setPivotMode('list')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 ${pivotMode === 'list' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                     >
                         <List className="w-4 h-4" /> Users List
                     </button>
                 </div>
             </div>

             <div className="flex items-center gap-3 w-full">
                 <div className="relative flex-1">
                     <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                     <input 
                        type="text" 
                        placeholder="Search users or nicknames..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-9 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-brand-500 transition-all dark:text-white dark:placeholder-slate-500"
                     />
                     {searchTerm && (
                        <button onClick={() => setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-red-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30 transition-all">
                            <X className="w-4 h-4" />
                        </button>
                     )}
                 </div>
                 {pivotMode === 'project' && (
                     <div className="relative shrink-0">
                         <select
                             value={projectAssignmentFilter}
                             onChange={(e) => setProjectAssignmentFilter(e.target.value as any)}
                             className="pl-4 pr-10 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 outline-none focus:ring-2 focus:ring-brand-500 transition-all appearance-none cursor-pointer"
                         >
                             <option value="all">All Projects</option>
                             <option value="assigned">Assigned (1+)</option>
                             <option value="unassigned">Unassigned (0)</option>
                         </select>
                         <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                     </div>
                 )}
             </div>
         </div>

         {/* User List */}
         <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-4 bg-slate-50 dark:bg-slate-950/50">
            {loading ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400">
                    <Loader label="Directory" />
                    <span className="text-xs font-bold uppercase tracking-widest mt-4">Loading Users...</span>
                </div>
            ) : error ? (
                <div className="flex flex-col items-center justify-center py-12 gap-4 text-center">
                    <div className="w-16 h-16 bg-red-50 dark:bg-red-900/20 rounded-full flex items-center justify-center">
                        <AlertTriangle className="w-8 h-8 text-red-500" />
                    </div>
                    <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">Access Error</h4>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">{error}</p>
                    </div>
                    <button onClick={loadUsers} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700">Retry</button>
                </div>
            ) : pivotMode === 'project' ? (
                filteredProjects.length === 0 ? (
                    <div className="text-center py-12 text-slate-500 dark:text-slate-400">
                        <p>No projects found matching "{searchTerm}".</p>
                    </div>
                ) : (
                    filteredProjects.map(project => {
                        const isExpanded = expandedGroups.has(project.id!) || searchTerm !== '';
                        
                        const usersWithAccess = displayedUsers.filter(u => {
                            const isSuperAdmin = u.accessLevel === 'super-admin';
                            const isAdmin = u.accessLevel === 'all' || isSuperAdmin;
                            if (isAdmin) return true;
                            const rawAccess = u.accessLevel as string | string[];
                            const accessList = Array.isArray(rawAccess) ? rawAccess : (typeof rawAccess === 'string' && rawAccess !== 'all' && rawAccess !== 'super-admin' ? rawAccess.split(',') : []);
                            return accessList.includes(project.id!);
                        });

                        return (
                            <div key={project.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                                <div 
                                    onClick={() => toggleGroup(project.id!)}
                                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                >
                                    <div className="flex items-center gap-3">
                                        {project.logoUrl ? (
                                            <div className="w-10 h-10 rounded-xl overflow-hidden bg-white border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                                                <img src={project.logoUrl} alt={project.name} className="w-full h-full object-contain p-1" referrerPolicy="no-referrer" />
                                            </div>
                                        ) : (
                                            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0 font-black text-lg">
                                                {(project.name || 'U').charAt(0).toUpperCase()}
                                            </div>
                                        )}
                                        <div>
                                            <h3 className="font-bold text-slate-900 dark:text-white">{project.name || 'Untitled Project'}</h3>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">{usersWithAccess.length} {usersWithAccess.length === 1 ? 'User' : 'Users'} Assigned</p>
                                        </div>
                                    </div>
                                    <div className="text-slate-400">
                                        {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                                    </div>
                                </div>
                                
                                {isExpanded && (
                                    <div className="p-4 pt-0 border-t border-slate-100 dark:border-slate-800 mt-4">
                                        {displayedUsers.length === 0 ? (
                                            <div className="text-xs text-slate-400 italic">No users available in this category.</div>
                                        ) : (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                                {displayedUsers.map(user => {
                                                    const isSuperAdmin = user.accessLevel === 'super-admin';
                                                    const isAdmin = user.accessLevel === 'all' || isSuperAdmin;
                                                    const rawAccess = user.accessLevel as string | string[];
                                                    const accessList = Array.isArray(rawAccess) ? rawAccess : (typeof rawAccess === 'string' && rawAccess !== 'all' && rawAccess !== 'super-admin' ? rawAccess.split(',') : []);
                                                    const isSelected = isAdmin || accessList.includes(project.id!);

                                                    return (
                                                        <div 
                                                            key={user.uid}
                                                            className={`flex items-center gap-3 p-2 rounded-lg border text-xs font-bold transition-all group/user ${isAdmin ? 'opacity-60 cursor-not-allowed bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700' : 'cursor-pointer'} ${isSelected && !isAdmin ? 'bg-brand-50 dark:bg-brand-900/20 border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-300' : (!isAdmin ? 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:border-brand-300 dark:hover:border-brand-600' : '')}`}
                                                            onDoubleClick={() => !isAdmin && navigateToUserInCompanyView(user)}
                                                            onClick={(e) => {
                                                                // Prevent click if we are clicking a child button
                                                                if ((e.target as HTMLElement).closest('button')) return;
                                                                !isAdmin && handleToggleProject(user, project.id!);
                                                            }}
                                                        >
                                                            <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${isSelected ? (isAdmin ? 'bg-slate-400 border-slate-500' : 'bg-brand-500 border-brand-500') : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'}`}>
                                                                {isSelected && <Check className="w-3 h-3 text-white" />}
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className={`truncate ${isAdmin ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>{user.fullName || 'Unknown User'}</div>
                                                                <div className="text-[10px] font-normal opacity-70 truncate">{user.alias || user.companyName || user.email}</div>
                                                            </div>
                                                            
                                                            {isAdmin && <Shield className="w-3 h-3 text-slate-400 shrink-0" />}
                                                            
                                                            {/* Show quick settings for assigned non-admins on hover */}
                                                            {isSelected && !isAdmin && (
                                                                <div className="flex items-center gap-1 opacity-0 group-hover/user:opacity-100 transition-opacity">
                                                                    <button
                                                                        onClick={(e) => { e.stopPropagation(); handleToggleExportPermission(user, project.id!); }}
                                                                        className={`p-1 rounded border transition-all ${(user.allowedExports || []).includes(project.id!) ? 'bg-brand-100 dark:bg-brand-900/30 border-brand-200 dark:border-brand-800 text-brand-600 dark:text-brand-400' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-300 dark:text-slate-600 hover:border-brand-300'}`}
                                                                        title={(user.allowedExports || []).includes(project.id!) ? "Revoke Export Permission" : "Grant Export Permission"}
                                                                    >
                                                                        <Download className="w-3 h-3" />
                                                                    </button>
                                                                    <button 
                                                                        onClick={(e) => { e.stopPropagation(); setEditingVisibility({ user, project }); }}
                                                                        className="p-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-brand-600 hover:border-brand-300 transition-all"
                                                                        title="Visibility Settings"
                                                                    >
                                                                        <Settings className="w-3 h-3" />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )
            ) : pivotMode === 'list' ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                                    <th className="p-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Name</th>
                                    <th className="p-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Email</th>
                                    <th className="p-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Raw Company</th>
                                    <th className="p-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Nickname</th>
                                    <th className="p-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Role</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {displayedUsers.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-slate-400">
                                            No users found matching "{searchTerm}".
                                        </td>
                                    </tr>
                                ) : (
                                    displayedUsers.map(user => {
                                        const isSuperAdmin = user.accessLevel === 'super-admin';
                                        const isAdmin = user.accessLevel === 'all' || isSuperAdmin;
                                        const role = isSuperAdmin ? 'Super Admin' : (isAdmin ? 'Admin' : 'User');
                                        
                                        return (
                                            <tr key={user.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                                                <td className="p-4 text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">{user.fullName || 'Unknown User'}</td>
                                                <td className="p-4 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{user.email}</td>
                                                <td className="p-4 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{user.companyName || '-'}</td>
                                                <td 
                                                    className="p-4 whitespace-nowrap cursor-pointer group"
                                                    onClick={() => {
                                                        setEditingAliasUser(user);
                                                        setAliasInput(user.alias || '');
                                                    }}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        {user.alias ? (
                                                            <span className="inline-flex items-center px-2 py-1 rounded-md bg-brand-50 dark:bg-brand-900/20 text-brand-700 dark:text-brand-300 text-xs font-bold border border-brand-200 dark:border-brand-800">
                                                                {user.alias}
                                                            </span>
                                                        ) : (
                                                            <span className="text-xs text-slate-400 italic">None</span>
                                                        )}
                                                        <Edit2 className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                                                    </div>
                                                </td>
                                                <td className="p-4 whitespace-nowrap">
                                                    <span className={`inline-flex items-center px-2 py-1 rounded-md text-xs font-bold ${isSuperAdmin ? 'bg-purple-50 text-purple-700 dark:bg-purple-900/20 dark:text-purple-300' : (isAdmin ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/20 dark:text-brand-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300')}`}>
                                                        {role}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : pivotMode === 'company' || pivotMode === 'alias' ? (
                groupedUsers.length === 0 ? (
                    <div className="text-center py-12 text-slate-500 dark:text-slate-400">
                        <p>No users found matching "{searchTerm}" in this category.</p>
                    </div>
                ) : (
                    groupedUsers.map(({ company, users }) => {
                        const isExpanded = expandedGroups.has(company) || searchTerm !== '';
                        return (
                            <div key={company} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                                <div 
                                    onClick={() => toggleGroup(company)}
                                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-900/20 flex items-center justify-center text-brand-600 dark:text-brand-400">
                                            <User className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-slate-900 dark:text-white capitalize">{company}</h3>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">{users.length} {users.length === 1 ? 'User' : 'Users'}</p>
                                        </div>
                                    </div>
                                    <div className="text-slate-400">
                                        {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                                    </div>
                                </div>
                            
                                {isExpanded && (
                                <div className="p-4 pt-0 border-t border-slate-100 dark:border-slate-800 space-y-4 mt-4">
                                    {users.map((user, idx) => {
                                        const isSuperAdmin = user.accessLevel === 'super-admin';
                                        const isAdmin = user.accessLevel === 'all' || isSuperAdmin;
                                        const isSelf = user.uid === auth.currentUser?.uid;
                                        const rawAccess = user.accessLevel as string | string[];
                                        const accessList = Array.isArray(rawAccess) 
                                            ? rawAccess 
                                            : (typeof rawAccess === 'string' && rawAccess !== 'all' && rawAccess !== 'super-admin' ? rawAccess.split(',') : []);

                                        return (
                                            <div key={user.uid || idx} className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-all bg-white dark:bg-slate-900 shadow-sm">
                                                <div className="p-4 flex items-center justify-between gap-4 bg-white dark:bg-slate-900">
                                                    <div className="flex items-center gap-3 overflow-hidden">
                                                        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shrink-0 ${isSuperAdmin ? 'bg-purple-600' : (isAdmin ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-800 border dark:border-slate-700')}`}>
                                                            {isSuperAdmin ? <Shield className="w-5 h-5 fill-current" /> : (isAdmin ? <Shield className="w-5 h-5" /> : <User className="w-5 h-5 dark:text-slate-500" />)}
                                                        </div>
                                                        <div className="truncate">
                                                            <div className="flex items-center gap-2">
                                                                <h4 className="font-bold text-slate-900 dark:text-white truncate">{user.fullName || 'Unknown User'}</h4>
                                                                {!isAdmin && (
                                                                    <span className="text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 px-2 py-0.5 rounded-full">
                                                                        {accessList.length} {accessList.length === 1 ? 'Project' : 'Projects'}
                                                                    </span>
                                                                )}
                                                                {isSelf && <span className="text-[10px] bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 px-1.5 py-0.5 rounded align-middle">YOU</span>}
                                                            </div>
                                                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{user.email}</p>
                                                        </div>
                                                    </div>
                                                    
                                                    <div className="flex items-center gap-6 shrink-0">
                                                        {updatingId === user.uid && <Loader minimal className="w-4 h-4" />}
                                                        
                                                        {/* PII Toggle */}
                                                        <label className="flex items-center gap-2 cursor-pointer select-none group/pii">
                                                            <div className="flex flex-col items-end">
                                                                <span className={`text-[10px] font-black uppercase tracking-tighter ${user.showPII ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>View PII</span>
                                                                <span className="text-[8px] text-slate-400 opacity-0 group-hover/pii:opacity-100 transition-opacity">Email/Phone</span>
                                                            </div>
                                                            <div 
                                                                onClick={() => handleTogglePII(user)} 
                                                                className={`w-10 h-5 rounded-full p-1 transition-colors relative flex items-center ${user.showPII ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-800'}`}
                                                            >
                                                                <div className={`w-3 h-3 bg-white rounded-full shadow-md transform transition-transform ${user.showPII ? 'translate-x-5' : 'translate-x-0'} flex items-center justify-center overflow-hidden`}>
                                                                    {user.showPII ? <Eye className="w-2 h-2 text-amber-600" /> : <EyeOff className="w-2 h-2 text-slate-400" />}
                                                                </div>
                                                            </div>
                                                        </label>

                                                        <div className="w-px h-6 bg-slate-200 dark:bg-slate-700"></div>

                                                        {/* Admin Toggle */}
                                                        <label className="flex items-center gap-2 cursor-pointer select-none">
                                                            <span className={`text-[10px] font-black uppercase tracking-tighter ${isSuperAdmin ? 'text-purple-600 dark:text-purple-400' : (isAdmin ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400')}`}>
                                                                {isSuperAdmin ? 'Super Admin' : 'Admin Access'}
                                                            </span>
                                                            {isSuperAdmin ? (
                                                                <div className="w-11 h-6 rounded-full p-1 bg-purple-600 relative opacity-50 cursor-not-allowed" title="Super Admin roles are immutable via UI">
                                                                    <div className="w-4 h-4 bg-white rounded-full shadow-md transform translate-x-5"></div>
                                                                </div>
                                                            ) : (
                                                                <div 
                                                                    onClick={() => !isSelf && handleToggleAdmin(user)} 
                                                                    className={`w-11 h-6 rounded-full p-1 transition-colors relative ${isAdmin ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-800'} ${isSelf ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                                >
                                                                    <div className={`w-4 h-4 bg-white rounded-full shadow-md transform transition-transform ${isAdmin ? 'translate-x-5' : 'translate-x-0'}`}></div>
                                                                </div>
                                                            )}
                                                        </label>
                                                    </div>
                                                </div>

                                                {!isAdmin && (
                                                    <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20">
                                                        <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">Project Access Assignment</p>
                                                        
                                                        {availableProjects.length === 0 ? (
                                                            <div className="text-xs text-slate-400 italic">No projects available to assign.</div>
                                                        ) : (
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                                                {availableProjects.map((project, idx) => {
                                                                    const isSelected = accessList.includes(project.id || '');
                                                                    const isExportAllowed = (user.allowedExports || []).includes(project.id || '');
                                                                    
                                                                    return (
                                                                        <div 
                                                                            key={project.id || idx}
                                                                            onClick={() => handleToggleProject(user, project.id || '')}
                                                                            className={`flex items-center gap-2 p-2 rounded-lg border text-xs font-bold cursor-pointer transition-all group/proj ${isSelected ? 'bg-brand-50 dark:bg-brand-900/20 border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-300' : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:border-brand-300 dark:hover:border-brand-600'}`}
                                                                        >
                                                                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${isSelected ? 'bg-brand-500 border-brand-500' : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800'}`}>
                                                                                {isSelected && <Check className="w-3 h-3 text-white" />}
                                                                            </div>
                                                                            <span className="truncate flex-1">{project.name || 'Untitled Project'}</span>
                                                                            
                                                                            {isSelected && (
                                                                                <div className="flex items-center gap-1">
                                                                                    <button
                                                                                        onClick={(e) => { e.stopPropagation(); handleToggleExportPermission(user, project.id || ''); }}
                                                                                        className={`p-1 rounded border transition-all ${isExportAllowed ? 'bg-brand-100 dark:bg-brand-900/30 border-brand-200 dark:border-brand-800 text-brand-600 dark:text-brand-400' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-300 dark:text-slate-600 hover:border-brand-300'}`}
                                                                                        title={isExportAllowed ? "Revoke Export Permission" : "Grant Export Permission"}
                                                                                    >
                                                                                        <Download className="w-3 h-3" />
                                                                                    </button>
                                                                                    <button 
                                                                                        onClick={(e) => { e.stopPropagation(); setEditingVisibility({ user, project }); }}
                                                                                        className="p-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-brand-600 hover:border-brand-300 transition-all"
                                                                                        title="Visibility Settings"
                                                                                    >
                                                                                        <Settings className="w-3 h-3" />
                                                                                    </button>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                                )}
                            </div>
                        );
                    })
                )
            ) : null}
         </div>
         
         <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border-t border-amber-100 dark:border-amber-900/30 text-center shrink-0">
             <p className="text-xs font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest flex items-center justify-center gap-2">
                 <AlertTriangle className="w-4 h-4" /> Changes to permissions are saved immediately.
             </p>
         </div>
      </div>

      {editingVisibility && (
          <VisibilitySettingsModal 
            user={editingVisibility.user} 
            project={editingVisibility.project}
            availableProjects={availableProjects} 
            onClose={() => setEditingVisibility(null)} 
            onSave={handleSaveVisibility}
          />
      )}

      {/* Edit Alias Modal */}
      {editingAliasUser && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
              <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setEditingAliasUser(null)}></div>
              <div className="relative bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl p-6 animate-in zoom-in-95 duration-200 border border-transparent dark:border-slate-800">
                  <div className="flex justify-between items-center mb-6">
                      <h3 className="text-lg font-black text-slate-900 dark:text-white">Edit Company Nickname</h3>
                      <button onClick={() => setEditingAliasUser(null)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"><X className="w-5 h-5 text-slate-400" /></button>
                  </div>
                  
                  <div className="space-y-4">
                      <div>
                          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1">User</label>
                          <div className="text-sm font-bold text-slate-900 dark:text-white">{editingAliasUser.fullName} ({editingAliasUser.email})</div>
                      </div>
                      <div>
                          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1">Raw Company Name</label>
                          <div className="text-sm text-slate-600 dark:text-slate-300">{editingAliasUser.companyName || 'None provided'}</div>
                      </div>
                      <div>
                          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">Company Nickname (Grouping Name)</label>
                          <input 
                              type="text" 
                              value={aliasInput}
                              onChange={(e) => setAliasInput(e.target.value)}
                              placeholder="e.g. Eventcore"
                              className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-brand-500 transition-all dark:text-white"
                              autoFocus
                          />
                          <p className="text-xs text-slate-500 mt-2">Users with the exact same nickname will be grouped together in the "By User" view.</p>
                      </div>
                  </div>

                  <div className="mt-8 flex justify-end gap-3">
                      <button onClick={() => setEditingAliasUser(null)} className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors">Cancel</button>
                      <button 
                          onClick={handleSaveAlias} 
                          className="px-8 py-2.5 bg-brand-600 text-white rounded-xl font-bold text-sm hover:bg-brand-700 transition-colors shadow-lg shadow-brand-500/30"
                      >
                          Save Nickname
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
};

export default UserManagementModal;
