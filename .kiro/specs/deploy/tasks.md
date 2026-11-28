# Implementation Plan: deploy

Conventions for every task. Run commands from the repository root in Windows PowerShell 5.1 (no `&&`, no `??`). This spec owns `server/**`, `deploy/**` and `dist-server/`, and may make only the listed edits in `.gitignore`, `tsconfig.server.json`, `eslint.config.js`, the Vitest `include` of `vite.config.ts`, the Hosting line and the word "serverless" in the LLM bullet of `tech.md`, and the layout (including the `api/narrate.ts` line) and ownership text of `structure.md` (`design.md`, Ownership). It never changes `api/`, `src/`, `scripts/`, `tests/`, `package.json` or `.kiro/hooks/`; in particular it leaves the comment in `api/narrate.ts` to `investigation-engine`. If a task needs more, stop and report it. No git commands, no new dependency, no `.env` or `.env.*` file read or written, nothing read under `D:\main\Documents\explore\projects\oracle-vm\keys\`. Values, tables and file text come from `design.md`; `requirements.md`, `tech.md`, `product.md` and `grounding.md` win on any disagreement.

**ADVISOR GATE.** A task marked "ADVISOR GATE: ask the user first" connects to the VM over SSH or installs software on it. An executor must not run it, and must not run any `ssh`, `scp`, a `tar` stream piped into `ssh`, `Test-NetConnection` to the VM's SSH port, `oracle-vm/connect.ps1`, or package command, until the user has approved that task in the conversation. Approval of one gated task does not cover another. A gated task lists its exact remote commands; the executor runs only those. If the user has not answered, stop and report the task as "waiting for approval". Tasks marked **USER** are done by the user in a console or terminal; an executor only checks the result when it can do so without a gate.

**Secrets.** The Gemini key is never read, requested, printed, copied, logged or put in a command line by an executor. The Env_File is checked only by `stat` and `grep -c` (design: Secrets). Reports name variables, never values.

**The VM and the domain.** The VM already exists and the user's SSH access works through `oracle-vm/connect.ps1` (outside the repository). No task creates, resizes or deletes a VM. The domain is a name the user owns. Wherever a task says `<domain>`, read it from `GS_DOMAIN`: the environment variable, or the `GS_DOMAIN=` line of `deploy/deploy.local.conf` (find it with `Select-String -Pattern '^GS_DOMAIN='` and read no other line of that file). Never write the domain, the host, the login name or the key path into a committed file, a `docs/kiro-log.md` row or a report.

**No command, SSH or install in the spec-writing run.** The tasks below are the first time any of this runs. Where `design.md` marks a fact unconfirmed (F4 to F16), the named task confirms it and records the answer in `deploy/README.md`.

**Stop and report** (do not work around) when: `@google/genai` will not bundle into one runnable file (Requirement 2.6); Caddy rejects the Caddyfile and the fix is not a one-line syntax change; `tar.exe` or `ssh` is missing on the dev machine (nothing is installed there); a tar archive made on Windows does not unpack on the VM; a file outside the ownership list must change; any check in group 7 fails.

**Log.** The last task of each group appends one row to `docs/kiro-log.md` in the format `| date | task | Kiro action | Artifact | Effect |`. Get the date with `Get-Date -Format yyyy-MM-dd`; never guess it. Rows record results and status codes, never keys, the VM's address, the domain, the login name or the user's key path.

A task is done when its own acceptance commands pass and, for repository changes, `npm run typecheck` and `npm run lint` stay green.

## Tasks

- [x] 0. Steering and ownership
  - [x] 0.1 Update `.kiro/steering/structure.md`
    - Layout: add `server/`, `deploy/` and `dist-server/` (design: Ownership, layout block). Add `deploy` to the spec list in the `.kiro/specs/` line. Dependency rules: add "`server/` may import `api/narrate` and Node built-ins. It never imports `src/ui` or `src/scene`. Nothing imports from `server/`." Ownership table: add the `deploy` row exactly as in the design. Layout: reword the `api/narrate.ts` line so it no longer says "serverless" (for example "adapter → src/engine/narrator (server side only), served by `server/` on the VM"); keep the rest of that line.
    - Acceptance: `Select-String -Path .kiro/steering/structure.md -Pattern 'server/','deploy/','dist-server'` finds all three; `Select-String -Path .kiro/steering/structure.md -Pattern 'serverless'` finds nothing; no other line of the file changed.
    - _Requirements: 11.1, 11.3_
  - [x] 0.2 Update the Hosting line and the "serverless" wording of `.kiro/steering/tech.md`
    - Replace the Hosting bullet with: static frontend served by Caddy over HTTPS from one Oracle Cloud Always Free ARM VM, plus one Node process (`server/`) that wraps `api/narrate.ts` and serves `/api/narrate` behind Caddy; deployed with `deploy/deploy.ps1`; the handler stays a thin adapter around the host-independent `narrate()`. In the LLM bullet replace "a serverless function" with "the server-side narrate handler". Do not change any other line.
    - Acceptance: `Select-String -Path .kiro/steering/tech.md -Pattern 'not chosen yet','serverless'` finds nothing; `Select-String -Path .kiro/steering/tech.md -Pattern 'Oracle'` finds the line.
    - _Requirements: 11.2_

- [x] 1. Facts and repository wiring (no VM)
  - [x] 1.1 Read the client and record local versions
    - Read the narration client under `src/ui/narration/` (start from `request-body.ts`, which the contract tests name). Confirm it posts to the relative path `/api/narrate` and what it shows when the call fails (F4). Record the file names and what you saw in `deploy/README.md`, section "Confirmed facts" (create the file with that heading only).
    - Record: `node --version`, `npm --version`, `npx vite --version`, and whether `Get-Command ssh, tar, curl.exe, caddy -ErrorAction SilentlyContinue` finds each, with `tar --version` and `ssh -V` output (F11, F16). If `tar.exe` or `ssh` is missing, do not install it; stop and report (nothing is installed on the dev machine).
    - Acceptance: `deploy/README.md` lists every item above with its actual value. `node --version` major version is the one the Server_Bundle will target (task 2.2).
    - _Requirements: A5, 6.7_
  - [x] 1.2 Wire the new folder into the repository
    - `.gitignore`: add `dist-server/` and `deploy/*.local.*` under a short comment.
    - `tsconfig.server.json`: `"include": ["api", "scripts", "server"]`.
    - `eslint.config.js`: add `'dist-server'` to the global `ignores`; add `'server/**/*.ts'` to the `files` of the block that covers `api/**/*.ts` and `scripts/**/*.ts` (the "Server-side code" block). Change nothing else.
    - `vite.config.ts`: add `'server/**/*.test.ts'` to the `include` of the `node` test project. Change nothing else in the file.
    - Acceptance: `npm run typecheck` and `npm run lint` pass; `npx vitest run scripts/lint-rules.test.ts` passes; `git`-free check: `Select-String -Path .gitignore -Pattern 'dist-server','deploy/\*\.local'` finds both.
    - _Requirements: 2.4, 11.3_
  - [x] 1.3 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run scripts` pass. Append a `docs/kiro-log.md` row for groups 0 and 1 (versions recorded, which tools were missing).

- [x] 2. Narrate_Server and bundle
  - [x] 2.1 `server/http.ts` and `server/http.test.ts` (write the tests first)
    - Implement `createRequestListener` and `readListenConfig` as in `design.md` (Narrate_Server). The module imports only `node:http` types and Web globals. It does not import `api/`.
    - Tests per `design.md` (Tests, `http.test.ts` row). Use a local `http.createServer` on port 0 with a fake `NarrateRoutes` for the routing, size and error cases. For the real-route case, import `POST` and `GET` from `../api/narrate` and send a valid body (build it from the shape in `src/ui/narration/request-body.ts`; `witness: "belt"`, `cursor: 400`, `pins: []`, `question: { text: "What did you feel?" }`) with `NARRATE_LIVE` and `GEMINI_API_KEY` removed from `process.env` for the test. Confirms F15.
    - Prove a test can fail: temporarily make the 413 limit 80,000 and see the oversize test fail, then revert.
    - Acceptance: `npx vitest run server/http.test.ts` passes; `npm run typecheck`; `npm run lint`.
    - _Requirements: 1.1 to 1.9, 12.1, 12.3_
  - [x] 2.2 `server/index.ts`, `server/vite.config.ts`, bundle and run it outside the repo
    - Implement `server/index.ts` as in the design (timeouts, listen log line, signals, exit codes). Create `server/vite.config.ts`. Set `target` to the Node major recorded in 1.1. If Vite 8 spells an option differently, use the real name and record it in `deploy/README.md`.
    - Build: `npx vite build -c server/vite.config.ts`. Expect `dist-server/server.mjs` and nothing else. Check `Select-String -Path dist-server/server.mjs -Pattern '^import .* from "(?!node:)'` finds nothing (only `node:` imports remain), and that no `GEMINI` text with a value appears (names are fine; the variable name is in the SDK and the handler).
    - Run it away from the repo, with no `node_modules` above it:
      ```powershell
      $d = Join-Path $env:TEMP 'gs-bundle-check'
      New-Item -ItemType Directory -Force $d | Out-Null
      Copy-Item dist-server/server.mjs $d
      $env:PORT = '8799'
      $p = Start-Process node -ArgumentList (Join-Path $d 'server.mjs') -PassThru -WindowStyle Hidden -WorkingDirectory $d
      Start-Sleep -Seconds 2
      curl.exe -s -i http://127.0.0.1:8799/api/narrate        # expect 405 JSON
      curl.exe -s -i http://127.0.0.1:8799/other               # expect 404 JSON
      $body = Join-Path $d 'body.json'   # a file, because PowerShell 5.1 strips inner quotes from native arguments
      [IO.File]::WriteAllText($body, '{"caseId":"case-1","witness":"belt","cursor":400,"pins":[],"question":{"text":"What did you feel?"}}')
      curl.exe -s -i -X POST -H "Content-Type: application/json" --data-binary "@$body" http://127.0.0.1:8799/api/narrate   # expect 200, source cache or template
      Stop-Process -Id $p.Id; Remove-Item -Recurse -Force $d; Remove-Item Env:PORT
      ```
      Also start it once with `HOST=0.0.0.0` and confirm exit code 1 and a one-line message.
    - If `@google/genai` fails to bundle or the bundle crashes at start: stop and report (Requirement 2.6).
    - Acceptance: the three responses above; `dist-server/` exists, `dist/` was not touched (`Get-ChildItem dist -Recurse -Filter server.mjs` finds nothing after `npm run build`); `npm run typecheck`; `npm run lint`; `Test-Path $d` is False.
    - _Requirements: 1.3, 1.7, 2.1 to 2.6_
  - [x] 2.3 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run server api`, `npm run build` (including `check-bundle`) all pass. Append a `docs/kiro-log.md` row: bundle size in KB and the three local responses.

