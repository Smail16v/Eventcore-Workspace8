import { useState, useEffect } from 'react';
import { 
    collection, 
    query, 
    where, 
    documentId, 
    onSnapshot, 
    db,
    fetchCanonicalIndex,
    User
} from '../services/firebase';
import { Project, UserProfile, CanonicalKey } from '../types';

export function useProjects(user: User | null, userProfile: UserProfile | null) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [canonicalIndex, setCanonicalIndex] = useState<CanonicalKey[]>([]);

  const loadCanonicalIndex = async () => {
      if (!user) return;
      const keys = await fetchCanonicalIndex();
      setCanonicalIndex(keys);
  };

  // Load Canonical Index
  useEffect(() => {
      loadCanonicalIndex();
  }, [user]);

  useEffect(() => {
    if (!user || !userProfile) {
        if (!user) { setProjects([]); setProjectsLoading(false); }
        return;
    }

    setProjectsLoading(true);
    const rawAccess = userProfile.accessLevel as string | string[];
    let accessList: string[] = [];
    let isAdmin = false;

    if (rawAccess === 'all' || rawAccess === 'super-admin') {
        isAdmin = true;
    } else if (Array.isArray(rawAccess)) {
        accessList = rawAccess;
    } else if (typeof rawAccess === 'string') {
        accessList = rawAccess.split(',').map(s => s.trim()).filter(s => s.length > 0);
    }

    let q;
    const projectsRef = collection(db, 'projects');

    if (isAdmin) {
        q = query(projectsRef);
    } else if (accessList.length > 0) {
        q = query(projectsRef, where(documentId(), 'in', accessList.slice(0, 30)));
    } else {
        setProjects([]);
        setProjectsLoading(false);
        return;
    }

    const unsubscribeData = onSnapshot(q,
      (snapshot: any) => {
        const list = snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() } as Project));
        setProjects(list);
        setProjectsLoading(false);
      }, 
      (err: any) => {
        setProjectsLoading(false);
      }
    );
    return () => unsubscribeData();
  }, [user, userProfile]);

  return {
    projects,
    projectsLoading,
    canonicalIndex,
    loadCanonicalIndex
  };
}
