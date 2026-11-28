# Design Document: deploy

## Overview

One Oracle Cloud Always Free ARM VM serves everything. Caddy listens on ports 80 and 443, gets its own certificate, serves the static build and forwards `/api/*` to a Node process on `127.0.0.1:8787`. That process is a small HTTP shell around `POST` and `GET` from `api/narrate.ts`, so the narrator, the limits and the fallbacks are the code that already exists and is tested. systemd keeps the Node process running. `deploy/deploy.ps1` builds on the developer's machine, packs the result into one tar archive with the Windows built-in `tar.exe`, and sends it over the built-in OpenSSH. The VM already exists. A remote install step replaces the release directory, so files removed from `dist/` do not stay on the VM.

```
Judge's browser
      │ HTTPS 443 (HTTP 80 redirects)
      ▼
┌─────────────────────────── Oracle A1 VM (Ubuntu, arm64) ───────────────────────────┐
│ Caddy  ── static ──► /var/www/ghost-shift/dist     (copy of local dist/)            │
│   │                                                                                 │
│   └─ /api/* ──► 127.0.0.1:8787  Node: /opt/ghost-shift/server.mjs                   │
│                    └─ api/narrate.ts POST/GET → handleNarrate → narrate()           │
│                         env: /etc/ghost-shift/env (root, 600)  ← GEMINI_API_KEY     │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                   │ HTTPS, server side only
                                   ▼
                           Google Gemini (AI Studio)
```

Ground truth: `requirements.md` of this spec, `tech.md`, `structure.md`, `product.md`, `grounding.md`, `api/narrate.ts`, `api/_lib/*`, `vite.config.ts` (its dev route for `/api/narrate`), the Oracle notes at `D:\main\Documents\explore\projects\oracle-vm\README.md`.

## Facts and what is still unconfirmed

No command, SSH session or network call was run when this spec was written. The code facts below come from reading files. Everything else is marked unconfirmed, and "Confirm in" names the task that settles it. When a check disagrees with this document, the check wins and the task records the change in `deploy/README.md`.

| # | Fact | Source | Confirm in |
|---|---|---|---|
| F1 | `api/narrate.ts` exports `POST` and `GET`, takes `process.env`, and reads the client id from the first `X-Forwarded-For` entry | Read from the code | Known |
| F2 | The rate limiter and daily cap are in memory and reset on restart | `api/_lib/rate-limiter.ts` header comment | Known |
| F3 | The handler logs fixed-shape JSON lines only, with no client address | `api/_lib/log.ts` | Known |
| F4 | The UI calls the relative path `/api/narrate` and falls back to cached or template text when the call fails | `tech.md`, `product.md`; the client code was not read | 1.1 |
| F5 | `vite build --ssr` with `ssr.noExternal: true` makes one runnable ESM file that includes `@google/genai` and the JSON cache | Vite documentation, not tried with this repo or Vite 8 | 2.2 |
| F6 | The Oracle Ubuntu image blocks inbound 80 and 443 in its own firewall rules, in addition to the VCN rules | Common Oracle behaviour, not checked on this image | 5.1 |
| F7 | The login (assumed `ubuntu`) has passwordless `sudo`. The VM already exists (Q5), so the release and the login are read from it, not chosen | Common Oracle behaviour, not checked | 5.1 |
| F8 | Caddy's official apt repository has arm64 packages and installs `caddy` as an enabled systemd service | Caddy documentation, not checked | 5.2 |
| F9 | Caddy accepts `request_body { max_size 8KB }`, `header_up X-Forwarded-For {remote_host}` and `transport http { keepalive off }` as written below | Caddy documentation, not run | 3.1 (if Caddy is installed locally), 6.1 (`caddy validate`) |
| F10 | systemd reads `EnvironmentFile=` as root before it drops to the dynamic user, so a `root:root` mode 600 file works | systemd documentation | 7.7 |
| F11 | The dev machine has `tar.exe` (bsdtar) and the OpenSSH client (`ssh`) built in, so nothing is installed there (Q4). `rsync` is not part of Windows and is not used | General knowledge for current Windows 10 and 11, not checked on this machine | 1.1 |
| F12 | Oracle may reclaim an idle Always Free VM (A6) and may close an account idle for 30 days or more. The advisor accepted the risk (Q2) | Oracle notes, 2026-11-12 | 7.9, 7.8 |
| F13 | The allow-listed model names in `api/_lib/config.ts` are valid for the AI Studio key | Not verified live | 7.3 (the live call proves it) |
| F14 | A1 capacity can be unavailable in the home region ("out of host capacity") | Oracle notes | Not needed: the VM already exists (Q5) |
| F15 | `GET` to `api/narrate.ts` returns a JSON 405 from the handler, and a valid `POST` with live mode off returns a cached or template narration | Read from `handleNarrate`; not run | 2.1 (tests) |
| F16 | An archive made by Windows `tar.exe` unpacks on Ubuntu with GNU `tar -xf -`, and PowerShell 5.1 does not corrupt it when `cmd.exe` redirects the file into `ssh` (a PowerShell pipeline would re-encode the bytes) | General knowledge, not run | 4.1 (`tar.exe -tf` on the archive), 6.1 (first unpack on the VM) |

