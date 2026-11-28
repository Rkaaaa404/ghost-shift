# Requirements Document: deploy

## Introduction

Ghost Shift is a static Vite build plus one function, `POST /api/narrate`. `tech.md` says the host "is not chosen yet". This spec chooses it: one Oracle Cloud Always Free ARM VM (`VM.Standard.A1.Flex`, 2 OCPU, 12 GB, Ubuntu). Caddy serves `dist/` over HTTPS with automatic certificates and proxies `/api/*` to one small Node process. systemd keeps that process running. A PowerShell script builds on the developer's machine and copies the result to the VM as a tar archive over the Windows built-in OpenSSH. The VM already exists (advisor resolution Q5). The site must stay up, and cost nothing, until judging ends on **2027-01-29**. Today is 2026-11-28, so the window is 62 days.

Nothing in the game changes. The server wraps the code that already exists: `api/narrate.ts` exports `POST` and `GET`, and calls `handleNarrate` in `api/_lib/handler.ts`, which calls `narrate()` from `src/engine`. This spec adds a Node HTTP shell around those exports, plus config files and a deploy script. The server limits `tech.md` requires (daily cap, per-client rate limit, low token and temperature settings, fall back to cached or template testimony) already live in `api/_lib/` and stay there.

Ground truth: `.kiro/steering/tech.md` (Hosting, LLM budget and safety), `structure.md` (Dependency rules, Spec ownership), `product.md` ("Fully playable offline", "Simulated, and labeled as such"), `grounding.md` (Fallback tiers, Prompts and secrets), `#case-1` (the verification walkthrough only), `api/narrate.ts`, `api/_lib/handler.ts`, `api/_lib/config.ts`, `api/_lib/rate-limiter.ts`, `api/_lib/request.ts`, and the Oracle notes in `D:\main\Documents\explore\projects\oracle-vm\README.md` (last checked 2026-11-12).

### How this spec relates to the steering files

| Amended | Was | Becomes |
|---|---|---|
| `tech.md` Hosting line | "static frontend + one serverless function at `/api/narrate`. The host is not chosen yet" | The Oracle VM stack of this spec; the handler stays a thin adapter around `narrate()` |
| `tech.md` LLM bullet | "called **only** from a serverless function" | The same sentence with "serverless function" replaced by "the server-side narrate handler" (advisor resolution Q6) |
| `structure.md` | No `server/` or `deploy/` folders; the `api/narrate.ts` layout line says "serverless adapter" | Layout entries, one dependency rule and an ownership row for this spec, and the word "serverless" reworded in the `api/narrate.ts` layout line (Requirement 11) |

No other steering text changes. The comment in `api/narrate.ts` ("Replace when a host is chosen") belongs to `investigation-engine`; this spec does not edit it (Q6).

### Current seam (read from the code on this run)

- `api/narrate.ts` exports `POST(request)` and `GET(request)`. Both call `handleNarrate(request, { clientId, env: process.env })`. `clientId` is the first `X-Forwarded-For` entry, cut to 64 characters, or `undefined`.
- `handleNarrate` rejects every non-POST method with a JSON 405 before it builds the ledger or calls the model. The client uses `GET` as an availability probe.
- `readServerConfig` reads `NARRATE_LIVE` (live only when exactly `on`), `GEMINI_MODEL` (allow-list in `config.ts`, default `gemini-3.6-flash`), `NARRATE_DAILY_CAP` (default 8), `NARRATE_CLIENT_MAX` (default 4), `NARRATE_CLIENT_WINDOW_S` (default 3600) and `NARRATE_ATTEMPT_TIMEOUT_MS` (default 4000, clamped to 1000 to 8000). The key comes from `GEMINI_API_KEY`.
- The rate limiter's counters are in memory. They reset when the process restarts. On one long-lived process they are shared by every request, which serverless could not guarantee.
- `parseNarrateBody` caps the body at 4,096 bytes and answers 413 above that.
- The log writes one JSON line per request with fixed fields. It cannot express a key, a prompt, a question or a client address.
- `vite.config.ts` has a dev-only plugin that turns a Node request into a Web `Request`. The server adapter in this spec follows the same shape.
- `tsconfig.server.json` includes only `api` and `scripts`. `eslint.config.js` applies the server import rules to `api/**/*.ts` and `scripts/**/*.ts`. The Vitest `node` project includes `src`, `scripts`, `api` and `tests`.

