import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { BlockId, PlayMode } from '../voxel/constants';
import { auth, db, handleFirestoreError, OperationType } from './config';

export const DEFAULT_WORLD_ID = 'johnnycraft-main';
export const DEFAULT_WORLD_SEED = 42069;

export interface WorldRoom {
  id: string;
  name: string;
  seed: number;
  playMode: PlayMode;
  isPublic: boolean;
  ownerId: string;
}

export interface RemoteBlockEdit {
  x: number;
  y: number;
  z: number;
  blockId: BlockId;
  meta: number;
  updatedBy: string;
}

export interface RemoteSignEdit {
  x: number;
  y: number;
  z: number;
  lines: [string, string, string, string];
  yaw: number;
  wallMounted: boolean;
  updatedBy: string;
}

export interface RemoteSculptureEdit {
  x: number;
  y: number;
  z: number;
  voxelsB64: string;
  colorsB64?: string;
  palette?: string[];
  updatedBy: string;
}

export interface RemotePlayerState {
  uid: string;
  username: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  color: string;
  updatedAtMs: number;
}

export function blockDocKey(x: number, y: number, z: number): string {
  return `${Math.round(x)}_${Math.round(y)}_${Math.round(z)}`;
}

export function sanitizeWorldId(raw: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9_\-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return clean || DEFAULT_WORLD_ID;
}

