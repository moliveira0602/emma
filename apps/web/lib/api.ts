"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export async function api<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch("/api" + path, {
    method, credentials: "same-origin",
    headers: body && !form ? { "content-type": "application/json" } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  // no login e no registo o 401 é a resposta ao formulário; em tudo o resto a sessão acabou
  if (res.status === 401 && path !== "/auth/login" && path !== "/auth/register") location.href = "/entrar";
  if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
  return data;
}

/** Carrega dados e volta a carregar quando o servidor anuncia alterações. */
export function useData<T = any>(path: string, topics: string[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const current = useRef(path);
  current.current = path;
  const reload = useCallback(async () => {
    try {
      const d = await api<T>(current.current);
      if (current.current === path) { setData(d); setError(""); }
    } catch (e) { setError((e as Error).message); }
  }, [path]);
  useEffect(() => { setData(null); void reload(); }, [reload]);
  const key = topics.join();
  useEffect(() => {
    if (!key) return;
    const es = new EventSource("/api/events");
    es.onmessage = (m) => { if (key.split(",").includes(JSON.parse(m.data).topic)) void reload(); };
    return () => es.close();
  }, [key, reload]);
  return { data, error, reload };
}

export const when = (d: string) => new Date(d).toLocaleString("pt-PT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
export const duration = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