## Assumptions

1. **A1 · The VM already exists.** No task creates a VM (Q5). The user checks the network rules and sets the DNS record in the Oracle console and at the domain's DNS host (task 5.0). No agent run does that. SSH to the VM already works for the user through `oracle-vm/connect.ps1`.
2. **A2 · A host name is required.** Caddy gets certificates from a public CA by proving control of a name. The name is a domain the user owns (Q1). It is read from `GS_DOMAIN` in the git-ignored Deploy_Config and is never written in a committed file, a log row or a report.
3. **A3 · Shell.** The developer machine runs Windows PowerShell 5.1 (no `&&`, no `??`). The VM runs bash.
4. **A4 · No SSH, no install, no network write in an agent run** unless the user has approved the task marked "ADVISOR GATE". This session also ran no commands; every fact below that needs a command to confirm is listed in `design.md` (Facts) with the task that confirms it.
5. **A5 · The client calls the same origin.** The UI posts to the relative path `/api/narrate`. Task 1.1 confirms this by reading the client code.
6. **A6 · Oracle can reclaim idle Always Free VMs.** Source: the Oracle notes, last checked 2026-11-12. The rule assessed over seven days is: CPU 95th percentile under 20%, network under 20%, and (for A1 shapes) memory under 20%. A quiet judging site can meet that. Requirement 9 deals with it; the advisor accepted the risk with an uptime check, a console sign-in every 30 days and a rebuild runbook (Q2).
7. **A7 · The budget is US$10 for the model**, through 2027-01-29 (`tech.md`). That is about US$0.16 per day. The VM itself must cost US$0.

## Decisions made (override if you disagree)

1. **D1 · No Docker.** One Node file and Caddy run as plain systemd services. Docker adds an engine, images and a registry for one 300 KB script. The Oracle notes suggest Docker Compose for larger stacks; this stack has no database.
2. **D2 · One bundled file.** The server is built into `dist-server/server.mjs` with the Vite build already in the repo (`ssr.noExternal: true`). The VM needs Node and the file, and nothing from npm. Rejected: running TypeScript on the VM with `tsx` (needs the whole `node_modules` tree, which is an install on the VM); and adding esbuild or another bundler as a dependency.
3. **D3 · Node from the official tarball.** Ubuntu's own `nodejs` package is older than the project needs. Install the same major version as the developer's `node --version`, from `nodejs.org`, with its SHA-256 checked. Rejected: a `curl | bash` setup script.
4. **D4 · The server reuses `api/narrate.ts`.** The new code only converts a Node request into a Web `Request` and a Web `Response` back into a Node response. It never calls `handleNarrate`, `narrate`, the limiter or the config reader directly. All of `api/` stays unchanged, so `investigation-engine` keeps ownership.
5. **D5 · The Node server listens on loopback only.** Port 8787 is never opened in any firewall. Only Caddy faces the internet (ports 80 and 443).
6. **D6 · Caddy sets the client address.** `reverse_proxy` is told to set `X-Forwarded-For` to the connecting address, replacing any value the client sent. The rate limiter keys on that header, so a client cannot choose its own bucket.
7. **D7 · The key lives in one file on the VM.** `/etc/ghost-shift/env`, owner root, mode 600. systemd reads it as root and gives the variables to the service. The user types the key into the file; no agent handles it (Requirement 5).
8. **D8 · Fail closed on a crash loop.** The unit stops restarting after 5 failures in 5 minutes. The static site keeps working, the client falls back to cached testimony, and the in-memory counters cannot be reset more than a handful of times per day.
9. **D9 · No HSTS header.** A browser that has seen HSTS refuses to open the site if the certificate ever breaks, and a judge cannot click through. Caddy already redirects HTTP to HTTPS.
10. **D10 · Deploy by copying one archive.** `deploy/deploy.ps1` builds locally, packs `dist/`, the server bundle, the Unit and the rendered Caddyfile into one tar archive with the Windows built-in `tar.exe`, and sends it over the built-in OpenSSH. Nothing is installed on the dev machine and nothing is built on the VM (Q4). The archive is unpacked into a staging folder first, so a failed upload leaves the old site working. The one remote install step then replaces the release directory on the VM (`/var/www/ghost-shift/dist`) by renaming, so a file removed from `dist/` does not survive. This replaces `rsync --delete`.
11. **D11 · Steering first.** `structure.md` and `tech.md` change before any other file (Requirement 11).
12. **D12 · The deploy script has a no-network `-Plan` mode.** An agent can run it to see every command it would run, without connecting anywhere.

