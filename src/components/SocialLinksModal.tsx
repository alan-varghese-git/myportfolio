import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, Copy, LogIn, LogOut, X } from 'lucide-react';
import type { SocialLinks } from '../data/portfolioData';
import { signInWithGoogle, signOutUser } from '../lib/firebase';
import { BLUEPRINT_LIMITS, normalizeOptionalUrl } from '../lib/portfolioService';

interface SocialLinksModalProps {
  open: boolean;
  focusField?: keyof SocialLinks | null;
  contactEmail: string;
  links: SocialLinks;
  user: User | null;
  isAdmin: boolean;
  onSave: (next: SocialLinks) => Promise<void>;
  onClose: () => void;
}

export function SocialLinksModal({
  open,
  focusField,
  contactEmail,
  links,
  user,
  isAdmin,
  onSave,
  onClose,
}: SocialLinksModalProps) {
  const [draft, setDraft] = useState<SocialLinks>(links);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(links);
      setCopied(false);
      setErrorMsg(null);
    }
  }, [open, links]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      const normalized: SocialLinks = {
        linkedin: normalizeOptionalUrl(draft.linkedin),
        github: normalizeOptionalUrl(draft.github),
        instagram: normalizeOptionalUrl(draft.instagram),
      };
      await onSave(normalized);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save links.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignIn = async () => {
    setErrorMsg(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    try {
      await signOutUser();
    } catch {
      // Ignore sign-out errors
    }
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(contactEmail);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="social-links-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[85dvh] overflow-y-auto overscroll-contain rounded-xl border p-5 sm:p-6 text-left"
        style={{
          background: 'var(--panel)',
          borderColor: 'var(--panel-border)',
          color: 'var(--fg)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="social-links-title"
              className="text-base font-semibold"
              style={{ color: 'var(--strong)' }}
            >
              Profile Links
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--mut)' }}>
              {isAdmin
                ? 'Signed in as admin. Saved links sync live to Firestore for all visitors.'
                : 'This link is not set yet. Sign in with the admin Google account to publish links.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile links"
            className="p-1.5 rounded-md opacity-70 hover:opacity-100"
            style={{ color: 'var(--strong)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <p
            className="mt-3 text-xs rounded-lg border px-3 py-2"
            style={{
              borderColor: 'rgba(255, 70, 70, 0.35)',
              color: '#ff6b6b',
              background: 'rgba(255, 70, 70, 0.08)',
            }}
          >
            {errorMsg}
          </p>
        )}

        {isAdmin ? (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            {(['linkedin', 'github', 'instagram'] as const).map((key) => {
              const label =
                key === 'linkedin' ? 'LinkedIn' : key === 'github' ? 'GitHub' : 'Instagram';
              const placeholder =
                key === 'linkedin'
                  ? 'https://linkedin.com/in/your-handle'
                  : key === 'github'
                    ? 'https://github.com/your-handle'
                    : 'https://instagram.com/your-handle';
              return (
                <label key={key} className="block">
                  <span className="block text-xs mb-1" style={{ color: 'var(--soft)' }}>
                    {label}
                  </span>
                  <input
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={BLUEPRINT_LIMITS.urlMax}
                    autoFocus={focusField === key}
                    value={draft[key]}
                    onChange={(e) => setDraft((prev) => ({ ...prev, [key]: e.target.value }))}
                    placeholder={placeholder}
                    className="w-full rounded-lg border px-3 py-2.5 sm:py-2 text-base sm:text-xs bg-transparent focus:outline-none"
                    style={{
                      borderColor: 'var(--line)',
                      color: 'var(--strong)',
                    }}
                  />
                </label>
              );
            })}

            <div
              className="pt-3 mt-4 border-t flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: 'var(--line)' }}
            >
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 text-xs transition-opacity hover:opacity-100 opacity-75 whitespace-nowrap shrink-0"
                style={{ color: 'var(--mut)' }}
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 text-xs rounded-lg border whitespace-nowrap shrink-0"
                  style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 disabled:opacity-50"
                  style={{ background: 'var(--strong)', color: 'var(--bg)' }}
                >
                  {saving ? 'Saving...' : 'Save links'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            {user && (
              <p className="text-xs" style={{ color: 'var(--faint)' }}>
                Signed in as {user.email} (read-only).
              </p>
            )}
            <div
              className="pt-3 border-t flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: 'var(--line)' }}
            >
              <button
                type="button"
                onClick={handleCopyEmail}
                className="inline-flex items-center gap-1.5 text-xs transition-opacity hover:opacity-100 opacity-80 whitespace-nowrap shrink-0"
                style={{ color: 'var(--soft)' }}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Email copied' : 'Copy email'}
              </button>

              <div className="flex items-center gap-2">
                {user ? (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border whitespace-nowrap shrink-0"
                    style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={authLoading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 disabled:opacity-50"
                    style={{ background: 'var(--strong)', color: 'var(--bg)' }}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    {authLoading ? 'Signing in...' : 'Admin sign in'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
