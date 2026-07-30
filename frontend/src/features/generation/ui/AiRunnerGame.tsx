import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';

type GameState = 'idle' | 'running' | 'gameover';

interface AiRunnerGameProps {
  onClose: () => void;
}

// раннер в стиле динозаврика
export function AiRunnerGame({ onClose }: AiRunnerGameProps) {
  const { t } = useTranslation();
  const [gameState, setGameState] = useState<GameState>('idle');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [isJumping, setIsJumping] = useState(false);
  const [obstacleX, setObstacleX] = useState(100);
  const [isPaused, setIsPaused] = useState(false);
  const [bgOffset, setBgOffset] = useState(0);
  const gameLoopRef = useRef<number | null>(null);
  const speedRef = useRef(1);
  const obstacleXRef = useRef(100);
  const highScoreRef = useRef(0);

  useEffect(() => {
    const savedHighScore = localStorage.getItem('aiRunnerHighScore');
    if (savedHighScore) {
      const score = parseInt(savedHighScore, 10);
      setHighScore(score);
      highScoreRef.current = score;
    }
  }, []);

  useEffect(() => {
    if (gameState !== 'running' || isPaused) return;

    const loop = () => {
      if (isPaused) return;

      setObstacleX(prev => {
        const next = prev - speedRef.current;
        obstacleXRef.current = next; // Update ref for collision detection

        if (next < -10) {
          // Only increment score once when obstacle passes
          setScore(s => {
            const newScore = s + 1;

            if (newScore > 0 && newScore % 5 === 0) {
              speedRef.current = Math.min(speedRef.current + 0.2, 6);
            }
            if (newScore > highScoreRef.current) {
              highScoreRef.current = newScore;
              setHighScore(newScore);
              localStorage.setItem('aiRunnerHighScore', newScore.toString());
            }
            return newScore;
          });
          obstacleXRef.current = 100;
          return 100;
        }
        return next;
      });

      // Animate background
      setBgOffset(prev => (prev + 0.5) % 100);

      gameLoopRef.current = requestAnimationFrame(loop);
    };

    gameLoopRef.current = requestAnimationFrame(loop);

    return () => {
      if (gameLoopRef.current !== null) {
        cancelAnimationFrame(gameLoopRef.current);
      }
    };
  }, [gameState, isPaused]);

  const [runnerY, setRunnerY] = useState(0);
  const velocityRef = useRef(0);
  const gravityLoopRef = useRef<number | null>(null);
  const runnerYRef = useRef(0);

  useEffect(() => {
    if (gameState !== 'running' || isPaused) {
      if (gravityLoopRef.current !== null) {
        cancelAnimationFrame(gravityLoopRef.current);
        gravityLoopRef.current = null;
      }
      return;
    }

    const gravityLoop = () => {
      if (isPaused) return;

      setRunnerY(prev => {
        const next = prev + velocityRef.current;
        runnerYRef.current = next;
        // Ground
        if (next >= 0) {
          velocityRef.current = 0;
          runnerYRef.current = 0;
          setIsJumping(false);
          return 0;
        }
        velocityRef.current += 0.4;
        return next;
      });

      // Check collisions using ref to avoid state updates
      const currentObstacleX = obstacleXRef.current;
      const runnerLeftPercent = 4;
      const runnerRightPercent = 14;
      const obstacleLeftPercent = currentObstacleX;
      const obstacleRightPercent = currentObstacleX + 4;

      const xOverlap = runnerRightPercent > obstacleLeftPercent && runnerLeftPercent < obstacleRightPercent;
      const yOverlap = runnerYRef.current >= -35;

      if (xOverlap && yOverlap) {
        setGameState('gameover');
      }

      if (gameState === 'running' && !isPaused) {
        gravityLoopRef.current = requestAnimationFrame(gravityLoop);
      }
    };

    gravityLoopRef.current = requestAnimationFrame(gravityLoop);

    return () => {
      if (gravityLoopRef.current !== null) {
        cancelAnimationFrame(gravityLoopRef.current);
        gravityLoopRef.current = null;
      }
    };
  }, [gameState, runnerY, isPaused]);

  const startGame = useCallback(() => {
    setScore(0);
    setObstacleX(100);
    obstacleXRef.current = 100;
    setRunnerY(0);
    runnerYRef.current = 0;
    velocityRef.current = 0;
    speedRef.current = 1;
    setIsJumping(false);
    setIsPaused(false);
    setGameState('running');
  }, []);

  const togglePause = useCallback(() => {
    if (gameState === 'running') {
      setIsPaused(prev => !prev);
    }
  }, [gameState]);

  const handleJump = useCallback(() => {
    if (isPaused) return;

    const currentY = runnerYRef.current;
    const currentVelocity = velocityRef.current;

    if (currentY >= -3 && currentVelocity >= -2) {
      velocityRef.current = -10.5;
      setIsJumping(true);
    }
  }, [isPaused]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        e.preventDefault();
        togglePause();
      } else if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (isPaused) {
          togglePause();
        } else if (gameState === 'idle' || gameState === 'gameover') {
          startGame();
        } else if (gameState === 'running') {
          handleJump();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [gameState, startGame, handleJump, isPaused, togglePause]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      e.preventDefault();
      togglePause();
    } else if (e.key === ' ' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (isPaused) {
        togglePause();
      } else if (gameState === 'idle' || gameState === 'gameover') {
        startGame();
      } else {
        handleJump();
      }
    }
  };

  return (
    <>
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 0.3; }
          50% { opacity: 0.6; }
        }
      `}</style>
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm"
        style={{ 
          top: 0, 
          left: 0, 
          right: 0, 
          bottom: 0,
          margin: 0,
          padding: 0
        }}
      >
      <div
        className="relative w-full max-w-md mx-4 bg-[var(--background)] rounded-2xl border border-[var(--border-color)] shadow-xl p-4 outline-none"
        onClick={e => e.stopPropagation()}
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold bg-gradient-to-r from-cyan-400 via-purple-400 to-blue-400 bg-clip-text text-transparent">
            Neural Runner
          </h2>
          <button
            onClick={onClose}
            className="text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors p-1 rounded hover:bg-[var(--border-color)]"
            aria-label="Close"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <p className="text-xs text-cyan-400/70 mb-2">
          {t('servers.gameInstructions')}
        </p>

        <div
          className="relative w-full overflow-hidden rounded-xl border border-cyan-500/30 h-40 cursor-pointer"
          onClick={() => {
            if (gameState === 'idle' || gameState === 'gameover') {
              startGame();
            } else {
              handleJump();
            }
          }}
          style={{
            background: `linear-gradient(${bgOffset * 3.6}deg,
              rgba(6, 182, 212, 0.05) 0%,
              rgba(139, 92, 246, 0.05) 25%,
              rgba(59, 130, 246, 0.05) 50%,
              rgba(139, 92, 246, 0.05) 75%,
              rgba(6, 182, 212, 0.05) 100%)`,
          }}
        >
          {/* Animated grid background */}
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage: `
                linear-gradient(rgba(6, 182, 212, 0.1) 1px, transparent 1px),
                linear-gradient(90deg, rgba(6, 182, 212, 0.1) 1px, transparent 1px)
              `,
              backgroundSize: '20px 20px',
              backgroundPosition: `${bgOffset}px ${bgOffset}px`,
            }}
          />

          {/* Animated neural network lines */}
          <div className="absolute inset-0 pointer-events-none">
            <div
              className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-cyan-400/30 to-transparent"
              style={{
                top: '20%',
                transform: `translateX(${bgOffset * 2}px)`,
                animation: 'pulse 3s ease-in-out infinite',
              }}
            />
            <div
              className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-purple-400/30 to-transparent"
              style={{
                top: '50%',
                transform: `translateX(${-bgOffset * 1.5}px)`,
                animation: 'pulse 4s ease-in-out infinite',
              }}
            />
            <div
              className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-blue-400/30 to-transparent"
              style={{
                top: '80%',
                transform: `translateX(${bgOffset * 1.2}px)`,
                animation: 'pulse 3.5s ease-in-out infinite',
              }}
            />
          </div>

          {/* Pause button in corner */}
          {gameState === 'running' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                togglePause();
              }}
              className="absolute top-2 right-2 z-10 text-cyan-400 hover:text-cyan-300 transition-colors p-1.5 rounded hover:bg-cyan-500/20 bg-black/40 backdrop-blur-sm border border-cyan-500/30"
              aria-label={isPaused ? "Resume" : "Pause"}
            >
              {isPaused ? (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
              ) : (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="6" y="4" width="4" height="16"></rect>
                  <rect x="14" y="4" width="4" height="16"></rect>
                </svg>
              )}
            </button>
          )}

          {/* Ground line with glow */}
          <div className="absolute left-0 right-0 bottom-4 h-[2px] bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent shadow-[0_0_8px_rgba(6,182,212,0.5)]" />

          {/* Runner - AI square with glow */}
          <div
            className="absolute left-6 bottom-4 w-6 h-6 rounded-md will-change-transform"
            style={{
              transform: `translateY(${runnerY}px) ${isJumping ? 'scale(1.1)' : 'scale(1)'}`,
              transition: 'scale 0.15s ease-out',
              background: 'linear-gradient(135deg, #06b6d4 0%, #8b5cf6 50%, #3b82f6 100%)',
              boxShadow: '0 0 20px rgba(6, 182, 212, 0.6), inset 0 0 10px rgba(139, 92, 246, 0.3)',
            }}
          >
            <div className="absolute inset-0 flex items-center justify-center text-[8px] text-white font-bold drop-shadow-[0_0_2px_rgba(0,0,0,0.8)]">
              AI
            </div>
          </div>

          {/* Obstacle with glow */}
          <div
            className="absolute bottom-4 w-4 h-10 will-change-transform rounded-t"
            style={{
              left: `${obstacleX}%`,
              transition: 'none',
              background: 'linear-gradient(to top, #ef4444 0%, #f97316 100%)',
              boxShadow: '0 0 15px rgba(239, 68, 68, 0.6), inset 0 0 8px rgba(249, 115, 22, 0.4)',
            }}
          >
            <div className="absolute inset-x-0 top-0 h-[2px] bg-yellow-300/80 shadow-[0_0_4px_rgba(253,224,71,0.8)]" />
          </div>

          {/* Game over text with glow */}
          {gameState === 'gameover' && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div
                className="text-2xl font-bold text-white drop-shadow-[0_0_10px_rgba(239,68,68,0.8)]"
                style={{
                  textShadow: '0 0 20px rgba(239, 68, 68, 0.6), 0 0 40px rgba(239, 68, 68, 0.4)',
                }}
              >
                Game over
              </div>
            </div>
          )}

          {/* Pause text with glow */}
          {isPaused && gameState === 'running' && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-black/30">
              <div
                className="text-2xl font-bold text-cyan-300 drop-shadow-[0_0_10px_rgba(6,182,212,0.8)]"
                style={{
                  textShadow: '0 0 20px rgba(6, 182, 212, 0.6), 0 0 40px rgba(6, 182, 212, 0.4)',
                }}
              >
                Paused
              </div>
            </div>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between">
          <div className="text-sm text-cyan-400">
            Score: <span className="font-bold text-cyan-300">{score}</span>
          </div>
          <div className="text-sm text-purple-400">
            High Score: <span className="font-bold text-purple-300">{highScore}</span>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}