## Decisions

| # | Decision | Reason / alternative rejected |
|---|---|---|
| S1 | Reuse `api/narrate.ts`; write only a Node-to-Web `Request` shell. | `api/` belongs to `investigation-engine` and is tested. Rejected: a second handler (two places to keep in step, risk to the grounding rules). |
| S2 | The shell is split: `server/http.ts` (pure, testable, no listen) and `server/index.ts` (reads env, listens, handles signals). | Tests need the request logic without opening a port. `index.ts` has side effects, so it is excluded from tests. |
| S3 | Bundle with the Vite already in the repo (`server/vite.config.ts`, `build.ssr`). | No new dependency (`tech.md`). Rejected: esbuild or tsup as a new dependency; `tsx` on the VM (needs the full `node_modules`). |
| S4 | Server code goes in `dist-server/`, never in `dist/`. | The Caddy root must contain only public files; `server.mjs` imports the Gemini SDK. `check-bundle` already guards `dist/` against the SDK and key. |
| S5 | Node from the official tarball, same major version as the dev machine, SHA-256 checked, installed to `/usr/local`. | Ubuntu's package is usually older; a version match removes "works on my machine" for the bundle's target. Rejected: `curl \| bash` installers, nvm for a service account. |
| S6 | Plain systemd `DynamicUser=yes`; no created account. | No `useradd`, no file ownership to manage. The code and the env file are root- or deploy-user-owned and read-only to the service. |
| S7 | Caddy substitutes the domain at render time (`deploy.ps1` replaces `{$GS_DOMAIN}`), not at run time. | Avoids a systemd drop-in for Caddy and an extra file on the VM; `caddy validate` then checks the final text. |
| S8 | No SPA fallback in Caddy. | The app has one screen and no router in the steering files. A missing `/models/line3.glb` must stay a 404 so the scene's `asset-error` path stays honest. |
| S9 | The Deploy_Script is PowerShell. | The project shell is PowerShell 5.1. A bash script would need WSL for every run. |
| S10 | One archive, unpacked into a staging folder first; one remote command then swaps the release directory and installs the files. | A failed build, pack or upload leaves the previous site and service running; only the last step changes anything live. |
| S11 | `-Plan` prints the commands and connects to nothing. | Lets an agent run and review the script with fake values with no ADVISOR GATE. |
| S12 | Everything that depends on a secret or a console is a user task; everything that touches the VM is an ADVISOR GATE. | Hard rule of this spec. |
| S13 | A crash loop ends in a stopped unit, not endless restarts. | Bounds counter resets (and therefore cost) and keeps the static site and the offline fallback working. |
| S14 | Copy with `tar.exe` and `ssh` (Windows built-in), not `rsync`. The remote step renames the new `dist/` in and deletes the old one (Q4). | Nothing to install on the dev machine; stale files cannot survive a deploy, which `rsync --delete` used to guarantee. Rejected: `rsync` (not on Windows), `scp -r` (cannot remove stale files), piping `tar.exe` into `ssh` inside PowerShell 5.1 (re-encodes bytes). |

## Repository layout

```
server/
├─ http.ts                 createRequestListener, readListenConfig (pure; no listen, no process.exit)
├─ index.ts                entry: reads env, listens on loopback, signals, exit codes
├─ vite.config.ts          SSR build → dist-server/server.mjs
├─ http.test.ts            Requirement 12.1
└─ deploy-files.test.ts    Requirement 12.2
deploy/
├─ Caddyfile               {$GS_DOMAIN} placeholder
├─ ghost-shift.service     systemd unit
├─ ghost-shift.env.template   every setting except GEMINI_API_KEY
├─ deploy.ps1              build, upload, install, restart, smoke check
├─ deploy.local.conf       git-ignored; same names as the environment variables
└─ README.md               one-time setup, deploy, rollback, key replacement, idle-reclaim policy
dist-server/server.mjs     generated, git-ignored, never inside dist/
```

