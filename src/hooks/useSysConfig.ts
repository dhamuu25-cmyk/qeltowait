import { useEffect, useState } from 'react';

let cache: { data: any; fetchedAt: number } | null = null;
const TTL = 30_000;
const listeners = new Set<(cfg: any) => void>();

async function fetchConfig(): Promise<any> {
  if (cache && Date.now() - cache.fetchedAt < TTL) return cache.data;
  try {
    const res  = await fetch('/api/system-config');
    const json = await res.json();
    cache = { data: json.data, fetchedAt: Date.now() };
    listeners.forEach(cb => cb(json.data));
    return json.data;
  } catch {
    return cache?.data ?? null;
  }
}

export function useSysConfig() {
  const [config, setConfig] = useState<any>(cache?.data ?? null);

  useEffect(() => {
    listeners.add(setConfig);
    fetchConfig().then(setConfig);

    const interval = setInterval(() => { cache = null; fetchConfig().then(setConfig); }, 60_000);
    return () => {
      listeners.delete(setConfig);
      clearInterval(interval);
    };
  }, []);

  return config;
}
