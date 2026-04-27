import { 
  getStorage, 
  ref, 
  uploadBytesResumable, 
  getDownloadURL, 
  deleteObject 
} from 'firebase/storage';
import { UserProfile, CanonicalKey, QuestionMeanDefinition, CardLayoutConfig, IconMapping, ComparisonProject, Project } from '../types';
import { logActivity } from './loggingService';
import { safeStringify } from './ai';

// Resolve TypeScript errors for firebase/app and firebase/auth by bypassing strict type checks
// while preserving modular v9 runtime behavior.
import * as firebaseApp from "firebase/app";
import * as firebaseAuth from "firebase/auth";
import * as firestore from "firebase/firestore";

const { initializeApp, getApps, getApp } = firebaseApp as any;
const { 
  getAuth, 
  signInWithCustomToken,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  sendEmailVerification
} = firebaseAuth as any;

const {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  collection,
  getDocs,
  deleteField,
  query,
  where,
  documentId,
  writeBatch,
  limit,
  addDoc,
  serverTimestamp,
  orderBy,
  startAfter
} = firestore as any;

// Default configuration provided
const defaultFirebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: "eventcore-intelligence-hub.firebaseapp.com",
  projectId: "eventcore-intelligence-hub",
  storageBucket: "eventcore-intelligence-hub.firebasestorage.app",
  messagingSenderId: "166550528716",
  appId: "1:166550528716:web:0560e89cfd4b8e2165d869"
};

// Safe parsing of the config
let firebaseConfig = defaultFirebaseConfig;

// Declare global window properties for TypeScript
declare global {
  interface Window {
    __firebase_config?: string;
    __initial_auth_token?: string;
    __app_id?: string;
  }
}

try {
  if (typeof window !== 'undefined' && window.__firebase_config) {
    firebaseConfig = JSON.parse(window.__firebase_config as string);
  }
} catch (e) {
  console.warn("Failed to parse firebase config, using default", e);
}

// Initialize Firebase (Modular)
// Check if app already exists to prevent re-initialization errors in dev/HMR
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const appId = typeof window !== 'undefined' && window.__app_id ? window.__app_id : 'eventcore-workspace';

// Manually define User interface to resolve missing export error
export interface User {
    uid: string;
    email: string | null;
    displayName: string | null;
    emailVerified: boolean;
    delete: () => Promise<void>;
    [key: string]: any;
}

// Export modular functions directly for use in other components
export { 
    signInWithCustomToken,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    signOut,
    onAuthStateChanged,
    sendEmailVerification,
    deleteField,
    doc,
    setDoc,
    getDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    collection,
    getDocs,
    query,
    where,
    documentId,
    ref,
    uploadBytesResumable,
    getDownloadURL,
    deleteObject,
    writeBatch,
    limit,
    addDoc,
    serverTimestamp,
    orderBy,
    startAfter
};

// --- Authentication Helpers ---

export const registerUser = async (email: string, password: string, fullName: string, company: string) => {
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    if (user) {
        await setDoc(doc(db, "users", user.uid), {
            uid: user.uid,
            fullName: fullName,
            companyName: company,
            email: email,
            accessLevel: [], 
            showPII: false,
            createdAt: Date.now()
        });
        await sendEmailVerification(user);
        await signOut(auth);
    }
    return { success: true };
  } catch (error: any) {
    if (error.code === 'auth/email-already-in-use') {
      return { error: "User already exists. Please sign in." };
    }
    return { error: error.message };
  }
};

export const ensureUserProfileExists = async (user: User) => {
    if (!user) return;
    try {
        if (!auth.currentUser || auth.currentUser.uid !== user.uid) return;
        const userDocRef = doc(db, "users", user.uid);
        const userSnapshot = await getDoc(userDocRef);
        if (!userSnapshot.exists()) {
            await setDoc(userDocRef, {
                uid: user.uid,
                email: user.email || "",
                fullName: user.displayName || "User",
                companyName: "Unassigned",
                accessLevel: [], 
                showPII: false,
                createdAt: Date.now()
            }, { merge: true });
        }
    } catch (e: any) {
        if (e.code === 'permission-denied') return; 
        console.warn("Failed to ensure user profile exists:", e);
    }
};

export const resendVerificationEmail = async () => {
  const user = auth.currentUser;
  if (user) {
    await sendEmailVerification(user);
    return { success: "A new verification link has been sent to your inbox." };
  }
  return { error: "No user found. Please sign in again." };
};

