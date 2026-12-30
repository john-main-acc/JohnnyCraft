/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, LogIn, LogOut, RefreshCw, RotateCcw, Settings, Users, Volume2, VolumeX } from 'lucide-react';
import { User } from 'firebase/auth';
import { SculptureModal } from './components/SculptureModal';
import { HomeSettingsModal } from './components/HomeSettingsModal';
import { BlockSlotGlyph, Hotbar } from './components/Hotbar';
import {
  ChestModal,
  CreativeMenuModal,
  FurnaceModal,
  InventoryModal,
  SignEditorModal,
} from './components/InventoryModal';
import { TouchControls } from './components/TouchControls';
import { MultiplayerModal } from './components/MultiplayerModal';
import {
  loadOrCreateUserProfile,
  MAX_USERNAME_LEN,
  pickAvatarColor,
  sanitizeUsername,
  saveAccountColor,
  saveAccountUsername,
  signInWithGoogle,
  signOutAccount,
  subscribeAuth,
} from './firebase/authService';
import { testConnection } from './firebase/config';
import {
  createWorldRoom,
  deleteSculptureEdit,
  deleteSignEdit,
  ensureDefaultWorld,
  getWorldRoom,
  listAccessibleWorlds,
  RemotePlayerState,
  removePlayerPresence,
  subscribeWorldBlocks,
  subscribeWorldPlayers,
  subscribeWorldSculptures,
  subscribeWorldSigns,
  WorldRoom,
  writeBlockEdit,
  writePlayerPresence,
  writeSculptureEdit,
  writeSignEdit,
} from './firebase/multiplayerService';
import {
  BiomeId,
  BlockId,
  HOTBAR_SIZE,
  INVENTORY_SIZE,
  ItemId,
  MAX_HEALTH,
  MAX_HUNGER,
  PlayMode,
} from './voxel/constants';
import { createDefaultSculpture } from './voxel/sculpture';
import { HudSnapshot, JohnnyCraftEngine } from './voxel/engine';
import { nameToSeed, sanitizeSeedName } from './voxel/noise';
import { ItemIcons } from './voxel/textures';

const EMPTY_ICONS: ItemIcons = {
  [ItemId.Grass]: '',
  [ItemId.Dirt]: '',
  [ItemId.Sand]: '',
  [ItemId.Stone]: '',
  [ItemId.StonyGrass]: '',
  [ItemId.Log]: '',
  [ItemId.Wood]: '',
  [ItemId.Leaves]: '',
  [ItemId.CraftingTable]: '',
  [ItemId.Sign]: '',
  [ItemId.Stick]: '',
  [ItemId.WoodenPickaxe]: '',
  [ItemId.StonePickaxe]: '',
  [ItemId.WoodenSword]: '',
  [ItemId.StoneSword]: '',
  [ItemId.OakSlab]: '',
  [ItemId.StoneSlab]: '',
  [ItemId.OakStairs]: '',
  [ItemId.StoneStairs]: '',
  [ItemId.IronOre]: '',
  [ItemId.Furnace]: '',
  [ItemId.OakDoor]: '',
  [ItemId.Cushion]: '',
  [ItemId.Rail]: '',
  [ItemId.Minecart]: '',
  [ItemId.RawIron]: '',
  [ItemId.IronIngot]: '',
  [ItemId.WoodenShovel]: '',
  [ItemId.StoneShovel]: '',
  [ItemId.IronShovel]: '',
  [ItemId.WoodenHoe]: '',
  [ItemId.StoneHoe]: '',
  [ItemId.IronHoe]: '',
  [ItemId.CoalOre]: '',
  [ItemId.Coal]: '',
  [ItemId.Clay]: '',
  [ItemId.Sculpture]: '',
  [ItemId.WoodenAxe]: '',
  [ItemId.StoneAxe]: '',
  [ItemId.IronAxe]: '',
  [ItemId.Wool]: '',
  [ItemId.Bed]: '',
  [ItemId.Porkchop]: '',
  [ItemId.CookedPorkchop]: '',
  [ItemId.IronHelmet]: '',
  [ItemId.IronChestplate]: '',
  [ItemId.IronLeggings]: '',
  [ItemId.IronBoots]: '',
  [ItemId.Chest]: '',
};

function detectTouchMobileOrTablet(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle/i.test(navigator.userAgent);
  const ipadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return (coarse && navigator.maxTouchPoints > 0) || mobileUa || ipadOs;
}

const USERNAME_STORAGE_KEY = 'johnnycraft_username';

function loadStoredUsername(): string {
  try {
    const saved = localStorage.getItem(USERNAME_STORAGE_KEY);
    if (saved) {
      const clean = saved.trim().slice(0, MAX_USERNAME_LEN);
      if (clean) return clean;
    }
  } catch {
    // Ignore storage errors inside restricted contexts
  }
  return 'Player';
}

function formatUserError(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: unknown };
    if (typeof parsed?.error === 'string' && parsed.error.trim()) {
      return parsed.error;
    }
  } catch {
    // Plain non-JSON error message
  }
  return err.message;
}

