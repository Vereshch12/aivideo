import { useState, useEffect } from 'react';
import { usersService } from '@/entities/user';

interface UserSuggestion {
  id: string;
  username: string;
  pointsBalance?: number;
}

export function useUserSuggestions(
  username: string,
  isEnabled: boolean,
  selectedUsername: string | null
) {
  const [suggestions, setSuggestions] = useState<UserSuggestion[]>([]);

  useEffect(() => {
    if (!isEnabled) {
      setSuggestions([]);
      return;
    }

    const q = username.trim();
    if (q.length < 1) {
      setSuggestions([]);
      return;
    }

    // Если пользователь явно выбрал подсказку и значение не изменилось, не перезапрашиваем
    if (selectedUsername && q.toLowerCase() === selectedUsername.toLowerCase()) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timeout = setTimeout(async () => {
      try {
        const res = await usersService.searchUsers(q, 5);
        if (!cancelled && res.success && res.users) {
          setSuggestions(
            res.users.map(u => ({
              id: u.id,
              username: u.username,
              pointsBalance: u.pointsBalance,
            }))
          );
        }
      } catch (e) {
        if (!cancelled) {
          setSuggestions([]);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [username, isEnabled, selectedUsername]);

  return suggestions;
}