On the VM:

| Path | Owner · mode | Holds |
|---|---|---|
| `/usr/local/bin/node` | root · 755 | Node from the tarball |
| `/opt/ghost-shift/server.mjs`, `server.mjs.prev` | deploy user · 755 dir, 644 files | Server_Bundle and the one before it |
| `/var/www/ghost-shift/dist/` | deploy user · 755 dir, 644 files | Static_Root, the release directory. Each deploy replaces it as a whole (`dist.next` is renamed in, `dist.old` is deleted); the permissions are set by the remote step |
| `/etc/ghost-shift/` | root · 700 | |
| `/etc/ghost-shift/env` | root · 600 | Env_File, including `GEMINI_API_KEY` |
| `/etc/systemd/system/ghost-shift.service` | root · 644 | Unit |
| `/etc/caddy/Caddyfile` | root · 644 | Rendered Caddyfile |
| `~/gs-stage/release/` | deploy user · 755 | Unpacked archive (`dist/`, `server.mjs`, the Unit, the rendered Caddyfile). Cleared at the start of every deploy |

## Narrate_Server

### `server/http.ts`

```ts
export const MAX_REQUEST_BYTES = 8192;

export interface NarrateRoutes {
  POST(request: Request): Promise<Response>;
  GET(request: Request): Promise<Response>;
}

/** Node (req, res) listener around the two route functions. Never throws. */
export function createRequestListener(
  routes: NarrateRoutes,
  log?: (line: string) => void,       // default: console.log
): (req: IncomingMessage, res: ServerResponse) => void;

export type ListenConfig =
  | { ok: true; host: '127.0.0.1' | '::1'; port: number }
  | { ok: false; message: string };

export function readListenConfig(env: Readonly<Record<string, string | undefined>>): ListenConfig;
```

Request flow in `createRequestListener`:

