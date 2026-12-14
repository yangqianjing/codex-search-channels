export function createBridge(version) {
  const hostAvailable = Boolean(window.parent && window.parent !== window);
  const pending = new Map();
  let nextId = 1;
  let handlers = {
    onToolResult: () => {},
    onHostContext: () => {}
  };

  function post(message) {
    if (!hostAvailable) return false;
    window.parent.postMessage(message, "*");
    return true;
  }

  function makeError(error) {
    const message = error && typeof error.message === "string"
      ? error.message
      : "The MCP host returned a JSON-RPC error.";
    const result = new Error(message);
    result.name = "JsonRpcError";
    if (error && Number.isFinite(Number(error.code))) result.code = Number(error.code);
    if (error && error.data !== undefined) result.data = error.data;
    return result;
  }

  function request(method, params, timeoutMs) {
    if (!hostAvailable) return Promise.reject(new Error("No MCP Apps host is available."));
    const id = nextId++;
    const timeout = Number.isFinite(timeoutMs) ? timeoutMs : 45000;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        pending.delete(id);
        reject(new Error("The host did not respond in time."));
      }, timeout);
      pending.set(id, { resolve, reject, timer });
      try {
        post({ jsonrpc: "2.0", id, method, params: params || {} });
      } catch (error) {
        window.clearTimeout(timer);
        pending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  function notify(method, params) {
    const message = { jsonrpc: "2.0", method };
    if (params !== undefined) message.params = params;
    return post(message);
  }

  async function initialize() {
    const result = await request("ui/initialize", {
      protocolVersion: "2026-01-26",
      appInfo: { name: "search-channels-console", version },
      appCapabilities: {}
    }, 12000);
    notify("ui/notifications/initialized", {});
    return result;
  }

  function setHandlers(nextHandlers) {
    handlers = { ...handlers, ...nextHandlers };
  }

  window.addEventListener("message", (event) => {
    if (!hostAvailable || event.source !== window.parent) return;
    const message = event.data;
    if (!message || typeof message !== "object" || message.jsonrpc !== "2.0") return;

    if (
      message.id !== undefined &&
      !message.method &&
      (Object.prototype.hasOwnProperty.call(message, "result") || Object.prototype.hasOwnProperty.call(message, "error"))
    ) {
      const item = pending.get(message.id);
      if (!item) return;
      pending.delete(message.id);
      window.clearTimeout(item.timer);
      if (message.error) item.reject(makeError(message.error));
      else item.resolve(message.result);
      return;
    }

    if (message.method === "ui/notifications/tool-result") {
      handlers.onToolResult(message.params || {});
      return;
    }
    if (message.method === "ui/notifications/host-context-changed") {
      handlers.onHostContext(message.params || {});
    }
  });

  return { hostAvailable, request, initialize, setHandlers };
}

export function extractStructuredContent(raw) {
  if (!raw || typeof raw !== "object") return null;
  let current = raw;
  for (let depth = 0; depth < 5; depth += 1) {
    if (current.structuredContent && typeof current.structuredContent === "object") return current.structuredContent;
    if (current.result && typeof current.result === "object") {
      current = current.result;
      continue;
    }
    if (current.toolResult && typeof current.toolResult === "object") {
      current = current.toolResult;
      continue;
    }
    if (current.output && typeof current.output === "object") {
      current = current.output;
      continue;
    }
    break;
  }
  if (Array.isArray(current?.records) && Array.isArray(current?.daily)) return current;
  if (current && typeof current === "object" && Array.isArray(current.results)) return current;
  if (current && typeof current === "object" && Array.isArray(current.channels)) return current;
  if (current && typeof current === "object" && Array.isArray(current.content)) {
    for (const item of current.content) {
      if (!item || item.type !== "text" || typeof item.text !== "string") continue;
      const trimmed = item.text.trim();
      if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) continue;
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === "object") return parsed;
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function extractIsError(raw) {
  if (!raw || typeof raw !== "object") return false;
  if (raw.isError === true) return true;
  if (raw.result && typeof raw.result === "object" && raw.result.isError === true) return true;
  if (raw.toolResult && typeof raw.toolResult === "object" && raw.toolResult.isError === true) return true;
  return false;
}

export function toolResultText(raw) {
  if (!raw || typeof raw !== "object") return "";
  const content = Array.isArray(raw.content) ? raw.content : Array.isArray(raw.result?.content) ? raw.result.content : [];
  return content.filter((item) => item && item.type === "text" && typeof item.text === "string").map((item) => item.text.trim()).filter(Boolean).join("\n");
}

export function toolErrorMessage(raw) {
  return toolResultText(raw) || "The MCP tool returned an error without additional details.";
}

export function isConsolePayload(data) {
  return Boolean(data && typeof data === "object" && data.defaults && Array.isArray(data.channels));
}

export function isListPayload(data) {
  return Boolean(data && typeof data === "object" && Array.isArray(data.channels) && (Array.isArray(data.default_channels) || data.strategies));
}

export function isSearchPayload(data) {
  return Boolean(data && typeof data === "object" && Array.isArray(data.results) && (Array.isArray(data.errors) || Array.isArray(data.warnings) || typeof data.elapsed_ms === "number"));
}
