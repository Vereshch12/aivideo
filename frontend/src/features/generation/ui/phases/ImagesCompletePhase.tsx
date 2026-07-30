import { Button } from '@/shared/ui/button';
import { VideoCarousel } from '../components/VideoCarousel';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface ImagesCompletePhaseProps {
  images: string[];
  currentImageIndex: number;
  caption: string;
  isPublishing: boolean;
  postId?: number | null;
  onImageIndexChange: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onCaptionChange: (caption: string) => void;
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onTouchEnd: () => void;
  onPublish: () => void;
  onDownload: () => void;
  onRegenerate: () => void;
  aspectRatio?: '9:16' | '16:9' | '1:1';
}

export function ImagesCompletePhase({
  images,
  currentImageIndex,
  caption,
  isPublishing,
  postId,
  onImageIndexChange,
  onPrev,
  onNext,
  onCaptionChange,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onPublish,
  onDownload,
  onRegenerate,
  aspectRatio = '9:16',
}: ImagesCompletePhaseProps) {
  const { t } = useTranslation();
  const isPostPublished = postId !== null && postId !== undefined;
  return (
    <div className="w-full flex items-center justify-center py-8">
      <div className="w-full max-w-2xl mx-auto px-4">
        <div className="space-y-6">
          <h2 className="text-2xl font-bold text-[var(--foreground)] text-center">
            Generated Videos
          </h2>

          {/* Video carousel */}
          <VideoCarousel
            images={images}
            currentImageIndex={currentImageIndex}
            onPrev={onPrev}
            onNext={onNext}
            onIndexChange={onImageIndexChange}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            aspectRatio={aspectRatio}
          />

          {/* Post title input */}
          <div className="space-y-1">
            <label className="text-sm text-[var(--text-secondary)]">
              Title ({caption.length}/50)
            </label>
            <input
              type="text"
              value={caption}
              onChange={(e) => onCaptionChange(e.target.value)}
              placeholder="Enter post title..."
              maxLength={50}
              className="w-full bg-[var(--card-bg)] text-[var(--foreground)] border border-[var(--border-color)] p-3 rounded-lg text-base"
            />
          </div>

          {/* Action buttons */}
          <div className="flex flex-col gap-2 md:gap-3">
            <Button
              onClick={onPublish}
              disabled={isPublishing || !caption.trim() || isPostPublished}
              className="w-full py-2 md:py-2.5 text-sm md:text-base font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPostPublished ? t('generate.postAlreadyPosted') : isPublishing ? t('generate.publishing') : 'Publish to Feed'}
            </Button>
            <div className="flex gap-2 md:gap-3">
              <Button
                onClick={onDownload}
                variant="secondary"
                className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium"
              >
                Download Videos
              </Button>
              <Button
                onClick={onRegenerate}
                variant="secondary"
                className="flex-1 py-2 md:py-2.5 text-sm md:text-base font-medium"
              >
                Generate New
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
