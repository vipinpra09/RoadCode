const API_BASE = '/api/v1';
const REQUEST_TIMEOUT_MS = 65_000;
const UPLOAD_TIMEOUT_MS = 120_000;

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.split('; ').find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

let memoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  memoryCsrfToken = token;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (
    !headers.has('Content-Type') &&
    options.body !== undefined &&
    !(options.body instanceof FormData)
  ) {
    headers.set('Content-Type', 'application/json');
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = getCookie('roadcode_csrf') || memoryCsrfToken;
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let res: Response;
  let payload;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      // Bypass any browser entries left by the previous API cache policy.
      cache: path.split('?')[0] === '/jobs' ? 'default' : 'no-store',
      ...options,
      headers,
      credentials: 'include',
      signal,
    });
    payload = await res.json().catch(() => null);
    signal.throwIfAborted();
  } catch (error) {
    if (signal.reason === timeout.reason && timeout.aborted) {
      throw new ApiError('The request timed out. Please try again.', 0, 'REQUEST_TIMEOUT');
    }
    throw error;
  }

  if (!res.ok || !payload?.success) {
    const message = payload?.error?.message || `Request failed with status ${res.status}`;
    const code = payload?.error?.code || 'API_ERROR';
    throw new ApiError(message, res.status, code, payload?.error?.details);
  }

  if (payload?.data?.csrfToken) {
    setCsrfToken(payload.data.csrfToken);
  }

  return payload.data as T;
}

export function uploadFormDataWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal?.addEventListener('abort', abort, { once: true });
    xhr.open('POST', `${API_BASE}${path}`, true);
    xhr.withCredentials = true;
    xhr.timeout = UPLOAD_TIMEOUT_MS;
    xhr.onloadend = () => signal?.removeEventListener('abort', abort);
    xhr.ontimeout = () => reject(new ApiError('The upload timed out. Please try again.', 0, 'UPLOAD_TIMEOUT'));
    xhr.onabort = () => reject(signal?.reason ?? new DOMException('Upload canceled', 'AbortError'));

    const csrf = getCookie('roadcode_csrf') || memoryCsrfToken;
    if (csrf) {
      xhr.setRequestHeader('X-CSRF-Token', csrf);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      const payload = (() => {
        try {
          return JSON.parse(xhr.responseText) as {
            success?: boolean;
            data?: T;
            error?: { message?: string; code?: string; details?: unknown };
          };
        } catch {
          return null;
        }
      })();

      if (xhr.status >= 200 && xhr.status < 300 && payload?.success) {
        resolve(payload.data as T);
      } else {
        const message = payload?.error?.message || `Upload failed with status ${xhr.status}`;
        const code = payload?.error?.code || 'UPLOAD_ERROR';
        reject(new ApiError(message, xhr.status || 500, code, payload?.error?.details));
      }
    };

    xhr.onerror = () => {
      reject(new ApiError('Network error while uploading document.', 0, 'NETWORK_ERROR'));
    };

    xhr.send(formData);
  });
}
