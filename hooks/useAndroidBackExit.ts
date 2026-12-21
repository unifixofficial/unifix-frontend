import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform } from 'react-native';
import { usePathname, useRouter } from 'expo-router';

const ROOT_EXIT_PATHS = new Set([
  '/',
  '/Home',
  '/staff-dashboard',
  '/admin-dashboard',
  '/login',
]);

/**
 * Centralized Android hardware/gesture back-button exit handler for root
 * screens across Student, Teacher, Staff, Admin, and Auth entry routes.
 * Preserves normal back navigation whenever a previous route exists and never
 * alters UniFiX/ERP session state on app exit.
 */
export function useAndroidBackExit() {
  const pathname = usePathname();
  const router = useRouter();
  const [exitModalVisible, setExitModalVisible] = useState(false);

  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const modalVisibleRef = useRef(false);
  modalVisibleRef.current = exitModalVisible;

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const onBackPress = () => {
      if (modalVisibleRef.current) {
        setExitModalVisible(false);
        return true;
      }
      if (router.canGoBack()) {
        return false;
      }
      if (ROOT_EXIT_PATHS.has(pathnameRef.current)) {
        setExitModalVisible(true);
        return true;
      }
      return false;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [router]);

  const closeExitModal = useCallback(() => {
    setExitModalVisible(false);
  }, []);

  const confirmExit = useCallback(() => {
    setExitModalVisible(false);
    BackHandler.exitApp();
  }, []);

  return {
    exitModalVisible,
    closeExitModal,
    confirmExit,
  };
}