1. Parse the path with `new URL(req.url ?? '/', 'http://localhost').pathname`. Not `/api/narrate` → 404 JSON.
2. `GET` → `routes.GET`; anything else → `routes.POST` (which answers 405 for non-POST). `HEAD` and `OPTIONS` therefore get the handler's 405 JSON.
3. Body: if `content-length` is above 8,192 → 413 JSON, handler not called. Otherwise collect chunks from `req`; the moment the total passes 8,192 → 413 JSON with `Connection: close`, then destroy the socket after the response is flushed. `GET` ignores the body.
4. Build `new Request('http://localhost/api/narrate', { method, headers, body })`. Headers are copied from `req.headers` (array values joined with `, `). The body is the collected `Buffer` (the handler's own `readLimited` still applies its 4,096-byte rule).
5. `await` the route, write `status`, the response headers and the body bytes.
6. Any thrown error: `log('{"evt":"server-error"}')` and a 500 `{"error":"Server error"}` if headers are not yet sent; otherwise end the response. No error text, stack or request data is logged.

`X-Forwarded-For` reaches `api/narrate.ts` untouched, because Caddy has already replaced it (D6). The Node server never reads `req.socket.remoteAddress`: behind Caddy that is always `127.0.0.1`, which would put every visitor in one rate-limit bucket.

`readListenConfig`: `HOST` default `127.0.0.1`, accepted values `127.0.0.1` and `::1` only; `PORT` default `8787`, an integer string in 1 to 65535. Anything else returns `{ ok: false, message }` with a fixed text that names the variable and never echoes the value.

### `server/index.ts`

```ts
import { GET, POST } from '../api/narrate';
// readListenConfig → exit(1) with the message if not ok
// createServer(createRequestListener({ POST, GET }))
// server.headersTimeout = 10_000; server.requestTimeout = 15_000
// listen(port, host) → console.log('{"evt":"server-listen","port":<n>}')
// SIGTERM, SIGINT → server.close(); setTimeout(() => process.exit(1), 5000).unref(); on close exit(0)
```

`api/narrate.ts` is imported by a relative path, so the lint rule that keeps `src/` out of `api/` is not involved. `server/` is outside `src/`, so `src/` cannot reach it, and the new dependency rule (Requirement 11.1) keeps it that way.

### Server_Bundle (`server/vite.config.ts`)

```ts
import { defineConfig } from 'vite';
export default defineConfig({
  ssr: { noExternal: true },
  build: {
    ssr: 'server/index.ts',
    outDir: 'dist-server',
    emptyOutDir: true,
    target: 'node<major>',            // the VM's Node major, read in task 1.1
    rollupOptions: { output: { format: 'es', entryFileNames: 'server.mjs' } },
  },
});
```

Run as `npx vite build -c server/vite.config.ts`. The root `vite.config.ts` is not touched except for the Vitest `include` line. If Vite 8 spells an option differently, task 2.2 uses the real name and records it. If `@google/genai` will not bundle (F5), the task stops (Requirement 2.6).

## Caddyfile (`deploy/Caddyfile`)

```
{$GS_DOMAIN} {
	encode zstd gzip

	header {
		X-Content-Type-Options nosniff
		Referrer-Policy no-referrer
		-Server
	}

	handle /api/* {
		request_body {
			max_size 8KB
		}
		reverse_proxy 127.0.0.1:8787 {
			header_up X-Forwarded-For {remote_host}
			transport http {
				keepalive off
			}
		}
	}

	handle {
		root * /var/www/ghost-shift/dist
		@assets path /assets/*
		header @assets Cache-Control "public, max-age=31536000, immutable"
		@entry path / /index.html
		header @entry Cache-Control "no-cache"
		@models path /models/*
		header @models Cache-Control "public, max-age=3600"
		file_server
	}
}
```

- No `tls` line: Caddy's automatic HTTPS gets and renews a certificate for `{$GS_DOMAIN}` and redirects port 80. This needs ports 80 and 443 open and the DNS name pointing at the VM (A2).
- Access logs are off by default in Caddy v2, so client addresses are not kept. Do not add a `log` directive.
- `header_up X-Forwarded-For {remote_host}` sets the header to the connecting address. A value sent by the client is replaced, not appended to (D6).
- The `/models/` cache is one hour because `line3.glb` is not content-hashed. `/assets/*` files are hashed by Vite and can be immutable.
- Syntax is checked by `caddy validate` in the remote step of the Deploy_Script (F9). It is also checked locally in task 3.1 if Caddy happens to be installed there. Nothing installs it.

## systemd unit (`deploy/ghost-shift.service`)

```
[Unit]
Description=Ghost Shift narrate server (loopback only)
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
Type=simple
ExecStart=/usr/local/bin/node --max-old-space-size=256 /opt/ghost-shift/server.mjs
EnvironmentFile=/etc/ghost-shift/env
Environment=NODE_ENV=production
Restart=on-failure
RestartSec=5

DynamicUser=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectControlGroups=yes
LockPersonality=yes
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
MemoryMax=512M

[Install]
WantedBy=multi-user.target
```

- `EnvironmentFile=` has no leading `-`. A missing Env_File makes the unit fail loudly instead of starting without a key. The static site and the offline fallback still work.
- `MemoryDenyWriteExecute` is left off on purpose: V8 needs writable and executable memory.
- No `Environment=` line sets `GEMINI_*` or `NARRATE_*`. Everything that can change lives in the Env_File.
- Failure behaviour: five starts in 300 s are allowed. The sixth is refused and the unit shows `failed` until someone runs `systemctl reset-failed` and starts it (S13).

## Env_File template (`deploy/ghost-shift.env.template`)

```
# Not secret. Copy to /etc/ghost-shift/env on the VM (root, mode 600).
# GEMINI_API_KEY is added on the VM by hand and is never written here.
HOST=127.0.0.1
PORT=8787
NARRATE_LIVE=on
GEMINI_MODEL=gemini-3.6-flash
NARRATE_DAILY_CAP=150
NARRATE_CLIENT_MAX=4
NARRATE_CLIENT_WINDOW_S=3600
NARRATE_ATTEMPT_TIMEOUT_MS=4000
```

The numbers are the advisor's decision (Q3, 2026-11-28). The code defaults are 8, 4 and 3,600; the daily cap is raised to 150 for a judging window with several judges. The model name must be in `ALLOWED_MODELS` in `api/_lib/config.ts`.

## Secrets

- `GEMINI_API_KEY` lives only in `/etc/ghost-shift/env` on the VM, owner root, mode 600, in a directory of mode 700. It never goes in the repository, in `.kiro/`, in any log or journal line, in `dist/`, in `dist-server/`, in the Deploy_Config, in an SSH argument, or in a report or chat message.
- The client bundle never sees it: only `server/` and `api/` read the environment, and `check-bundle` (run by `npm run build`) already fails the build if a key or the SDK appears in `dist/`.
- The user enters the key in an interactive SSH session with a silent prompt, so it is not echoed and not stored in shell history:
  `read -rs -p 'Key: ' K; echo; printf 'GEMINI_API_KEY=%s\n' "$K" | sudo tee -a /etc/ghost-shift/env >/dev/null; unset K`
  The executor checks only `sudo stat -c '%U:%G %a' /etc/ghost-shift/env` and `sudo grep -c '^GEMINI_API_KEY=.' /etc/ghost-shift/env` (expected `root:root 600` and `1`).
- `deploy.ps1` uploads no env file and never opens the SSH key file. It passes the key's path to `ssh -i` and nothing else.
- To replace the key: edit the file in an SSH session (`sudo -e /etc/ghost-shift/env`), then `sudo systemctl restart ghost-shift`.
- No `.env` or `.env.*` file is read or written by any task.

## Deploy_Script (`deploy/deploy.ps1`)

```
param([switch]$Plan, [switch]$SkipBuild)
```

1. **Config.** For each of `GS_DEPLOY_HOST`, `GS_DEPLOY_USER`, `GS_DEPLOY_KEY`, `GS_DOMAIN` (required) and `GS_DEPLOY_PORT` (default 22): use the environment variable if set, else the line in `deploy/deploy.local.conf` (parsed as `NAME=value` text, never executed). Validate with fixed patterns before any command runs. Unless `-Plan`, check that the key path exists with `Test-Path` (the file is not opened). Check that `node`, `npm`, `ssh`, `tar` and `curl.exe` are on `PATH`; name the missing one. Nothing is installed to fix that.
2. **Build.** Unless `-SkipBuild`: `npm run build`, then `npx vite build -c server/vite.config.ts`. Then require `dist/index.html`, `dist/models/line3.glb` and `dist-server/server.mjs`.
3. **Render and pack.** Read `deploy/Caddyfile`, replace `{$GS_DOMAIN}` with the domain, and write LF-only text into a new temp folder `$env:TEMP\gs-release-<random>` next to copies of `dist/`, `server.mjs` and `deploy/ghost-shift.service`. Run `tar.exe -cf <temp>\release.tar -C <temp>\release .`. Delete the temp folder at the end, also on failure.
4. **Upload.** With `ssh -i <key> -p <port> -o StrictHostKeyChecking=accept-new`, one call, the archive as stdin. PowerShell 5.1 re-encodes bytes sent through its pipeline, so the script runs the call through `cmd.exe /c` with a file redirect (`< release.tar`), building the command line as one string:
   ```
   rm -rf "$HOME/gs-stage/release" && mkdir -p "$HOME/gs-stage/release" && tar -xf - --no-same-owner -C "$HOME/gs-stage/release"
   ```
   Nothing live changes yet. If this call fails, the previous site and service keep running.
5. **Install** (one SSH call, script text sent on stdin with LF endings; text only, so the pipeline is safe here):
   ```
   set -euo pipefail
   R="$HOME/gs-stage/release"
   D=/var/www/ghost-shift
   test -f "$R/dist/index.html" && test -f "$R/server.mjs"
   sudo test -f /etc/ghost-shift/env || { echo 'missing /etc/ghost-shift/env'; exit 1; }
   caddy validate --config "$R/Caddyfile" --adapter caddyfile
   find "$R/dist" -type d -exec chmod 755 {} +
   find "$R/dist" -type f -exec chmod 644 {} +
   rm -rf "$D/dist.next" "$D/dist.old"
   mv "$R/dist" "$D/dist.next"
   if [ -d "$D/dist" ]; then mv "$D/dist" "$D/dist.old"; fi
   mv "$D/dist.next" "$D/dist"
   rm -rf "$D/dist.old"
   if [ -f /opt/ghost-shift/server.mjs ]; then cp -f /opt/ghost-shift/server.mjs /opt/ghost-shift/server.mjs.prev; fi
   install -m 644 "$R/server.mjs" /opt/ghost-shift/server.mjs
   sudo install -m 644 "$R/ghost-shift.service" /etc/systemd/system/ghost-shift.service
   sudo install -m 644 "$R/Caddyfile" /etc/caddy/Caddyfile
   sudo systemctl daemon-reload
   sudo systemctl enable ghost-shift
   sudo systemctl restart ghost-shift
   sudo systemctl reload caddy || sudo systemctl restart caddy
   systemctl is-active ghost-shift caddy
   ```
   The `dist` swap is where stale files go: the old tree is renamed aside and deleted after the new one is in place, so nothing that was removed locally stays on the VM. The only `rm -rf` targets are `$HOME/gs-stage/release`, `$D/dist.next` and `$D/dist.old`. Task 4.1 checks that no other `rm` appears in the script. The `mv` of the staged `dist` can copy across file systems, so it is done first, before the live `dist` is touched; the two renames after it are in one directory.
6. **Smoke check.** `curl.exe -sS -o NUL -w "%{http_code}" https://<domain>/` expects 200; the same for `GET https://<domain>/api/narrate` expects 405. Exit non-zero otherwise.

`-Plan` runs steps 1 and 3 in memory (no temp folder, no `tar.exe`), prints steps 2, 4, 5 and 6 as the commands above with `<GS_DEPLOY_KEY>` in place of the key path, and runs nothing else. It skips the key-existence and tool checks.

`PowerShell 5.1` notes: no `&&` or `??`; check `$LASTEXITCODE` after each native command; write remote text through `[IO.File]::WriteAllText` or stdin with `` `n `` line endings so CRLF never reaches bash; never pipe the archive through PowerShell (F16). If a Windows `tar.exe` archive does not unpack on the VM, the first deploy (6.1) stops and reports it.

Rollback: `ssh … 'sudo install -m 755 /opt/ghost-shift/server.mjs.prev /opt/ghost-shift/server.mjs && sudo systemctl restart ghost-shift'` (documented in `deploy/README.md`; run only with approval). Assets roll back by deploying an earlier commit.

## Network

| Layer | Rule |
|---|---|
| VCN security list / NSG | Ingress TCP 80, 443 from `0.0.0.0/0`; TCP 22 from the user's address range; nothing else |
| Instance firewall (Oracle Ubuntu image) | Same three ports allowed and saved so they survive reboot (F6). The commands are in task 5.3 |
| Node server | `127.0.0.1:8787` only (D5); reachable from outside = failure of 7.7 |
| DNS | One A record for `GS_DOMAIN` → the VM's public IP, set before the first deploy |

The VM's public IP can change if the instance is stopped and recreated. A reserved public IP (free while attached) avoids that. This is part of task 5.0.

## Cost and limit guardrails

- **What spends money:** only Gemini calls. The VM and Caddy cost nothing.
- **Who stops it:** `NARRATE_DAILY_CAP` (one counter per UTC day), `NARRATE_CLIENT_MAX` per `NARRATE_CLIENT_WINDOW_S` per client, `maxOutputTokens` and temperature in the provider, and the cache-first order in `narrate()`. The cap counts model attempts: a rejected answer is retried once, so one question can use two.
- **Worst case per day** = `NARRATE_DAILY_CAP × (1 + restarts that day)`. Restarts come from deploys (one each) and boots. A crash loop is cut at five starts per 300 s by the Unit. The advisor accepted that a restart resets the counters (Q7). At cap 150 and no restart the ceiling is 150 attempts per day, 9,300 over the 62 days, so US$10 allows about US$0.001 per attempt. With ten restarts in one day the ceiling is 1,650 attempts. The cost of one attempt is not known yet; it is measured from the first live checks (task 7.3). If it comes out above about US$0.001, the user and the advisor lower the cap before judging starts, so that `cap × cost × 62 days ≤ US$10` (62 days from 2026-11-28 to 2027-01-29).
- **Alert, not cap:** a Google billing budget alert emails the user and does not stop spending. The daily cap is the only hard limit. The user sets the alert before live mode is on (Requirement 8.4).
- **Fallback:** when a limit is hit or the call fails, the handler serves cached testimony, then template text, with no error shown.

## Staying up until 2027-01-29

- **Boot:** `caddy` and `ghost-shift` are `enabled`. The reboot check (7.5) proves it.
- **Certificate:** Caddy renews well before expiry as long as it runs, ports 80 and 443 stay open and the DNS name still points at the VM. The verification records `notAfter`; nothing is renewed by hand.
- **Idle reclaim and account closure (F12).** Oracle's published rule looks at seven days of CPU, network and memory use, and a quiet static site may fall under it. The Oracle notes do not say whether upgrading to a pay-as-you-go account removes the rule, so this spec does not assume it does. The options were:
  1. **Accept, monitor, be able to rebuild.** An external uptime check, the repo-only rebuild runbook and a spare day to run it. No extra risk of charges. A reclaimed VM is down until rebuilt.
  2. **Upgrade the account to pay-as-you-go,** if Oracle's current documentation says that ends idle reclaim. Resources stay free inside the allowances, but a mistake outside them is billed.
  3. **Keep-warm load** to stay above the thresholds. Rejected: it burns the allowance on purpose and may breach Oracle's terms.
  The advisor chose option 1 (Q2, 2026-11-28): an uptime check (task 7.9, service named by the user, Q8), a console sign-in at least every 30 days, and the rebuild runbook. Option 2 is not used.
- **Rebuild path:** all setup steps are in `deploy/README.md`, in order, using only the repository, the Deploy_Config and a new Gemini key if needed.
- **Single VM, no SLA** (Oracle notes). The game and the offline fallback are static, so an outage only affects live narration if the VM is up but the Node process is down, and nothing if Caddy is up.

## Verification plan (Requirement 10)

All checks run from a signed-out browser on a network other than the VM's (a phone hotspot is enough), except 10.1's `curl` and `openssl` parts, which run from the dev machine. `<domain>` is the value of `GS_DOMAIN` in the Deploy_Config (Q1); it is never written into a committed file or a log row.

| Check | Steps | Pass |
|---|---|---|
| Certificate | `curl.exe -sSI https://<domain>/`; `openssl s_client -connect <domain>:443 -servername <domain>` (look at issuer, SAN, `notAfter`); open `http://<domain>/` | 200 without `-k`; name matches; `notAfter` in the future; HTTP redirects to HTTPS; no browser warning |
| Full case | Open the URL; cold open; accuse `H1-motor-thermal`; read the verdict; pin the three H3 items (a `SPD` sample < 1150 at or after t=370, current-rise evidence at or after t=370, `EV-SPD-015610`); accuse `H3-jam`; read the coroner's report | H1 contradicted with the speed drop shown; H3 supported; report shown; "Simulated incident" label visible; `/models/line3.glb` 200 or a silent 2D fallback; console clean |
| Live narrator | Ask The Belt at a cursor after t=380 a free-text question that is not an intent, for example "Describe the last thing you felt before you stopped." Read the response in the Network tab | `POST /api/narrate` 200, body has `"source":"live"` (at most two such calls) |
| Route blocked | Network request blocking for `*/api/narrate`; reload; ask two questions; accuse again | Testimony appears from cache or templates, no error dialog, the case still resolves |
| Server down (gated) | `sudo systemctl stop ghost-shift`; ask a question in the browser; `sudo systemctl start ghost-shift` | Same as blocked; service `active` again afterwards |
| Reboot (gated) | `sudo reboot`; wait; load the site and `GET /api/narrate` | Both come back with no manual step |
| Exposure and secrets (gated) | `ss -ltn` on the VM; `Test-NetConnection <host> -Port 8787` from the dev machine; `stat` and `grep -c` on the Env_File; `journalctl -u ghost-shift` filtered with `grep -c 'AIza'` | 8787 on 127.0.0.1 only; probe fails; `root:root 600` and one key line; zero matches in the journal |

If a step fails, the task stops and reports the observed behaviour. No step is retried with different expectations.

## Ownership

Add this row to the `structure.md` spec ownership table (Requirement 11):

| Spec | Owns |
|---|---|
| `deploy` | `server/**`, `deploy/**`, `dist-server/` (generated). It may also change: `.gitignore` (`dist-server/`, `deploy/*.local.*`); `tsconfig.server.json` (`include` gains `server`); `eslint.config.js` (`ignores` gains `dist-server`, and the Node-server block's `files` gains `server/**/*.ts`); the `node` project `include` of `vite.config.ts` (gains `server/**/*.test.ts`); the Hosting line of `tech.md` and the word "serverless" in its LLM bullet; and the layout (including the `api/narrate.ts` line, reworded to drop "serverless") and dependency rules of `structure.md`. It consumes `POST` and `GET` from `api/narrate.ts` and never changes `api` (including its comment, which `investigation-engine` owns), `src`, `scripts`, `tests`, `package.json` or `.kiro/hooks`. |

Layout additions for `structure.md`:

```
├─ server/                 deploy: Node shell around api/narrate.ts, SSR build config, tests
├─ deploy/                 deploy: Caddyfile, systemd unit, env template, deploy.ps1, runbook
├─ dist-server/            generated server bundle, git-ignored, never inside dist/
```

Dependency rule: "`server/` may import `api/narrate` (and Node built-ins). It never imports `src/ui` or `src/scene`. Nothing imports from `server/`."

## Tests (Requirement 12)

All run in the Vitest `node` project, open no connection except a local listener on port 0, and need no VM, Caddy or Gemini.

| File | Asserts |
|---|---|
| `server/http.test.ts` | Route table (path and method). 404 body. 413 for a declared length over 8,192 and for a streamed body over 8,192, with the fake route never called. A route that throws gives 500 `{"error":"Server error"}` with no stack and one `server-error` log line. `X-Forwarded-For` arrives at the route's `Request` unchanged. `readListenConfig`: defaults, rejects `0.0.0.0` and `localhost` for HOST, rejects PORT `0`, `65536`, `abc`, and never echoes the bad value. With the real `api/narrate.ts` and an env without `NARRATE_LIVE`, a valid `POST` body returns 200 with `source` of `cache` or `template`, and `GET` returns 405. |
| `server/deploy-files.test.ts` | None of the three files contains a carriage return (a CR at the end of `NARRATE_LIVE=on` would turn live mode off and one in the unit would break it). Caddyfile: one site block with address `{$GS_DOMAIN}`, no `tls`, no `log`, proxy target `127.0.0.1:8787`, `X-Forwarded-For` set, `max_size` present, root path, no `try_files`, no `Strict-Transport-Security`, no IP or e-mail. Unit: items of 4.1 to 4.4 including no `GEMINI_` or `NARRATE_` text. Template: parses as `KEY=VALUE` lines, has no `GEMINI_API_KEY`, and `readServerConfig` on it logs no `config-invalid` and returns `live: true`, a model in `ALLOWED_MODELS`, a daily cap of 150, a client maximum of 4 and a window of 3,600 s (Q3). |

Every test names the requirement in a comment. A failing test says what to fix (for example "Caddyfile must not contain tls internal").

## Risks

| Risk | Effect | Handling |
|---|---|---|
| `@google/genai` will not bundle into one file (F5) | Bundle fails or crashes at start | Task 2.2 runs it outside the repo. If it fails, stop; the fallback is an `npm ci --omit=dev` on the VM, which is gated (Requirement 2.6) |
| Caddy cannot get a certificate (no DNS yet, port 80 blocked, rate limit) | Browser warning or no site | DNS and both firewalls are set before the first deploy (5.0, 5.3); the name is a domain the user owns (Q1), so no certificate rate limit is shared with strangers |
| No `tar.exe` or `ssh` on the dev machine (F11), or a tar archive that does not unpack on the VM (F16) | Deploy script stops before anything live changes | The script names the missing tool and stops; nothing is installed on the dev machine (Q4); the first deploy (6.1) reports an unpack failure |
| A stale file survives a deploy | Old asset served | The remote step renames the new `dist/` in and deletes the old tree (S14); task 6.1 compares the file count on the VM with the local `dist/` |
| Idle reclaim or account closure (F12) | Site gone | Accepted (Q2); runbook rebuild; uptime check (7.9); sign-in every 30 days |
| A restart resets the daily cap | Spend above plan | Accepted (Q7); worst-case formula; start limit; cap 150 (Q3), lowered if the measured cost per attempt is above about US$0.001 |
| Rate-limit bucket spoofing through `X-Forwarded-For` | One client uses many buckets | Caddy replaces the header (D6); Node listens on loopback only, so nothing else can reach it |
| Key leak | Budget loss | Secrets section, `grep -c` checks, journal check in 7.7 |
| Windows line endings in remote scripts | Bash errors | LF-only text, stdin transport |
| `ProtectSystem=strict` or `DynamicUser` breaks Node | Service fails to start | The first start is observed in task 6.1 with `journalctl -u ghost-shift -n 20` (fixed-shape lines only) |
