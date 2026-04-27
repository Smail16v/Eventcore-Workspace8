import { useEffect, useRef } from 'react';
import { telemetry } from '../services/telemetryService';
import { TelemetryEventType } from '../types';

/**
 * useTelemetry hook exposes the tracking methods to functional components
 */
export const useTelemetry = () => {
    return {
        track: (eventType: TelemetryEventType, actionId: string, projectId?: string, metadata?: any) => {
            telemetry.track(eventType, actionId, projectId, metadata);
        },
        trackNavigation: (actionId: string, projectId?: string, metadata?: any) => {
            telemetry.track('NAVIGATION', actionId, projectId, metadata);
        },
        trackInteraction: (actionId: string, projectId?: string, metadata?: any) => {
            telemetry.track('INTERACTION', actionId, projectId, metadata);
        },
        trackFriction: (actionId: string, projectId?: string, metadata?: any) => {
            telemetry.track('FRICTION', actionId, projectId, metadata);
        }
    };
};

/**
 * useTelemetryViewTrack automatically tracks when a user enters and leaves a specific view,
 * calculating the exact duration in milliseconds.
 * 
 * Usage:
 * useTelemetryViewTrack('VIEW_TOPLINE', projectId);
 */
export const useTelemetryViewTrack = (viewId: string, projectId?: string, metadata?: any) => {
    const startTimeRef = useRef<number>(Date.now());
    
    useEffect(() => {
        // We log entry immediately
        telemetry.track('NAVIGATION', `${viewId}_ENTER`, projectId, metadata);
        startTimeRef.current = Date.now();

        // When unmounting, we log exit and duration
        return () => {
            const durationMs = Date.now() - startTimeRef.current;
            telemetry.track('NAVIGATION', `${viewId}_LEAVE`, projectId, metadata, durationMs);
        };
    }, [viewId, projectId]); // Recalculate if they switch projects deeply
};
