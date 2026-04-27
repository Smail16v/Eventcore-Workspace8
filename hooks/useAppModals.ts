import { useState } from 'react';
import { Project } from '../types';

export function useAppModals() {
  const [modalState, setModalState] = useState<{ isOpen: boolean; project: Project | null }>({ isOpen: false, project: null });
  const [authModalOpen, setAuthModalOpen] = useState(true);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [geoModalOpen, setGeoModalOpen] = useState(false);
  const [activityLogOpen, setActivityLogOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [protocolViewOpen, setProtocolViewOpen] = useState(false);
  const [iconLibraryOpen, setIconLibraryOpen] = useState(false);

  const isAnyModalOpen = modalState.isOpen || authModalOpen || profileModalOpen || adminModalOpen || geoModalOpen || activityLogOpen || historyModalOpen || protocolViewOpen || iconLibraryOpen;

  return {
    modalState, setModalState,
    authModalOpen, setAuthModalOpen,
    profileModalOpen, setProfileModalOpen,
    adminModalOpen, setAdminModalOpen,
    geoModalOpen, setGeoModalOpen,
    activityLogOpen, setActivityLogOpen,
    historyModalOpen, setHistoryModalOpen,
    protocolViewOpen, setProtocolViewOpen,
    iconLibraryOpen, setIconLibraryOpen,
    isAnyModalOpen
  };
}
