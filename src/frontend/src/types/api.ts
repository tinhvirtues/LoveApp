import axios from 'axios';
/** Typed Axios error adapter for consistent message extraction. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || fallback;
  }
  return error instanceof Error ? error.message || fallback : fallback;
}
