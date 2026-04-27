import { useState, useEffect } from 'react';
import { 
  auth, 
  db, 
  subscribeToUserProfile, 
  subscribeToAllUsers,
  ensureUserProfileExists, 
  onAuthStateChanged, 
  signInWithCustomToken, 
  User
} from '../services/firebase';
import { doc, getDoc, updateDoc } from '../services/firebase';
import { UserProfile } from '../types';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [unassignedUsers, setUnassignedUsers] = useState<UserProfile[]>([]);
  const [lastVisit, setLastVisit] = useState<number>(0);
  const [authModalOpen, setAuthModalOpen] = useState(true);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof window !== 'undefined' && (window as any).__initial_auth_token) {
          await signInWithCustomToken(auth, (window as any).__initial_auth_token);
        }
      } catch (error: any) {
         console.error("Authentication error:", error);
         setAuthLoading(false);
      }
    };
    
    const unsubscribe = onAuthStateChanged(auth, async (currentUser: User | null) => {
      if (currentUser && currentUser.emailVerified) {
         setUser(currentUser);
         setAuthModalOpen(false);
         
         try {
             const userDocRef = doc(db, "users", currentUser.uid);
             const userSnapshot = await getDoc(userDocRef);
             
             if (userSnapshot.exists()) {
                 const data = userSnapshot.data();
                 setLastVisit(data.lastVisit || (Date.now() - 86400000));
                 await updateDoc(userDocRef, { lastVisit: Date.now() });
             } else {
                 setLastVisit(Date.now() - 86400000);
             }
         } catch (e) {
             setLastVisit(Date.now() - 86400000);
         }
         ensureUserProfileExists(currentUser);
         
         // Analytics: Start Session Heartbeat
         try {
            const { telemetry } = require('../services/telemetryService');
            telemetry.initializeSession();
         } catch(e) {}
      } else {
         setUser(null);
         setUserProfile(null);
         setAuthModalOpen(true);
         
         try {
            const { telemetry } = require('../services/telemetryService');
            telemetry.endSession();
         } catch(e) {}
      }
      setAuthLoading(false);
    });

    initAuth();
    return () => unsubscribe();
  }, []);

  useEffect(() => {
      if (!user) {
          setUserProfile(null);
          return;
      }
      const unsubscribeProfile = subscribeToUserProfile(user.uid, (profile) => {
          setUserProfile(profile);
      });
      return () => unsubscribeProfile();
  }, [user]);

  // Subscribe to all users for admin notifications
  useEffect(() => {
    if (!user || !userProfile) {
        setUnassignedUsers([]);
        return;
    }

    const isSuperAdmin = userProfile.accessLevel === 'super-admin';
    const isAdmin = isSuperAdmin || userProfile.accessLevel === 'all';

    if (!isAdmin) {
        setUnassignedUsers([]);
        return;
    }

    const unsubscribeAllUsers = subscribeToAllUsers((allUsers) => {
        const unassigned = allUsers.filter(u => {
            // A user is unassigned if they have no projects and are not admins themselves
            const hasNoProjects = !u.accessLevel || (Array.isArray(u.accessLevel) && u.accessLevel.length === 0) || (typeof u.accessLevel === 'string' && u.accessLevel.trim() === '');
            const isNotAdmin = u.accessLevel !== 'all' && u.accessLevel !== 'super-admin';
            return hasNoProjects && isNotAdmin;
        });
        setUnassignedUsers(unassigned);
    });

    return () => unsubscribeAllUsers();
  }, [user, userProfile]);

  const isAdmin = userProfile?.accessLevel === 'all' || userProfile?.accessLevel === 'super-admin';
  const isReadOnly = !isAdmin;

  return {
    user,
    userProfile,
    unassignedUsers,
    lastVisit,
    authModalOpen,
    setAuthModalOpen,
    authLoading,
    isAdmin,
    isReadOnly
  };
}
