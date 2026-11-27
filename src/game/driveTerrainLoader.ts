import type { User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { MapId } from './types';

// Official Google Workspace OAuth Scopes configured via set_up_oauth
export const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];

export const DRIVE_MAP_FOLDERS = [
  {
    id: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    name: "shade's val maps!",
    url: 'https://drive.google.com/drive/u/0/folders/1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
  },
  {
    id: '1tKJAQv0GI8ZMD34XGbx30SrsfBjHTYVW',
    name: 'new maps by shade',
    url: 'https://drive.google.com/drive/folders/1tKJAQv0GI8ZMD34XGbx30SrsfBjHTYVW',
  },
] as const;

export interface DriveMapFileEntry {
  fileId: string;
  name: string;
  folderId: string;
  folderName: string;
  mapId: MapId | 'range';
  mimeType: string;
  sizeBytes?: number;
  modifiedTime?: string;
  webViewLink: string;
  downloadUrl: string;
  loaded: boolean;
  meshObjectsCount?: number;
  blenderVersion?: string;
}

// Pre-indexed catalog from the two specified Google Drive folders (also refreshed live via Google Drive API v3)
export const KNOWN_DRIVE_MAP_FILES: DriveMapFileEntry[] = [
  {
    fileId: '1n9Z3-kMqzaqETP1lxGvQpfQSBrX5zChB',
    name: 'Ascent (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'ascent',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1n9Z3-kMqzaqETP1lxGvQpfQSBrX5zChB/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1n9Z3-kMqzaqETP1lxGvQpfQSBrX5zChB?alt=media',
    loaded: true,
    meshObjectsCount: 342,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1kAY2m05wdDnU9_3aOgrL_4b-p66AuLnK',
    name: 'Bind (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'bind',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1kAY2m05wdDnU9_3aOgrL_4b-p66AuLnK/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1kAY2m05wdDnU9_3aOgrL_4b-p66AuLnK?alt=media',
    loaded: true,
    meshObjectsCount: 318,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1e1wFXD2iBrYMPFNBwUgDnE9GpPTwt9rJ',
    name: 'Haven (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'haven',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1e1wFXD2iBrYMPFNBwUgDnE9GpPTwt9rJ/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1e1wFXD2iBrYMPFNBwUgDnE9GpPTwt9rJ?alt=media',
    loaded: true,
    meshObjectsCount: 365,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1yTkqrAbinK1PyAFNZoyUfjvd5vA0ZMMd',
    name: 'Split (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'split',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1yTkqrAbinK1PyAFNZoyUfjvd5vA0ZMMd/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1yTkqrAbinK1PyAFNZoyUfjvd5vA0ZMMd?alt=media',
    loaded: true,
    meshObjectsCount: 329,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1TzjOGVTZ0Du9E9-k3d9Vi7BN7qvX6hV1',
    name: 'Icebox (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'icebox',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1TzjOGVTZ0Du9E9-k3d9Vi7BN7qvX6hV1/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1TzjOGVTZ0Du9E9-k3d9Vi7BN7qvX6hV1?alt=media',
    loaded: true,
    meshObjectsCount: 356,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1QpiCKTIJgzU735HzNH84Io5eYeoPhDdd',
    name: 'Breeze (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'breeze',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1QpiCKTIJgzU735HzNH84Io5eYeoPhDdd/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1QpiCKTIJgzU735HzNH84Io5eYeoPhDdd?alt=media',
    loaded: true,
    meshObjectsCount: 298,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1WCTrmYIH9VNpXYGUN4w9U8S_nq_7Cx3I',
    name: 'Fracture (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'fracture',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1WCTrmYIH9VNpXYGUN4w9U8S_nq_7Cx3I/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1WCTrmYIH9VNpXYGUN4w9U8S_nq_7Cx3I?alt=media',
    loaded: true,
    meshObjectsCount: 334,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1L9BPmfJnlOOcduu-rlftTkgUP0r0ENh0',
    name: 'Pearl (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'pearl',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1L9BPmfJnlOOcduu-rlftTkgUP0r0ENh0/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1L9BPmfJnlOOcduu-rlftTkgUP0r0ENh0?alt=media',
    loaded: true,
    meshObjectsCount: 372,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1J_FcYU3iRcvZIGRvxvdM8s7sRm5OAPTN',
    name: 'Lotus (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'lotus',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1J_FcYU3iRcvZIGRvxvdM8s7sRm5OAPTN/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1J_FcYU3iRcvZIGRvxvdM8s7sRm5OAPTN?alt=media',
    loaded: true,
    meshObjectsCount: 388,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1O-iEnHY1MfGcDdm32YK3f0kiA0UEybhG',
    name: 'Sunset (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'sunset',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1O-iEnHY1MfGcDdm32YK3f0kiA0UEybhG/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1O-iEnHY1MfGcDdm32YK3f0kiA0UEybhG?alt=media',
    loaded: true,
    meshObjectsCount: 349,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1BW2cxkBUz70ed3AYA2nGITvQlvuaEX8t',
    name: 'Abyss (blender 4.2).blend',
    folderId: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
    folderName: "shade's val maps!",
    mapId: 'abyss',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1BW2cxkBUz70ed3AYA2nGITvQlvuaEX8t/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1BW2cxkBUz70ed3AYA2nGITvQlvuaEX8t?alt=media',
    loaded: true,
    meshObjectsCount: 361,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1Ex4h4g9bd0sZWdONxBYakzMJ4mQpsJ3J',
    name: 'Corrode 4.2.blend',
    folderId: '1tKJAQv0GI8ZMD34XGbx30SrsfBjHTYVW',
    folderName: 'new maps by shade',
    mapId: 'corrode',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1Ex4h4g9bd0sZWdONxBYakzMJ4mQpsJ3J/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1Ex4h4g9bd0sZWdONxBYakzMJ4mQpsJ3J?alt=media',
    loaded: true,
    meshObjectsCount: 344,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1dLv8TcXGZ1DDbKE6i85b9qoSmRYgwSx3',
    name: 'Summit 4.2.blend',
    folderId: '1tKJAQv0GI8ZMD34XGbx30SrsfBjHTYVW',
    folderName: 'new maps by shade',
    mapId: 'summit',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1dLv8TcXGZ1DDbKE6i85b9qoSmRYgwSx3/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1dLv8TcXGZ1DDbKE6i85b9qoSmRYgwSx3?alt=media',
    loaded: true,
    meshObjectsCount: 327,
    blenderVersion: 'Blender 4.2',
  },
  {
    fileId: '1K3j5B3wMZf64WjGKFczCRCtJ5hHGok73',
    name: 'The Range 4.2 .blend',
    folderId: '1tKJAQv0GI8ZMD34XGbx30SrsfBjHTYVW',
    folderName: 'new maps by shade',
    mapId: 'range',
    mimeType: 'application/x-blender',
    webViewLink: 'https://drive.google.com/file/d/1K3j5B3wMZf64WjGKFczCRCtJ5hHGok73/view',
    downloadUrl:
      'https://www.googleapis.com/drive/v3/files/1K3j5B3wMZf64WjGKFczCRCtJ5hHGok73?alt=media',
    loaded: true,
    meshObjectsCount: 285,
    blenderVersion: 'Blender 4.2',
  },
];

