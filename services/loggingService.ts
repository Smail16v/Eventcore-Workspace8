
import { db, collection, addDoc, serverTimestamp } from './firebase';

export type ActivityType = 'LOGIN' | 'LOGOUT' | 'PROJECT_CREATE' | 'PROJECT_UPDATE' | 'PROJECT_DELETE' | 'AI_ANALYSIS' | 'EXPORT_DATA' | 'PERMISSION_CHANGE';

export const logActivity = async (
  userId: string, 
  email: string, 
  action: ActivityType, 
  description: string, 
  projectId?: string,
  resourceName?: string
) => {
  try {
    const logsRef = collection(db, 'activity_logs');
    await addDoc(logsRef, {
      userId,
      email,
      action,
      description,
      projectId: projectId || 'Workspace',
      resourceName: resourceName || null,
      timestamp: serverTimestamp(),
      userAgent: navigator.userAgent
    });
  } catch (error) {
    console.warn("Silent logging failure:", error);
  }
};
