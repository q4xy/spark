import { X } from 'lucide-react';
import type { PresenceRecord } from '../lib/types';
import { isPresenceOnline, normalizeEmail } from '../lib/utils';
import { AddFriendSearch } from './AddFriendSearch';
import { Avatar } from './Avatar';

interface NewChatModalProps {
  myEmail: string;
  isSandbox: boolean;
  presenceMap: Record<string, PresenceRecord>;
  onClose: () => void;
  onStartChat: (email: string, name?: string) => Promise<void>;
}

export function NewChatModal({
  myEmail,
  isSandbox,
  presenceMap,
  onClose,
  onStartChat,
}: NewChatModalProps) {
  const me = normalizeEmail(myEmail);
  const contacts = Object.values(presenceMap)
    .filter((p) => normalizeEmail(p.email) !== me)
    .sort((a, b) => Number(isPresenceOnline(b)) - Number(isPresenceOnline(a)));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-[#262626] bg-[#0D0D0D] p-5 sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[1rem] font-bold text-white">New message</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#A8A8A8] hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <AddFriendSearch
          myEmail={myEmail}
          isSandbox={isSandbox}
          autoFocus
          placeholder="Search friend by name…"
          onSelectUser={async (user) => {
            await onStartChat(user.email, user.displayName);
            onClose();
          }}
        />

        {contacts.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 text-[0.72rem] font-semibold tracking-wider text-[#737373] uppercase">
              Suggested
            </p>
            <ul className="max-h-56 space-y-0.5 overflow-y-auto">
              {contacts.map((person) => (
                <li key={person.email}>
                  <button
                    type="button"
                    onClick={() => {
                      void onStartChat(person.email, person.displayName);
                      onClose();
                    }}
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-[#1C1C1E]"
                  >
                    <Avatar
                      name={person.displayName}
                      color={person.avatarColor}
                      src={person.avatarUrl}
                      size="sm"
                      online={isPresenceOnline(person)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.875rem] font-semibold text-white">
                        {person.displayName}
                      </p>
                      <p className="truncate text-[0.75rem] text-[#A8A8A8]">
                        {person.username || person.email}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
