import { db, auth } from './firebase';
import { collection, addDoc, doc, setDoc } from 'firebase/firestore';
import { TelemetryEvent, TelemetryEventType, SessionRecord } from '../types';

class TelemetryService {
  private sessionId: string | null = null;
  private heartbeatInterval: any = null;
  private lastActiveTime: number = Date.now();
  private isInitialized = false;

  public initializeSession() {
    if (this.isInitialized || !auth.currentUser) return;
    
    // Check if we already have a session in this tab
    let storedSession = sessionStorage.getItem('telemetry_session_id');
    if (!storedSession) {
      storedSession = crypto.randomUUID();
      sessionStorage.setItem('telemetry_session_id', storedSession);
    }
    
    this.sessionId = storedSession;
    this.lastActiveTime = Date.now();
    this.isInitialized = true;

    // Track initial session creation
    this.updateSessionRecord(true);

    // Setup heartbeat (runs every 60 seconds)
    this.heartbeatInterval = setInterval(() => {
      this.updateSessionRecord(false);
    }, 60000);

    // Track activity to update `lastActiveTime`
    // We throttle this implicitly by just updating a timestamp on activity, 
    // and the heartbeat only fires if active recently.
    const updateActivity = () => { this.lastActiveTime = Date.now(); };
    window.addEventListener('mousemove', updateActivity, { passive: true });
    window.addEventListener('keydown', updateActivity, { passive: true });
    window.addEventListener('click', updateActivity, { passive: true });
    window.addEventListener('scroll', updateActivity, { passive: true });
  }

  public endSession() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    this.isInitialized = false;
    sessionStorage.removeItem('telemetry_session_id');
  }

  private async updateSessionRecord(isNew: boolean = false) {
    if (!this.sessionId || !auth.currentUser) return;
    
    // If user has been inactive for >5 minutes, skip heartbeat to save writes
    if (!isNew && Date.now() - this.lastActiveTime > 300000) {
      return; 
    }

    try {
      const startTime = parseInt(sessionStorage.getItem('telemetry_start_time') || Date.now().toString());
      if (isNew) {
        sessionStorage.setItem('telemetry_start_time', startTime.toString());
      }
      
      const now = Date.now();
      const sessionRef = doc(db, 'telemetry_sessions', this.sessionId);
      
      const record: SessionRecord = {
        sessionId: this.sessionId,
        userId: auth.currentUser.uid,
        startTime,
        lastHeartbeat: now,
        totalDurationMs: now - startTime,
        browserInfo: navigator.userAgent
      };

      await setDoc(sessionRef, record, { merge: true });
    } catch (e) {
      console.warn('Telemetry heartbeat failed', e);
    }
  }

  public async track(
    eventType: TelemetryEventType, 
    actionId: string, 
    projectId?: string, 
    metadata?: Record<string, any>,
    durationMs?: number
  ) {
    if (!auth.currentUser) return; // Silent discard if not logged in
    
    // Ensure session exists (e.g., if track called before init)
    if (!this.sessionId && auth.currentUser) {
       this.initializeSession();
    }

    try {
      const event: TelemetryEvent = {
        sessionId: this.sessionId || 'unknown',
        userId: auth.currentUser.uid,
        eventType,
        actionId,
        timestamp: Date.now()
      };

      if (projectId) event.projectId = projectId;
      if (metadata) event.metadata = metadata;
      if (durationMs !== undefined) event.durationMs = durationMs;

      await addDoc(collection(db, 'telemetry_events'), event);
    } catch (e) {
      console.warn('Telemetry event track failed', e);
    }
  }
}

export const telemetry = new TelemetryService();