export const loginUser = async (email: string, password: string) => {
    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        if (user && !user.emailVerified) return { unverified: true, email: user.email };
        if (user) {
            await ensureUserProfileExists(user);
            await logActivity(user.uid, user.email || email, 'LOGIN', 'User signed in successfully');
        }
        return { success: true };
    } catch (error: any) {
        if (error.code === 'auth/invalid-credential') return { error: "Invalid email or password." };
        return { error: error.message };
    }
};

export const resetPassword = async (email: string) => {
  try {
    await sendPasswordResetEmail(auth, email);
    return { success: "Password reset email sent! Check your inbox." };
  } catch (error: any) {
    return { error: error.message };
  }
};

export const logoutUser = async () => {
    const user = auth.currentUser;
    if (user) {
        await logActivity(user.uid, user.email || 'unknown', 'LOGOUT', 'User signed out');
    }
    await signOut(auth);
};

// --- Profile & Admin Management ---

export const subscribeToUserProfile = (uid: string, callback: (profile: UserProfile | null) => void) => {
    const unsub = onSnapshot(doc(db, "users", uid), 
        (doc: any) => {
            if (doc.exists()) callback(doc.data() as UserProfile);
            else callback(null);
        },
        (error: any) => {
            if (error.code !== 'permission-denied') console.error("Error subscribing to user profile:", error);
            callback(null);
        }
    );
    return unsub;
};

export const updateUserProfile = async (uid: string, data: Partial<UserProfile>) => {
    const userDocRef = doc(db, "users", uid);
    await updateDoc(userDocRef, data);
};

export const deleteUserAccount = async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
        await deleteDoc(doc(db, "users", user.uid));
        await user.delete();
    } catch (error) {
        console.error("Error deleting account:", error);
        throw error;
    }
};

export const fetchAllUsers = async (): Promise<UserProfile[]> => {
  const usersRef = collection(db, "users");
  const snapshot = await getDocs(usersRef);
  return snapshot.docs.map((doc: any) => doc.data() as UserProfile);
};

export const subscribeToAllUsers = (callback: (users: UserProfile[]) => void) => {
  const unsub = onSnapshot(collection(db, "users"), 
      (snapshot: any) => {
          const users = snapshot.docs.map((doc: any) => doc.data() as UserProfile);
          callback(users);
      },
      (error: any) => {
          if (error.code !== 'permission-denied') console.error("Error subscribing to all users:", error);
      }
  );
  return unsub;
};

export const updateUserAccess = async (uid: string, newAccess: 'all' | string[]) => {
  const userDocRef = doc(db, "users", uid);
  await updateDoc(userDocRef, { accessLevel: newAccess });
};

export const updateUserHiddenQuestions = async (uid: string, projectId: string, hiddenIds: string[]) => {
  const userDocRef = doc(db, "users", uid);
  await updateDoc(userDocRef, {
    [`hiddenQuestions.${projectId}`]: hiddenIds
  });
};

export const updateUserAllowedExports = async (uid: string, allowedExports: string[]) => {
  const userDocRef = doc(db, "users", uid);
  await updateDoc(userDocRef, { allowedExports });
};

export const updateUserPIIPermission = async (uid: string, showPII: boolean) => {
  const userDocRef = doc(db, "users", uid);
  await updateDoc(userDocRef, { showPII });
};

export const updateUserAlias = async (uid: string, alias: string) => {
  const userDocRef = doc(db, "users", uid);
  await updateDoc(userDocRef, { alias });
};

export const updateUserViewPermissions = async (uid: string, projectId: string, permissions: { topline: boolean, executive: boolean, raw: boolean, comparison: boolean }) => {
  const userDocRef = doc(db, "users", uid);
  await updateDoc(userDocRef, {
    [`viewPermissions.${projectId}`]: permissions
  });
};

// --- Storage Management ---

export const uploadProjectFile = (
  projectId: string, 
  file: File, 
  type: 'schema' | 'responses',
  onProgress?: (progress: number) => void
): Promise<string> => {
    return new Promise((resolve, reject) => {
        const storageRef = ref(storage, `project_CSVs/${projectId}/${type}.csv`);
        const uploadTask = uploadBytesResumable(storageRef, file);
        uploadTask.on('state_changed', 
            (snapshot) => {
                const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                if (onProgress) onProgress(progress);
            },
            (error) => reject(error),
            async () => {
                const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                resolve(downloadURL);
            }
        );
    });
};

