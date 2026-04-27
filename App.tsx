
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  LayoutGrid, 
  List, 
  Plus, 
  Search, 
  Filter,
  Lock,
  Users as UsersIcon,
  RefreshCw,
  X,
  Folder,
  ChevronLeft,
  Database,
  Globe,
  Shield,
  Building,
  Calendar,
  ArrowUpDown,
  Check,
  MousePointer2
} from 'lucide-react';

import { Project, ViewMode, GroupBy, UserProfile, CanonicalKey, SortOption } from './types';

import Navbar from './components/Navbar';
import ProjectCard from './components/ProjectCard';
import ProjectModal from './components/ProjectModal';
import ProjectDashboard from './components/ProjectDashboard';
import EmptyState from './components/EmptyState';
import AuthModal from './components/AuthModal';
import ProfileModal from './components/ProfileModal';
import UserManagementModal from './components/UserManagementModal';
import { GeoManagementModal } from './components/GeoManagementModal';
import { ActivityLogModal } from './components/ActivityLogModal';
import { HistoryModal } from './components/HistoryModal';
import { ComparisonTable } from './components/ComparisonTable';
import { ProtocolAIView } from './components/ProtocolAIView';
import { IconLibrary } from './components/IconLibrary';

import Loader from './components/Loader';

import { useProjectActions } from './hooks/useProjectActions';

import { WorkspaceHeader } from './components/WorkspaceHeader';
import { WorkspaceToolbar } from './components/WorkspaceToolbar';
import { ProjectGridView } from './components/ProjectGridView';
import { CustomSelectionBar } from './components/CustomSelectionBar';
import { downloadAllSchemas } from './services/exportService';

import { useAuth } from './hooks/useAuth';
import { useProjects } from './hooks/useProjects';
import { useTheme } from './hooks/useTheme';
import { useAutoReload } from './hooks/useAutoReload';
import { useAppModals } from './hooks/useAppModals';
import { useWorkspaceState } from './hooks/useWorkspaceState';