## Decisions needed

None that block writing the spec. The advisor answered on 2026-11-28 (domain, idle-reclaim policy, daily cap, copy tool, existing VM, wording, counters). They are recorded in "Advisor resolutions (2026-11-28)" at the end of `tasks.md`. The only open question is the uptime-check service (Q8), which belongs to the user.

## Glossary

- **Narrate_Server**: `server/index.ts` and `server/http.ts`, the Node HTTP shell.
- **Server_Bundle**: `dist-server/server.mjs`, the one-file build of the Narrate_Server and everything it imports.
- **Static_Root**: `/var/www/ghost-shift/dist` on the VM, a copy of local `dist/`.
- **Env_File**: `/etc/ghost-shift/env` on the VM.
- **Caddyfile**: `deploy/Caddyfile`, with `{$GS_DOMAIN}` as the site address placeholder. The deploy script replaces the placeholder with the real name before upload.
- **Unit**: `deploy/ghost-shift.service`, the systemd unit.
- **Deploy_Script**: `deploy/deploy.ps1`.
- **Deploy_Config**: environment variables `GS_DEPLOY_HOST`, `GS_DEPLOY_USER`, `GS_DEPLOY_KEY`, `GS_DEPLOY_PORT`, `GS_DOMAIN`, or the git-ignored file `deploy/deploy.local.conf` with the same names.
- **ADVISOR GATE**: a task that connects to the VM over SSH, or installs software on it. An executor must not run it until the user has approved it in this conversation.
- **Signed-out browser**: a fresh private window or new browser profile with no extensions, no saved logins (no Google or Oracle session), opened on a network other than the VM's.
- **Offline_Fallback**: the client behaviour when `/api/narrate` fails: cached testimony, then template text (`grounding.md`, Fallback tiers).

## Requirements

### Requirement 1: Narrate_Server

**Priority: Must**

**User Story:** As the developer, I want `POST /api/narrate` served by a Node process that reuses the existing handler, so that deploying changes no game or narrator code.

#### Acceptance Criteria