export async function listAccessibleWorlds(): Promise<WorldRoom[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const results = new Map<string, WorldRoom>();

  const collect = async (q: ReturnType<typeof query>) => {
    try {
      const snap = await getDocs(q);
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        results.set(docSnap.id, {
          id: docSnap.id,
          name: String(d.name || docSnap.id).slice(0, 32),
          seed: Number(d.seed) || DEFAULT_WORLD_SEED,
          playMode: d.playMode === 'creative' ? 'creative' : 'survival',
          isPublic: Boolean(d.isPublic),
          ownerId: String(d.ownerId || ''),
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'worlds');
    }
  };

  await collect(query(collection(db, 'worlds'), where('isPublic', '==', true), limit(20)));
  await collect(query(collection(db, 'worlds'), where('ownerId', '==', uid), limit(20)));

  return Array.from(results.values());
}

export async function ensureDefaultWorld(ownerId: string): Promise<WorldRoom> {
  const path = `worlds/${DEFAULT_WORLD_ID}`;
  try {
    const snap = await getDoc(doc(db, 'worlds', DEFAULT_WORLD_ID));
    if (snap.exists()) {
      const d = snap.data();
      return {
        id: snap.id,
        name: String(d.name || 'Main World').slice(0, 32),
        seed: Number(d.seed) || DEFAULT_WORLD_SEED,
        playMode: d.playMode === 'creative' ? 'creative' : 'survival',
        isPublic: Boolean(d.isPublic),
        ownerId: String(d.ownerId || ownerId),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const room: WorldRoom = {
    id: DEFAULT_WORLD_ID,
    name: 'Main World',
    seed: DEFAULT_WORLD_SEED,
    playMode: 'survival',
    isPublic: true,
    ownerId,
  };
  try {
    await setDoc(doc(db, 'worlds', DEFAULT_WORLD_ID), {
      ...room,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return room;
  } catch (createError) {
    // Another player may have created the default world between our read and write
    try {
      const retrySnap = await getDoc(doc(db, 'worlds', DEFAULT_WORLD_ID));
      if (retrySnap.exists()) {
        const d = retrySnap.data();
        return {
          id: retrySnap.id,
          name: String(d.name || 'Main World').slice(0, 32),
          seed: Number(d.seed) || DEFAULT_WORLD_SEED,
          playMode: d.playMode === 'creative' ? 'creative' : 'survival',
          isPublic: Boolean(d.isPublic),
          ownerId: String(d.ownerId || ownerId),
        };
      }
    } catch {
      // Fall through to report the original create error with full context
    }
    handleFirestoreError(createError, OperationType.CREATE, path);
  }
}

export async function createWorldRoom(params: {
  id: string;
  name: string;
  seed: number;
  playMode: PlayMode;
  isPublic: boolean;
}): Promise<WorldRoom> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required to create a multiplayer world.');

  const worldId = sanitizeWorldId(params.id);
  const path = `worlds/${worldId}`;
  const room: WorldRoom = {
    id: worldId,
    name: params.name.trim().slice(0, 32) || worldId,
    seed: Number.isFinite(params.seed) ? params.seed >>> 0 : DEFAULT_WORLD_SEED,
    playMode: params.playMode,
    isPublic: params.isPublic,
    ownerId: uid,
  };
  try {
    await setDoc(doc(db, 'worlds', worldId), {
      ...room,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  return room;
}

export async function getWorldRoom(worldId: string): Promise<WorldRoom | null> {
  const cleanId = sanitizeWorldId(worldId);
  const path = `worlds/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'worlds', cleanId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: snap.id,
      name: String(d.name || snap.id).slice(0, 32),
      seed: Number(d.seed) || DEFAULT_WORLD_SEED,
      playMode: d.playMode === 'creative' ? 'creative' : 'survival',
      isPublic: Boolean(d.isPublic),
      ownerId: String(d.ownerId || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function writeBlockEdit(
  worldId: string,
  x: number,
  y: number,
  z: number,
  blockId: BlockId,
  meta: number,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rz = Math.round(z);
  if (ry < 0 || ry >= 64 || rx < -512 || rx > 512 || rz < -512 || rz > 512) return;

  const key = blockDocKey(rx, ry, rz);
  const safeMeta = Math.max(0, Math.min(15, Math.floor(meta)));
  const path = `worlds/${worldId}/blocks/${key}`;
  try {
    await setDoc(doc(db, 'worlds', worldId, 'blocks', key), {
      x: rx,
      y: ry,
      z: rz,
      blockId: Math.max(0, Math.min(27, Math.floor(blockId))),
      meta: safeMeta,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function writeSignEdit(
  worldId: string,
  x: number,
  y: number,
  z: number,
  lines: [string, string, string, string],
  yaw: number,
  wallMounted: boolean,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rz = Math.round(z);
  const key = blockDocKey(rx, ry, rz);
  const path = `worlds/${worldId}/signs/${key}`;
  const safeLines: [string, string, string, string] = [
    String(lines[0] || '').slice(0, 18),
    String(lines[1] || '').slice(0, 18),
    String(lines[2] || '').slice(0, 18),
    String(lines[3] || '').slice(0, 18),
  ];
  try {
    await setDoc(doc(db, 'worlds', worldId, 'signs', key), {
      x: rx,
      y: ry,
      z: rz,
      lines: safeLines,
      yaw: Math.max(-10, Math.min(10, Number(yaw) || 0)),
      wallMounted: Boolean(wallMounted),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSignEdit(
  worldId: string,
  x: number,
  y: number,
  z: number,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const key = blockDocKey(x, y, z);
  const path = `worlds/${worldId}/signs/${key}`;
  try {
    await deleteDoc(doc(db, 'worlds', worldId, 'signs', key));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function writeSculptureEdit(
  worldId: string,
  x: number,
  y: number,
  z: number,
  voxelsB64: string,
  colorsB64?: string,
  palette?: string[],
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  if (typeof voxelsB64 !== 'string' || voxelsB64.length !== 684) return;
  if (!/^[A-Za-z0-9+/]+=$/.test(voxelsB64)) return;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rz = Math.round(z);
  if (ry < 0 || ry >= 64 || rx < -512 || rx > 512 || rz < -512 || rz > 512) return;

  const key = blockDocKey(rx, ry, rz);
  const path = `worlds/${worldId}/sculptures/${key}`;
  const payload: Record<string, unknown> = {
    x: rx,
    y: ry,
    z: rz,
    voxelsB64,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (
    typeof colorsB64 === 'string' &&
    colorsB64.length === 5464 &&
    /^[A-Za-z0-9+/]+==$/.test(colorsB64) &&
    Array.isArray(palette) &&
    palette.length >= 1 &&
    palette.length <= 31
  ) {
    payload.colorsB64 = colorsB64;
    payload.palette = palette.map((c) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : '#9aa4b2'));
  }
  try {
    await setDoc(doc(db, 'worlds', worldId, 'sculptures', key), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSculptureEdit(
  worldId: string,
  x: number,
  y: number,
  z: number,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const key = blockDocKey(x, y, z);
  const path = `worlds/${worldId}/sculptures/${key}`;
  try {
    await deleteDoc(doc(db, 'worlds', worldId, 'sculptures', key));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function writePlayerPresence(
  worldId: string,
  payload: {
    uid: string;
    username: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    color: string;
  },
): Promise<void> {
  const path = `worlds/${worldId}/players/${payload.uid}`;
  try {
    await setDoc(doc(db, 'worlds', worldId, 'players', payload.uid), {
      uid: payload.uid,
      username: payload.username.slice(0, 16) || 'Player',
      x: Math.max(-2000, Math.min(2000, Number(payload.x.toFixed(2)))),
      y: Math.max(-50, Math.min(200, Number(payload.y.toFixed(2)))),
      z: Math.max(-2000, Math.min(2000, Number(payload.z.toFixed(2)))),
      yaw: Math.max(-10000, Math.min(10000, Number(payload.yaw.toFixed(3)))),
      pitch: Math.max(-2, Math.min(2, Number(payload.pitch.toFixed(3)))),
      color: /^#[0-9a-fA-F]{6}$/.test(payload.color) ? payload.color : '#3fa34d',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removePlayerPresence(worldId: string, uid: string): Promise<void> {
  const path = `worlds/${worldId}/players/${uid}`;
  try {
    await deleteDoc(doc(db, 'worlds', worldId, 'players', uid));
  } catch {
    // Best-effort cleanup on leave/unload
  }
}

export function subscribeWorldBlocks(
  worldId: string,
  onBlockChanges: (edits: RemoteBlockEdit[]) => void,
): () => void {
  const path = `worlds/${worldId}/blocks`;
  const q = query(collection(db, 'worlds', worldId, 'blocks'), limit(1500));
  return onSnapshot(
    q,
    (snapshot) => {
      const edits: RemoteBlockEdit[] = [];
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added' || change.type === 'modified') {
          const d = change.doc.data();
          edits.push({
            x: Number(d.x),
            y: Number(d.y),
            z: Number(d.z),
            blockId: Number(d.blockId) as BlockId,
            meta: Number(d.meta) || 0,
            updatedBy: String(d.updatedBy || ''),
          });
        }
      });
      if (edits.length > 0) onBlockChanges(edits);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeWorldSigns(
  worldId: string,
  onSignChanges: (upserts: RemoteSignEdit[], removals: Array<{ x: number; y: number; z: number }>) => void,
): () => void {
  const path = `worlds/${worldId}/signs`;
  const q = query(collection(db, 'worlds', worldId, 'signs'), limit(300));
  return onSnapshot(
    q,
    (snapshot) => {
      const upserts: RemoteSignEdit[] = [];
      const removals: Array<{ x: number; y: number; z: number }> = [];
      snapshot.docChanges().forEach((change) => {
        const d = change.doc.data();
        if (change.type === 'removed') {
          removals.push({ x: Number(d.x), y: Number(d.y), z: Number(d.z) });
        } else {
          const rawLines = Array.isArray(d.lines) ? d.lines : ['', '', '', ''];
          upserts.push({
            x: Number(d.x),
            y: Number(d.y),
            z: Number(d.z),
            lines: [
              String(rawLines[0] || '').slice(0, 18),
              String(rawLines[1] || '').slice(0, 18),
              String(rawLines[2] || '').slice(0, 18),
              String(rawLines[3] || '').slice(0, 18),
            ],
            yaw: Number(d.yaw) || 0,
            wallMounted: Boolean(d.wallMounted),
            updatedBy: String(d.updatedBy || ''),
          });
        }
      });
      if (upserts.length > 0 || removals.length > 0) {
        onSignChanges(upserts, removals);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeWorldSculptures(
  worldId: string,
  onSculptureChanges: (
    upserts: RemoteSculptureEdit[],
    removals: Array<{ x: number; y: number; z: number }>,
  ) => void,
): () => void {
  const path = `worlds/${worldId}/sculptures`;
  const q = query(collection(db, 'worlds', worldId, 'sculptures'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const upserts: RemoteSculptureEdit[] = [];
      const removals: Array<{ x: number; y: number; z: number }> = [];
      snapshot.docChanges().forEach((change) => {
        const d = change.doc.data();
        if (change.type === 'removed') {
          removals.push({ x: Number(d.x), y: Number(d.y), z: Number(d.z) });
        } else if (typeof d.voxelsB64 === 'string' && d.voxelsB64.length === 684) {
          upserts.push({
            x: Number(d.x),
            y: Number(d.y),
            z: Number(d.z),
            voxelsB64: d.voxelsB64,
            colorsB64: typeof d.colorsB64 === 'string' && d.colorsB64.length === 5464 ? d.colorsB64 : undefined,
            palette: Array.isArray(d.palette) ? d.palette.map((c) => String(c)) : undefined,
            updatedBy: String(d.updatedBy || ''),
          });
        }
      });
      if (upserts.length > 0 || removals.length > 0) {
        onSculptureChanges(upserts, removals);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeWorldPlayers(
  worldId: string,
  selfUid: string,
  onPlayersUpdate: (players: RemotePlayerState[]) => void,
): () => void {
  const path = `worlds/${worldId}/players`;
  const q = query(collection(db, 'worlds', worldId, 'players'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: RemotePlayerState[] = [];
      snapshot.forEach((docSnap) => {
        if (docSnap.id === selfUid) return;
        const d = docSnap.data();
        const ts = d.updatedAt && typeof d.updatedAt.toMillis === 'function' ? d.updatedAt.toMillis() : Date.now();
        list.push({
          uid: docSnap.id,
          username: String(d.username || 'Player').slice(0, 16),
          x: Number(d.x) || 0,
          y: Number(d.y) || 32,
          z: Number(d.z) || 0,
          yaw: Number(d.yaw) || 0,
          pitch: Number(d.pitch) || 0,
          color: typeof d.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(d.color) ? d.color : '#3fa34d',
          updatedAtMs: ts,
        });
      });
      onPlayersUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}
