interface UserSuggestion {
  id: string;
  username: string;
  pointsBalance?: number;
}

interface UserSuggestionsProps {
  suggestions: UserSuggestion[];
  onSelect: (user: UserSuggestion) => void;
  isMobile?: boolean;
}

export function UserSuggestions({ suggestions, onSelect, isMobile = false }: UserSuggestionsProps) {
  if (suggestions.length === 0) return null;

  if (isMobile) {
    return (
      <div className="mt-2 border border-white/15 rounded-2xl bg-black/20 backdrop-blur-sm max-h-40 overflow-y-auto"
        style={{
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
        }}
      >
        {suggestions.map(user => (
          <button
            key={user.id}
            type="button"
            onClick={() => onSelect(user)}
            className="w-full text-left px-4 py-3 text-sm text-white hover:bg-white/10 flex justify-between items-center transition-colors"
          >
            <span>@{user.username}</span>
            {typeof user.pointsBalance === 'number' && (
              <span className="text-xs text-white/60">
                {user.pointsBalance} pts
              </span>
            )}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-1 border border-[var(--border-color)] rounded-md bg-[var(--card-bg)] max-h-40 overflow-y-auto">
      {suggestions.map(user => (
        <button
          key={user.id}
          type="button"
          onClick={() => onSelect(user)}
          className="w-full text-left px-3 py-2 text-sm hover:bg-[var(--background)] flex justify-between items-center"
        >
          <span>@{user.username}</span>
          {typeof user.pointsBalance === 'number' && (
            <span className="text-xs text-[var(--text-secondary)]">
              {user.pointsBalance} pts
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