1. THE Narrate_Server SHALL import `POST` and `GET` from `api/narrate.ts` and SHALL NOT copy, rewrite or re-wrap `narrate()`, `handleNarrate()`, the rate limiter, the config reader or the logger. No file under `api/` or `src/` SHALL change.
2. THE Narrate_Server SHALL route by path and method: path `/api/narrate` with method `GET` to the `GET` export; the same path with any other method to the `POST` export (which answers 405 for non-POST); any other path to a JSON 404 `{"error":"Not found"}`. The query string SHALL be ignored for routing.
3. THE Narrate_Server SHALL bind only to a loopback address. It SHALL read `HOST` (default `127.0.0.1`) and `PORT` (default `8787`), exit with code 1 and a one-line message when `HOST` is not `127.0.0.1` or `::1`, and exit with code 1 when `PORT` is not an integer from 1 to 65535.
4. THE Narrate_Server SHALL read at most 8,192 body bytes. IF the declared or actual body exceeds that, THEN it SHALL answer 413 `{"error":"Payload too large"}` without calling the handler. The handler's own 4,096-byte limit (`parseNarrateBody`) stays the authority for valid requests.
5. THE Narrate_Server SHALL set a headers timeout of 10 s and a request timeout of 15 s.
6. IF the adapter throws, THEN THE Narrate_Server SHALL answer 500 `{"error":"Server error"}` with no stack, message or cause.
7. THE Narrate_Server SHALL log only the handler's own records plus two lines of fixed shape: `{"evt":"server-listen","port":<n>}` and `{"evt":"server-error"}`. It SHALL NOT log a URL, header, body, client address or environment value.
8. ON `SIGTERM` or `SIGINT`, THE Narrate_Server SHALL stop accepting connections, let running requests finish, and exit 0; if requests are still running after 5 s, it SHALL force exit with code 1 (advisor decision, matches design).
9. THE Narrate_Server SHALL pass the environment through unchanged and SHALL set no `NARRATE_*` or `GEMINI_*` variable itself, so the daily cap, the per-client limit, the low `maxOutputTokens` and temperature, and the cached-then-template fallback are exactly those of `api/_lib/`.
10. THE Narrate_Server SHALL import nothing from `src/ui`, `src/scene` or `planning/`, and nothing under `api/`, `src/` or `scripts/` SHALL import from `server/`.

### Requirement 2: Server_Bundle

**Priority: Must**

**User Story:** As the developer, I want the server as one file, so that the VM needs only Node and no package install.

#### Acceptance Criteria

1. THE build `npx vite build -c server/vite.config.ts` SHALL write `dist-server/server.mjs` and nothing else the VM needs. The config SHALL set `ssr.noExternal: true`, a Node target matching the VM's Node major version, and `emptyOutDir: true`.
2. THE Server_Bundle SHALL import no package except Node built-ins (`node:` specifiers). The bundled testimony cache (`src/data/cases/case-1/testimony-cache.json`) SHALL be inside it.
3. THE Server_Bundle SHALL start and answer `GET /api/narrate` with a JSON 405 when copied to a directory outside the repository (no `node_modules` anywhere above it) and run with only Node.
4. `dist-server/` SHALL NOT be inside `dist/`, SHALL NOT be copied into the Static_Root, and SHALL be git-ignored and ignored by ESLint.
5. `npm run build` (including `check-bundle`) SHALL pass unchanged. The server build SHALL NOT run as part of `npm run build`.
6. IF `@google/genai` cannot be bundled into one runnable file, THEN the build task SHALL stop and report, because the fallback (shipping `package.json` and running `npm ci --omit=dev` on the VM) is an install on the VM and needs the advisor.

### Requirement 3: Caddyfile

**Priority: Must**

**User Story:** As a judge, I want the game to open over a valid HTTPS address with no warning.

#### Acceptance Criteria

1. THE Caddyfile SHALL have one site block whose address is `{$GS_DOMAIN}`, with no explicit `tls` directive, so Caddy obtains and renews a public certificate by itself and redirects HTTP to HTTPS. It SHALL NOT use `tls internal`, a self-signed certificate or `http://` as the only address.
2. FOR paths `/api/*`, THE Caddyfile SHALL proxy to `127.0.0.1:8787`, SHALL set `X-Forwarded-For` to the connecting address (replacing any client value), SHALL turn upstream keep-alive off, and SHALL limit the request body to 8 KB.
3. FOR every other path, THE Caddyfile SHALL serve static files from `/var/www/ghost-shift/dist`, with no single-page fallback (a missing file stays a 404, so a failed `/models/line3.glb` is not hidden behind `index.html`).
4. THE Caddyfile SHALL compress responses (`encode zstd gzip`), SHALL mark `/assets/*` as immutable for a year, `index.html` as `no-cache`, and `/models/*` as cacheable for one hour.
5. THE Caddyfile SHALL add `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`, SHALL remove the `Server` header, and SHALL NOT add HSTS (D9).
6. THE Caddyfile SHALL leave access logging off, so client addresses are not stored.
7. THE Caddyfile SHALL contain no key, token, e-mail address, IP address or host name other than the placeholder.