- [x] 3. Config files
  - [x] 3.1 `deploy/Caddyfile`
    - Write the file exactly as in `design.md` (Caddyfile), tab-indented.
    - If `caddy` is on the path (task 1.1), check syntax with the placeholder replaced by `localhost` (no certificate request is made for `localhost`):
      ```powershell
      (Get-Content deploy/Caddyfile -Raw).Replace('{$GS_DOMAIN}', 'localhost') | Set-Content -NoNewline "$env:TEMP\Caddyfile.check"
      caddy validate --config "$env:TEMP\Caddyfile.check" --adapter caddyfile
      Remove-Item "$env:TEMP\Caddyfile.check"
      ```
      If `caddy` is not installed, say so in the report. Syntax (F9) is then first checked by the Deploy_Script's remote step; do not install Caddy locally.
    - _Requirements: 3.1 to 3.7_
  - [x] 3.2 `deploy/ghost-shift.service`
    - Write the unit exactly as in `design.md`. If `systemd-analyze` is available (it is not on plain Windows), run `systemd-analyze verify`; otherwise skip and say so.
    - _Requirements: 4.1 to 4.4_
  - [x] 3.3 `deploy/ghost-shift.env.template`
    - Write the file exactly as in `design.md`, with LF line endings only (`(Get-Content deploy/ghost-shift.env.template -Raw).Contains("`r")` is False). It must not contain `GEMINI_API_KEY`. The limits are the advisor's (Q3): `NARRATE_DAILY_CAP=150`, `NARRATE_CLIENT_MAX=4`, `NARRATE_CLIENT_WINDOW_S=3600`, `GEMINI_MODEL=gemini-3.6-flash`.
    - _Requirements: 5.2, 8.1_
  - [x] 3.4 `server/deploy-files.test.ts`
    - Implement per `design.md` (Tests, `deploy-files.test.ts` row). Read the three files with `node:fs`. For the template, build an env object from its lines and call `readServerConfig` from `api/_lib/config` with a recording `log`; assert `live` is true, the model is in `ALLOWED_MODELS`, and the daily cap is 150, the client maximum 4 and the window 3,600 s (Q3). No existing test pins the old cap.
    - Prove it can fail: add `tls internal` to a copy of the Caddyfile text inside the test run (do not edit the real file) or add a `GEMINI_API_KEY=x` line in a copy, and see the matching case fail.
    - Acceptance: `npx vitest run server` passes; `npm run typecheck`; `npm run lint`.
    - _Requirements: 12.2, 12.3_
  - [x] 3.5 Checkpoint: `npm run typecheck`, `npm run lint`, `npx vitest run server api scripts` pass. Append a `docs/kiro-log.md` row (whether `caddy validate` ran locally).

- [x] 4. Deploy_Script and runbook
  - [x] 4.1 `deploy/deploy.ps1`
    - Implement the script as in `design.md` (Deploy_Script): config loading and validation, tool checks (`node`, `npm`, `ssh`, `tar`, `curl.exe`), build, Caddyfile rendering, packing one tar archive with `tar.exe`, the one `ssh` upload through `cmd.exe /c` with a file redirect, one remote install call that replaces the release directory, smoke check, `-Plan` and `-SkipBuild`. The script contains no host, user, key path, domain or port value, and no `rsync`.
    - Acceptance, with fake values and no network:
      ```powershell
      $env:GS_DEPLOY_HOST='203.0.113.10'; $env:GS_DEPLOY_USER='deploy'; $env:GS_DEPLOY_KEY='C:\fake\key'; $env:GS_DOMAIN='example.test'
      powershell -NoProfile -File deploy/deploy.ps1 -Plan
      Remove-Item Env:GS_DEPLOY_HOST, Env:GS_DEPLOY_USER, Env:GS_DEPLOY_KEY, Env:GS_DOMAIN
      ```
      The output lists every step and shows `<GS_DEPLOY_KEY>`, not `C:\fake\key`; it opens no connection, runs no build and runs no `tar.exe`. Then run it with `GS_DEPLOY_HOST` unset: it stops non-zero and names the variable. Run it with `GS_DEPLOY_HOST='bad host!'`: it stops non-zero. `Select-String -Path deploy/deploy.ps1 -Pattern '203\.0\.113|example\.test|C:\\fake'` finds nothing. `Select-String -Path deploy/deploy.ps1 -Pattern 'rsync','--delete'` finds nothing. In the plan output, every `rm` is `rm -rf` on `$HOME/gs-stage/release`, `$D/dist.next` or `$D/dist.old` (with `D=/var/www/ghost-shift`), and the archive is sent by `cmd.exe /c` with `<`, never by a PowerShell pipe.
    - Separate check of the archive step, with no network: in a temp folder, make a small tree, run the same `tar.exe -cf … -C …` line the script uses, and list it with `tar.exe -tf` (F16). Delete the temp folder.
    - Report: the output of `tar --version` and whether the plan needed any change for the local `tar.exe`. Do not run the script without `-Plan`.
    - _Requirements: 5.5, 6.1 to 6.7_
  - [x] 4.2 `deploy/README.md`
    - Keep the "Confirmed facts" section from 1.1. Add, in order: purpose; the one-time setup steps (user tasks and the gated tasks 5.0 to 5.4, with their exact commands); the deploy command; the rollback command; how to replace the key; the idle-reclaim policy the advisor accepted (Q2: uptime check, console sign-in every 30 days, this rebuild runbook); how a deploy replaces the release directory and what `server.mjs.prev` is for; the uptime-check note; how to rebuild from nothing; and what each failure looks like (`systemctl status`, `journalctl -u ghost-shift -n 20`, Caddy log). No host, address, user name, key path or key.
    - Acceptance: `Select-String -Path deploy/README.md -Pattern 'AIza|BEGIN .*PRIVATE|203\.0\.113'` finds nothing; every command in it also appears in a task here.
    - _Requirements: 9.3, 9.4_
  - [x] 4.3 Checkpoint: `npm run typecheck`, `npm run lint`, `npm test` pass. Append a `docs/kiro-log.md` row (plan output reviewed, `tar.exe` archive check result).

- [x] 5. VM setup (the user, then gated steps)
  - [x] 5.0 **USER**: Oracle console, DNS and Google account (no agent; the VM already exists, so there is no create step)
    - In the Oracle console, check the existing instance: it is the `VM.Standard.A1.Flex` shape with at most 2 OCPU, 12 GB and a boot volume of at most 50 GB, and it is Always Free-eligible. Check that its public IP is reserved so it survives a stop. Check that no resource in the account is outside Always Free (Requirement 8.5). Do not create, resize or replace the VM.
    - VCN security list or NSG: ingress TCP 80 and 443 from anywhere; TCP 22 from the user's own address range; nothing else.
    - DNS: at the DNS host of the domain the user owns (Q1), an A record for the chosen name pointing to the VM's public IP. Confirm with `Resolve-DnsName <domain>` (an agent may run this; `<domain>` is read from the Deploy_Config as the conventions say).
    - Google AI Studio: create the key in the user's own project and set a billing budget alert. Tell the executor only "alert set", never the key.
    - Create `deploy/deploy.local.conf` (git-ignored) or set the environment variables `GS_DEPLOY_HOST`, `GS_DEPLOY_USER`, `GS_DEPLOY_KEY`, `GS_DOMAIN`, optionally `GS_DEPLOY_PORT`. The values describe the existing VM; the user fills them in from their existing SSH setup. An executor never opens anything under `oracle-vm/keys/`.
    - Acceptance (the user's word, plus `Resolve-DnsName` by an agent): the VM is `RUNNING` and Always Free-eligible, the DNS name resolves to its IP, the budget alert exists, the Deploy_Config is in place.
    - _Requirements: 7.1, 7.2, 7.5, 8.4, 8.5, A1_
  - [x] 5.1 **ADVISOR GATE: ask the user first.** First SSH and read-only facts
    - The VM exists (Q5), so this task reads its release and login; it chooses nothing. Connect with the Deploy_Config values, or with `oracle-vm/connect.ps1` if the user prefers; the user says which at the gate.
    - Remote commands (all read-only): `uname -m`; `lsb_release -ds`; `id`; `sudo -n true && echo sudo-ok`; `df -h /`; `free -m`; `sudo iptables -S INPUT`; `systemctl is-active caddy ghost-shift` (expected inactive or unknown); `ss -ltn`.
    - Confirms F6 (are 80 and 443 rejected?), F7 (`sudo-ok`), the CPU is `aarch64`, and records the Ubuntu release and the login name (Q5). If the login is not the `GS_DEPLOY_USER` of the Deploy_Config, stop and tell the user. Record the answers in `deploy/README.md`, section "Confirmed facts", without the address.
    - _Requirements: 7.4_
  - [x] 5.2 **ADVISOR GATE: ask the user first.** Install Node, Caddy and the folders (installs packages)
    - Node, same major as local (task 1.1), arm64 build from the official site, checked against the SHA-256 in the release's `SHASUMS256.txt`:
      `cd /tmp && curl -fsSLO https://nodejs.org/dist/v<VERSION>/node-v<VERSION>-linux-arm64.tar.xz && curl -fsSLO https://nodejs.org/dist/v<VERSION>/SHASUMS256.txt && grep ' node-v<VERSION>-linux-arm64.tar.xz$' SHASUMS256.txt | sha256sum -c - && sudo tar -C /usr/local --strip-components=1 -xJf node-v<VERSION>-linux-arm64.tar.xz && rm -f node-v<VERSION>-linux-arm64.tar.xz SHASUMS256.txt && /usr/local/bin/node --version`
    - Caddy, from its official apt repository (follow the current instructions on caddyserver.com, "Install → Debian, Ubuntu, Raspbian"), then `caddy version`; `systemctl is-enabled caddy`. If the instructions have changed, stop and ask. Confirms F8.
    - Folders: `sudo install -d -o "$USER" -g "$USER" -m 755 /opt/ghost-shift /var/www/ghost-shift /var/www/ghost-shift/dist "$HOME/gs-stage"` and `sudo install -d -o root -g root -m 700 /etc/ghost-shift`.
    - Nothing else is installed.
    - Acceptance: `/usr/local/bin/node --version` prints the expected version; `caddy version` prints; the four directories exist with the owners above (`stat -c '%U:%G %a %n'`).
    - _Requirements: 7.3, 7.4_
  - [x] 5.3 **ADVISOR GATE: ask the user first.** Instance firewall for ports 80 and 443
    - Only if 5.1 showed 80 or 443 rejected. Insert two accept rules for TCP 80 and 443 before the REJECT rule in `INPUT`, save them so they survive reboot using the method the image supports (for example `netfilter-persistent save`), and show the resulting `sudo iptables -S INPUT`. State each command to the user before running it. Do not open 8787 and do not touch port 22 rules.
    - Acceptance: `sudo iptables -S INPUT` shows accept rules for dports 80 and 443; after the first deploy (6.1) the site answers from outside.
    - _Requirements: 7.2, 7.4_
  - [x] 5.4 **ADVISOR GATE: ask the user first, then USER types the key.** Create the Env_File
    - Precondition: the user has said the Google budget alert is set (5.0).
    - Executor step: `scp` `deploy/ghost-shift.env.template` to `~/gs-stage/`, then over SSH `sudo install -m 600 -o root -g root "$HOME/gs-stage/ghost-shift.env.template" /etc/ghost-shift/env` (the template holds no key and is LF-only).
    - **USER** step in their own interactive SSH session: `read -rs -p 'Key: ' K; echo; printf 'GEMINI_API_KEY=%s\n' "$K" | sudo tee -a /etc/ghost-shift/env >/dev/null; unset K`. The user pastes the key at the silent prompt. The executor never sees it.
    - Executor check afterwards, nothing else: `sudo stat -c '%U:%G %a' /etc/ghost-shift/env` (expect `root:root 600`) and `sudo grep -c '^GEMINI_API_KEY=.' /etc/ghost-shift/env` (expect `1`). Never `cat`, `less`, `head`, `tail` or `sed -n` the file.
    - _Requirements: 5.1, 5.3, 8.4_
  - [x] 5.5 Checkpoint: append a `docs/kiro-log.md` row for group 5 (what the user did, which gated steps ran, F6 to F8 answers). No key, address or path in the row.

- [x] 6. First deploy
  - [x] 6.1 **ADVISOR GATE: ask the user first.** Run the Deploy_Script
    - Precondition: 5.0 to 5.4 done; `powershell -NoProfile -File deploy/deploy.ps1 -Plan` output reviewed by the user.
    - Run `powershell -NoProfile -File deploy/deploy.ps1`. It connects to the VM, sends one tar archive, replaces the release directory and restarts services. If a step fails, stop and report the failing step and its message; do not rerun with different options.
    - On success, read the first 20 journal lines once (`sudo journalctl -u ghost-shift -n 20 --no-pager`). Expect `{"evt":"server-listen","port":8787}` and no error. This also confirms `DynamicUser` and `ProtectSystem` work (Risks) and F9 (`caddy validate` passed in the remote step). If the unit failed, show `systemctl status ghost-shift --no-pager` (it prints no env values) and stop.
    - Stale-file check (read-only, F16): `ls /var/www/ghost-shift` (expect only `dist`, no `dist.next` or `dist.old`) and `find /var/www/ghost-shift/dist -type f | wc -l`, compared with `(Get-ChildItem dist -Recurse -File).Count` on the dev machine (expect equal).
    - Acceptance: the script's smoke check printed 200 and 405; `systemctl is-active ghost-shift caddy` printed `active` twice; `curl.exe -sSI https://<domain>/` succeeds without `-k`; the stale-file check matches.
    - _Requirements: 6.3, 6.6, 9.1_
  - [x] 6.2 Checkpoint: append a `docs/kiro-log.md` row (deploy result, status codes, journal first line).

- [x] 7. Verification from a signed-out browser
  The checks in 7.1 to 7.4 use only public requests to the site. If no agent can drive a browser, the user performs them and reports the observed results; an executor writes them down. Nothing here ticks on "should work".
  - [x] 7.1 Certificate
    - From the dev machine: `curl.exe -sSI https://<domain>/` (expect `HTTP/… 200`, no `-k`); `curl.exe -sSI http://<domain>/` (expect a redirect to `https://`); `curl.exe -vI https://<domain>/ 2>&1 | Select-String 'subject:','issuer:','expire date:','subjectAltName'` (or read the same fields from the browser's certificate view). Record issuer, the name matched, and `notAfter` (curl's "expire date").
    - Acceptance: 200 with no error; the host name matches; `notAfter` is after today (`Get-Date -Format yyyy-MM-dd`) and ideally after 2027-01-29 (if it is earlier, the renewal check in 7.5 matters more); HTTP redirects; the browser shows no warning.
    - _Requirements: 10.1_
  - [x] 7.2 Full case end to end
    - In a signed-out browser (private window, no extensions, not signed in to Google or Oracle) on a network other than the VM's: open `https://<domain>/`. Confirm the "Simulated incident" label. Play the cold open. Accuse `H1-motor-thermal` and record the verdict (expect **contradicted**, with the speed drop shown). Pin a `SPD` sample below 1150 at or after t=370, current-rise evidence at or after t=370 (a `CUR` sample above 140 or `EV-STS-015620-B1`) and `EV-SPD-015610`. Accuse `H3-jam` (expect **supported**) and open the coroner's report. Open the Network tab: `/models/line3.glb` answers 200 when the scene mounts, or the 2D layer shows without a message. Record console errors, if any.
    - Acceptance: every expected result above observed and written down; no certificate warning.
    - _Requirements: 10.2_
  - [x] 7.3 Live narrator answers
    - Precondition: 7.2 passed and the user is happy to spend two live calls. Select The Belt at a cursor after 01:56:20. Ask a free-text question the cache cannot match, for example "Describe the last thing you felt before you stopped." In the Network tab open the `POST /api/narrate` response.
    - Acceptance: status 200, body has `"source":"live"` and at least one claim with evidence IDs. Make at most two such calls. If `source` is `cache` or `template`, try one different question; if it is still not `live`, stop and report (key, model name, limits or `NARRATE_LIVE` may be wrong; check only variable names, never values, in the journal's `outcome` field). Confirms F13.
    - _Requirements: 10.3_
  - [x] 7.4 Offline fallback with `/api/narrate` blocked
    - In the same browser, open the Network request-blocking panel, block `*/api/narrate`, reload, ask two questions, then accuse again.
    - Acceptance: testimony appears from cached or template text, no error dialog or blank panel, and the verdict flow still works.
    - _Requirements: 10.4_
  - [x] 7.5 **ADVISOR GATE: ask the user first.** Reboot test and renewal prerequisites
    - Remote commands: `systemctl is-enabled caddy ghost-shift`; `sudo reboot`. After the VM answers SSH again: `systemctl is-active caddy ghost-shift`; `sudo ss -ltn '( sport = :80 or sport = :443 )'`.
    - Then from the dev machine: `curl.exe -sSI https://<domain>/` and `curl.exe -s -o NUL -w "%{http_code}" https://<domain>/api/narrate` (expect 200 and 405).
    - Acceptance: both services `enabled` and `active` with no manual step; ports 80 and 443 listening; both curl results as expected.
    - _Requirements: 9.1, 9.2_
  - [x] 7.6 **ADVISOR GATE: ask the user first.** Fallback with the server down
    - Remote: `sudo systemctl stop ghost-shift`. In the signed-out browser ask one question (expect cached or template testimony, no error shown; the Network tab shows a 502 from Caddy). Remote: `sudo systemctl start ghost-shift`; `systemctl is-active ghost-shift` (expect `active`). Always run the start command even if the browser check fails.
    - _Requirements: 10.5_
  - [x] 7.7 **ADVISOR GATE: ask the user first.** Exposure and secrets audit
    - Remote: `ss -ltn` (expect `127.0.0.1:8787`, never `0.0.0.0:8787` or `*:8787`); `sudo stat -c '%U:%G %a' /etc/ghost-shift/env` and `sudo stat -c '%U:%G %a' /etc/ghost-shift` (expect `root:root 600`, `root:root 700`); `sudo grep -c '^GEMINI_API_KEY=.' /etc/ghost-shift/env` (expect `1`); `sudo journalctl -u ghost-shift --no-pager | grep -c 'AIza'` and `sudo journalctl -u caddy --no-pager | grep -c 'AIza'` (expect `0` each); `systemctl show ghost-shift -p Environment` (expect no `GEMINI`; prints only the `Environment=` lines, not the file). Never print the journal.
    - Local: `Test-NetConnection <host> -Port 8787` (expect `TcpTestSucceeded : False`); `Get-ChildItem dist, dist-server, .kiro, deploy, server -Recurse -File | Select-String -Pattern 'AIza' -List` finds nothing (the pattern is the prefix of Google API keys; print file names only, never matched lines). Confirms F10 (the service runs, so systemd read the root-only file).
    - _Requirements: 1.7, 5.1, 7.2, 8.4_
  - [x] 7.8 Final gate and log
    - ```powershell
      foreach ($c in 'typecheck','lint','test','test:scenario','build') { npm run $c; if ($LASTEXITCODE -ne 0) { throw "npm run $c failed" } }
      ```
      Then `npx vite build -c server/vite.config.ts` and `Test-Path dist-server/server.mjs`. Update `deploy/README.md`: confirm the idle-reclaim policy is the one the advisor accepted (Q2) and note the date of the last verification.
    - Append one `docs/kiro-log.md` row with: the 7.1 `notAfter` date, the 7.2 verdicts, the 7.3 `source` value, the 7.4 result, the 7.5 to 7.7 results, and the date. No addresses, domain, paths or keys.
    - _Requirements: 10.6, 12.4_
  - [x] 7.9 **USER** (Should): uptime check and sign-in reminder
    - The user names the free external uptime service and owns the account and the alert address (Q8, still open). An executor does not choose a service, create an account or register a check. This task stays unchecked until the user names a service.
    - Once named: register one check on `https://<domain>/`; set a calendar reminder to sign in to the Oracle console at least every 30 days until 2027-01-29.
    - _Requirements: 9.5_

## Open questions

One question is still open. It belongs to the user, not the advisor, and has no default: task 7.9 stays unchecked until it is answered. The answered questions (Q1 to Q7 and Q9) are recorded under "Advisor resolutions" below.

8. **Q8 · Uptime check.** Which free external monitor, who owns the account, and where do alerts go?

## Advisor resolutions (2026-11-28)

These replace the defaults the spec assumed before the advisor answered.

- **Q1 Domain:** a domain the user owns. The user supplies the name and sets the A record (task 5.0). Tasks must read the name from the gitignored deploy config, never hard-code it.
- **Q2 Idle reclaim:** default accepted (uptime check, console sign-in every 30 days, rebuild runbook).
- **Q3 Limits:** `NARRATE_DAILY_CAP=150`, `NARRATE_CLIENT_MAX=4`, `NARRATE_CLIENT_WINDOW_S=3600`, `GEMINI_MODEL=gemini-3.6-flash`. Update the Env_File template and any test that pins the old cap.
- **Q4 Copy tool:** tar over SSH with the Windows built-in OpenSSH; nothing is installed on the dev machine. The script removes the old release directory on the VM itself, so stale files do not survive (replaces `rsync --delete`).
- **Q5 VM:** the VM already exists and SSH works through `oracle-vm/connect.ps1`. Task 5.1 reads the release and login from the VM after the advisor gate; do not create a VM.
- **Q6 Wording:** yes, reword "serverless" in `tech.md` and `structure.md`; leave the `api/narrate.ts` comment to its owning spec.
- **Q7 Counters:** accept the reset on restart.
- **Q8 Uptime check:** deferred to the user at task 7.9; the task stays unchecked until the user names a service.
- **Q9 Public URL:** README and submission, in a later task outside this spec.
