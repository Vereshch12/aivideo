import { Button } from '@/shared/ui/button';
import { IMAGE_LOADING_TEXT } from '../../constants';
import { GameHint } from '../components/GameHint';

interface ImagesGeneratingPhaseProps {
  images: string[];
  gameHintText: string;
  showArrow: boolean;
  isGifAnimating: boolean;
  gifKey: number;
  onCancel: () => void;
}

export function ImagesGeneratingPhase({
  images,
  gameHintText,
  showArrow,
  isGifAnimating,
  gifKey,
  onCancel,
}: ImagesGeneratingPhaseProps) {
  const completedCount = images.length;
  const totalCount = 4;

  return (
    <>
      <div className="w-full flex items-center justify-center py-8">
        <div className="w-full max-w-4xl mx-auto px-4">
          <div className="flex flex-col space-y-6">
            {/* Progress info */}
            <div className="text-center space-y-2">
              <p className="text-lg font-semibold text-[var(--foreground)]">
                {completedCount > 0 
                  ? `✅ Ready ${completedCount} of ${totalCount} videos${completedCount < totalCount ? `, ${totalCount - completedCount} more loading...` : ''}`
                  : IMAGE_LOADING_TEXT}
              </p>
              {completedCount < totalCount && (
                <div className="w-full max-w-md mx-auto">
                  <div className="w-full bg-gray-200 rounded-full h-2.5">
                    <div 
                      className="bg-gradient-to-r from-[#ff00cc] to-[#333399] h-2.5 rounded-full transition-all duration-200"
                      style={{ width: `${(completedCount / totalCount) * 100}%` }}
                    ></div>
                  </div>
                </div>
              )}
            </div>

            {/* Ready videos */}
            {images.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {images.map((videoUrl, index) => (
                  <div key={index} className="relative rounded-lg overflow-hidden">
                    <video
                      src={videoUrl}
                      controls
                      className="w-full rounded-lg"
                      style={{ maxHeight: '400px' }}
                    >
                      Your browser does not support the video tag.
                    </video>
                    <div className="absolute top-2 right-2 bg-green-500 text-white px-2 py-1 rounded text-xs font-semibold">
                      ✅ Ready
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Loading spinner for remaining videos */}
            {completedCount < totalCount && (
              <div className="flex flex-col items-center justify-center space-y-4 py-8">
                <div className="relative">
                  <div className="w-16 h-16 border-4 border-[var(--primary-500)] border-t-transparent rounded-full animate-spin"></div>
                </div>
                <p className="text-sm text-[var(--foreground)]">
                  Generating remaining videos...
                </p>
              </div>
            )}

            {/* Cancel button */}
            <div className="flex justify-center">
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
