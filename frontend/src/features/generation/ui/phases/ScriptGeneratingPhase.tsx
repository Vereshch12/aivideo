import { Button } from '@/shared/ui/button';
import { SCRIPT_LOADING_TEXT } from '../../constants';
import { GameHint } from '../components/GameHint';

interface ScriptGeneratingPhaseProps {
  gameHintText: string;
  showArrow: boolean;
  isGifAnimating: boolean;
  gifKey: number;
  onCancel: () => void;
}

export function ScriptGeneratingPhase({
  gameHintText,
  showArrow,
  isGifAnimating,
  gifKey,
  onCancel,
}: ScriptGeneratingPhaseProps) {
  return (
    <>
      <div className="w-full flex items-center justify-center py-8">
        <div className="w-full max-w-2xl mx-auto px-4">
          <div className="flex flex-col items-center justify-center space-y-6">
            {/* Loading spinner */}
            <div className="relative">
              <div className="w-20 h-20 border-4 border-[var(--primary-500)] border-t-transparent rounded-full animate-spin"></div>
            </div>

            {/* Loading text */}
            <div className="text-center space-y-2">
              <p className="text-lg text-[var(--foreground)] max-w-md">
                {SCRIPT_LOADING_TEXT}
              </p>
              <p className="text-base text-[var(--foreground)] max-w-md">
                Please do not leave this page while generation is in progress
              </p>
            </div>

            {/* Cancel button */}
            <Button
              onClick={onCancel}
              variant="secondary"
              className="px-6 py-2"
            >
              Cancel
            </Button>
          </div>
        </div>
      </div>

      <GameHint 
        gameHintText={gameHintText}
        showArrow={showArrow}
        isGifAnimating={isGifAnimating}
        gifKey={gifKey}
      />
    </>
  );
}
