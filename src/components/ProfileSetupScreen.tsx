import { useRef, useState, type FormEvent } from 'react';
import { Camera, Check } from 'lucide-react';
import { compressImageToDataUrl } from '../lib/utils';
import { AVATAR_MAX_DIMENSION, AVATAR_JPEG_QUALITY, MAX_AVATAR_DATA_URL_CHARS } from '../lib/constants';
import { Avatar } from './Avatar';
import { SparkLogo } from './SparkLogo';

interface ProfileSetupScreenProps {
  displayName: string;
  avatarUrl: string;
  email: string;
  onComplete: (profile: { username: string; avatarUrl?: string; bio?: string; description?: string }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function ProfileSetupScreen({
  displayName,
  avatarUrl,
  email,
  onComplete,
  onSignOut,
}: ProfileSetupScreenProps) {
  const [username, setUsername] = useState(displayName.trim());
  const [bio, setBio] = useState('');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState(avatarUrl);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const photoRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = username.trim();
    if (!clean) {
      setError('Username is required.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onComplete({ username: clean, avatarUrl: photo || undefined, bio: bio.trim(), description: description.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePhoto = async (file?: File) => {
    if (!file) return;
    try {
      const result = await compressImageToDataUrl(file, AVATAR_MAX_DIMENSION, AVATAR_JPEG_QUALITY, MAX_AVATAR_DATA_URL_CHARS);
      setPhoto(result.dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load photo.');
    }
  };

  return (
    <div className="flex min-h-dvh w-full flex-col justify-between bg-[var(--spark-bg)] px-5 py-8 text-[#E9EDEF]">
      <div className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-[420px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 backdrop-blur-xl">
          <div className="mb-6 flex flex-col items-center text-center">
            <SparkLogo size="md" className="mb-3" />
            <h1 className="text-xl font-bold text-[var(--text-primary)]">Set up your profile</h1>
            <p className="mt-1 text-sm text-[var(--spark-muted)]">This only takes a moment.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="h-[76px] w-[76px] rounded-full p-[2px]" style={{ background: 'var(--accent-gradient)' }}>
                <div className="h-full w-full rounded-full border-2 border-[var(--bg-app)]">
                  <Avatar name={username || displayName || email} color="#4A3F55" src={photo} size="xl" className="h-full w-full" />
                </div>
              </div>
              <div>
                <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={(e) => void handlePhoto(e.target.files?.[0])} />
                <button type="button" onClick={() => photoRef.current?.click()} className="flex h-9 items-center gap-2 rounded-lg border border-[var(--spark-border)] bg-[var(--spark-surface)] px-3 text-sm text-white">
                  <Camera className="h-4 w-4" /> Upload photo
                </button>
                <button type="button" onClick={() => setPhoto('')} className="mt-1 rounded-full bg-[var(--bg-surface-hover)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]">Skip</button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--spark-muted)]">Username <span className="text-[#F87171]">*</span></label>
              <input
                type="text"
                autoFocus
                value={username}
                onChange={(e) => { setUsername(e.target.value); setError(''); }}
                maxLength={32}
                placeholder="Your name"
                className="h-[36px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-2)] focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--spark-muted)]">Bio</label>
                <button type="button" onClick={() => setBio('')} className="rounded-full bg-[var(--bg-surface-hover)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]">Skip</button>
              </div>
              <input value={bio} onChange={(e) => setBio(e.target.value)} maxLength={120} placeholder="One-line bio" className="h-[36px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-2)] focus:outline-none" />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--spark-muted)]">About</label>
                <button type="button" onClick={() => setDescription('')} className="rounded-full bg-[var(--bg-surface-hover)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]">Skip</button>
              </div>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} rows={3} placeholder="Tell people about yourself" className="w-full resize-none rounded-xl border border-[var(--spark-border)] bg-[#0E1117] px-3.5 py-2.5 text-sm text-white focus:border-[var(--spark-accent)] focus:outline-none" />
            </div>

            {error && (
              <p className="rounded-xl border border-[#5C262E] bg-[#291216] px-3 py-2 text-[0.8125rem] text-[#FCA5A5]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!username.trim() || submitting}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--spark-accent)] text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              {submitting ? 'Saving…' : <><Check className="h-4 w-4" /> Finish Setup</>}
            </button>
          </form>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="mt-4 w-full text-center text-[0.8125rem] text-[#8696A0] hover:text-white"
          >
            Sign out
          </button>
        </div>
      </div>

    </div>
  );
}
