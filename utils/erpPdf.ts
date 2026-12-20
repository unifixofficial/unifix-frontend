import { Alert, PermissionsAndroid, Platform, Share } from 'react-native';
import { erpAPI } from '@/services/api';

type AuthContext = {
  url: string;
  headers: Record<string, string>;
};

export type ErpPdfMode = 'view' | 'download' | 'share';

export type ErpPdfResult = {
  ok: boolean;
  filePath?: string;
  noViewer?: boolean;
  message?: string;
};

async function ensureAndroidStoragePermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const sdkVersion = typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version);
  // Android 10 (API 29) and above use scoped storage / DownloadManager without WRITE_EXTERNAL_STORAGE.
  if (!Number.isNaN(sdkVersion) && sdkVersion >= 29) {
    return true;
  }

  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
    {
      title: 'Storage Permission Required',
      message: 'Allow UniFiX to save the PDF document to your device Downloads folder.',
      buttonPositive: 'Allow',
      buttonNegative: 'Cancel',
    }
  );
  return granted === PermissionsAndroid.RESULTS.GRANTED;
}

function sanitizePdfFilename(fileName: string): string {
  const safe = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return safe.toLowerCase().endsWith('.pdf') ? safe : `${safe}.pdf`;
}

export function promptPdfRetry(title: string, message: string, onRetry: () => void): void {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Retry', onPress: onRetry },
  ]);
}

export async function openOrShareErpPdf(options: {
  getAuthContext: () => Promise<AuthContext>;
  fileName: string;
  mode?: ErpPdfMode;
  onProgress?: (percent: number | null) => void;
  onSessionExpired: () => Promise<void>;
}): Promise<ErpPdfResult> {
  const { getAuthContext, fileName, mode = 'view', onProgress, onSessionExpired } = options;
  const targetName = sanitizePdfFilename(fileName);

  onProgress?.(0);
  let { url, headers } = await getAuthContext();

  if (Platform.OS === 'web') {
    let res = await fetch(url, { headers });
    if (res.status === 401) {
      await erpAPI.renewSession();
      ({ url, headers } = await getAuthContext());
      res = await fetch(url, { headers });
    }
    if (!res.ok) {
      if (res.status === 401) {
        await onSessionExpired();
        return { ok: false };
      }
      throw new Error('Unable to download PDF from VCET ERP.');
    }
    onProgress?.(75);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    onProgress?.(100);
    if (typeof window !== 'undefined') {
      if (mode === 'download' || mode === 'share') {
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = targetName;
        a.click();
      } else {
        window.open(objUrl, '_blank');
      }
    }
    return { ok: true };
  }

  let ReactNativeBlobUtil: any;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ReactNativeBlobUtil = require('react-native-blob-util').default;
  } catch {
    ReactNativeBlobUtil = null;
  }

  if (!ReactNativeBlobUtil) {
    return {
      ok: false,
      message: 'PDF preview requires a native development build.',
    };
  }

  if (mode === 'download') {
    const hasPerm = await ensureAndroidStoragePermission();
    if (!hasPerm) {
      throw new Error('Storage permission was denied. Please grant storage access to download PDFs.');
    }
  }

  const destDir =
    mode === 'download'
      ? Platform.OS === 'android'
        ? ReactNativeBlobUtil.fs.dirs.DownloadDir
        : ReactNativeBlobUtil.fs.dirs.DocumentDir
      : ReactNativeBlobUtil.fs.dirs.CacheDir;
  const destPath = `${destDir}/${targetName}`;

  const downloadFile = () => {
    const task = ReactNativeBlobUtil.config({
      fileCache: true,
      appendExt: 'pdf',
      path: destPath,
      ...(mode === 'download' && Platform.OS === 'android'
        ? {
            addAndroidDownloads: {
              useDownloadManager: false,
              notification: true,
              title: targetName,
              description: 'VCET ERP PDF Document',
              mime: 'application/pdf',
              mediaScannable: true,
              path: destPath,
            },
          }
        : {}),
    }).fetch('GET', url, headers);

    if (typeof task.progress === 'function') {
      task.progress({ interval: 100 }, (received: number, total: number) => {
        if (total > 0) {
          onProgress?.(Math.min(99, Math.round((received / total) * 100)));
        }
      });
    }
    return task;
  };

  let res = await downloadFile();
  let status = res.info()?.status;
  if (status === 401) {
    await erpAPI.renewSession();
    ({ url, headers } = await getAuthContext());
    res = await downloadFile();
    status = res.info()?.status;
  }

  if (status && status >= 400) {
    if (status === 401) {
      await onSessionExpired();
      return { ok: false };
    }
    throw new Error('PDF is not available for download right now.');
  }

  const filePath = res.path();
  onProgress?.(100);

  if (mode === 'share') {
    await Share.share({
      title: targetName,
      url: Platform.OS === 'ios' ? filePath : `file://${filePath}`,
      message: targetName,
    });
    return { ok: true, filePath };
  }

  try {
    if (Platform.OS === 'android') {
      await ReactNativeBlobUtil.android.actionViewIntent(filePath, 'application/pdf');
    } else {
      await ReactNativeBlobUtil.ios.openDocument(filePath);
    }
    return { ok: true, filePath };
  } catch {
    Alert.alert(
      'No PDF Viewer Installed',
      'No PDF viewer app was found on this device to open the file automatically. Would you like to share or save it instead?',
      [
        { text: 'Close', style: 'cancel' },
        {
          text: 'Share PDF',
          onPress: () => {
            Share.share({
              title: targetName,
              url: Platform.OS === 'ios' ? filePath : `file://${filePath}`,
              message: targetName,
            }).catch(() => {});
          },
        },
      ]
    );
    return {
      ok: false,
      noViewer: true,
      filePath,
      message: 'No PDF viewer app is installed on this device.',
    };
  }
}