export const uploadProjectLogo = (
    projectId: string, 
    file: File,
    onProgress?: (progress: number) => void
): Promise<string> => {
    return new Promise((resolve, reject) => {
        const ext = file.name.split('.').pop() || 'png';
        const storageRef = ref(storage, `project_assets/${projectId}/logo.${ext}`);
        const uploadTask = uploadBytesResumable(storageRef, file);
        uploadTask.on('state_changed', 
            (snapshot) => {
                const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                if (onProgress) onProgress(progress);
            },
            (error) => reject(error),
            async () => {
                const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                resolve(downloadURL);
            }
        );
    });
};

export const deleteProjectFile = async (projectId: string, type: 'schema' | 'responses') => {
    const storageRef = ref(storage, `project_CSVs/${projectId}/${type}.csv`);
    try {
        await deleteObject(storageRef);
    } catch (e: any) {
        if (e.code !== 'storage/object-not-found') throw e;
    }
};

export const updateProject = async (projectId: string, data: Partial<Project>) => {
    try {
        const projectRef = doc(db, 'projects', projectId);
        await updateDoc(projectRef, {
            ...data,
            updatedAt: Date.now()
        });
    } catch (e) {
        console.error("Error updating project:", e);
        throw e;
    }
};

export const deleteProject = async (projectId: string) => {
    await deleteDoc(doc(db, "projects", projectId));
};

// --- Text Analysis Persistence ---

export const saveAnalysisResult = async (projectId: string, questionId: string, result: any) => {
    try {
        const docRef = doc(db, 'projects', projectId, 'text_analysis', questionId);
        const cleanResult = JSON.parse(safeStringify(result));
        await setDoc(docRef, {
            ...cleanResult,
            savedAt: Date.now()
        });
    } catch (e) {
        console.error("Failed to save analysis result", e);
    }
};

export const getAnalysisResult = async (projectId: string, questionId: string) => {
    try {
        const docRef = doc(db, 'projects', projectId, 'text_analysis', questionId);
        const snapshot = await getDoc(docRef);
        if (snapshot.exists()) {
            return snapshot.data();
        }
        return null;
    } catch (e) {
        console.error("Failed to fetch analysis result", e);
        return null;
    }
};

export const deleteAnalysisResult = async (projectId: string, questionId: string) => {
    try {
        const docRef = doc(db, 'projects', projectId, 'text_analysis', questionId);
        await deleteDoc(docRef);
    } catch (e) {
        console.error("Failed to delete analysis result", e);
    }
};

export const saveComparisonAnalysisResult = async (signature: string, result: any) => {
    try {
        const docRef = doc(db, 'comparison_analyses', signature);
        await setDoc(docRef, {
            data: result,
            savedAt: Date.now()
        });
    } catch (e) {
        console.error("Failed to save comparison analysis result", e);
    }
};

export const getComparisonAnalysisResult = async (signature: string) => {
    try {
        const docRef = doc(db, 'comparison_analyses', signature);
        const snapshot = await getDoc(docRef);
        if (snapshot.exists()) {
            return snapshot.data().data;
        }
        return null;
    } catch (e) {
        console.error("Failed to fetch comparison analysis result", e);
        return null;
    }
};

// --- Calculation & Protocol Management ---

export const updateProjectMeanRule = async (projectId: string, questionId: string, rule: QuestionMeanDefinition) => {
    try {
        const projectRef = doc(db, 'projects', projectId);
        await updateDoc(projectRef, {
            [`meansTable.${questionId}`]: rule
        });
    } catch (e) {
        console.error("Failed to update mean rule", e);
        throw e;
    }
};

// --- Canonical Index & Mapping Management ---

export const fetchCanonicalIndex = async (): Promise<CanonicalKey[]> => {
  try {
    const snapshot = await getDocs(collection(db, 'canonical_index'));
    return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() } as CanonicalKey));
  } catch (e: any) {
    if (e.code === 'permission-denied' || e.code === 'unavailable') {
       console.warn("Using fallback canonical keys (Database permissions pending).");
       return [
           { id: 'nps_score', label: 'Net Promoter Score', category: 'Satisfaction', expectedType: 'nps', description: '0-10 Likelihood to Recommend' },
           { id: 'overall_satisfaction', label: 'Overall Satisfaction', category: 'Satisfaction', expectedType: 'mean', description: 'Satisfaction rating (1-5 or 1-10)' },
           { id: 'value_for_money', label: 'Value for Money', category: 'Value', expectedType: 'mean', description: 'Rating of value relative to cost' },
           { id: 'likelihood_return', label: 'Likelihood to Return', category: 'Loyalty', expectedType: 'mean', description: 'Likelihood to attend future events' }
       ];
    }
    console.error("Error fetching canonical index:", e);
    return [];
  }
};

