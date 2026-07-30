import { generateBackground } from '../../lib/backgroundUtils';

interface VideoCarouselProps {
  images: string[];
  currentImageIndex: number;
  onPrev: () => void;
  onNext: () => void;
  onIndexChange: (index: number) => void;
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onTouchEnd: () => void;
  aspectRatio?: '9:16' | '16:9' | '1:1';
}

export function VideoCarousel({
  images,
  currentImageIndex,
  onPrev,
  onNext,
  onIndexChange,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  aspectRatio = '9:16',
}: VideoCarouselProps) {
  // Convert aspect ratio string to CSS aspect ratio class
  const getAspectRatioClass = (ratio: '9:16' | '16:9' | '1:1') => {
    switch (ratio) {
      case '9:16':
        return 'aspect-[9/16]';
      case '16:9':
        return 'aspect-video';
      case '1:1':
        return 'aspect-square';
      default:
        return 'aspect-[9/16]';
    }
  };

  return (
    <div className="relative mx-auto mb-4" style={{ maxWidth: '100%', width: '100%' }}>
      <div 
        className={`relative overflow-hidden rounded-xl bg-black ${getAspectRatioClass(aspectRatio)} w-full touch-none`}
        style={{ 
          maxHeight: 'calc((var(--vh, 1vh) * 100) - 450px)',
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {images.map((videoUrl, index) => (
          <div
            key={index}
            className={`absolute inset-0 transition-transform duration-500 ${
              index === currentImageIndex
                ? 'translate-x-0 opacity-100'
                : index < currentImageIndex
                ? '-translate-x-full opacity-0'
                : 'translate-x-full opacity-0'
            }`}
          >
            {videoUrl && (videoUrl.startsWith('http') || videoUrl.startsWith('/')) ? (
              <video
                src={videoUrl}
                className="w-full h-full object-contain"
                controls
                autoPlay
                loop
                muted
                onError={(e) => {
                  const target = e.target as HTMLVideoElement;
                  console.error(`❌ Error loading video ${index + 1}:`, {
                    videoUrl,
                    src: target.src,
                  });
                  
                  target.style.display = 'none';
                  const parent = target.parentElement;
                  if (parent) {
                    if (!parent.querySelector('span')) {
                      parent.style.background = generateBackground(index);
                      const numberSpan = document.createElement('span');
                      numberSpan.className = 'text-[120px] md:text-[200px] font-bold text-white/80 drop-shadow-2xl';
                      numberSpan.textContent = String(index + 1);
                      parent.appendChild(numberSpan);
                    }
                  }
                }}
                onLoadedData={() => {
                  // console.log(`✅ Video ${index + 1} loaded successfully:`, videoUrl);
                }}
              />
            ) : (
              <div
                className="absolute inset-0 flex items-center justify-center"
                style={{ background: generateBackground(index) }}
              >
                <span className="text-[120px] md:text-[200px] font-bold text-white/80 drop-shadow-2xl">
                  {index + 1}
                </span>
              </div>
            )}
          </div>
        ))}

        {/* Desktop navigation arrows */}
        {images.length > 1 && (
          <>
            <button
              onClick={onPrev}
              className="hidden md:flex absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 backdrop-blur-sm text-white items-center justify-center hover:bg-black/80 transition-colors z-10"
              aria-label="Previous video"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              onClick={onNext}
              className="hidden md:flex absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 backdrop-blur-sm text-white items-center justify-center hover:bg-black/80 transition-colors z-10"
              aria-label="Next video"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </>
        )}
      </div>

      {/* Dots indicator */}
      <div className="flex justify-center gap-2 mt-3">
        {images.map((_, index) => (
          <button
            key={index}
            onClick={() => onIndexChange(index)}
            className={`w-2 h-2 rounded-full transition-all ${
              index === currentImageIndex
                ? 'bg-[var(--primary-500)] w-8'
                : 'bg-[var(--text-secondary)]'
            }`}
            aria-label={`Go to video ${index + 1}`}
          />
        ))}
      </div>
    </div>
  );
}
