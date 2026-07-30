import { apiClient } from '@/shared/api';
import { SavedMedia } from '../types';
import { getApiBaseUrl } from './urlUtils';
import toast from 'react-hot-toast';

/**
 * Downloads a video from URL and converts to File
 */
async function downloadVideoAsFile(url: string, orderIndex: number, index: number): Promise<File> {
  const fullVideoUrl = url.startsWith('http') 
    ? url 
    : `${getApiBaseUrl()}${url}`;
  
  console.log(`📥 Downloading video ${index + 1} (orderIndex: ${orderIndex}): ${fullVideoUrl}`);
  
  const response = await fetch(fullVideoUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch video: ${response.status} ${response.statusText}`);
  }
  
  const blob = await response.blob();
  const extension = fullVideoUrl.match(/\.(mp4|webm|mov)$/i)?.[1] || 'mp4';
  const mimeType = extension === 'webm' ? 'video/webm' : extension === 'mov' ? 'video/quicktime' : 'video/mp4';
  const filename = `video_${orderIndex}_${Date.now()}_${index}.${extension}`;
  
  return new File([blob], filename, { type: mimeType });
}

/**
 * Prepares FormData for publishing a post
 */
export async function preparePublishFormData(
  mediaToUse: (SavedMedia | string)[],
  caption: string,
  description?: string,
  originalPrompt?: string,
  originalScenario?: any
): Promise<FormData> {
  const formData = new FormData();
  
  // Sort media by orderIndex to preserve order
  const sortedMedia = [...mediaToUse].sort((a, b) => {
    const orderA = typeof a === 'object' && a !== null && 'orderIndex' in a ? (a as any).orderIndex : 0;
    const orderB = typeof b === 'object' && b !== null && 'orderIndex' in b ? (b as any).orderIndex : 0;
    return orderA - orderB;
  });

  // Download each video and add to FormData
  for (let i = 0; i < sortedMedia.length; i++) {
    const media = sortedMedia[i];
    const orderIndex = typeof media === 'object' && media !== null && 'orderIndex' in media 
      ? (media as any).orderIndex 
      : i;
    
    try {
      let videoUrl: string;
      if (typeof media === 'string') {
        videoUrl = media;
      } else if (typeof media === 'object' && media !== null && 'mediaUrl' in media) {
        videoUrl = (media as any).mediaUrl || '';
      } else if (typeof media === 'object' && media !== null && 'url' in media) {
        videoUrl = (media as any).url || '';
      } else {
        console.error(`Invalid media format at index ${i}:`, media);
        continue;
      }
      
      if (!videoUrl || typeof videoUrl !== 'string') {
        console.error(`No valid URL found for media at index ${i}`);
        continue;
      }
      
      const file = await downloadVideoAsFile(videoUrl, orderIndex, i);
      console.log(`✅ Downloaded video ${i + 1}/${sortedMedia.length} (orderIndex: ${orderIndex}): ${file.name}`);
      formData.append('media', file);
    } catch (error) {
      console.error(`❌ Error downloading video ${i + 1} (orderIndex: ${orderIndex}):`, error);
      throw new Error(`Failed to download video ${i + 1}. Please try again.`);
    }
  }

  // Add caption and description
  formData.append('caption', caption);
  if (description) {
    formData.append('description', description);
  }
  
  // Add original prompt and scenario for search
  if (originalPrompt) {
    formData.append('originalPrompt', originalPrompt);
  }
  if (originalScenario) {
    // Ensure productAssociations are included in originalScenario if available
    const scenarioWithProducts = { ...originalScenario };
    
    // Получаем productAssociations из store (они должны быть сохранены при завершении генерации)
    try {
      const { useGenerationStore } = await import('../model/useGenerationStore');
      const store = useGenerationStore.getState();
      const productAssociations = store.productAssociations;
      
      if (productAssociations && productAssociations.length > 0) {
        scenarioWithProducts.productAssociations = productAssociations;
        console.log('✅ Added productAssociations to originalScenario:', productAssociations.length, 'associations');
      } else {
        console.warn('⚠️ No productAssociations found in store');
      }
    } catch (error) {
      // Silently fail - productAssociations might not be available
      console.debug('Could not retrieve productAssociations from store:', error);
    }
    
    formData.append('originalScenario', JSON.stringify(scenarioWithProducts));
  }

  return formData;
}

/**
 * Publishes a post with media
 */
export async function publishPost(
  mediaToUse: (SavedMedia | string)[],
  caption: string,
  description?: string,
  originalPrompt?: string,
  originalScenario?: any
): Promise<number> {
  if (mediaToUse.length === 0) {
    throw new Error('No videos to publish. Please regenerate.');
  }

  const formData = await preparePublishFormData(mediaToUse, caption, description, originalPrompt, originalScenario);
  
  const response = await apiClient.post<{ success: boolean; data: { post: { id: number; createdAt: string } } }>(
    '/api/posts',
    formData
  );

  if (response && response.success && response.data?.post) {
    return response.data.post.id;
  } else {
    throw new Error('Failed to publish post');
  }
}

/**
 * Downloads all videos to user's device
 */
export async function downloadAllVideos(videos: string[]): Promise<void> {
  if (videos.length === 0) {
    toast.error('No videos to download');
    return;
  }

  try {
    for (let i = 0; i < videos.length; i++) {
      const videoUrl = videos[i];
      try {
        const response = await fetch(videoUrl);
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const extension = videoUrl.match(/\.(mp4|webm|mov)$/i)?.[1] || 'mp4';
        a.download = `generated_video_${i + 1}.${extension}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        // Small delay between downloads
        await new Promise(resolve => setTimeout(resolve, 200));
      } catch (error) {
        console.error(`Error downloading video ${i + 1}:`, error);
        toast.error(`Failed to download video ${i + 1}`);
      }
    }
    toast.success(`✅ Downloaded ${videos.length} videos!`, {
      duration: 2000,
    });
  } catch (error) {
    console.error('Error downloading videos:', error);
    toast.error('Failed to download videos');
  }
}