### Requirement 4: systemd unit

**Priority: Must**

**User Story:** As the developer, I want the Node server to start at boot, restart on failure and run with little privilege.

#### Acceptance Criteria

1. THE Unit SHALL run `/usr/local/bin/node /opt/ghost-shift/server.mjs`, read `/etc/ghost-shift/env` with `EnvironmentFile=`, set `NODE_ENV=production`, and be installed with `WantedBy=multi-user.target`.
2. THE Unit SHALL use `DynamicUser=yes`, `NoNewPrivileges=yes`, `ProtectSystem=strict`, `ProtectHome=yes`, `PrivateTmp=yes`, `PrivateDevices=yes`, an empty `CapabilityBoundingSet`, `RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX`, and `MemoryMax=512M`. It SHALL NOT set `MemoryDenyWriteExecute` (V8 needs executable memory).
3. THE Unit SHALL use `Restart=on-failure`, `RestartSec=5`, and, in `[Unit]`, `StartLimitIntervalSec=300` and `StartLimitBurst=5` (D8).
4. THE Unit SHALL contain no key and no `Environment=` line for any `GEMINI_*` or `NARRATE_*` variable.

### Requirement 5: Secrets

**Priority: Must**

**User Story:** As the owner of a US$10 budget, I want the Gemini key kept where only root on the VM can read it.

#### Acceptance Criteria

1. `GEMINI_API_KEY` SHALL exist only in the Env_File on the VM, owner `root:root`, mode 600, inside a directory `/etc/ghost-shift` of mode 700. It SHALL NOT appear in the repository, in `.kiro/`, in any log or journal line, in `dist/`, in `dist-server/`, in the Deploy_Config, in an SSH command line, or in any report.
2. THE file `deploy/ghost-shift.env.template` SHALL list every other variable with its value (`GEMINI_MODEL`, `NARRATE_LIVE`, `NARRATE_DAILY_CAP`, `NARRATE_CLIENT_MAX`, `NARRATE_CLIENT_WINDOW_S`, `NARRATE_ATTEMPT_TIMEOUT_MS`, `PORT`, `HOST`) and SHALL NOT contain a `GEMINI_API_KEY` line.
3. THE key SHALL be entered by the user in an interactive SSH session with a silent prompt (`read -rs`), appended to the Env_File, and never passed as an argument, never echoed and never typed into a chat. An executor SHALL NOT read, print, copy or request the key, and SHALL confirm it only by `stat` (mode and owner) and a count of matching lines (`grep -c`), never by showing the line.
4. NO file named `.env` or `.env.*` SHALL be read or created by this spec's tasks.
5. THE Deploy_Script SHALL NOT upload any env file. It SHALL NOT read the SSH key file; it SHALL pass its path to `ssh -i` and nothing else.
6. THE design SHALL state requirements 5.1 to 5.5 in its own words (Secrets section).

### Requirement 6: Deploy_Script

**Priority: Must**

**User Story:** As the developer, I want one command that builds locally and updates the VM, so that a deploy is repeatable and a fix takes a minute.

#### Acceptance Criteria

