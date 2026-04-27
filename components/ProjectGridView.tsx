import { ChevronLeft, Database, Globe, Shield, Building, Calendar, Folder } from 'lucide-react';
import { Project, ViewMode, GroupBy } from '../types';
import ProjectCard from './ProjectCard';

interface ProjectGridViewProps {
    useFolderView: boolean;
    expandedGroup: string | null;
    setExpandedGroup: (group: string | null) => void;
    currentGroupProjects: Project[] | undefined;
    groupedProjects: Record<string, Project[]>;
    viewMode: ViewMode;
    groupBy: GroupBy;
    isAdmin: boolean;
    isReadOnly: boolean;
    lastVisit: number | null;
    isCustomModeConfirmed: boolean;
    customSelection: Set<string>;
    setActiveProject: (project: Project | null) => void;
    setModalState: (state: { isOpen: boolean; project: Project | null }) => void;
    handleDuplicateProject: (project: Project) => void;
    handleDeleteProject: (projectId: string) => void;
    handleCustomSelectToggle: (projectId: string) => void;
}

export function ProjectGridView({
    useFolderView,
    expandedGroup,
    setExpandedGroup,
    currentGroupProjects,
    groupedProjects,
    viewMode,
    groupBy,
    isAdmin,
    isReadOnly,
    lastVisit,
    isCustomModeConfirmed,
    customSelection,
    setActiveProject,
    setModalState,
    handleDuplicateProject,
    handleDeleteProject,
    handleCustomSelectToggle
}: ProjectGridViewProps) {

    const renderGroupIcon = (group: string, list: Project[]) => {
        const lower = group.toLowerCase();

        if (groupBy === 'source') {
            if (lower.includes('qualtrics')) {
                return (
                  <>
                    <img src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Qualtrics%20Logo.png?alt=media&token=55316618-b3b9-4806-8d46-6d7f4a970837" className="w-12 h-12 object-contain dark:hidden" alt="Qualtrics" />
                    <img src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/qxm_white.svg?alt=media&token=e79007f1-dfe8-43a3-96da-da8d56420f47" className="w-12 h-12 object-contain hidden dark:block" alt="Qualtrics" />
                  </>
                );
            }
            if (lower.includes('digivey') || lower.includes('eventcore')) {
                return <img src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Eventcore-Logo-Icon-Blue.svg?alt=media&token=d50ae22e-d0cc-4208-8022-7e9567e8e3a4" className="w-12 h-12 object-contain dark:brightness-0 dark:invert" alt="Eventcore" />;
            }
            return <Database className="w-8 h-8 text-brand-500" />;
        }

        if (groupBy === 'country') {
            const usVariations = ['usa', 'united states', 'us', 'u.s.', 'u.s.a.', 'united states of america'];
            const caVariations = ['canada', 'ca', 'can'];
            
            if (usVariations.some(v => lower.includes(v))) {
                return <img src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Flag_of_the_United_States.svg.png?alt=media&token=8dae1838-1899-41ab-a995-903af858bd54" className="w-12 h-12 object-contain rounded shadow-sm" alt="USA" />;
            }
            if (caVariations.some(v => lower.includes(v))) {
                return <img src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Flag_of_Canada.svg.png?alt=media&token=861e570e-1123-4f82-bf42-819c6a07a8fe" className="w-12 h-12 object-contain rounded shadow-sm" alt="Canada" />;
            }
            return <Globe className="w-8 h-8 text-brand-500" />;
        }

        if (groupBy === 'promoter') {
            // Specific check for PGA TOUR (Case insensitive via lower)
            if (lower.includes('pga tour')) {
                return <img src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/PGA%20Tour%20Logo.avif?alt=media&token=97ccf9ac-fd7a-48dc-8e12-6a66fa86290c" className="w-12 h-12 object-contain" alt="PGA Tour" />;
            }

            const logo = list.find(p => p.logoUrl)?.logoUrl;
            if (logo) {
                return <img src={logo} className="w-12 h-12 object-contain" alt={group} />;
            }
            return <Shield className="w-8 h-8 text-brand-500" />;
        }

        if (groupBy === 'venue') {
            return <Building className="w-8 h-8 text-brand-500" />;
        }

        if (groupBy === 'year') {
            return <Calendar className="w-8 h-8 text-brand-500" />;
        }

        return <Folder className="w-8 h-8 fill-current opacity-80" />;
    };

    if (useFolderView) {
        if (expandedGroup) {
            return (
                <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                    <div className="flex items-center gap-4 mb-6">
                        <button
                            onClick={() => setExpandedGroup(null)}
                            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold hover:border-brand-500 transition-colors shadow-sm text-slate-700 dark:text-slate-300"
                        >
                            <ChevronLeft className="w-4 h-4" /> Back to Groups
                        </button>
                        <div className="h-8 w-px bg-slate-200 dark:bg-slate-700"></div>
                        <h3 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-tight">{expandedGroup}</h3>
                        <span className="bg-brand-100 dark:bg-brand-900/30 text-brand-900 dark:text-brand-300 px-2 py-0.5 rounded text-[10px] font-bold">
                            {currentGroupProjects?.length || 0} Projects
                        </span>
                    </div>
                    <div className={viewMode === 'grid' ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8" : "space-y-3"}>
                        {currentGroupProjects?.map(project => (
                            <ProjectCard 
                                isAdmin={isAdmin}
                                key={project.id} 
                                project={project} 
                                viewMode={viewMode} 
                                onSelect={() => setActiveProject(project)} 
                                onEdit={(e: React.MouseEvent) => { e.stopPropagation(); setModalState({ isOpen: true, project }); }} 
                                onDuplicate={(e: React.MouseEvent) => { e.stopPropagation(); handleDuplicateProject(project); }}
                                onDelete={(e: React.MouseEvent) => { e.stopPropagation(); handleDeleteProject(project.id!); }}
                                readOnly={isReadOnly} 
                                userLastVisit={lastVisit ?? undefined} 
                            />
                        ))}
                    </div>
                </div>
            );
        }

        return (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {(Object.entries(groupedProjects) as [string, Project[]][]).map(([group, list]) => (
                    <div
                        key={group}
                        onClick={() => setExpandedGroup(group)}
                        className="group cursor-pointer bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-brand-500 dark:hover:border-brand-500 hover:shadow-lg transition-all flex flex-col items-center text-center gap-4 aspect-square justify-center relative overflow-hidden"
                    >
                        <div className="w-16 h-16 bg-brand-50 dark:bg-brand-900/20 rounded-2xl flex items-center justify-center text-brand-500 group-hover:scale-110 transition-transform duration-300 overflow-hidden">
                            {renderGroupIcon(group, list)}
                        </div>
                        <div>
                            <h4 className="font-bold text-slate-900 dark:text-white line-clamp-2 leading-tight">{group}</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">{list.length} Projects</p>
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    return (
        <>
            {(Object.entries(groupedProjects) as [string, Project[]][]).map(([group, list]) => (
                <div key={group} className="mb-12 animate-in fade-in slide-in-from-top-4 duration-500">
                    <div className="flex items-center gap-4 mb-6">
                    <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-none">
                        {groupBy === 'custom' && !isCustomModeConfirmed ? 'Select Projects' : group}
                    </h3>
                    <div className="flex-1 h-px bg-slate-400/20 dark:bg-slate-800"></div>
                    <span className="bg-brand-100 dark:bg-brand-900/30 text-brand-900 dark:text-brand-300 px-2 py-0.5 rounded text-[10px] font-bold">{list.length} Projects</span>
                    </div>
                    
                    <div className={viewMode === 'grid' ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8" : "space-y-3"}>
                    {list.map(project => {
                        const isSelectionMode = groupBy === 'custom' && !isCustomModeConfirmed;
                        return (
                            <ProjectCard isAdmin={isAdmin}
                                key={project.id} 
                                project={project} 
                                viewMode={viewMode} 
                                onSelect={() => {
                                    if (isSelectionMode) {
                                        handleCustomSelectToggle(project.id!);
                                    } else {
                                        setActiveProject(project);
                                    }
                                }} 
                                onEdit={(e: React.MouseEvent) => { e.stopPropagation(); setModalState({ isOpen: true, project }); }} 
                                onDuplicate={(e: React.MouseEvent) => { e.stopPropagation(); handleDuplicateProject(project); }}
                                onDelete={(e: React.MouseEvent) => { e.stopPropagation(); handleDeleteProject(project.id!); }}
                                readOnly={isReadOnly} 
                                userLastVisit={lastVisit ?? undefined} 
                                isSelectionMode={isSelectionMode}
                                isSelected={customSelection.has(project.id!)}
                            />
                        );
                    })}
                    </div>
                </div>
            ))}
        </>
    );
}