export default function App() {
  const { user, userProfile, unassignedUsers, lastVisit, authLoading, isAdmin, isReadOnly } = useAuth();
  const { projects, projectsLoading, canonicalIndex, loadCanonicalIndex } = useProjects(user, userProfile);
  const { theme, toggleTheme } = useTheme();
  
  const {
    modalState, setModalState,
    authModalOpen, setAuthModalOpen,
    profileModalOpen, setProfileModalOpen,
    adminModalOpen, setAdminModalOpen,
    geoModalOpen, setGeoModalOpen,
    activityLogOpen, setActivityLogOpen,
    historyModalOpen, setHistoryModalOpen,
    protocolViewOpen, setProtocolViewOpen,
    iconLibraryOpen, setIconLibraryOpen,
    isAnyModalOpen
  } = useAppModals();

  useAutoReload(isAnyModalOpen);

  const {
    viewMode, setViewMode,
    groupBy, setGroupBy,
    sortBy, setSortBy,
    isSortOpen, setIsSortOpen,
    sortRef,
    customSelection, setCustomSelection,
    isCustomModeConfirmed, setIsCustomModeConfirmed,
    searchTerm, setSearchTerm,
    activeProject, setActiveProject,
    isCompareView, setIsCompareView,
    expandedGroup, setExpandedGroup,
    filteredProjects,
    currentVisibleProjects,
    totalResponses,
    groupedProjects,
    handleCustomSelectToggle
  } = useWorkspaceState(projects);

  const {
    isSyncing,
    syncStatusText,
    handleSaveProject,
    handleDuplicateProject,
    handleSyncQualtrics,
    handleDeleteProject,
    handleUpdateProject
  } = useProjectActions({
    user,
    projects,
    modalState,
    setModalState,
    activeProject,
    setActiveProject,
    setAuthModalOpen
  });

  const loading = authLoading || projectsLoading;

  const useFolderView = isAdmin && groupBy !== 'none' && groupBy !== 'custom';
  // Safely retrieve current group projects list to avoid unknown type errors
  const currentGroupProjects = expandedGroup ? (groupedProjects[expandedGroup] as Project[] | undefined) : undefined;

  const groupOptions: { id: GroupBy, label: string }[] = [
    { id: 'none', label: 'None' },
    { id: 'year', label: 'Year' },
    { id: 'promoter', label: 'Client' },
    { id: 'country', label: 'Country' },
    { id: 'venue', label: 'Venue' },
    { id: 'source', label: 'Data Source' },
    { id: 'custom', label: 'Custom' },
  ];

  const sortOptions: { value: SortOption, label: string }[] = [
    { value: 'date_newest', label: 'Newest First' },
    { value: 'date_oldest', label: 'Oldest First' },
    { value: 'updated_newest', label: 'Recently Updated' },
    { value: 'updated_oldest', label: 'Least Recently Updated' },
    { value: 'name_asc', label: 'Name (A-Z)' },
    { value: 'name_desc', label: 'Name (Z-A)' },
    { value: 'responses_high', label: 'Responses (High)' },
    { value: 'responses_low', label: 'Responses (Low)' }
  ];

  const hasQualtricsProjects = useMemo(() => {
    return projects.some(p => !!p.qualtricsSurveyId);
  }, [projects]);

  return (
    <div className="min-h-screen bg-[#EEEEEE] dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans flex flex-col transition-colors duration-300 overflow-x-hidden">
      <Navbar 
        user={user} 
        userProfile={userProfile} 
        unassignedUsers={unassignedUsers}
        onAuthClick={() => setAuthModalOpen(true)} 
        onProfileClick={() => setProfileModalOpen(true)} 
        onHomeClick={() => { setActiveProject(null); setIsCompareView(false); }}
        onGeoSettingsClick={isAdmin ? () => setGeoModalOpen(true) : undefined}
        onActivityLogClick={() => setActivityLogOpen(true)}
        onCompareClick={() => { setActiveProject(null); setIsCompareView(true); }}
        onHistoryClick={() => setHistoryModalOpen(true)}
        onProtocolViewClick={() => setProtocolViewOpen(true)}
        onIconLibraryClick={() => { setActiveProject(null); setIsCompareView(false); setIconLibraryOpen(true); }}
        onDownloadAllSchemasClick={() => downloadAllSchemas(projects)}
        isDark={theme === 'dark'} 
        toggleTheme={toggleTheme} 
      />
      
      {protocolViewOpen && (
        <ProtocolAIView 
            projects={projects} 
            onClose={() => setProtocolViewOpen(false)} 
            onUpdateProject={handleUpdateProject}
        />
      )}

      {iconLibraryOpen ? (
          <div className="flex-1 w-full">
              <IconLibrary />
          </div>
      ) : loading && user ? (
        <div className="flex-1 w-full flex items-center justify-center">
          <Loader />
        </div>
      ) : activeProject ? (
        <ProjectDashboard 
            project={activeProject} 
            allProjects={projects}
            canonicalIndex={canonicalIndex}
            onBack={() => setActiveProject(null)} 
            readOnly={isReadOnly} 
            userProfile={userProfile} 
            isDarkMode={theme === 'dark'}
        />
      ) : isCompareView ? (
        <div className="fixed inset-0 top-20 w-full z-40 overflow-hidden bg-white dark:bg-slate-900">
            <ComparisonTable 
                projects={projects} 
                canonicalIndex={canonicalIndex}
                onSelectProject={(p) => setActiveProject(p)}
                onUpdateIndex={loadCanonicalIndex}
            />
        </div>
      ) : (
        <main className="flex-1 max-w-7xl mx-auto w-full px-6 md:px-10 py-10 pb-safe relative">
          <div className="sticky top-20 z-30 bg-[#EEEEEE]/95 dark:bg-slate-950/95 backdrop-blur-sm pt-6 pb-2 -mx-6 md:-mx-10 px-6 md:px-10 transition-all">
            <WorkspaceHeader 
                totalResponses={totalResponses}
                totalProjects={currentVisibleProjects.length}
                isAdmin={isAdmin}
                isSyncing={isSyncing}
                syncStatusText={syncStatusText}
                onSyncQualtrics={handleSyncQualtrics}
                onOpenAdminModal={() => setAdminModalOpen(true)}
                onNewProject={() => setModalState({ isOpen: true, project: null })}
                unassignedUsers={unassignedUsers}
                hasQualtricsProjects={hasQualtricsProjects}
            />

            <WorkspaceToolbar 
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                isSortOpen={isSortOpen}
                setIsSortOpen={setIsSortOpen}
                sortBy={sortBy}
                setSortBy={setSortBy}
                sortRef={sortRef}
                sortOptions={sortOptions}
                groupBy={groupBy}
                setGroupBy={setGroupBy}
                groupOptions={groupOptions}
                viewMode={viewMode}
                setViewMode={setViewMode}
            />
          </div>

          <ProjectGridView 
              useFolderView={useFolderView}
              expandedGroup={expandedGroup}
              setExpandedGroup={setExpandedGroup}
              currentGroupProjects={currentGroupProjects}
              groupedProjects={groupedProjects}
              viewMode={viewMode}
              groupBy={groupBy}
              isAdmin={isAdmin}
              isReadOnly={isReadOnly}
              lastVisit={lastVisit}
              isCustomModeConfirmed={isCustomModeConfirmed}
              customSelection={customSelection}
              setActiveProject={setActiveProject}
              setModalState={setModalState}
              handleDuplicateProject={handleDuplicateProject}
              handleDeleteProject={handleDeleteProject}
              handleCustomSelectToggle={handleCustomSelectToggle}
          />
          
          {projects.length === 0 && !loading && (isAdmin ? <EmptyState onAdd={() => setModalState({ isOpen: true, project: null })} /> : <div className="py-24 text-center"><Lock className="w-8 h-8 text-slate-300 mx-auto mb-4" /><h3 className="text-xl font-bold">No Projects Assigned</h3></div>)}
          
          <CustomSelectionBar 
              groupBy={groupBy}
              isCustomModeConfirmed={isCustomModeConfirmed}
              customSelectionSize={customSelection.size}
              setGroupBy={setGroupBy}
              setIsCustomModeConfirmed={setIsCustomModeConfirmed}
          />

        </main>
      )}

      {modalState.isOpen && <ProjectModal project={modalState.project} projects={projects} onClose={() => setModalState({ isOpen: false, project: null })} onSave={handleSaveProject} onDelete={handleDeleteProject} />}
      {authModalOpen && <AuthModal onClose={() => setAuthModalOpen(false)} allowClose={!!user} />}
      {profileModalOpen && userProfile && <ProfileModal profile={userProfile} onClose={() => setProfileModalOpen(false)} />}
      {adminModalOpen && isAdmin && <UserManagementModal onClose={() => setAdminModalOpen(false)} availableProjects={projects} />}
      {geoModalOpen && isAdmin && <GeoManagementModal onClose={() => setGeoModalOpen(false)} />}
      {activityLogOpen && userProfile?.accessLevel === 'super-admin' && <ActivityLogModal onClose={() => setActivityLogOpen(false)} />}
      {historyModalOpen && isAdmin && <HistoryModal onClose={() => setHistoryModalOpen(false)} />}
    </div>
  );
}