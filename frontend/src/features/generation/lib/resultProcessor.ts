import { GenerationResult, StoryboardFrame, SavedMedia } from '../types';
import { convertUrlsToAbsolute } from './urlUtils';

/**
 * Processes script from generation result
 */
export function processScript(result: GenerationResult): StoryboardFrame[] | null {
  if (!result.script || !Array.isArray(result.script) || result.script.length === 0) {
    return null;
  }
  
  return result.script.map((s: any) => ({
    scene: s.scene,
    description: s.description,
    duration: s.duration, // Preserve duration if present
  }));
}

/**
 * Processes videos from generation result
 * Priority: savedMedia > videos > images
 */
export function processVideos(result: GenerationResult): string[] {
  // Priority: savedMedia (local URLs) > videos > images (legacy support)
  const videosToProcess = (result.savedMedia && result.savedMedia.length > 0)
    ? result.savedMedia.map((m: any) => m.mediaUrl || m.url)
    : (result.videos || result.images || []);
  
  if (!videosToProcess || !Array.isArray(videosToProcess) || videosToProcess.length === 0) {
    return [];
  }
  
  return convertUrlsToAbsolute(videosToProcess);
}

/**
 * Formats storyboard text for display
 */
export function formatStoryboardText(storyboard: StoryboardFrame[]): string {
  return storyboard.map(s => `Scene ${s.scene}: ${s.description}`).join('\n\n');
}

