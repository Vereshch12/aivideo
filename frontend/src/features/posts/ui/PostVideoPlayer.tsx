import { PostMedia } from '@/entities/post';
import { useVideoPlayer } from '../hooks/useVideoPlayer';
import { VideoLoadingIndicator } from '@/shared/ui/VideoLoadingIndicator';

interface PostVideoPlayerProps {
  media: PostMedia;
  onPlay?: () => void;
  onPause?: () => void;
  onEnd?: () => void;
  muted?: boolean;
  autoPlay?: boolean;
  isDragging?: boolean;
  onMuteChange?: (muted: boolean) => void;
}

export const PostVideoPlayer = ({
  media,
  onPlay,
  onPause,
  onEnd,
  muted = true,
  autoPlay = true,
  isDragging = false,
  onMuteChange,
}: PostVideoPlayerProps) => {
  const {
    mediaRef,
    isMuted,
    isPlaying,
    error,
    userPaused,
    isPlayButtonBlocked,
    togglePlayPause,
    handleError,
    handleLoadedData,
    handleCanPlay,
    handleLoadedMetadata,
    preloadStrategy,
    isLoading,
    networkSpeed,
  } = useVideoPlayer({
    media,
    muted,
    autoPlay,
    isDragging,
    onPlay,
    onPause,
    onEnd,
  });


  return (
    <div className="relative w-full h-full bg-black flex items-center justify-center" style={{ aspectRatio: '9/16', minHeight: '100%' }}>
      <VideoLoadingIndicator 
        isLoading={isLoading || false} 
        networkSpeed={networkSpeed}
      />
      <video
        ref={mediaRef}
        className="w-full h-full object-contain"
        style={{
          aspectRatio: '9/16',
          minHeight: '100%',
          maxHeight: '100%',
        }}
        muted={isMuted}
        playsInline
        autoPlay={autoPlay}
        loop={true}
        preload={preloadStrategy || (autoPlay ? 'metadata' : 'none')}
        onError={handleError}
        onLoadedData={handleLoadedData}
        onCanPlay={handleCanPlay}
        onLoadedMetadata={handleLoadedMetadata}
        data-post-id={media.id || ''}
        data-media-index="0"
      >
        {media.url && (() => {
          // Для Safari на iOS используем хак с #t=0.001 для загрузки первого кадра
          const isIOS = typeof window !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
          const videoUrl = isIOS && !media.url.includes('#t=') ? `${media.url}#t=0.001` : media.url;
          return (
            <source key={`${media.id || 'media'}-${media.url}`} src={videoUrl} type="video/mp4" />
          );
        })()}
        Your browser does not support the video tag.
      </video>
      
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ aspectRatio: '9/16', minHeight: '100%' }}>
          {/* Стеклянное сообщение об ошибке в стиле Liquid Glass */}
          <div 
            className="text-center p-6 rounded-2xl max-w-[80%]"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.013)',
              backdropFilter: 'blur(20px) saturate(180%)',
              WebkitBackdropFilter: 'blur(20px) saturate(180%)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              boxShadow: '0 8px 32px 0 rgba(103, 0, 230, 0.15), inset 0 1px 2px rgba(255, 255, 255, 0.1)',
              background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.1) 0%, rgba(103, 0, 230, 0.05) 50%, transparent 100%)',
            }}
          >
            {/* Фиолетовый оттенок в фоне */}
            <div 
              className="absolute inset-0 pointer-events-none rounded-2xl"
              style={{
                background: 'radial-gradient(circle at 50% 30%, rgba(103, 0, 230, 0.15) 0%, rgba(103, 0, 230, 0.05) 40%, transparent 70%)',
              }}
            />
            {/* Liquid glass эффект */}
            <div 
              className="absolute inset-0 rounded-2xl pointer-events-none"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                mixBlendMode: 'overlay',
              }}
            />
            
            <div className="relative z-10">
              {/* Иконка ошибки */}
              <div className="w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center" style={{
                backgroundColor: 'rgba(239, 68, 68, 0.2)',
                backdropFilter: 'blur(10px)',
                WebkitBackdropFilter: 'blur(10px)',
              }}>
                <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              
              <p className="text-white font-semibold text-base mb-2">Ошибка загрузки видео</p>
              <p className="text-white/70 text-sm mb-4">{error}</p>
              
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlayPause();
                }}
                className="px-6 py-2.5 rounded-xl text-white font-medium transition-all duration-200 hover:scale-105 active:scale-95"
                style={{
                  backgroundColor: 'rgba(103, 0, 230, 0.3)',
                  border: '1px solid rgba(103, 0, 230, 0.5)',
                  backdropFilter: 'blur(10px)',
                  WebkitBackdropFilter: 'blur(10px)',
                  boxShadow: '0 4px 12px rgba(103, 0, 230, 0.3), inset 0 1px 2px rgba(255, 255, 255, 0.1)',
                }}
              >
                Повторить
              </button>
            </div>
          </div>
        </div>
      )}

      {!isPlaying && !error && !isDragging && !isLoading && (
        <div 
          className="absolute inset-0 flex items-center justify-center cursor-pointer z-10"
          onClick={(e) => {
            e.stopPropagation();
            togglePlayPause();
          }}
        >
          <div 
            className="w-16 h-16 rounded-full flex items-center justify-center transition-transform duration-200 hover:scale-110 active:scale-90"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid rgba(103, 0, 230, 0.3)',
              backdropFilter: 'blur(2px)',
              WebkitBackdropFilter: 'blur(2px)',
              boxShadow: '0 4px 12px rgba(103, 0, 230, 0.2), inset 0 1px 2px rgba(103, 0, 230, 0.1)',
              willChange: 'transform',
              contain: 'layout style paint',
            }}
          >
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
            </svg>
          </div>
        </div>
      )}
      
      {isPlaying && !error && (
        <div 
          className="absolute inset-0 cursor-pointer z-10"
          onClick={togglePlayPause}
          style={{ pointerEvents: 'auto' }}
        />
      )}
    </div>
  );
};
