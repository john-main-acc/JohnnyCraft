import { FormEvent, useState } from 'react';
import { Globe, Lock, LogIn, Plus, Users, X } from 'lucide-react';
import { sanitizeWorldId, WorldRoom } from '../firebase/multiplayerService';
import { PlayMode } from '../voxel/constants';
import { nameToSeed, sanitizeSeedName } from '../voxel/noise';

interface MultiplayerModalProps {
  signedIn: boolean;
  authBusy: boolean;
  username: string;
  activeWorld: WorldRoom | null;
  onlinePlayers: Array<{ uid: string; username: string; color: string }>;
  worlds: WorldRoom[];
  loadingWorlds: boolean;
  statusError: string | null;
  onSignIn: () => void;
  onRefreshWorlds: () => void;
  onJoinWorld: (world: WorldRoom) => void;
  onJoinById: (worldId: string) => void;
  onCreateWorld: (params: {
    id: string;
    name: string;
    seed: number;
    playMode: PlayMode;
    isPublic: boolean;
  }) => void;
  onLeaveWorld: () => void;
  onClose: () => void;
}

export function MultiplayerModal({
  signedIn,
  authBusy,
  username,
  activeWorld,
  onlinePlayers,
  worlds,
  loadingWorlds,
  statusError,
  onSignIn,
  onRefreshWorlds,
  onJoinWorld,
  onJoinById,
  onCreateWorld,
  onLeaveWorld,
  onClose,
}: MultiplayerModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSeedName, setNewSeedName] = useState('');
  const [newMode, setNewMode] = useState<PlayMode>('survival');
  const [newPublic, setNewPublic] = useState(true);

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeWorldId(joinCode);
    if (!cleaned) return;
    onJoinById(cleaned);
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    const name = newName.trim().slice(0, 32) || `${username}'s World`;
    const id = sanitizeWorldId(`${name}-${Math.floor(100 + Math.random() * 899)}`);
    const cleanSeedName = sanitizeSeedName(newSeedName);
    const seed = cleanSeedName ? nameToSeed(cleanSeedName) : Math.floor(Math.random() * 999999);
    onCreateWorld({
      id,
      name,
      seed,
      playMode: newMode,
      isPublic: newPublic,
    });
    setShowCreate(false);
    setNewName('');
    setNewSeedName('');
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0b131e]/60 p-4"
      onClick={onClose}
    >
      <div
        className="animate-fade-up flex max-h-[88vh] w-full max-w-lg flex-col gap-4 overflow-y-auto border-2 border-[#0e1014]/95 bg-[#1c2129]/96 p-5 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#7ed98b]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold tracking-tight">Multiplayer</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center border border-white/15 bg-white/8 text-white/80 hover:bg-white/18 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {statusError && (
          <div className="border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs text-red-100">
            {statusError}
          </div>
        )}

        {!signedIn ? (
          <div className="flex flex-col items-center gap-3 border border-white/10 bg-[#10141a]/80 p-6 text-center">
            <p className="text-sm text-white/85">
              Sign in with Google to link your username to your account and join shared worlds.
            </p>
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignIn}
              className="flex items-center gap-2 bg-[#3c9d4a] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#46ad55] disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Active room banner */}
            {activeWorld && (
              <div className="flex flex-col gap-2 border border-[#3c9d4a]/45 bg-[#19301e]/55 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#a7ebb1]">Connected</div>
                    <div className="text-sm font-bold text-white">{activeWorld.name}</div>
                    <div className="font-mono text-[11px] text-white/65">
                      Code: {activeWorld.id} · Seed {activeWorld.seed} · {activeWorld.playMode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onLeaveWorld}
                    className="border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                  >
                    Leave
                  </button>
                </div>

                {/* Online player list */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="inline-flex items-center gap-1.5 border border-white/15 bg-black/30 px-2 py-0.5 text-[11px] text-white/90">
                    <span className="h-2 w-2 rounded-full bg-[#3fa34d]" aria-hidden="true" />
                    {username} (you)
                  </span>
                  {onlinePlayers.map((p) => (
                    <span
                      key={p.uid}
                      className="inline-flex items-center gap-1.5 border border-white/15 bg-black/30 px-2 py-0.5 text-[11px] text-white/90"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: p.color }}
                        aria-hidden="true"
                      />
                      {p.username}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Join by room code */}
            <form onSubmit={handleJoinSubmit} className="flex gap-2">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Enter world code (e.g. johnnycraft-main)"
                className="w-full border border-white/15 bg-[#10141a]/80 px-3 py-2 font-mono text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 bg-white/14 px-4 py-2 text-xs font-semibold text-white hover:bg-white/22"
              >
                Join
              </button>
            </form>

            {/* Accessible worlds list */}
            <div className="flex flex-col gap-1.5 border border-white/10 bg-[#10141a]/75 p-2.5">
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="text-[11px] font-medium text-white/65">Worlds</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onRefreshWorlds}
                    className="text-[11px] text-white/65 hover:text-white"
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreate((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8be397] hover:text-[#aff0b8]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    New
                  </button>
                </div>
              </div>

              {showCreate && (
                <form
                  onSubmit={handleCreateSubmit}
                  className="mb-2 flex flex-col gap-2 border border-white/12 bg-[#1c2129] p-2.5"
                >
                  <input
                    type="text"
                    maxLength={32}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="World name"
                    className="border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newSeedName}
                      onChange={(e) => setNewSeedName(sanitizeSeedName(e.target.value))}
                      placeholder="Seed name (optional)"
                      aria-label="Seed name (alphanumeric)"
                      className="min-w-0 flex-1 border border-white/15 bg-black/30 px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
                    />
                    <select
                      value={newMode}
                      onChange={(e) => setNewMode(e.target.value as PlayMode)}
                      className="border border-white/15 bg-[#10141a] px-2 py-1.5 text-xs text-white focus:outline-none"
                    >
                      <option value="survival">Survival</option>
                      <option value="creative">Creative</option>
                    </select>
                    <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-white/80">
                      <input
                        type="checkbox"
                        checked={newPublic}
                        onChange={(e) => setNewPublic(e.target.checked)}
                      />
                      Public
                    </label>
                  </div>
                  {newSeedName && (
                    <div className="font-mono text-[10px] text-white/55">
                      Seed ID: {nameToSeed(newSeedName)}
                    </div>
                  )}
                  <button
                    type="submit"
                    className="bg-[#3c9d4a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#46ad55]"
                  >
                    Create &amp; Join
                  </button>
                </form>
              )}

              {loadingWorlds ? (
                <div className="py-4 text-center text-xs text-white/55">Loading worlds...</div>
              ) : worlds.length === 0 ? (
                <div className="py-4 text-center text-xs text-white/55">
                  No worlds yet. Create one or join by code above.
                </div>
              ) : (
                <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                  {worlds.map((w) => {
                    const isActive = activeWorld?.id === w.id;
                    return (
                      <div
                        key={w.id}
                        className={`flex items-center justify-between gap-2 border px-2.5 py-2 ${
                          isActive
                            ? 'border-[#3c9d4a]/50 bg-[#19301e]/40'
                            : 'border-white/8 bg-[#181d24] hover:border-white/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                            {w.isPublic ? (
                              <Globe className="h-3 w-3 shrink-0 text-white/55" aria-hidden="true" />
                            ) : (
                              <Lock className="h-3 w-3 shrink-0 text-white/55" aria-hidden="true" />
                            )}
                            <span className="truncate">{w.name}</span>
                          </div>
                          <div className="truncate font-mono text-[10px] text-white/55">
                            {w.id} · Seed {w.seed} · {w.playMode}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isActive}
                          onClick={() => onJoinWorld(w)}
                          className={`shrink-0 px-3 py-1 text-xs font-semibold ${
                            isActive
                              ? 'cursor-default text-[#a7ebb1]'
                              : 'bg-white/12 text-white hover:bg-white/22'
                          }`}
                        >
                          {isActive ? 'Joined' : 'Join'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
