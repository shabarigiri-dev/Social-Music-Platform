import { resolveApiBaseUrl } from './envUrls';

export interface HealthResponse {
  status: string;
  service: string;
  environment: string;
  modulesLoaded: string[];
  database: {
    status: 'connected' | 'not_connected';
    provider: string;
    orm: string;
  };
  ephemeralStore: {
    driver: string;
    status: string;
  };
  timestamp: string;
}

const API_BASE = resolveApiBaseUrl();

export async function fetchApiHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE}/health`);
  if (!response.ok) {
    throw new Error(`Health check failed with HTTP ${response.status}`);
  }
  return (await response.json()) as HealthResponse;
}
