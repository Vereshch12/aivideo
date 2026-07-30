'use client';

import React, { useRef, useEffect } from 'react';
import { pollingService } from '../services/pollingService';
import { downloadAllVideos } from '../lib/publishUtils';
import { useGenerationState } from '../hooks/useGenerationState';
import { useImageCarousel } from '../hooks/useImageCarousel';
import { useGameHintAnimation } from '../hooks/useGameHintAnimation';
import { useGenerationFlow } from '../hooks/useGenerationFlow';
import { usePublishPost } from '../hooks/usePublishPost';
import { InitialPhase } from './phases/InitialPhase';
import { ScriptGeneratingPhase } from './phases/ScriptGeneratingPhase';
import { ScriptCompletePhase } from './phases/ScriptCompletePhase';
import { ImagesGeneratingPhase } from './phases/ImagesGeneratingPhase';
import { ImagesCompletePhase } from './phases/ImagesCompletePhase';
import { PublishConfirmationDialog } from './components/PublishConfirmationDialog';
import { GenerationMode } from './modes/ModeSelection';

interface GenerationFormProps {
  mode?: GenerationMode;
}

export function GenerationForm({ mode = 'step-by-step' }: GenerationFormProps = {}) {
  const state = useGenerationState();
  const carousel = useImageCarousel({ images: state.images, phase: state.phase });
  const gameHint = useGameHintAnimation();
  const generationIdRef = useRef<string | null>(null);
  
  const {
    handleSubmit,
    handleGenerateImages,
    handleCancelScriptGeneration,
    handleCancelImageGeneration,
    handleRegenerate,
    scriptIntervalRef,
  } = useGenerationFlow({ state, gameHint, mode, generationIdRef });
  
  const {
    showPublishDialog,
    setShowPublishDialog,
    handlePublish,
    handleConfirmPublish,
  } = usePublishPost({ state, generationIdRef });

  useEffect(() => {
    if (state.currentImageIndex !== carousel.currentImageIndex) {
      state.setCurrentImageIndex(carousel.currentImageIndex);
    }
  }, [carousel.currentImageIndex, state]);

  useEffect(() => {
    pollingService.resumePollingIfNeeded();
  }, []);

  useEffect(() => {
    return () => {
      if (scriptIntervalRef.current) {
        clearInterval(scriptIntervalRef.current);
      }
      gameHint.stopAnimation();
    };
  }, [gameHint]);

  const handleDownloadAll = async () => {
    const videosToDownload = state.images.length > 0 
      ? state.images 
      : (state.savedMedia.length > 0 ? state.savedMedia.map(m => m.mediaUrl) : []);

    await downloadAllVideos(videosToDownload);
  };

  // Render phases
  const renderPhase = () => {
    switch (state.phase) {
      case 'initial':
        return (
          <InitialPhase
            prompt={state.prompt}
            error={state.error}
            llmModel={state.llmModel}
            sceneCount={state.sceneCount}
            isGenerating={state.isGenerating}
            postId={state.postId}
            onPromptChange={state.setPrompt}
            onLlmModelChange={state.setLlmModel}
            onSceneCountChange={state.setSceneCount}
            onSubmit={handleSubmit}
            onPostIdChange={(postId) => {
              const parsedId = postId ? parseInt(postId, 10) : null;
              state.setPostId(parsedId && !isNaN(parsedId) ? parsedId : null);
            }}
          />
        );

      case 'script_generating':
        return (
          <ScriptGeneratingPhase
            gameHintText={gameHint.gameHintText}
            showArrow={gameHint.showArrow}
            isGifAnimating={gameHint.isGifAnimating}
            gifKey={gameHint.gifKey}
            onCancel={handleCancelScriptGeneration}
          />
        );

      case 'script_complete':
        return (
          <ScriptCompletePhase
            storyboard={state.storyboard}
            videoModel={state.videoModel}
            aspectRatio={state.aspectRatio}
            videoStyle={state.videoStyle}
            videoMood={state.videoMood}
            llmTemperature={state.llmTemperature}
            isGenerating={state.isGenerating}
            prompt={state.prompt}
            postId={state.postId}
            onStoryboardChange={state.setStoryboard}
            onVideoModelChange={state.setVideoModel}
            onAspectRatioChange={state.setAspectRatio}
            onVideoStyleChange={state.setVideoStyle}
            onVideoMoodChange={state.setVideoMood}
            onLlmTemperatureChange={state.setLlmTemperature}
            onCancel={handleRegenerate}
            onGenerate={handleGenerateImages}
            onPostIdChange={(postId) => {
              const parsedId = postId ? parseInt(postId, 10) : null;
              state.setPostId(parsedId && !isNaN(parsedId) ? parsedId : null);
            }}
          />
        );

      case 'images_generating':
        return (
          <ImagesGeneratingPhase
            images={state.images}
            gameHintText={gameHint.gameHintText}
            showArrow={gameHint.showArrow}
            isGifAnimating={gameHint.isGifAnimating}
            gifKey={gameHint.gifKey}
            onCancel={handleCancelImageGeneration}
          />
        );

      case 'images_complete':
        return (
          <ImagesCompletePhase
            images={state.images}
            currentImageIndex={carousel.currentImageIndex}
            caption={state.caption}
            isPublishing={state.isPublishing}
            postId={state.postId}
            onImageIndexChange={carousel.setCurrentImageIndex}
            onPrev={carousel.prevImage}
            onNext={carousel.nextImage}
            onCaptionChange={state.setCaption}
            onTouchStart={carousel.handleTouchStart}
            onTouchMove={carousel.handleTouchMove}
            onTouchEnd={carousel.handleTouchEnd}
            onPublish={handlePublish}
            onDownload={handleDownloadAll}
            onRegenerate={handleRegenerate}
            aspectRatio={state.aspectRatio as '9:16' | '16:9' | '1:1'}
          />
        );

      default:
        return null;
    }
  };

  return (
    <>
      {renderPhase()}
      <PublishConfirmationDialog
        isOpen={showPublishDialog}
        onConfirm={handleConfirmPublish}
        onCancel={() => setShowPublishDialog(false)}
        title="Publish Video"
        message="Are you sure you want to publish this video?"
        isLoading={state.isPublishing}
      />
    </>
  );
}