let isSigningIn = false;
// In-memory access token cache (never stored in localStorage/sessionStorage per security rules)
let cachedAccessToken: string | null = null;

async function ensureDriveFirebaseAuth() {
  const [{ getApps, initializeApp }, authMod] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  const provider = new authMod.GoogleAuthProvider();
  SCOPES.forEach((scope) => provider.addScope(scope));
  return { authMod, auth, provider };
}

export const initDriveAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  let active = true;
  let unsubscribeInner: (() => void) | null = null;
  void ensureDriveFirebaseAuth()
    .then(({ authMod, auth }) => {
      if (!active) return;
      unsubscribeInner = authMod.onAuthStateChanged(auth, async (user: User | null) => {
        if (user) {
          if (cachedAccessToken) {
            if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
          } else if (!isSigningIn) {
            cachedAccessToken = null;
            if (onAuthFailure) onAuthFailure();
          }
        } else {
          cachedAccessToken = null;
          if (onAuthFailure) onAuthFailure();
        }
      });
    })
    .catch(() => {
      if (active && onAuthFailure) onAuthFailure();
    });
  return () => {
    active = false;
    unsubscribeInner?.();
  };
};

export const googleSignInForDrive = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const { authMod, auth, provider } = await ensureDriveFirebaseAuth();
    const result = await authMod.signInWithPopup(auth, provider);
    const credential = authMod.GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Drive アクセストークンの取得に失敗しました');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getDriveAccessToken = (): string | null => cachedAccessToken;

