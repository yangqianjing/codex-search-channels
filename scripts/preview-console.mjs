import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const consolePath = fileURLToPath(new URL("../ui/search-console.html", import.meta.url));
const harnessPath = fileURLToPath(new URL("../ui/console-harness.html", import.meta.url));
const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? "127.0.0.1";

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? host}`);
  if (url.pathname !== "/" && url.pathname !== "/search-console.html" && url.pathname !== "/harness") {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }

  try {
    const html = await readFile(url.pathname === "/harness" ? harnessPath : consolePath, "utf8");
    response.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": url.pathname === "/harness"
        ? "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-src 'self';"
        : "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-ancestors *",
    });
    response.end(html);
  } catch (error) {
    response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    response.end(error instanceof Error ? error.message : String(error));
  }
});

server.listen(port, host, () => {
  console.log(`Search Channels Console preview: http://${host}:${port}/`);
});