export const saveCanonicalKey = async (key: CanonicalKey) => {
  try {
    const docId = key.id || key.label.toLowerCase().trim().replace(/\s+/g, '_');
    await setDoc(doc(db, 'canonical_index', docId), { ...key, id: docId });
  } catch (e) {
    console.error("Error saving canonical key:", e);
    throw e;
  }
};

export const deleteCanonicalKey = async (keyId: string) => {
  try {
    await deleteDoc(doc(db, 'canonical_index', keyId));
  } catch (e) {
    console.error("Error deleting canonical key:", e);
    throw e;
  }
};

export const updateProjectMapping = async (projectId: string, mapping: Record<string, string>) => {
  try {
    const projectRef = doc(db, 'projects', projectId);
    await updateDoc(projectRef, { canonicalMapping: mapping });
  } catch (e) {
    console.error("Error updating project mapping:", e);
    throw e;
  }
};

export const updateProjectTags = async (projectId: string, tags: Record<string, string[]>) => {
  try {
    const projectRef = doc(db, 'projects', projectId);
    await updateDoc(projectRef, { questionTags: tags });
  } catch (e) {
    console.error("Error updating project tags:", e);
    throw e;
  }
};

export const saveProjectLayout = async (projectId: string, config: Record<string, CardLayoutConfig>) => {
    try {
        const projectRef = doc(db, 'projects', projectId);
        await updateDoc(projectRef, { layoutConfig: config });
    } catch (e) {
        console.error("Error saving project layout:", e);
        throw e;
    }
};

export const updateProjectExecutiveSummary = async (
    projectId: string, 
    history: any[], 
    prompts: { prompt1: string, prompt2: string, prompt3: string },
    infographicHtml: string | null,
    infographicHistory?: any[]
) => {
    try {
        const projectRef = doc(db, 'projects', projectId);
        const updateData: any = { 
            executiveSummaryHistory: history,
            executiveSummaryPrompts: prompts,
            executiveSummaryInfographic: infographicHtml
        };
        if (infographicHistory) {
            updateData.executiveSummaryInfographicHistory = infographicHistory;
        }
        await updateDoc(projectRef, updateData);
    } catch (e) {
        console.error("Error updating executive summary:", e);
        throw e;
    }
};

export const updateProjectExecutiveSummaryConfig = async (
    projectId: string,
    config: { defaultMode: 'text' | 'infographic', isFullscreen: boolean }
) => {
    try {
        const projectRef = doc(db, 'projects', projectId);
        await updateDoc(projectRef, { executiveSummaryConfig: config });
    } catch (e) {
        console.error("Error updating executive summary config:", e);
        throw e;
    }
};

export const deleteExecutiveSummaryVersion = async (
    projectId: string,
    versionId: string,
    type: 'text' | 'infographic'
) => {
    try {
        const projectRef = doc(db, 'projects', projectId);
        const projectDoc = await getDoc(projectRef);
        if (projectDoc.exists()) {
            const data = projectDoc.data();
            if (type === 'text') {
                const newHistory = (data.executiveSummaryHistory || []).filter((v: any) => v.id !== versionId);
                await updateDoc(projectRef, { executiveSummaryHistory: newHistory });
            } else {
                const newHistory = (data.executiveSummaryInfographicHistory || []).filter((v: any) => v.id !== versionId);
                await updateDoc(projectRef, { executiveSummaryInfographicHistory: newHistory });
            }
        }
    } catch (e) {
        console.error("Error deleting executive summary version:", e);
        throw e;
    }
};

export const saveExecutiveSummaryVersion = async (
    projectId: string,
    version: any,
    type: 'text' | 'infographic'
) => {
    try {
        const projectRef = doc(db, 'projects', projectId);
        const projectDoc = await getDoc(projectRef);
        if (projectDoc.exists()) {
            const data = projectDoc.data();
            if (type === 'text') {
                const newHistory = [version, ...(data.executiveSummaryHistory || [])];
                await updateDoc(projectRef, { executiveSummaryHistory: newHistory });
            } else {
                const newHistory = [version, ...(data.executiveSummaryInfographicHistory || [])];
                await updateDoc(projectRef, { executiveSummaryInfographicHistory: newHistory });
            }
        }
    } catch (e) {
        console.error("Error saving executive summary version:", e);
        throw e;
    }
};

