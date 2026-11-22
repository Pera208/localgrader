import React, { useEffect } from 'react';
import { Check, Volume2, VolumeX, X } from 'lucide-react';
import { THEME_OPTIONS, type ThemeId } from '../utils/theme';

interface SettingsModalProps {
  open: boolean;
  soundEnabled: boolean;
  theme: ThemeId;
  onToggleSound: () => void;
  onTestSound: () => void;
  onSelectTheme: (theme: ThemeId) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  soundEnabled,
  theme,
  onToggleSound,
  onTestSound,
  onSelectTheme,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-tx-primary/[0.12] bg-bg-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-tx-primary/[0.08] px-5 py-3.5">
          <h2
            id="settings-modal-title"
            className="text-[14px] font-medium tracking-[-0.01em] text-tx-primary"
          >
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-7 w-7 items-center justify-center rounded-md text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Body */}
        <div className="divide-y divide-tx-primary/[0.08]">
          {/* Audio section */}
          <div className="px-5 py-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px] font-medium text-tx-primary">
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-tx-muted" strokeWidth={1.5} />
                  )}
                  <span>Sound effects</span>
                </div>
                <p className="mt-0.5 text-[12px] text-tx-muted">
                  Switch ticks, grade triggers, and verdict cues
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {soundEnabled && (
                  <button
                    type="button"
                    onClick={onTestSound}
                    className="rounded-md border border-tx-primary/[0.08] bg-bg-elevated px-2 py-1 text-[11px] font-medium text-tx-secondary transition-colors hover:bg-bg-hover hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40"
                  >
                    Test
                  </button>
                )}

                <button
                  type="button"
                  role="switch"
                  aria-checked={soundEnabled}
                  aria-label="Toggle sound effects"
                  onClick={onToggleSound}
                  className={`relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40 ${
                    soundEnabled
                      ? 'border-accent/40 bg-accent/25'
                      : 'border-tx-primary/[0.1] bg-bg-base'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 rounded-full transition-transform ${
                      soundEnabled
                        ? 'translate-x-[20px] bg-accent'
                        : 'translate-x-[3px] bg-tx-muted'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Theme section */}
          <div className="px-5 py-4">
            <div className="mb-3">
              <div className="text-[13px] font-medium text-tx-primary">Theme</div>
              <p className="mt-0.5 text-[12px] text-tx-muted">
                Color palette for workspace, code, and verdicts
              </p>
            </div>

            <div role="radiogroup" aria-label="Color theme" className="space-y-1.5">
              {THEME_OPTIONS.map((option) => {
                const isSelected = theme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onSelectTheme(option.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40 ${
                      isSelected
                        ? 'border-accent/40 bg-bg-elevated text-tx-primary'
                        : 'border-tx-primary/[0.06] bg-bg-base/70 text-tx-secondary hover:border-tx-primary/[0.12] hover:bg-bg-elevated/60 hover:text-tx-primary'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-medium text-tx-primary">
                          {option.name}
                        </span>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 text-accent" strokeWidth={2} />
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-tx-muted">{option.subtitle}</div>
                    </div>

                    {/* 4-bar theme palette preview */}
                    <div
                      aria-hidden="true"
                      className="flex shrink-0 items-center gap-1 rounded-md border border-tx-primary/[0.1] bg-black/25 p-1"
                    >
                      {option.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="h-3.5 w-3 rounded-[3px] ring-1 ring-inset ring-white/10"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quiet footer shortcut hint */}
        <div className="flex items-center justify-between border-t border-tx-primary/[0.06] bg-bg-base px-5 py-2 text-[11px] text-tx-muted">
          <span>Preferences save locally</span>
          <span className="font-mono">⌘, toggle</span>
        </div>
      </div>
    </div>
  );
};
