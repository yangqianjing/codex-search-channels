# Security Policy

## Never publish secrets

This project uses user-level environment variables:

- `EXA_API_KEY`
- `KEENABLE_API_KEY`

Never commit a populated `.env` file, paste a key into an issue, or include a key
in logs or screenshots.

If a key is exposed:

1. Revoke it at the provider immediately.
2. Create a replacement key.
3. Update the Windows user environment with `.\scripts\set-api-key.ps1`.
4. Fully restart Codex.
5. Remove the secret from Git history before making the repository public.

## Reporting a vulnerability

Do not open a public issue containing an exploit or secret. Contact the repository
owner through GitHub's private security advisory feature when it is available.

Include the affected version, reproduction steps, impact, and any suggested
mitigation. Do not include real API keys or private search queries.

## Data flow

Search queries, domain filters, and date filters are sent to the selected search
providers. API keys are read from the process environment and are not returned by
MCP tools.

The bundled MCP server writes diagnostic logs only to stderr so the stdio protocol
stream remains valid.
