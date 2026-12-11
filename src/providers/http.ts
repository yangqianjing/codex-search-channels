import { setTimeout as sleep } from "node:timers/promises";
import { ProviderError } from "../errors.js";

export interface JsonRequest {
  url: string;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs: number;
}

interface ProviderErrorPayload {
  error?: unknown;
  message?: unknown;
  code?: unknown;
  detail?: unknown;
}

function extractErrorPayload(data: unknown): ProviderErrorPayload {
  if (!data || typeof data !== "object") return {};
  const record = data as Record<string, unknown>;
  const nested =
    record.error && typeof record.error === "object"
      ? (record.error as Record<string, unknown>)
      : undefined;

  return {
    error: record.error ?? nested?.message,
    message: record.message ?? nested?.message,
    code: record.code ?? nested?.code,
    detail: record.detail ?? nested?.detail,
  };
}

function extractErrorMessage(status: number, data: unknown, raw: string): string {
  const payload = extractErrorPayload(data);
  const message = payload.message ?? payload.error ?? payload.detail;
  if (typeof message === "string" && message.trim()) {
    return message.trim().slice(0, 1_000);
  }
  if (raw.trim()) return raw.trim().slice(0, 1_000);
  return `Search provider returned HTTP ${status}.`;
}

function extractErrorCode(status: number, data: unknown): string {
  const payload = extractErrorPayload(data);
  if (typeof payload.code === "string" && payload.code.trim()) {
    return payload.code.trim();
  }
  if (status === 401 || status === 403) return "authentication_failed";
  if (status === 402) return "insufficient_credits";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "provider_unavailable";
  return `http_${status}`;
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);

  const date = Date.parse(value);
  if (Number.isFinite(date)) {
    return Math.max(0, Math.ceil((date - Date.now()) / 1_000));
  }
  return undefined;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

function parseJson(raw: string): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export async function requestJson<T>(request: JsonRequest): Promise<T> {
  let attempt = 0;

  while (true) {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(new Error(`Request timed out after ${request.timeoutMs}ms`)),
      request.timeoutMs
    );
    timeout.unref();

    try {
      const response = await fetch(request.url, {
        method: request.method ?? "POST",
        headers: {
          Accept: "application/json",
          ...(request.body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...request.headers,
        },
        body: request.body !== undefined ? JSON.stringify(request.body) : undefined,
        signal: controller.signal,
      });

      const raw = await response.text();
      const data = parseJson(raw);

      if (!response.ok) {
        const retryAfterSeconds = parseRetryAfter(response.headers.get("retry-after"));
        const retryable = isRetryableStatus(response.status);
        const canRetry =
          attempt === 0 &&
          retryable &&
          (retryAfterSeconds === undefined || retryAfterSeconds <= 5);

        if (canRetry) {
          attempt += 1;
          await sleep(retryAfterSeconds ? retryAfterSeconds * 1_000 : 750);
          continue;
        }

        throw new ProviderError(extractErrorMessage(response.status, data, raw), {
          code: extractErrorCode(response.status, data),
          status: response.status,
          retryable,
          ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
          details: data,
        });
      }

      if (data === undefined) {
        throw new ProviderError("Search provider returned a non-JSON response.", {
          code: "invalid_response",
          status: response.status,
          retryable: false,
          details: raw.slice(0, 1_000),
        });
      }

      return data as T;
    } catch (error) {
      if (error instanceof ProviderError) throw error;

      const aborted = controller.signal.aborted;
      const message =
        aborted && controller.signal.reason instanceof Error
          ? controller.signal.reason.message
          : error instanceof Error
            ? error.message
            : String(error);

      if (attempt === 0) {
        attempt += 1;
        await sleep(500);
        continue;
      }

      throw new ProviderError(message, {
        code: aborted ? "request_timeout" : "network_error",
        retryable: true,
        cause: error,
      });
    } finally {
      clearTimeout(timeout);
    }
  }
}
