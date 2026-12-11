import type { ChannelId, SearchErrorInfo } from "./types.js";

export class ProviderError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly retryable: boolean;
  readonly retryAfterSeconds?: number;
  readonly details?: unknown;

  constructor(
    message: string,
    options: {
      code: string;
      status?: number;
      retryable?: boolean;
      retryAfterSeconds?: number;
      details?: unknown;
      cause?: unknown;
    }
  ) {
    super(message, { cause: options.cause });
    this.name = "ProviderError";
    this.code = options.code;
    this.status = options.status;
    this.retryable = options.retryable ?? false;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.details = options.details;
  }
}

export function toSearchError(
  channel: ChannelId,
  error: unknown
): SearchErrorInfo {
  if (error instanceof ProviderError) {
    return {
      channel,
      code: error.code,
      message: error.message,
      retryable: error.retryable,
      ...(error.status !== undefined ? { status: error.status } : {}),
      ...(error.retryAfterSeconds !== undefined
        ? { retry_after_seconds: error.retryAfterSeconds }
        : {}),
    };
  }

  if (error instanceof Error) {
    return {
      channel,
      code: "unexpected_error",
      message: error.message,
      retryable: false,
    };
  }

  return {
    channel,
    code: "unexpected_error",
    message: String(error),
    retryable: false,
  };
}