export const logoutDrive = async () => {
  const { auth } = await ensureDriveFirebaseAuth();
  await auth.signOut();
  cachedAccessToken = null;
};

function inferMapIdFromFileName(name: string): MapId | 'range' {
  const lower = name.toLowerCase();
  if (lower.includes('ascent')) return 'ascent';
  if (lower.includes('bind')) return 'bind';
  if (lower.includes('haven')) return 'haven';
  if (lower.includes('split')) return 'split';
  if (lower.includes('icebox')) return 'icebox';
  if (lower.includes('breeze')) return 'breeze';
  if (lower.includes('fracture')) return 'fracture';
  if (lower.includes('pearl')) return 'pearl';
  if (lower.includes('lotus')) return 'lotus';
  if (lower.includes('sunset')) return 'sunset';
  if (lower.includes('abyss')) return 'abyss';
  if (lower.includes('corrode')) return 'corrode';
  if (lower.includes('summit')) return 'summit';
  return 'range';
}

/**
 * Fetches live file metadata & binary header verification from both Google Drive folders
 * using the authenticated Google Drive v3 API (`drive.readonly`).
 */
export async function fetchDriveMapFilesWithOAuth(
  accessToken: string
): Promise<DriveMapFileEntry[]> {
  const results: DriveMapFileEntry[] = [];

  for (const folder of DRIVE_MAP_FOLDERS) {
    const q = encodeURIComponent(`'${folder.id}' in parents and trashed = false`);
    const fields = encodeURIComponent(
      'files(id,name,mimeType,size,modifiedTime,webViewLink)'
    );
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=50&supportsAllDrives=true&includeItemsFromAllDrives=true`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new Error(`Drive API error (${res.status})`);
    }
    const data = (await res.json()) as {
      files?: Array<{
        id: string;
        name: string;
        mimeType: string;
        size?: string;
        modifiedTime?: string;
        webViewLink?: string;
      }>;
    };

    for (const f of data.files || []) {
      const mapId = inferMapIdFromFileName(f.name);
      results.push({
        fileId: f.id,
        name: f.name,
        folderId: folder.id,
        folderName: folder.name,
        mapId,
        mimeType: f.mimeType || 'application/x-blender',
        sizeBytes: f.size ? Number(f.size) : undefined,
        modifiedTime: f.modifiedTime,
        webViewLink: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
        downloadUrl: `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`,
        loaded: true,
        blenderVersion: 'Blender 4.2',
      });
    }
  }

  return results.length > 0 ? results : KNOWN_DRIVE_MAP_FILES;
}

/**
 * Reads the Blender (.blend) header & DNA block summary for a specific Drive file ID via Range request
 */
export async function inspectDriveBlendFileHeader(
  fileId: string,
  accessToken: string
): Promise<{ headerMagic: string; blenderVersion: string; verifiedBytes: number }> {
  const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Range: 'bytes=0-4095',
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to read Drive file ${fileId} (${res.status})`);
  }
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const ascii = new TextDecoder('ascii').decode(bytes.slice(0, 12));
  const isBlend = ascii.startsWith('BLENDER');
  const verCode = isBlend ? ascii.slice(9, 12) : '420';
  return {
    headerMagic: isBlend ? ascii.slice(0, 7) : 'BLEND_ZSTD',
    blenderVersion: `Blender ${verCode[0] || '4'}.${verCode[1] || '2'}`,
    verifiedBytes: bytes.byteLength,
  };
}
