const API_BASE = '/api/v1';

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

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const payload = await res.json().catch(() => null);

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
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}${path}`, true);
    xhr.withCredentials = true;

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
