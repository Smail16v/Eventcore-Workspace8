import { useState, useEffect, useMemo } from 'react';
import { UserProfile, Project } from '../types';
import { 
    fetchAllUsers, updateUserAccess, updateUserPIIPermission, 
    updateUserHiddenQuestions, updateUserAllowedExports, 
    auth, updateUserViewPermissions, updateUserAlias
} from '../services/firebase';

export const useUserDirectory = () => {
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const [editingVisibility, setEditingVisibility] = useState<{ user: UserProfile, project: Project } | null>(null);

    const loadUsers = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await fetchAllUsers();
            setUsers(data);
        } catch (e: any) {
            console.error("Failed to fetch users", e);
            if (e.code === 'permission-denied') {
                 setError("Permission denied. Please verify your Admin status.");
            } else {
                 setError("Failed to load users. " + e.message);
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadUsers();
    }, []);

    const handleToggleAdmin = async (user: UserProfile) => {
        if (user.uid === auth.currentUser?.uid) {
            alert("You cannot remove your own admin privileges.");
            return;
        }
        if (user.accessLevel === 'super-admin') {
            alert("Super Admin roles cannot be modified from this interface.");
            return;
        }
        const newAccess = user.accessLevel === 'all' ? [] : 'all'; 
        setUpdatingId(user.uid);
        try {
            await updateUserAccess(user.uid, newAccess);
            setUsers(prev => prev.map(u => u.uid === user.uid ? { ...u, accessLevel: newAccess } : u));
        } catch (e) {
            alert("Failed to save admin changes.");
        } finally {
            setUpdatingId(null);
        }
    };

    const handleTogglePII = async (user: UserProfile) => {
        const newVal = !user.showPII;
        setUpdatingId(user.uid);
        try {
            await updateUserPIIPermission(user.uid, newVal);
            setUsers(prev => prev.map(u => u.uid === user.uid ? { ...u, showPII: newVal } : u));
        } catch (e) {
            alert("Failed to update PII permission.");
        } finally {
            setUpdatingId(null);
        }
    };

    const handleToggleProject = async (user: UserProfile, projectId: string) => {
        if (user.accessLevel === 'all' || user.accessLevel === 'super-admin') return; 

        let currentList: string[] = [];
        const rawAccess = user.accessLevel as string | string[];

        if (Array.isArray(rawAccess)) {
            currentList = [...rawAccess];
        } else if (typeof rawAccess === 'string' && rawAccess !== 'all' && rawAccess !== 'super-admin') {
            currentList = rawAccess.split(',').map(s => s.trim()).filter(Boolean);
        }

        if (currentList.includes(projectId)) {
            currentList = currentList.filter(id => id !== projectId);
        } else {
            currentList.push(projectId);
        }

        setUpdatingId(user.uid);
        try {
            await updateUserAccess(user.uid, currentList);
            setUsers(prev => prev.map(u => u.uid === user.uid ? { ...u, accessLevel: currentList } : u));
        } catch (e) {
            alert("Failed to save project access.");
        } finally {
            setUpdatingId(null);
        }
    };

    const handleSaveVisibility = async (hiddenIds: string[], viewPermissions: { topline: boolean, executive: boolean, raw: boolean, comparisonAllowedProjects?: string[] }) => {
        if (!editingVisibility) return;
        const { user, project } = editingVisibility;
        await Promise.all([
            updateUserHiddenQuestions(user.uid, project.id!, hiddenIds),
            updateUserViewPermissions(user.uid, project.id!, viewPermissions as any)
        ]);
        setUsers(prev => prev.map(u => u.uid === user.uid ? {
            ...u,
            hiddenQuestions: { ...(u.hiddenQuestions || {}), [project.id!]: hiddenIds },
            viewPermissions: { ...(u.viewPermissions || {}), [project.id!]: viewPermissions }
        } : u));
    };

    const handleToggleExportPermission = async (user: UserProfile, projectId: string) => {
        const currentList = user.allowedExports || [];
        let newList: string[];
        
        if (currentList.includes(projectId)) {
            newList = currentList.filter(id => id !== projectId);
        } else {
            newList = [...currentList, projectId];
        }
        setUsers(prev => prev.map(u => u.uid === user.uid ? { ...u, allowedExports: newList } : u));

        try {
            await updateUserAllowedExports(user.uid, newList);
        } catch (e) {
            alert("Failed to update export permissions.");
            setUsers(prev => prev.map(u => u.uid === user.uid ? { ...u, allowedExports: currentList } : u));
        }
    };

    const handleUpdateAlias = async (user: UserProfile, newAlias: string) => {
        setUpdatingId(user.uid);
        try {
            await updateUserAlias(user.uid, newAlias);
            setUsers(prev => prev.map(u => u.uid === user.uid ? { ...u, alias: newAlias } : u));
        } catch (e) {
            alert("Failed to update user alias.");
        } finally {
            setUpdatingId(null);
        }
    };

    // Metrics & Filtering Logic
    const filteredUsers = useMemo(() => {
        return users.filter(u => 
            (u.fullName || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
            (u.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (u.companyName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (u.alias || '').toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [users, searchTerm]);

    const adminUsers = useMemo(() => filteredUsers.filter(u => u.accessLevel === 'all' || u.accessLevel === 'super-admin'), [filteredUsers]);
    const customerUsers = useMemo(() => filteredUsers.filter(u => u.accessLevel !== 'all' && u.accessLevel !== 'super-admin'), [filteredUsers]);
    
    const metrics = useMemo(() => {
        const unassigned = filteredUsers.filter(u => u.accessLevel !== 'all' && u.accessLevel !== 'super-admin' && (!u.accessLevel || u.accessLevel.length === 0));
        return {
            total: filteredUsers.length,
            admins: adminUsers.length,
            customers: customerUsers.length,
            unassigned: unassigned.length
        };
    }, [filteredUsers, adminUsers, customerUsers]);

    return {
        state: { users, loading, error, searchTerm, updatingId, editingVisibility, filteredUsers, adminUsers, customerUsers, metrics },
        setters: { setSearchTerm, setEditingVisibility },
        actions: { loadUsers, handleToggleAdmin, handleTogglePII, handleToggleProject, handleSaveVisibility, handleToggleExportPermission, handleUpdateAlias }
    };
};
