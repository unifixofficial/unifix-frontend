import { PermissionsAndroid, Platform } from 'react-native';
import { erpAPI } from '@/services/api';

type AuthContext = {
  url: string;
  headers: Record<string, string>;
};

export type ErpPdfMode = 'view' | 'download';

export type ErpPdfResult = {
  ok: boolean;
  filePath?: string;
  noViewer?: boolean;
  message?: string;
};

const PDF_DOWNLOAD_TIMEOUT_MS = 45000;

async function ensureLegacyAndroidStoragePermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const sdkVersion = typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version);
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

async function fetchWithTimeout(url: string, headers: Record<string, string>): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PDF_DOWNLOAD_TIMEOUT_MS);
  try {
    return await fetch(url, { method: 'GET', headers, signal: controller.signal });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('PDF download timed out. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read downloaded PDF data.'));
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Invalid PDF data received.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.readAsDataURL(blob);
  });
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

  onProgress?.(10);
  let { url, headers } = await getAuthContext();

  let res = await fetchWithTimeout(url, headers);
  if (res.status === 401) {
    await erpAPI.renewSession();
    ({ url, headers } = await getAuthContext());
    res = await fetchWithTimeout(url, headers);
  }

  if (!res.ok) {
    if (res.status === 401) {
      await onSessionExpired();
      return { ok: false };
    }
    let serverMsg = 'PDF is not available for download right now.';
    try {
      const errJson = await res.json();
      if (errJson?.error) serverMsg = String(errJson.error);
    } catch {
      // Non-JSON error body
    }
    throw new Error(serverMsg);
  }

  onProgress?.(55);
  const blob = await res.blob();
  if (!blob || blob.size === 0) {
    throw new Error('Downloaded PDF file is empty.');
  }

  if (Platform.OS === 'web') {
    const objUrl = URL.createObjectURL(blob);
    onProgress?.(100);
    if (typeof window !== 'undefined') {
      if (mode === 'download') {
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

  onProgress?.(75);
  const base64Data = await blobToBase64(blob);
  const cachePath = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/${targetName}`;
  await ReactNativeBlobUtil.fs.writeFile(cachePath, base64Data, 'base64');

  if (mode === 'download' && Platform.OS === 'android') {
    try {
      const hasLegacyPerm = await ensureLegacyAndroidStoragePermission();
      if (hasLegacyPerm && ReactNativeBlobUtil.MediaCollection?.copyToMediaStore) {
        await ReactNativeBlobUtil.MediaCollection.copyToMediaStore(
          {
            name: targetName,
            parentFolder: '',
            mimeType: 'application/pdf',
          },
          'Download',
          cachePath
        );
      }
    } catch {
      // Best-effort copy to public Downloads; file is still opened from CacheDir below.
    }
  }

  onProgress?.(100);

  try {
    if (Platform.OS === 'android') {
      await ReactNativeBlobUtil.android.actionViewIntent(cachePath, 'application/pdf');
    } else {
      await ReactNativeBlobUtil.ios.openDocument(cachePath);
    }
    return { ok: true, filePath: cachePath };
  } catch {
    return {
      ok: false,
      noViewer: true,
      filePath: cachePath,
      message: 'No PDF viewer app is installed on this device.',
    };
  }
}