export const updateExecutiveSummaryVersion = async (
    projectId: string,
    versionId: string,
    content: string,
    type: 'text' | 'infographic'
) => {
    try {
        const projectRef = doc(db, 'projects', projectId);
        const projectDoc = await getDoc(projectRef);
        if (projectDoc.exists()) {
            const data = projectDoc.data();
            const historyField = type === 'text' ? 'executiveSummaryHistory' : 'executiveSummaryInfographicHistory';
            const history = data[historyField] || [];
            const newHistory = history.map((v: any) => v.id === versionId ? { ...v, content } : v);
            await updateDoc(projectRef, { [historyField]: newHistory });
        }
    } catch (e) {
        console.error("Error updating executive summary version:", e);
        throw e;
    }
};

export const updateExecutiveSummaryVersionLabel = async (
    projectId: string,
    versionId: string,
    label: string,
    type: 'text' | 'infographic'
) => {
    try {
        const projectRef = doc(db, 'projects', projectId);
        const projectDoc = await getDoc(projectRef);
        if (projectDoc.exists()) {
            const data = projectDoc.data();
            const historyField = type === 'text' ? 'executiveSummaryHistory' : 'executiveSummaryInfographicHistory';
            const history = data[historyField] || [];
            const newHistory = history.map((v: any) => v.id === versionId ? { ...v, label } : v);
            await updateDoc(projectRef, { [historyField]: newHistory });
        }
    } catch (e) {
        console.error("Error updating executive summary version label:", e);
        throw e;
    }
};

// --- Global Workspace State ---

export const saveGlobalComparisonState = async (state: any) => {
    try {
        const docRef = doc(db, 'workspace_settings', 'comparison_view');
        await setDoc(docRef, state, { merge: true });
    } catch (e) {
        console.error("Failed to save global comparison state:", e);
        throw e;
    }
};

export const getGlobalComparisonState = async () => {
    try {
        const docRef = doc(db, 'workspace_settings', 'comparison_view');
        const snap = await getDoc(docRef);
        if (snap.exists()) {
            return snap.data();
        }
    } catch (e) {
        console.error("Failed to load global comparison state:", e);
    }
    return null;
};

// --- Comparison Projects ---

export const saveComparisonProject = async (project: Omit<ComparisonProject, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
        const colRef = collection(db, 'comparison_projects');
        const docRef = doc(colRef);
        const newProject: ComparisonProject = {
            ...project,
            id: docRef.id,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        await setDoc(docRef, newProject);
        return newProject;
    } catch (e) {
        console.error("Failed to save comparison project:", e);
        throw e;
    }
};

export const updateComparisonProject = async (id: string, updates: Partial<ComparisonProject>) => {
    try {
        const docRef = doc(db, 'comparison_projects', id);
        await updateDoc(docRef, { ...updates, updatedAt: Date.now() });
    } catch (e) {
        console.error("Failed to update comparison project:", e);
        throw e;
    }
};

export const getComparisonProjects = async (): Promise<ComparisonProject[]> => {
    try {
        const currentUser = auth.currentUser;
        if (!currentUser) return [];
        
        const colRef = collection(db, 'comparison_projects');
        // Fetch ALL comparison projects, regardless of who created them
        const snapshot = await getDocs(colRef); 
        
        const projects = snapshot.docs.map((doc: any) => doc.data() as ComparisonProject);
        return projects.sort((a: ComparisonProject, b: ComparisonProject) => b.updatedAt - a.updatedAt);
    } catch (e) {
        console.error("Failed to load comparison projects:", e);
        return [];
    }
};

export const deleteComparisonProject = async (id: string) => {
    try {
        const docRef = doc(db, 'comparison_projects', id);
        await deleteDoc(docRef);
    } catch (e) {
        console.error("Failed to delete comparison project:", e);
        throw e;
    }
};

// --- Icon Library Management ---

export const fetchIconMappings = async (): Promise<IconMapping[]> => {
    try {
        const snapshot = await getDocs(collection(db, 'icon_mappings'));
        return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() } as IconMapping));
    } catch (e) {
        console.error("Failed to fetch icon mappings:", e);
        return [];
    }
};

export const saveIconMapping = async (mapping: IconMapping) => {
    try {
        if (mapping.id) {
            await setDoc(doc(db, 'icon_mappings', mapping.id), mapping);
        } else {
            await addDoc(collection(db, 'icon_mappings'), { ...mapping, createdAt: Date.now() });
        }
    } catch (e) {
        console.error("Failed to save icon mapping:", e);
        throw e;
    }
};

export const deleteIconMapping = async (id: string) => {
    try {
        await deleteDoc(doc(db, 'icon_mappings', id));
    } catch (e) {
        console.error("Failed to delete icon mapping:", e);
        throw e;
    }
};
