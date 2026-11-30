import { resolveApiBase } from '@/lib/api-base';
import { getDeviceTimeZone } from '@/lib/datetime';
import { getWebLocale } from '@/lib/localeStorage';
import { useAuthStore } from '@/stores/authStore';
import { ApiError, http, normalizeMessage } from './http';

export type HengMessage = {
  role: 'user' | 'assistant';
  text: string;
  activities: HengActivity[];
  questions: HengQuestion[];
  createdAt: string | null;
};

export type HengQuestion = {
  id: string;
  prompt: string;
  hint: string;
  selection: 'single' | 'multi';
  options: { id: string; label: string; detail: string }[];
};

export type HengActivityEntity = {
  id: string;
  label: string;
  avatarUrl: string;
  kind: string;
};

export type HengActivity = {
  id: string;
  tool: string;
  phase: 'start' | 'done';
  query: string;
  url: string;
  links: { title: string; url: string }[];
  entities: HengActivityEntity[];
  summary: string;
  ok: boolean;
};

export type HengMonitorPreview = {
  id: string;
  title: string;
  coverImageUrl: string;
  productStatus: string;
  baselineStatus: string;
  /** Linked topic soft-deleted; session still keeps monitorId */
  deleted?: boolean;
};

export type HengStreamEvent =
  | { type: 'user'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'activity'; activity: HengActivity }
  | { type: 'questions'; questions: HengQuestion[] }
  | { type: 'ping'; ts?: number }
  | { type: 'done'; session: HengSession }
  | { type: 'error'; message: string };

export type HengSessionStatus = 'active' | 'completed' | 'failed';

export type HengSession = {
  id: string;
  status: HengSessionStatus;
  monitorId: string | null;
  monitorPreview: HengMonitorPreview | null;
  messages: HengMessage[];
  lastError: string;
  /** Whether this round still runs on server (resume after SSE disconnect) */
  turnRunning?: boolean;
  /** In-progress step for organize_baseline */
  baselineProgress?: string[];
  createdAt: string | null;
  updatedAt: string | null;
};

export type HengSessionSummary = {
  id: string;
  status: HengSessionStatus;
  monitorId: string | null;
  preview: string;
  createdAt: string | null;
  updatedAt: string | null;
};

export async function createHengSession(opts?: {
  monitorId?: string;
}): Promise<HengSession> {
  const monitorId = opts?.monitorId?.trim();
  const { data } = await http.post<HengSession>(
    '/heng/sessions',
    monitorId ? { monitorId } : {},
  );
  return data;
}
export async function listHengSessions(): Promise<HengSessionSummary[]> {
  const { data } = await http.get<HengSessionSummary[]>('/heng/sessions');
  return data ?? [];
}
export async function getHengSession(id: string): Promise<HengSession> {
  const { data } = await http.get<HengSession>(
    `/heng/sessions/${encodeURIComponent(id)}`,
  );
  return data;
}

export async function deleteHengSession(id: string): Promise<void> {
  await http.delete(`/heng/sessions/${encodeURIComponent(id)}`);
}

export async function streamHengMessage(
  id: string,
  text: string,
  onEvent: (event: HengStreamEvent) => void,
): Promise<void> {
  const token = useAuthStore.getState().token;
  const locale = getWebLocale();
  const response = await fetch(
    `${resolveApiBase()}/heng/sessions/${encodeURIComponent(id)}/messages`,
    {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Content-Type': 'application/json',
        Authorization: token ? `Bearer ${token}` : '',
        'Accept-Language': locale,
        'x-lang': locale,
        'x-time-zone': getDeviceTimeZone(),
      },
      body: JSON.stringify({ text }),
    },
  );
  if (!response.ok || !response.body) {
    if (response.status === 401 && token) {
      useAuthStore.getState().clear();
      if (typeof window !== 'undefined') {
        const path = window.location.pathname;
        if (
          !path.startsWith('/register') &&
          !path.startsWith('/forgot-password') &&
          !path.startsWith('/impersonate') &&
          !(path === '/' && new URLSearchParams(window.location.search).get('auth') === 'login')
        ) {
          const next = path + window.location.search;
          const params = new URLSearchParams();
          params.set('auth', 'login');
          if (path !== '/') params.set('from', next);
          window.location.replace(`/?${params.toString()}`);
        }
      }
    }
    const raw = await response.text();
    throw new ApiError(readErrorMessage(raw), response.status);
  }
  const dispatch = (part: string) => {
    const line = part
      .split('\n')
      .map((row) => row.trim())
      .find((row) => row.startsWith('data:'));
    if (!line) return;
    const payload = line.slice(5).trim();
    if (!payload) return;
    try {
      const event = JSON.parse(payload) as HengStreamEvent;
      if (event?.type === 'ping') return;
      onEvent(event);
    } catch {
      /* skip a malformed event and keep reading */
    }
  };

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) dispatch(part);
  }
  if (buffer.trim()) dispatch(buffer);
}

function readErrorMessage(raw: string): string {
  if (!raw.trim()) return 'heng_agent_failed';
  try {
    return normalizeMessage(JSON.parse(raw));
  } catch {
    return raw.slice(0, 300);
  }
}

