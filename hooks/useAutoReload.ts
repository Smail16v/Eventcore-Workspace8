import { useEffect, useRef } from 'react';

export function useAutoReload(isAnyModalOpen: boolean) {
  const lastActivityRef = useRef<number>(Date.now());
  const AUTO_REFRESH_THRESHOLD = 2 * 60 * 60 * 1000; // 2 Hours of inactivity

  useEffect(() => {
    const handleInactivityCheck = () => {
      const now = Date.now();
      const idleTime = now - lastActivityRef.current;

      // If inactive for more than threshold, trigger reload on first interaction
      if (idleTime > AUTO_REFRESH_THRESHOLD) {
        // Safety: Do not reload if a creation/edit modal is open to prevent data loss
        if (!isAnyModalOpen) {
          console.log(`[System] Inactive for ${Math.round(idleTime / 1000 / 60)} minutes. Refreshing foundation...`);
          window.location.reload();
          return;
        }
      }
      
      // Update activity timestamp to current
      lastActivityRef.current = now;
    };

    // Listen for primary interaction events
    window.addEventListener('mousedown', handleInactivityCheck, true);
    window.addEventListener('keydown', handleInactivityCheck, true);
    window.addEventListener('touchstart', handleInactivityCheck, true);

    return () => {
      window.removeEventListener('mousedown', handleInactivityCheck, true);
      window.removeEventListener('keydown', handleInactivityCheck, true);
      window.removeEventListener('touchstart', handleInactivityCheck, true);
    };
  }, [isAnyModalOpen]);
}
