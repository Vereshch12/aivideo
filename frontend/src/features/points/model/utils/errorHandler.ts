export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Unknown error';
}

export function getApiErrorMessage(error: unknown, defaultMessage: string): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as any).response;
    if (response?.data?.error) {
      return response.data.error;
    }
    if (response?.data?.message) {
      return response.data.message;
    }
  }
  return defaultMessage;
}
