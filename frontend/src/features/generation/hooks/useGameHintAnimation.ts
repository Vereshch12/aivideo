import { useState, useRef } from 'react';
import { GAME_HINT_TEXT_FULL, GAME_HINT_DELAY, TYPING_SPEED } from '../constants';

/**
 * Hook for managing game hint animation
 * Arrow GIF functionality removed - only text hint remains
 */
export function useGameHintAnimation() {
  const [gameHintText, setGameHintText] = useState('');
  const gameHintIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const startAnimation = () => {
    setTimeout(() => {
      let hintCharIndex = 0;
      gameHintIntervalRef.current = setInterval(() => {
        if (hintCharIndex < GAME_HINT_TEXT_FULL.length) {
          setGameHintText(GAME_HINT_TEXT_FULL.slice(0, hintCharIndex + 1));
          hintCharIndex++;
        } else {
          if (gameHintIntervalRef.current) {
            clearInterval(gameHintIntervalRef.current);
          }
        }
      }, TYPING_SPEED);
    }, GAME_HINT_DELAY);
  };

  const stopAnimation = () => {
    if (gameHintIntervalRef.current) {
      clearInterval(gameHintIntervalRef.current);
      gameHintIntervalRef.current = null;
    }
    setGameHintText('');
  };

  const resetAnimation = () => {
    setGameHintText(GAME_HINT_TEXT_FULL);
  };

  return {
    gameHintText,
    showArrow: false, // Always false - arrow removed
    gifKey: 0, // Deprecated
    isGifAnimating: false, // Deprecated
    startAnimation,
    stopAnimation,
    resetAnimation,
  };
}