1. THE Deploy_Script SHALL read the Deploy_Config from environment variables first, then from `deploy/deploy.local.conf` (plain `KEY=VALUE` lines, never executed). No host, user, key path, domain or port SHALL be written in a committed file; the domain in particular comes only from `GS_DOMAIN`. `deploy/*.local.*` SHALL be git-ignored.
2. THE Deploy_Script SHALL validate every value (host: DNS name or IPv4; user: lowercase login name; port: 1 to 65535; domain: DNS name; key: the file exists, tested without reading it) before it runs any command, and SHALL stop with a message that names the missing variable.
3. THE Deploy_Script SHALL, in order: run `npm run build` (typecheck, Vite build, `check-bundle`); run the server build; check that `dist/index.html`, `dist/models/line3.glb` and `dist-server/server.mjs` exist; render the Caddyfile with the domain; pack `dist/`, `server.mjs`, the Unit and the rendered Caddyfile into one tar archive in a temporary folder with `tar.exe`; send the archive over `ssh` (as stdin of a remote command that first clears and recreates the staging folder `~/gs-stage/release`, then unpacks into it); then, in one SSH call, validate the Caddyfile, replace the release directory `/var/www/ghost-shift/dist` with the staged `dist/` (rename the new tree in, delete the old tree, so stale files do not survive), keep the previous bundle as `server.mjs.prev` and install the new one, install the Unit and the rendered Caddyfile, run `daemon-reload`, enable and restart `ghost-shift`, reload Caddy and print `is-active` for both. A failure before the remote install step SHALL leave the previous site and service running. It SHALL stop at the first failing step and exit non-zero.
4. THE Deploy_Script SHALL have a `-Plan` switch that prints every command it would run (key path shown as `<GS_DEPLOY_KEY>`) and connects to nothing, and a `-SkipBuild` switch.
5. THE Deploy_Script SHALL use `ssh -o StrictHostKeyChecking=accept-new` and the key path from the Deploy_Config, SHALL send remote scripts with LF line endings, and SHALL pass the archive to `ssh` as a file redirected by `cmd.exe`, never through the PowerShell 5.1 pipeline, which would re-encode the bytes. The only paths it removes on the VM SHALL be under `~/gs-stage/` and `/var/www/ghost-shift/` and SHALL be written as absolute paths in the script; it SHALL use no `rsync`, no `--delete` and no wildcard `rm`.
6. AFTER the remote step, THE Deploy_Script SHALL request `https://<domain>/` and `https://<domain>/api/narrate` (GET), print both status codes, and exit non-zero unless they are 200 and 405.
7. THE Deploy_Script SHALL need no tool beyond PowerShell 5.1, `node`, `npm`, `ssh`, `tar` (the Windows built-in `tar.exe`) and `curl.exe`, and SHALL stop with a clear message naming a missing tool. Nothing is installed on the dev machine (Q4).

### Requirement 7: VM baseline and network

**Priority: Must**

**User Story:** As the developer, I want the VM prepared once, in small reviewable steps, with nothing exposed except what the site needs.

#### Acceptance Criteria

1. THE existing VM SHALL be `VM.Standard.A1.Flex` with at most 2 OCPU and 12 GB, in the account's home region, with a boot volume of at most 50 GB, and no paid add-on. The user SHALL confirm in the console that the instance is Always Free-eligible. No task creates or resizes a VM (user task 5.0).
2. THE network SHALL allow inbound TCP 80 and 443 from anywhere, TCP 22 only from the user's own address range (or as narrow as the user chooses), and nothing else. Port 8787 SHALL NOT be reachable from outside. The rules SHALL be set in two places: the VCN security list (or network security group) and the instance's own firewall rules, which on Oracle Ubuntu images block 80 and 443 by default.
3. THE VM SHALL have Node (the version in design D3, SHA-256 checked) at `/usr/local/bin/node`, Caddy from its official package repository, the directories `/opt/ghost-shift`, `/var/www/ghost-shift/dist` and `/etc/ghost-shift`, and no other software this spec adds.
4. EVERY step that connects to the VM or installs software SHALL be an ADVISOR GATE task that lists its exact commands and what each does.
5. THE DNS record for the domain SHALL point at the VM's public address before the first deploy (user task 5.0).

### Requirement 8: Cost and limit guardrails

**Priority: Must**

**User Story:** As the owner of a US$10 budget, I want the live model unable to spend more than I planned, whatever happens to the site.

#### Acceptance Criteria

