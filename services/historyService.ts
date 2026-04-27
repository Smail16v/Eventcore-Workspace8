
import { 
  db,
  collection, 
  addDoc, 
  query, 
  orderBy, 
  limit, 
  onSnapshot 
} from './firebase';
import { HistoryLog, HistoryActionType } from '../types';

const COLLECTION_NAME = 'history_logs';

export const addHistoryLog = async (
  userId: string,
  userDisplayName: string,
  actionType: HistoryActionType,
  description: string,
  projectId?: string
) => {
  try {
    const log: Omit<HistoryLog, 'id'> = {
      timestamp: Date.now(),
      actionType,
      description,
      user: userDisplayName,
      userId,
      projectId: projectId || 'Global'
    };
    await addDoc(collection(db, COLLECTION_NAME), log);
  } catch (error) {
    console.error("Failed to add history log:", error);
  }
};

export const subscribeToHistoryLogs = (callback: (logs: HistoryLog[]) => void, limitCount = 200) => {
  const q = query(
    collection(db, COLLECTION_NAME), 
    orderBy('timestamp', 'desc'), 
    limit(limitCount)
  );

  return onSnapshot(q, (snapshot: any) => {
    const logs = snapshot.docs.map((doc: any) => ({
      id: doc.id,
      ...doc.data()
    } as HistoryLog));
    callback(logs);
  });
};
