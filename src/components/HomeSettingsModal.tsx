import { useEffect, useState } from 'react';
import { Check, LogIn, LogOut, Settings, X } from 'lucide-react';
import { AVATAR_PALETTE, MAX_USERNAME_LEN } from '../firebase/authService';
import { PlayMode } from '../voxel/constants';

interface HomeSettingsModalProps {
  signedIn: boolean;
  email: string | null;
  authBusy: boolean;
  username: string;
  avatarColor: string;
  playMode: PlayMode;
  autoJump: boolean;
  soundEnabled: boolean;
  statusError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onUsernameChange: (raw: string) => void;
  onSaveUsername: (raw: string) => Promise<void>;
  onAvatarColorChange: (color: string) => void;
  onPlayModeChange: (mode: PlayMode) => void;
  onAutoJumpChange: (enabled: boolean) => void;
  onToggleSound: () => void;
  onClose: () => void;
}

export function HomeSettingsModal({
  signedIn,
  email,
  authBusy,
  username,
  avatarColor,
  playMode,
  autoJump,
  soundEnabled,
  statusError,
  onSignIn,
  onSignOut,
  onUsernameChange,
  onSaveUsername,
  onAvatarColorChange,
  onPlayModeChange,
  onAutoJumpChange,
  onToggleSound,
  onClose,
}: HomeSettingsModalProps) {
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleCommitName = async () => {
    await onSaveUsername(username);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0b131e]/65 p-4"
      onClick={onClose}
    >
      <div
        className="animate-fade-up max-h-[88vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/15 bg-[#10161e]/96 p-6 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-settings-title"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-white/85" aria-hidden="true" />
            <h2 id="home-settings-title" className="font-display text-xl font-bold tracking-tight">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white/80 transition-colors hover:bg-white/16 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {statusError && (
          <div className="mt-4 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs text-red-100">
            {statusError}
          </div>
        )}

        {/* Account section */}
        <div className="mt-5 flex flex-col gap-3">
          <h3 className="text-[11px] font-semibold tracking-wider text-white/50 uppercase">
            Account
          </h3>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white">
                {signedIn ? 'Signed in' : 'Guest profile'}
              </div>
              <div className="truncate text-[11px] text-white/60">
                {signedIn && email ? email : 'Sign in to link your username and play multiplayer.'}
              </div>
            </div>
            {signedIn ? (
              <button
                type="button"
                onClick={onSignOut}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/18 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignIn}
                className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[#3c9d4a] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#46ad55] disabled:opacity-60 whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{authBusy ? 'Signing in...' : 'Sign in'}</span>
              </button>
            )}
          </div>

          {/* Linked Username */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="home-settings-username" className="text-xs font-medium text-white/85">
                Username{signedIn ? ' (linked to account)' : ''}
              </label>
              {savedNotice && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8be397]">
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Saved
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                id="home-settings-username"
                type="text"
                maxLength={MAX_USERNAME_LEN}
                value={username}
                onChange={(e) => onUsernameChange(e.target.value)}
                onBlur={() => {
                  void handleCommitName();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Player"
                className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-xs font-medium text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  void handleCommitName();
                }}
                className="shrink-0 rounded-lg bg-white/14 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/22 whitespace-nowrap"
              >
                Save
              </button>
            </div>
          </div>

          {/* Avatar Color Swatches */}
          <div className="flex flex-col gap-2 pt-1">
            <span className="text-xs font-medium text-white/85">Avatar color</span>
            <div className="flex flex-wrap items-center gap-2">
              {AVATAR_PALETTE.map((color) => {
                const selected = avatarColor.toLowerCase() === color.toLowerCase();
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => onAvatarColorChange(color)}
                    aria-label={`Choose avatar color ${color}`}
                    aria-pressed={selected}
                    className={`h-7 w-7 rounded-lg transition-transform hover:scale-105 ${
                      selected
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#10161e]'
                        : 'border border-white/15'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Game preferences section */}
        <div className="mt-5 flex flex-col gap-3 border-t border-white/10 pt-4">
          <h3 className="text-[11px] font-semibold tracking-wider text-white/50 uppercase">
            Game Preferences
          </h3>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-white/85">Default mode</span>
            <div className="flex items-center gap-1 rounded-lg border border-white/12 bg-black/30 p-0.5">
              {(['survival', 'creative'] as const).map((m) => {
                const active = playMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onPlayModeChange(m)}
                    aria-pressed={active}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#10161e]'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-white/85">Auto-jump</span>
            <button
              type="button"
              onClick={() => onAutoJumpChange(!autoJump)}
              aria-pressed={autoJump}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                autoJump
                  ? 'border-[#3c9d4a]/60 bg-[#3c9d4a]/25 text-[#a7ebb1]'
                  : 'border-white/15 bg-white/6 text-white/70 hover:text-white'
              }`}
            >
              {autoJump ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-white/85">Sound</span>
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                soundEnabled
                  ? 'border-white/25 bg-white/12 text-white'
                  : 'border-white/15 bg-white/6 text-white/65 hover:text-white'
              }`}
            >
              {soundEnabled ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-[#3c9d4a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#46ad55]"
        >
          Done
        </button>
      </div>
    </div>
  );
}
