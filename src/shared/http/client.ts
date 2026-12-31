import axios from 'axios';
import { HttpError } from '../errors.ts';

const http = axios.create({ headers: { 'Cache-Control': 'no-cache' } });

http.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response) {
    const { status, data } = error.response;
    const detail = data?.detail ?? data?.message;
    throw new HttpError(status, typeof detail === 'string' ? detail : undefined);
  }
  throw error;
});

export async function readJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const { data } = await (signal ? http.get<T>(path, { signal }) : http.get<T>(path));
  return data;
}

export async function write<T = void>(method: 'POST' | 'PUT' | 'DELETE', url: string, data?: object): Promise<T> {
  const csrf = await readJson<{ headerName: string; token: string }>('/api/auth/csrf');
  const response = await http.request<T>({
    method,
    url,
    data,
    headers: { [csrf.headerName]: csrf.token },
  });
  return response.data;
}

export async function writeMultipart<T>(url: string, data: FormData): Promise<T> {
  const csrf = await readJson<{ headerName: string; token: string }>('/api/auth/csrf');
  const response = await http.post<T>(url, data, { headers: { [csrf.headerName]: csrf.token } });
  return response.data;
}

export async function readBlob(path: string, signal?: AbortSignal): Promise<Blob> {
  const { data } = await http.get<Blob>(path, { responseType: 'blob', signal });
  return data;
}