1. THE Env_File template SHALL set `NARRATE_LIVE=on`, a global `NARRATE_DAILY_CAP` and a per-client `NARRATE_CLIENT_MAX` and `NARRATE_CLIENT_WINDOW_S`, with the values the advisor approved (Q3: `NARRATE_DAILY_CAP=150`, `NARRATE_CLIENT_MAX=4`, `NARRATE_CLIENT_WINDOW_S=3600`) and `GEMINI_MODEL=gemini-3.6-flash`, which is in the allow-list in `api/_lib/config.ts`.
2. WHEN a cap is reached, THE site SHALL fall back to cached or template testimony with no error shown (existing handler behaviour; verified in Requirement 10).
3. THE in-memory counters reset on restart, and the advisor accepted that (Q7). THE design SHALL state the worst case (cap multiplied by the number of restarts in a day) and the Unit's start limit (4.3) SHALL bound the restarts that crashes cause. Each deploy restarts the service once.
4. THE user SHALL set a Google billing budget alert on the AI Studio project before the first live call (`tech.md`). An executor SHALL record that the user confirmed it, and SHALL NOT enable live mode (`NARRATE_LIVE=on`) on the VM until then.
5. THE VM account SHALL incur no charge: no resource outside the Always Free allowances in the Oracle notes, checked in the console before and after provisioning (user task 5.0).

### Requirement 9: Staying up until 2027-01-29

**Priority: Must (9.1 to 9.4), Should (9.5)**

**User Story:** As a judge opening the link on any day until 2027-01-29, I want the game to load.

#### Acceptance Criteria

1. BOTH `caddy` and `ghost-shift` SHALL be `enabled` and SHALL start after a reboot with no manual step. A reboot test SHALL prove it (task 7.5).
2. THE certificate SHALL renew automatically. THE verification SHALL record the certificate's `notAfter` date and confirm that Caddy's service is enabled and that ports 80 and 443 stay open (renewal needs them).
3. THE idle-reclamation risk (A6) SHALL have a mitigation written in `deploy/README.md`: the one the advisor accepted (Q2), which is an external uptime check (9.5), a console sign-in at least every 30 days, and the rebuild runbook of 9.4.
4. THE repository SHALL be enough to rebuild the VM: `deploy/README.md` SHALL list, in order, the one-time setup steps, the deploy command, the rollback command (`server.mjs.prev`; redeploy a previous commit for assets) and how to replace the key.
5. THE user SHOULD register one external uptime check on `https://<domain>/` (Q8: the user names the service and owns the account; an executor SHALL NOT choose a service or create an account), and the account SHOULD be signed in to the Oracle console at least once every 30 days, because Oracle may close accounts idle for 30 days or more (Oracle notes).

### Requirement 10: Verification from a signed-out browser

**Priority: Must**

**User Story:** As the team, I want proof that a stranger can play the whole case on the real URL before we call the deployment done.

#### Acceptance Criteria

