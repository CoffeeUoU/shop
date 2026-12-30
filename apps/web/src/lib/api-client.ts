import { hc } from "hono/client";
import type { AppType } from "@shop/api/app-type";

export function getServerApiBaseUrl(): string {
  return process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
}

export function getBrowserApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
}

export function createServerApiClient() {
  return hc<AppType>(getServerApiBaseUrl(), {
    fetch: (input: RequestInfo | URL, init?: RequestInit) =>
      fetch(input, {
        ...init,
        cache: "no-store",
      }),
  });
}

export const browserApiClient = hc<AppType>(getBrowserApiBaseUrl(), {
  fetch: (input: RequestInfo | URL, init?: RequestInit) =>
    fetch(input, {
      ...init,
      credentials: "include",
    }),
});
