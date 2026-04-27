import { useState, useMemo, useRef, useEffect } from 'react';
import { Project, ViewMode, GroupBy, SortOption } from '../types';

export function useWorkspaceState(projects: Project[]) {
  // Navigation State
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [groupBy, setGroupBy] = useState<GroupBy>('none');
  const [sortBy, setSortBy] = useState<SortOption>('date_newest');
  const [isSortOpen, setIsSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);

  // Custom Selection State
  const [customSelection, setCustomSelection] = useState<Set<string>>(new Set());
  const [isCustomModeConfirmed, setIsCustomModeConfirmed] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const activeProject = useMemo(() => projects.find(p => p.id === activeProjectId) || null, [projects, activeProjectId]);
  const [isCompareView, setIsCompareView] = useState(false);
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  const setActiveProject = (project: Project | null) => {
      setActiveProjectId(project ? project.id || null : null);
  };

  // Click Outside Listener for Sort Dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (sortRef.current && !sortRef.current.contains(event.target as Node)) {
            setIsSortOpen(false);
        }
    };
    if (isSortOpen) {
        document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isSortOpen]);

  // Reset custom selection state when changing grouping modes (unless switching TO custom)
  useEffect(() => {
      if (groupBy !== 'custom') {
          setIsCustomModeConfirmed(false);
          setCustomSelection(new Set());
      }
  }, [groupBy]);

  // Reset expanded group when filters or grouping changes
  useEffect(() => {
      setExpandedGroup(null);
  }, [groupBy, searchTerm]);

  const filteredProjects = useMemo(() => {
    // 1. Filtering
    const term = searchTerm.toLowerCase().trim();
    let result = projects;
    
    if (term) {
        result = projects.filter(p => {
            const fields = [
                p.name,
                p.venue,
                p.location,
                p.country,
                p.promoter,
                p.year,
                p.dates,
                p.prizeInfo,
                p.metrics?.source,
                p.metrics?.totalRespondents,
                p.metrics?.onlinePercent,
                p.metrics?.onsitePercent
            ];
            return fields.some(f => f && String(f).toLowerCase().includes(term));
        });
    }

    // 2. Sorting
    return result.sort((a, b) => {
        const getResponseCount = (p: Project) => {
            if (!p.metrics?.totalRespondents) return 0;
            return parseInt(p.metrics.totalRespondents.replace(/[^0-9]/g, '') || '0', 10);
        };

        switch (sortBy) {
            case 'name_asc': return a.name.localeCompare(b.name);
            case 'name_desc': return b.name.localeCompare(a.name);
            case 'date_newest': return (b.createdAt || 0) - (a.createdAt || 0);
            case 'date_oldest': return (a.createdAt || 0) - (b.createdAt || 0);
            case 'updated_newest': return (b.updatedAt || 0) - (a.updatedAt || 0);
            case 'updated_oldest': return (a.updatedAt || 0) - (b.updatedAt || 0);
            case 'responses_high': return getResponseCount(b) - getResponseCount(a);
            case 'responses_low': return getResponseCount(a) - getResponseCount(b);
            default: return 0;
        }
    });
  }, [projects, searchTerm, sortBy]);

  // Derived state to determine which projects are actually "Visible" in the workspace based on GroupBy mode
  const currentVisibleProjects = useMemo(() => {
      // If Custom grouping is confirmed, filter only to selected projects
      if (groupBy === 'custom' && isCustomModeConfirmed) {
          return filteredProjects.filter(p => p.id && customSelection.has(p.id));
      }
      // Default behavior: show all filtered projects
      return filteredProjects;
  }, [filteredProjects, groupBy, isCustomModeConfirmed, customSelection]);

  const totalResponses = useMemo(() => {
    return currentVisibleProjects.reduce((acc, p) => {
        if (!p.metrics?.totalRespondents) return acc;
        const cleanNum = p.metrics.totalRespondents.replace(/[^0-9]/g, '');
        const val = parseInt(cleanNum, 10);
        return acc + (isNaN(val) ? 0 : val);
    }, 0);
  }, [currentVisibleProjects]);

  // Grouping Logic - Updated to handle 'custom'
  const groupedProjects = useMemo<Record<string, Project[]>>(() => {
    // Custom Group Logic
    if (groupBy === 'custom') {
        if (isCustomModeConfirmed) {
            // VIEW MODE: Show only selected projects
            return { "Custom Selection": currentVisibleProjects };
        } else {
            // EDIT MODE: Show all projects to allow selection
            return { "Select Projects": filteredProjects };
        }
    }

    if (groupBy === 'none') return { "All Projects": filteredProjects };
    return filteredProjects.reduce((acc, p: any) => {
      let rawKey = 'Uncategorized';
      if (groupBy === 'source') {
          rawKey = p.metrics?.source || 'Unknown Source';
      } else {
          rawKey = (p[groupBy] as string) || 'Uncategorized';
      }
      
      // Normalize grouping key to UPPERCASE to handle case-insensitive variations (e.g. "PGA Tour" vs "pga tour")
      const key = rawKey.trim().toUpperCase();
      
      if (!acc[key]) acc[key] = [];
      acc[key].push(p);
      return acc;
    }, {} as Record<string, Project[]>);
  }, [filteredProjects, currentVisibleProjects, groupBy, isCustomModeConfirmed]);

  const handleCustomSelectToggle = (projectId: string) => {
      setCustomSelection(prev => {
          const next = new Set(prev);
          if (next.has(projectId)) next.delete(projectId);
          else next.add(projectId);
          return next;
      });
  };

  return {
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
  };
}