1. **Certificate.** `curl.exe -sSI https://<domain>/` without `-k` SHALL succeed with HTTP 200. `openssl s_client` (or the browser's certificate view) SHALL show the issuer, the host name in the subject alternative names, and `notAfter`; the host name SHALL match, and `notAfter` SHALL be after the check date. `http://<domain>/` SHALL redirect to HTTPS. The browser SHALL show no certificate warning.
2. **Full case.** IN a signed-out browser on the production URL, with the narrator at its default, THE check SHALL: open the page; see the "Simulated incident" label; play the cold open; accuse `H1-motor-thermal` first and get **contradicted** with the speed drop shown; then pin the required evidence (a `SPD` sample below 1150, current-rise evidence, and `EV-SPD-015610`), accuse `H3-jam` and get **supported**, then see the coroner's report. The scene (or its 2D fallback) SHALL load with `/models/line3.glb` answering 200. The browser console SHALL show no error other than any warning already recorded in the project log.
3. **Live narrator.** ASK a witness (for example The Belt, cursor after 01:56:20) a free-text question that the cache cannot match. THE Network tab SHALL show `POST /api/narrate` answering 200 with `"source":"live"`. This uses at most two live calls and counts against the daily cap. The check SHALL NOT repeat it.
4. **Fallback with the route blocked.** BLOCK `*/api/narrate` in the browser's Network request blocking, reload, and ask two questions. THE UI SHALL show cached or template testimony, with no error dialog, and the case SHALL still be solvable end to end (the accuse and verdict steps work).
5. **Fallback with the server down.** WITH the user's approval (gated), stop `ghost-shift` on the VM, ask a question in the browser, see the same fallback behaviour, then start the service again and confirm `is-active`.
6. EVERY result SHALL be recorded (what was checked, status codes, `notAfter`, date) in a `docs/kiro-log.md` row. Screenshots, if taken, stay outside the repository.

### Requirement 11: Steering, ownership and repository wiring

**Priority: Must**

**User Story:** As the maintainer, I want ownership of the new folders written down before anyone edits them.

#### Acceptance Criteria

1. `structure.md` SHALL list `server/`, `deploy/` and `dist-server/` in the layout, add `deploy` to the spec list, add the dependency rule "`server/` may import `api/narrate` and nothing from `src/ui` or `src/scene`; nothing imports `server/`", add an ownership row for this spec (design: Ownership), and reword the `api/narrate.ts` layout line so it no longer says "serverless" (Q6).
2. `tech.md` SHALL replace its Hosting line with the Oracle VM stack of this spec and SHALL replace "serverless function" in its LLM bullet with "the server-side narrate handler". No other line of `tech.md` SHALL change. The comment in `api/narrate.ts` is left to `investigation-engine`.
3. THE ownership row SHALL allow exactly these edits outside `server/` and `deploy/`: `.gitignore` (`dist-server/`, `deploy/*.local.*`), `tsconfig.server.json` (`include` gains `server`), `eslint.config.js` (`ignores` gains `dist-server`; the server block's `files` gains `server/**/*.ts`), and `vite.config.ts` (the `node` project `include` gains `server/**/*.test.ts`).
4. NO file in `api/`, `src/`, `scripts/`, `tests/`, `package.json` or `.kiro/hooks/` SHALL change. No new dependency SHALL be added.

### Requirement 12: Automated checks

**Priority: Must**

**User Story:** As the team, I want the server and the config files checked by tests that need no VM and no network.

#### Acceptance Criteria

1. TESTS in `server/http.test.ts` SHALL cover: the routing table of 1.2; the 413 of 1.4 (oversized `Content-Length` and oversized streamed body, handler not called); the 500 of 1.6 with no detail; the refusal to start on a non-loopback `HOST` and on a bad `PORT`; the pass-through of `X-Forwarded-For` to the handler's `clientId`; and, with the real `api/narrate.ts`, a valid request body answering 200 with a cached or template `source` when `NARRATE_LIVE` is unset.
2. TESTS in `server/deploy-files.test.ts` SHALL read the Caddyfile, the Unit and the env template and assert the items of 3.1 to 3.3, 3.5, 3.7, 4.1 to 4.4 and 5.2, and that `readServerConfig` on the parsed template logs no `config-invalid` and returns `live: true`, the daily cap 150, the client maximum 4 and the window 3,600 s (Q3).
3. THE tests SHALL start no VM connection, no Caddy, no systemd and no Gemini call. A local listener on port 0 is the only socket they open.
4. EVERY existing test SHALL still pass; no test is edited.

## Priority summary

| Priority | Requirements |
|---|---|
| Must | 1 Narrate_Server · 2 Server_Bundle · 3 Caddyfile · 4 systemd unit · 5 Secrets · 6 Deploy_Script · 7 VM baseline · 8 Guardrails · 9.1 to 9.4 Stay up · 10 Verification · 11 Steering · 12 Checks |
| Should | 9.5 Uptime check and console sign-in |

Cut order if scope must shrink, first to go: 9.5, the `-Plan` mode of the Deploy_Script (6.4), the server-down check (10.5). Never cut 5 or 8: they carry the budget and secret rules.
