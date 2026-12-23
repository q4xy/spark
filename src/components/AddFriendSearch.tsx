import { useEffect, useState } from 'react';
import { MessageCircle, Search, X } from 'lucide-react';
import { SANDBOX_USERS } from '../data/sandboxData';
import type { RegisteredUserLog } from '../lib/types';
import { getAvatarColor, normalizeEmail } from '../lib/utils';
import { searchUsersByDisplayNameOrEmail } from '../services/users';
import { Avatar } from './Avatar';

interface AddFriendSearchProps {
  myEmail: string;
  isSandbox: boolean;
  onSelectUser: (user: { email: string; displayName: string; username: string; photoURL?: string }) => Promise<void>;
  autoFocus?: boolean;
  placeholder?: string;
}

export function AddFriendSearch({
  myEmail,
  isSandbox,
  onSelectUser,
  autoFocus = false,
  placeholder = 'Search name to add friend',
}: AddFriendSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RegisteredUserLog[]>([]);
  const [loading, setLoading] = useState(false);

  const searchText = query.trim().toLowerCase();

  useEffect(() => {
    if (!searchText) {
      setResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        if (isSandbox) {
          const me = normalizeEmail(myEmail);
          const filtered = SANDBOX_USERS.filter(
            (u) =>
              u.email !== me &&
              (u.username.toLowerCase().includes(searchText) ||
                u.displayName.toLowerCase().includes(searchText) ||
                u.email.toLowerCase().includes(searchText))
          );
          if (!cancelled) setResults(filtered);
        } else {
          const found = await searchUsersByDisplayNameOrEmail(searchText, myEmail);
          if (!cancelled) setResults(found);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchText, myEmail, isSandbox]);

  return (
    <div className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#737373]" />
        <input
          type="text"
          autoFocus={autoFocus}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="h-[34px] w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-8 pl-9 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-2)] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults([]);
            }}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#737373] hover:text-white"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {searchText && (
        <div className="mt-2 max-h-60 overflow-y-auto rounded-xl border border-[#222E35] bg-[#182229]">
          {loading ? (
            <p className="px-3.5 py-3 text-[0.8rem] text-[#737373]">Searching {searchText}…</p>
          ) : results.length === 0 ? (
            <p className="px-3.5 py-3 text-[0.8rem] text-[#737373]">
              No user found matching {searchText}.
            </p>
          ) : (
            <ul className="divide-y divide-[#1C1C1E]">
              {results.map((u) => (
                <li key={u.uid} className="flex items-center gap-2.5 px-3 py-2.5">
                  <Avatar
                    name={u.displayName}
                    color={getAvatarColor(u.email)}
                    src={u.photoURL}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.875rem] font-semibold text-white">
                      {u.displayName}
                    </p>
                    <p className="truncate text-[0.75rem] text-[#A8A8A8]">{u.username}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await onSelectUser(u);
                      setQuery('');
                      setResults([]);
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#0095F6] px-3 text-[0.78rem] font-semibold text-white hover:opacity-90"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Message
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