const INITIAL_HUD: HudSnapshot = {
  mode: 'menu',
  uiScreen: 'none',
  playMode: 'survival',
  pointerLocked: false,
  seed: 42069,
  selectedSlot: 0,
  slots: Array.from({ length: INVENTORY_SIZE }, () => null),
  craftGrid: Array.from({ length: 4 }, () => null),
  craftGridSize: 2,
  craftResult: null,
  armorSlots: { helmet: null, chestplate: null, leggings: null, boots: null },
  armorDefense: 0,
  furnaceInput: null,
  furnaceFuel: null,
  furnaceOutput: null,
  furnaceBurnRatio: 0,
  furnaceSmeltRatio: 0,
  chestSlots: [],
  ridingCart: false,
  heldStack: null,
  inventoryOpen: false,
  editingSignKey: null,
  editingSignLines: ['', '', '', ''],
  editingSculptureKey: null,
  logCount: 0,
  health: MAX_HEALTH,
  maxHealth: MAX_HEALTH,
  hunger: MAX_HUNGER,
  maxHunger: MAX_HUNGER,
  hurtFlash: 0,
  autoJump: true,
  biome: BiomeId.Oak,
  biomeLabel: 'Oak',
  x: 0,
  y: 0,
  z: 0,
  flying: false,
  soundEnabled: true,
  fps: 60,
  hasTarget: false,
  targetBlock: BlockId.Air,
  miningProgress: 0,
  isMining: false,
  swingSeq: 0,
  contextLost: false,
  isNight: false,
  bedMessage: '',
  crouching: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<JohnnyCraftEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [icons, setIcons] = useState<ItemIcons>(EMPTY_ICONS);
  const [showControls, setShowControls] = useState(false);
  const [activeSeedName, setActiveSeedName] = useState('');
  const [homeSeedName, setHomeSeedName] = useState('');
  const [seedInput, setSeedInput] = useState('');
  const [username, setUsername] = useState<string>(() => loadStoredUsername());
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [avatarColor, setAvatarColor] = useState<string>('#3fa34d');
  const [showHomeSettings, setShowHomeSettings] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [activeWorld, setActiveWorld] = useState<WorldRoom | null>(null);
  const [worlds, setWorlds] = useState<WorldRoom[]>([]);
  const [loadingWorlds, setLoadingWorlds] = useState(false);
  const [onlinePlayers, setOnlinePlayers] = useState<RemotePlayerState[]>([]);
  const [mpError, setMpError] = useState<string | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => detectTouchMobileOrTablet());

  useEffect(() => {
    const mq = window.matchMedia?.('(hover: none) and (pointer: coarse)');
    const sync = () => setIsTouchDevice(detectTouchMobileOrTablet());
    sync();
    mq?.addEventListener?.('change', sync);
    return () => {
      mq?.removeEventListener?.('change', sync);
    };
  }, []);

  // Live refs so engine callbacks & presence timer always read latest world/account
  const activeWorldRef = useRef<WorldRoom | null>(null);
  activeWorldRef.current = activeWorld;
  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;
  const usernameRef = useRef<string>(username);
  usernameRef.current = username;
  const avatarColorRef = useRef<string>(avatarColor);
  avatarColorRef.current = avatarColor;
  const lastPresenceRef = useRef<{
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    name: string;
    color: string;
  }>({
    x: Number.NaN,
    y: Number.NaN,
    z: Number.NaN,
    yaw: Number.NaN,
    pitch: Number.NaN,
    name: '',
    color: '',
  });

  const displayUsername = sanitizeUsername(username);

  const handleUsernameChange = (raw: string) => {
    const next = raw.slice(0, MAX_USERNAME_LEN);
    setUsername(next);
    if (!authUser) {
      try {
        const clean = next.trim();
        if (clean) localStorage.setItem(USERNAME_STORAGE_KEY, clean);
      } catch {
        // Ignore storage errors
      }
    }
  };

  const commitAccountUsername = useCallback(async (raw: string) => {
    const clean = sanitizeUsername(raw);
    setUsername(clean);
    try {
      localStorage.setItem(USERNAME_STORAGE_KEY, clean);
    } catch {
      // Ignore storage errors
    }
    const user = authUserRef.current;
    if (user) {
      try {
        await saveAccountUsername(user.uid, clean);
        setMpError(null);
      } catch (err) {
        setMpError(formatUserError(err, 'Unable to save username.'));
      }
    }
  }, []);

  const handleAvatarColorChange = useCallback((color: string) => {
    setAvatarColor(color);
    const user = authUserRef.current;
    if (user) {
      void saveAccountColor(user.uid, color)
        .then(() => setMpError(null))
        .catch((err) => {
          setMpError(formatUserError(err, 'Unable to save avatar color.'));
        });
    }
  }, []);

  const handleUsernameBlur = () => {
    void commitAccountUsername(username);
  };

  const refreshWorldsList = useCallback(async () => {
    if (!authUserRef.current) return;
    setLoadingWorlds(true);
    setMpError(null);
    try {
      await ensureDefaultWorld(authUserRef.current.uid);
      const list = await listAccessibleWorlds();
      setWorlds(list);
    } catch (err) {
      setMpError(formatUserError(err, 'Could not load multiplayer worlds.'));
    } finally {
      setLoadingWorlds(false);
    }
  }, []);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setMpError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setMpError(formatUserError(err, 'Google sign-in was cancelled or blocked.'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    const prevWorld = activeWorldRef.current;
    const prevUser = authUserRef.current;
    if (prevWorld && prevUser) {
      await removePlayerPresence(prevWorld.id, prevUser.uid);
    }
    setActiveWorld(null);
    setOnlinePlayers([]);
    engineRef.current?.clearMultiplayerState();
    await signOutAccount();
  };

  const enterMultiplayerWorld = (room: WorldRoom) => {
    setActiveWorld(room);
    setShowHomeSettings(false);
    setShowMultiplayer(false);
    setMpError(null);
    lastPresenceRef.current = {
      x: Number.NaN,
      y: Number.NaN,
      z: Number.NaN,
      yaw: Number.NaN,
      pitch: Number.NaN,
      name: '',
      color: '',
    };
    const engine = engineRef.current;
    if (engine) {
      engine.setMultiplayerActive(true);
      engine.setPlayMode(room.playMode);
      engine.resetWorld(room.seed);
      engine.startGame();
    }
  };

  const handleJoinById = async (worldId: string) => {
    setMpError(null);
    try {
      const room = await getWorldRoom(worldId);
      if (!room) {
        setMpError(`World "${worldId}" was not found or is private.`);
        return;
      }
      enterMultiplayerWorld(room);
    } catch (err) {
      setMpError(formatUserError(err, 'Unable to join world.'));
    }
  };

  const handleCreateWorld = async (params: {
    id: string;
    name: string;
    seed: number;
    playMode: PlayMode;
    isPublic: boolean;
  }) => {
    setMpError(null);
    try {
      const room = await createWorldRoom(params);
      setWorlds((prev) => [room, ...prev.filter((w) => w.id !== room.id)]);
      enterMultiplayerWorld(room);
    } catch (err) {
      setMpError(formatUserError(err, 'Unable to create world.'));
    }
  };

  const handleLeaveWorld = async () => {
    const prevWorld = activeWorldRef.current;
    const prevUser = authUserRef.current;
    if (prevWorld && prevUser) {
      await removePlayerPresence(prevWorld.id, prevUser.uid);
    }
    setActiveWorld(null);
    setOnlinePlayers([]);
    engineRef.current?.clearMultiplayerState();
    setShowMultiplayer(false);
  };

  // Boot Firestore connection check & auth listener
  useEffect(() => {
    void testConnection();
    const unsub = subscribeAuth((user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        void loadOrCreateUserProfile(user, loadStoredUsername())
          .then((profile) => {
            setUsername(profile.username);
            setAvatarColor(profile.avatarColor);
            try {
              localStorage.setItem(USERNAME_STORAGE_KEY, profile.username);
            } catch {
              // Ignore storage errors
            }
          })
          .catch((err) => {
            setMpError(formatUserError(err, 'Could not load account profile.'));
          });
      } else {
        setAvatarColor(pickAvatarColor('guest'));
        setActiveWorld(null);
        setOnlinePlayers([]);
        setWorlds([]);
      }
    });
    return unsub;
  }, []);

  // Load world rooms whenever the multiplayer modal opens for a signed-in player
  useEffect(() => {
    if (showMultiplayer && authReady && authUser) {
      void refreshWorldsList();
    }
  }, [showMultiplayer, authReady, authUser, refreshWorldsList]);

  // Live Firestore subscriptions for active multiplayer world
  const activeWorldId = activeWorld?.id ?? null;
  const authUid = authUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !authUid || !activeWorldId) return;

    const unsubBlocks = subscribeWorldBlocks(activeWorldId, (edits) => {
      engineRef.current?.applyRemoteBlockEdits(edits);
    });
    const unsubSigns = subscribeWorldSigns(activeWorldId, (upserts, removals) => {
      engineRef.current?.applyRemoteSignEdits(upserts, removals);
    });
    const unsubSculptures = subscribeWorldSculptures(activeWorldId, (upserts, removals) => {
      engineRef.current?.applyRemoteSculptureEdits(upserts, removals);
    });
    const unsubPlayers = subscribeWorldPlayers(activeWorldId, authUid, (players) => {
      setOnlinePlayers(players);
      engineRef.current?.syncRemotePlayers(players);
    });

    // Throttled presence sync (writes at most ~1/sec and ONLY when moved/rotated/renamed)
    const sendPresence = (force = false) => {
      const eng = engineRef.current;
      if (!eng) return;
      const t = eng.getPlayerTransform();
      const curName = sanitizeUsername(usernameRef.current);
      const curColor = avatarColorRef.current;
      const prev = lastPresenceRef.current;
      const moved =
        Math.hypot(t.x - prev.x, t.y - prev.y, t.z - prev.z) > 0.14 ||
        Math.abs(t.yaw - prev.yaw) > 0.08 ||
        Math.abs(t.pitch - prev.pitch) > 0.08 ||
        curName !== prev.name ||
        curColor !== prev.color;
      if (!force && !moved) return;
      lastPresenceRef.current = {
        x: t.x,
        y: t.y,
        z: t.z,
        yaw: t.yaw,
        pitch: t.pitch,
        name: curName,
        color: curColor,
      };
      void writePlayerPresence(activeWorldId, {
        uid: authUid,
        username: curName,
        x: t.x,
        y: t.y,
        z: t.z,
        yaw: t.yaw,
        pitch: t.pitch,
        color: curColor,
      });
    };

    sendPresence(true);
    const interval = window.setInterval(() => sendPresence(false), 900);

    const handleUnload = () => {
      engineRef.current?.flushPendingSculptureSaves();
      void removePlayerPresence(activeWorldId, authUid);
    };
    window.addEventListener('pagehide', handleUnload);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', handleUnload);
      engineRef.current?.flushPendingSculptureSaves();
      unsubBlocks();
      unsubSigns();
      unsubSculptures();
      unsubPlayers();
      void removePlayerPresence(activeWorldId, authUid);
      engineRef.current?.clearMultiplayerState();
    };
  }, [authReady, authUid, activeWorldId]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let engine: JohnnyCraftEngine | null = null;
    try {
      engine = new JohnnyCraftEngine(
        mount,
        {
          onHudUpdate: (snapshot) => {
            setHud(snapshot);
          },
          onIconsReady: (nextIcons) => {
            setIcons(nextIcons);
          },
          onLocalBlockEdit: (x, y, z, blockId, meta) => {
            const world = activeWorldRef.current;
            if (world && authUserRef.current) {
              void writeBlockEdit(world.id, x, y, z, blockId, meta);
            }
          },
          onLocalSignEdit: (x, y, z, lines, yaw, wallMounted) => {
            const world = activeWorldRef.current;
            if (world && authUserRef.current) {
              void writeSignEdit(world.id, x, y, z, lines, yaw, wallMounted);
            }
          },
          onLocalSignDelete: (x, y, z) => {
            const world = activeWorldRef.current;
            if (world && authUserRef.current) {
              void deleteSignEdit(world.id, x, y, z);
            }
          },
          onLocalSculptureEdit: (x, y, z, voxelsB64, colorsB64, palette) => {
            const world = activeWorldRef.current;
            if (world && authUserRef.current) {
              void writeSculptureEdit(world.id, x, y, z, voxelsB64, colorsB64, palette);
            }
          },
          onLocalSculptureDelete: (x, y, z) => {
            const world = activeWorldRef.current;
            if (world && authUserRef.current) {
              void deleteSculptureEdit(world.id, x, y, z);
            }
          },
        },
        INITIAL_HUD.seed,
      );
      engineRef.current = engine;
    } catch (err) {
      setInitError(err instanceof Error ? err.message : 'Unable to start WebGL renderer.');
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (hud.mode === 'paused') {
      setSeedInput(activeSeedName);
    }
  }, [hud.mode, activeSeedName]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      setPointerPos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  const handleApplySeed = (e: FormEvent) => {
    e.preventDefault();
    const clean = sanitizeSeedName(seedInput);
    if (!clean) return;
    const numeric = nameToSeed(clean);
    setActiveSeedName(clean);
    setHomeSeedName(clean);
    engineRef.current?.resetWorld(numeric);
    engineRef.current?.resumeGame();
  };

  const handlePreviewHomeSeed = (e: FormEvent) => {
    e.preventDefault();
    const clean = sanitizeSeedName(homeSeedName);
    if (!clean) return;
    setActiveSeedName(clean);
    engineRef.current?.resetWorld(nameToSeed(clean));
  };

  const handleStartFromHome = () => {
    setShowHomeSettings(false);
    const clean = sanitizeSeedName(homeSeedName);
    if (clean) {
      const targetSeed = nameToSeed(clean);
      setActiveSeedName(clean);
      if (hud.seed !== targetSeed) {
        engineRef.current?.resetWorld(targetSeed);
      }
    }
    engineRef.current?.startGame();
  };

  const handleNewRandomWorld = () => {
    setHomeSeedName('');
    setActiveSeedName('');
    setSeedInput('');
    engineRef.current?.resetWorld();
  };

  const handleModeSelect = (nextMode: PlayMode) => {
    engineRef.current?.setPlayMode(nextMode);
  };

  const logCount = hud.logCount;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#78a8dc]">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="h-full w-full" aria-label="JohnnyCraft 3D voxel world" />

      {/* Brief subtle red edge vignette flash when taking fall or void damage in Survival */}
      {hud.mode === 'playing' && hud.hurtFlash > 0.02 && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            boxShadow: `inset 0 0 110px rgba(210, 42, 42, ${hud.hurtFlash * 0.65})`,
          }}
          aria-hidden="true"
        />
      )}

      {/* Graceful fallback if WebGL fails or context drops */}
      {(initError || hud.contextLost) && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#182230]/95 p-6 text-center text-white">
          <div className="max-w-sm rounded-2xl border border-white/15 bg-[#10161e] p-6 shadow-2xl">
            <h1 className="font-display text-2xl font-bold tracking-tight">JohnnyCraft</h1>
            <p className="mt-2 text-sm leading-relaxed text-white/75">
              {initError
                ? initError
                : 'The WebGL rendering context was interrupted. Waiting for graphics recovery.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-[#3fa34d] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4ab358]"
            >
              Reload World
            </button>
          </div>
        </div>
      )}

      {/* Opening title overlay over live orbiting 3-biome vista */}
      {hud.mode === 'menu' && !initError && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-b from-[#0b1524]/35 via-transparent to-[#0b1524]/45 p-6">
          {/* Top-right Settings button housing account, username, avatar color, and preferences */}
          <div className="pointer-events-auto fixed top-4 right-4 z-20">
            <button
              type="button"
              onClick={() => setShowHomeSettings(true)}
              aria-label="Open home settings"
              className="flex h-9 items-center gap-2 rounded-xl border border-white/20 bg-[#10161e]/78 px-3.5 text-xs font-medium text-white shadow-md transition-colors hover:bg-[#1a2430]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
            >
              <Settings className="h-3.5 w-3.5 text-white/90" aria-hidden="true" />
              <span>Settings</span>
            </button>
          </div>

          <div className="pointer-events-auto animate-fade-up flex flex-col items-center text-center">
            <h1
              className="font-display text-[clamp(3rem,7vw,5.25rem)] font-bold leading-none tracking-tight text-white"
              style={{ textShadow: '0 6px 28px rgba(10, 22, 38, 0.45)' }}
            >
              JohnnyCraft
            </h1>
            <p
              className="mt-3 text-sm font-medium text-white/90 sm:text-base"
              style={{ textShadow: '0 2px 12px rgba(10, 22, 38, 0.55)' }}
            >
              minecraft... but johnny
            </p>

            {/* Alphanumeric seed name input before starting the world */}
            <form
              onSubmit={handlePreviewHomeSeed}
              className="mt-5 flex w-full max-w-[292px] items-center gap-2 rounded-xl border border-white/20 bg-[#10161e]/75 px-3 py-1.5 shadow-md"
            >
              <label
                htmlFor="home-seed-name"
                className="shrink-0 text-[11px] font-medium text-white/65"
              >
                Seed
              </label>
              <input
                id="home-seed-name"
                type="text"
                value={homeSeedName}
                onChange={(e) => setHomeSeedName(sanitizeSeedName(e.target.value))}
                placeholder="Alphanumeric name"
                autoComplete="off"
                spellCheck={false}
                className="w-full min-w-0 bg-transparent font-mono text-xs font-semibold text-white placeholder:font-sans placeholder:font-normal placeholder:text-white/40 focus:outline-none"
              />
              {homeSeedName && (
                <button
                  type="submit"
                  className="shrink-0 rounded-md bg-white/14 px-2 py-0.5 text-[10px] font-semibold text-white transition-colors hover:bg-white/24"
                >
                  Apply
                </button>
              )}
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleStartFromHome}
                className="min-w-[132px] rounded-xl bg-[#3c9d4a] px-7 py-3 text-sm font-semibold text-white shadow-lg transition-transform duration-150 hover:scale-[1.02] hover:bg-[#46ad55] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
              >
                Play
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowHomeSettings(false);
                  setShowMultiplayer(true);
                }}
                className="flex items-center gap-2 rounded-xl border border-white/25 bg-[#10161e]/76 px-5 py-3 text-sm font-medium text-white shadow-md transition-colors hover:bg-[#1a2430]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
              >
                <Users className="h-4 w-4 text-[#8be397]" aria-hidden="true" />
                <span>Multiplayer</span>
              </button>
              <button
                type="button"
                onClick={handleNewRandomWorld}
                className="flex items-center gap-2 rounded-xl border border-white/25 bg-[#10161e]/70 px-4 py-3 text-sm font-medium text-white shadow-md transition-colors hover:bg-[#1a2430]/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>New Seed</span>
              </button>
            </div>
          </div>

          <p
            className="pointer-events-none fixed bottom-6 left-1/2 -translate-x-1/2 text-xs font-medium text-white/80 whitespace-nowrap"
            style={{ textShadow: '0 1px 8px rgba(10, 22, 38, 0.65)' }}
          >
            Seed{' '}
            <span className="font-mono tabular-nums">
              {homeSeedName ? `${nameToSeed(homeSeedName)} (${homeSeedName})` : hud.seed}
            </span>
          </p>
        </div>
      )}

      {/* Active gameplay minimal HUD */}
      {hud.mode === 'playing' && !initError && (
        <>
          {/* Top-left quiet wordmark & unboxed metadata (Y=0 at internal height 32) */}
          <div className="pointer-events-none fixed top-4 left-4 z-20 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/12 bg-[#10161e]/78 px-3.5 py-2 text-xs text-white/90 shadow-md">
            <span className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              JohnnyCraft
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="font-medium text-white/95 whitespace-nowrap shrink-0">
              {displayUsername}
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="font-medium text-white whitespace-nowrap shrink-0">
              {hud.biomeLabel}
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-white/85 whitespace-nowrap shrink-0">
              {hud.x}, {hud.y}, {hud.z}
            </span>
            {activeWorld && (
              <>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="text-[#9ee8aa] whitespace-nowrap shrink-0">
                  {activeWorld.name} · {onlinePlayers.length + 1} online
                </span>
              </>
            )}
          </div>

          {/* Top-right compact utility actions */}
          <div className="pointer-events-auto fixed top-4 right-4 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowMultiplayer(true)}
              title="Multiplayer Worlds"
              aria-label="Open multiplayer menu"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-[#10161e]/78 px-3 text-xs font-medium text-white/90 shadow-md transition-colors hover:bg-[#1b2532]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5 text-[#8be397]" aria-hidden="true" />
              <span className="hidden sm:inline">
                {activeWorld ? `${onlinePlayers.length + 1}` : 'Multiplayer'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleNewRandomWorld}
              title="Generate New World (G)"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-[#10161e]/78 px-3 text-xs font-medium text-white/90 shadow-md transition-colors hover:bg-[#1b2532]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">New World</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.respawn()}
              title="Respawn on Surface (R)"
              aria-label="Respawn on surface"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-[#10161e]/78 text-white/90 shadow-md transition-colors hover:bg-[#1b2532]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleSound()}
              title="Toggle Sound (M)"
              aria-label={hud.soundEnabled ? 'Mute sound' : 'Unmute sound'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-[#10161e]/78 text-white/90 shadow-md transition-colors hover:bg-[#1b2532]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white shrink-0"
            >
              {hud.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-white/55" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.pauseGame()}
              title="Settings (P)"
              aria-label="Open settings"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-[#10161e]/78 px-3 text-xs font-medium text-white/90 shadow-md transition-colors hover:bg-[#1b2532]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>

          {/* Crisp center crosshair (hidden while UI modal is open) */}
          {hud.uiScreen === 'none' && (
            <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M10 3V17M3 10H17" stroke="rgba(16,22,30,0.6)" strokeWidth="3" strokeLinecap="square" />
                <path d="M10 4V16M4 10H16" stroke="rgba(255,255,255,0.92)" strokeWidth="1.5" strokeLinecap="square" />
              </svg>
            </div>
          )}

          {/* Lightweight swinging first-person held item in bottom-right corner */}
          {hud.uiScreen === 'none' && hud.slots[hud.selectedSlot] && icons[hud.slots[hud.selectedSlot]!.itemId] && (
            <div
              key={hud.swingSeq}
              className={`pointer-events-none fixed right-[4vw] bottom-[-18px] z-10 hidden sm:block ${
                hud.isMining || hud.swingSeq > 0 ? 'animate-item-swing' : ''
              }`}
              aria-hidden="true"
            >
              <img
                src={icons[hud.slots[hud.selectedSlot]!.itemId]}
                alt=""
                className="pixelated h-[126px] w-[126px] object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.35)]"
                draggable={false}
              />
            </div>
          )}

          {/* 2x2 Inventory or 3x3 Crafting Table Modal */}
          {hud.inventoryOpen && (
            <InventoryModal
              playMode={hud.playMode}
              slots={hud.slots}
              selectedSlot={hud.selectedSlot}
              craftGrid={hud.craftGrid}
              craftGridSize={hud.craftGridSize}
              craftResult={hud.craftResult}
              armorSlots={hud.armorSlots}
              armorDefense={hud.armorDefense}
              heldStack={hud.heldStack}
              icons={icons}
              onClose={() => engineRef.current?.closeInventory()}
              onDropHeld={() => engineRef.current?.dropHeldStack()}
              onClickSlot={(idx, rightClick, shiftClick) =>
                engineRef.current?.clickInventorySlot(idx, rightClick, shiftClick)
              }
              onClickArmorSlot={(slotKey) => engineRef.current?.clickArmorSlot(slotKey)}
              onClickCraftSlot={(idx, rightClick) =>
                engineRef.current?.clickCraftGridSlot(idx, rightClick)
              }
              onClickCraftOutput={(shiftClick) =>
                engineRef.current?.clickCraftOutput(shiftClick)
              }
            />
          )}

          {/* Dedicated Creative Menu (triggered by B in Creative mode only) */}
          {hud.uiScreen === 'creative_menu' && (
            <CreativeMenuModal
              slots={hud.slots}
              selectedSlot={hud.selectedSlot}
              heldStack={hud.heldStack}
              icons={icons}
              onClose={() => engineRef.current?.closeUiScreen(true)}
              onDropHeld={() => engineRef.current?.dropHeldStack()}
              onPickCreativeItem={(itemId) => engineRef.current?.pickCreativeItem(itemId)}
              onClickSlot={(idx, rightClick, shiftClick) =>
                engineRef.current?.clickInventorySlot(idx, rightClick, shiftClick)
              }
            />
          )}

          {/* Furnace Smelting Modal */}
          {hud.uiScreen === 'furnace' && (
            <FurnaceModal
              slots={hud.slots}
              selectedSlot={hud.selectedSlot}
              playMode={hud.playMode}
              input={hud.furnaceInput}
              fuel={hud.furnaceFuel}
              output={hud.furnaceOutput}
              burnRatio={hud.furnaceBurnRatio}
              smeltRatio={hud.furnaceSmeltRatio}
              heldStack={hud.heldStack}
              icons={icons}
              onClose={() => engineRef.current?.closeUiScreen(true)}
              onDropHeld={() => engineRef.current?.dropHeldStack()}
              onClickSlot={(idx, rightClick, shiftClick) =>
                engineRef.current?.clickInventorySlot(idx, rightClick, shiftClick)
              }
              onClickFurnaceSlot={(slotType, rightClick, shiftClick) =>
                engineRef.current?.clickFurnaceSlot(slotType, rightClick, shiftClick)
              }
            />
          )}

          {/* Chest 27-slot Storage Modal */}
          {hud.uiScreen === 'chest' && (
            <ChestModal
              slots={hud.slots}
              selectedSlot={hud.selectedSlot}
              playMode={hud.playMode}
              chestSlots={hud.chestSlots}
              heldStack={hud.heldStack}
              icons={icons}
              onClose={() => engineRef.current?.closeUiScreen(true)}
              onDropHeld={() => engineRef.current?.dropHeldStack()}
              onClickSlot={(idx, rightClick, shiftClick) =>
                engineRef.current?.clickInventorySlot(idx, rightClick, shiftClick)
              }
              onClickChestSlot={(idx, rightClick, shiftClick) =>
                engineRef.current?.clickChestSlot(idx, rightClick, shiftClick)
              }
            />
          )}

          {/* 3D Sign Editor Modal */}
          {hud.uiScreen === 'sign_editor' && hud.editingSignKey && (
            <SignEditorModal
              key={hud.editingSignKey}
              signKey={hud.editingSignKey}
              initialLines={hud.editingSignLines}
              onSave={(lines) => engineRef.current?.saveSignText(lines)}
              onCancel={() => engineRef.current?.closeUiScreen(true)}
            />
          )}

          {/* 3D 4,096-Voxel Sculpture Modeler Modal */}
          {hud.uiScreen === 'sculpture_editor' && hud.editingSculptureKey && (
            <SculptureModal
              key={hud.editingSculptureKey}
              sculptureKey={hud.editingSculptureKey}
              initialData={engineRef.current?.getActiveSculptureData() ?? createDefaultSculpture()}
              onUpdate={(nextData) => {
                if (hud.editingSculptureKey) {
                  engineRef.current?.updateSculptureData(hud.editingSculptureKey, nextData);
                }
              }}
              onClose={() => engineRef.current?.closeUiScreen(true)}
            />
          )}

          {/* Subtle riding prompt while in a minecart */}
          {hud.uiScreen === 'none' && hud.ridingCart && (
            <div className="pointer-events-none fixed bottom-24 left-1/2 z-20 -translate-x-1/2 rounded bg-black/55 px-3 py-1 text-xs font-medium text-white/90">
              W/S drive · Shift or Space exit
            </div>
          )}

          {/* Transient bed sleep / respawn notification */}
          {hud.uiScreen === 'none' && hud.bedMessage && !hud.ridingCart && (
            <div className="pointer-events-none fixed bottom-24 left-1/2 z-20 -translate-x-1/2 rounded bg-black/60 px-3.5 py-1.5 text-xs font-medium text-white/95 shadow-md">
              {hud.bedMessage}
            </div>
          )}

          {/* Clean Minecraft-style 9-slot hotbar & Survival heart bar */}
          {hud.uiScreen === 'none' && (
            <Hotbar
              playMode={hud.playMode}
              selectedSlot={hud.selectedSlot}
              hotbar={hud.slots.slice(0, HOTBAR_SIZE)}
              heldStack={hud.heldStack}
              inventoryOpen={hud.inventoryOpen}
              onSelectSlot={(idx) => engineRef.current?.setSelectedSlot(idx)}
              onBeginDrag={(idx) => engineRef.current?.beginHoldSlot(idx)}
              onDropOnSlot={(targetIdx) => engineRef.current?.placeHeldOnSlot(targetIdx)}
              onCancelDrag={() => engineRef.current?.cancelHeldDrag()}
              onSlotClickInventory={(idx, rightClick, shiftClick) =>
                engineRef.current?.clickInventorySlot(idx, rightClick, shiftClick)
              }
              icons={icons}
              health={hud.health}
              maxHealth={hud.maxHealth}
              hunger={hud.hunger}
              maxHunger={hud.maxHunger}
              armorDefense={hud.armorDefense}
            />
          )}

          {/* Mobile & Tablet-exclusive virtual touch controls */}
          {hud.uiScreen === 'none' && isTouchDevice && (
            <TouchControls
              crouching={hud.crouching}
              onMoveVector={(fwd, right) => engineRef.current?.setTouchMove(fwd, right)}
              onLookDelta={(dx, dy) => engineRef.current?.applyTouchLook(dx, dy)}
              onJumpChange={(held) => engineRef.current?.setTouchJump(held)}
              onToggleCrouch={() => engineRef.current?.toggleTouchCrouch()}
              onBreakChange={(held) => engineRef.current?.setTouchBreak(held)}
              onUseAction={() => engineRef.current?.triggerTouchUse()}
              onOpenInventory={() => engineRef.current?.openInventoryFromTouch()}
            />
          )}

          {/* Floating held stack following cursor when dragging or arranging */}
          {hud.heldStack && (
            <div
              className="pointer-events-none fixed z-50 flex h-[40px] w-[40px] -translate-x-1/2 -translate-y-1/2 items-center justify-center"
              style={{ left: pointerPos.x, top: pointerPos.y }}
              aria-hidden="true"
            >
              <BlockSlotGlyph
                slot={hud.heldStack}
                icons={icons}
                showCount={hud.playMode === 'survival'}
                sizeClass="h-8 w-8 drop-shadow-[0_4px_8px_rgba(0,0,0,0.65)]"
              />
            </div>
          )}
        </>
      )}

      {/* Settings menu (replaces pause menu, houses Controls button) */}
      {hud.mode === 'paused' && !initError && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0b131e]/65 p-6">
          <div className="animate-fade-up max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/15 bg-[#10161e]/95 p-6 text-white shadow-2xl">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-2xl font-bold tracking-tight">Settings</h2>
              <span className="font-mono text-xs text-white/60 tabular-nums whitespace-nowrap">
                {hud.x}, {hud.y}, {hud.z}
              </span>
            </div>
            <p className="mt-1 text-xs text-white/65">
              {hud.biomeLabel} biome · Seed <span className="font-mono tabular-nums">{hud.seed}</span>
            </p>

            <div className="mt-5 flex flex-col gap-3">
              {/* Account link & sign in/out */}
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-white/85">Account</span>
                {authUser ? (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/16"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleSignIn}
                    className="flex items-center gap-1.5 rounded-lg bg-[#3c9d4a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#46ad55] disabled:opacity-60"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{authBusy ? 'Signing in...' : 'Sign in'}</span>
                  </button>
                )}
              </div>

              {/* Username input linked to account when signed in */}
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="settings-username" className="text-xs font-medium text-white/85">
                  Username{authUser ? ' (linked)' : ''}
                </label>
                <input
                  id="settings-username"
                  type="text"
                  maxLength={MAX_USERNAME_LEN}
                  value={username}
                  onChange={(e) => handleUsernameChange(e.target.value)}
                  onBlur={handleUsernameBlur}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Player"
                  className="w-40 rounded-lg border border-white/15 bg-black/30 px-3 py-1.5 text-xs font-medium text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                />
              </div>

              {/* Auto-Jump toggle */}
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-white/85">Auto-jump</span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.setAutoJump(!hud.autoJump)}
                  aria-pressed={hud.autoJump}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    hud.autoJump
                      ? 'border-[#3c9d4a]/60 bg-[#3c9d4a]/25 text-[#a7ebb1]'
                      : 'border-white/15 bg-white/6 text-white/70 hover:text-white'
                  }`}
                >
                  {hud.autoJump ? 'On' : 'Off'}
                </button>
              </div>

              {/* Sound toggle */}
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-white/85">Sound</span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleSound()}
                  aria-pressed={hud.soundEnabled}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    hud.soundEnabled
                      ? 'border-white/25 bg-white/12 text-white'
                      : 'border-white/15 bg-white/6 text-white/65 hover:text-white'
                  }`}
                >
                  {hud.soundEnabled ? 'On' : 'Off'}
                </button>
              </div>

              {/* Quick Survival crafting: 1 Log -> 4 Wood */}
              {hud.playMode === 'survival' && (
                <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                  <span className="text-xs text-white/80">
                    Craft planks <span className="font-mono text-white/55">(1 Log → 4 Wood)</span>
                  </span>
                  <button
                    type="button"
                    disabled={logCount < 1}
                    onClick={() => engineRef.current?.craftPlanksFromLog()}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      logCount >= 1
                        ? 'bg-[#b28850] text-white hover:bg-[#c4975c]'
                        : 'cursor-not-allowed bg-white/8 text-white/35'
                    }`}
                  >
                    Craft ({logCount})
                  </button>
                </div>
              )}

              {/* Controls button & collapsible reference inside Settings */}
              <div className="border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setShowControls((prev) => !prev)}
                  aria-expanded={showControls}
                  className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/14"
                >
                  <span>Controls</span>
                  {showControls ? (
                    <ChevronUp className="h-4 w-4 text-white/75" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-white/75" aria-hidden="true" />
                  )}
                </button>

                {showControls && (
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-xl bg-black/30 p-3 text-[11px] text-white/80">
                    <span><kbd className="font-mono text-white">WASD</kbd> Move</span>
                    <span><kbd className="font-mono text-white">Mouse / Drag</kbd> Look</span>
                    <span><kbd className="font-mono text-white">Space</kbd> Jump</span>
                    <span><kbd className="font-mono text-white">Shift</kbd> Sprint</span>
                    <span><kbd className="font-mono text-white">C</kbd> Crouch / Descend (fly)</span>
                    <span><kbd className="font-mono text-white">Left Click</kbd> Attack / Mine</span>
                    <span><kbd className="font-mono text-white">Right Click</kbd> Place / Use / Sleep</span>
                    <span><kbd className="font-mono text-white">1–9 / Scroll</kbd> Slot</span>
                    <span><kbd className="font-mono text-white">Q</kbd> Drop 1 / Held</span>
                    <span><kbd className="font-mono text-white">Ctrl+Q</kbd> Drop Stack</span>
                    <span><kbd className="font-mono text-white">Tab</kbd> Inventory (2×2)</span>
                    <span><kbd className="font-mono text-white">V</kbd> Quick Planks</span>
                    <span><kbd className="font-mono text-white">R</kbd> Respawn</span>
                    <span><kbd className="font-mono text-white">P / Esc</kbd> Settings</span>
                    <span><kbd className="font-mono text-white">M</kbd> Mute</span>
                  </div>
                )}
              </div>

              {/* World seed input */}
              <form onSubmit={handleApplySeed} className="border-t border-white/10 pt-3">
                <label htmlFor="world-seed" className="block text-xs font-medium text-white/75">
                  World seed name
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="world-seed"
                    type="text"
                    value={seedInput}
                    onChange={(e) => setSeedInput(sanitizeSeedName(e.target.value))}
                    className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 font-mono text-xs text-white placeholder:font-sans placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                    placeholder="Alphanumeric seed name"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-white/14 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/22 whitespace-nowrap shrink-0"
                  >
                    Load
                  </button>
                </div>
                {seedInput && (
                  <p className="mt-1 font-mono text-[10px] text-white/50">
                    Seed ID: {nameToSeed(seedInput)}
                  </p>
                )}
              </form>

              <div className="mt-1 grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => engineRef.current?.resumeGame()}
                  className="rounded-xl bg-[#3c9d4a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#46ad55] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.respawn();
                    engineRef.current?.resumeGame();
                  }}
                  className="rounded-xl border border-white/15 bg-white/8 px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/14"
                >
                  Respawn
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setHomeSeedName('');
                    setActiveSeedName('');
                    setSeedInput('');
                    engineRef.current?.resetWorld();
                    engineRef.current?.resumeGame();
                  }}
                  className="text-white/75 underline-offset-4 hover:text-white hover:underline"
                >
                  Generate random seed
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.openMenu()}
                  className="text-white/75 underline-offset-4 hover:text-white hover:underline"
                >
                  Title screen
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Home Settings Modal (Account, Username, Avatar Color, Preferences) */}
      {hud.mode === 'menu' && showHomeSettings && !initError && (
        <HomeSettingsModal
          signedIn={Boolean(authUser)}
          email={authUser?.email ?? null}
          authBusy={authBusy}
          username={username}
          avatarColor={avatarColor}
          autoJump={hud.autoJump}
          soundEnabled={hud.soundEnabled}
          statusError={mpError}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onUsernameChange={handleUsernameChange}
          onSaveUsername={commitAccountUsername}
          onAvatarColorChange={handleAvatarColorChange}
          onAutoJumpChange={(enabled) => engineRef.current?.setAutoJump(enabled)}
          onToggleSound={() => engineRef.current?.toggleSound()}
          onClose={() => setShowHomeSettings(false)}
        />
      )}

      {/* Multiplayer Rooms Modal */}
      {showMultiplayer && !initError && (
        <MultiplayerModal
          signedIn={Boolean(authUser)}
          authBusy={authBusy}
          username={displayUsername}
          activeWorld={activeWorld}
          onlinePlayers={onlinePlayers}
          worlds={worlds}
          loadingWorlds={loadingWorlds}
          statusError={mpError}
          onSignIn={handleSignIn}
          onRefreshWorlds={refreshWorldsList}
          onJoinWorld={enterMultiplayerWorld}
          onJoinById={handleJoinById}
          onCreateWorld={handleCreateWorld}
          onLeaveWorld={handleLeaveWorld}
          onClose={() => setShowMultiplayer(false)}
        />
      )}
    </div>
  );
}
