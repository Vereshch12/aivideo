/**
 * Converts a relative URL to an absolute URL
 */
export function convertToAbsoluteUrl(url: string): string {
  if (!url) {
    console.warn('⚠️ Empty URL provided');
    return '';
  }
  
  // If URL is already absolute, return as is
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  
  // Get API base URL
  const apiBaseUrl = getApiBaseUrl();
  
  // If URL is relative (starts with /), prepend base URL
  if (url.startsWith('/')) {
    return `${apiBaseUrl}${url}`;
  }
  
  // If URL doesn't start with / or http, treat as filename
  console.warn(`⚠️ URL doesn't start with / or http: ${url}, treating as relative`);
  return `${apiBaseUrl}/api/media-posts/${url}`;
}

/**
 * Gets the API base URL based on environment
 */
export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    // In browser, use environment variable or current origin
    return process.env.NEXT_PUBLIC_API_URL || 
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:3000'
        : `${window.location.protocol}//${window.location.host}`);
  }
  // On server, use environment variable or localhost
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
}

/**
 * Converts an array of URLs (relative or absolute) to absolute URLs
 */
export function convertUrlsToAbsolute(urls: string[]): string[] {
  return urls
    .map(url => convertToAbsoluteUrl(url))
    .filter(url => url); // Remove empty URLs
}

