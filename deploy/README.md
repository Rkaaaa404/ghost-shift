# Deploy

Ghost Shift runs on one Oracle Cloud Always Free ARM VM (Ubuntu, arm64). Caddy serves the static build over HTTPS and forwards `/api/narrate` to one Node process. systemd keeps that process running. `deploy/deploy.ps1` builds on the dev machine and sends one archive to the VM. The VM is set up once. After that, a deploy is one command.

The live narrator is the only part that costs money. A daily cap, a per-client limit and the cached and template fallbacks keep it inside the budget. The site stays up until judging ends on 2027-01-29.

## One-time setup

Run these in order. Each step matches a task in `.kiro/specs/deploy/tasks.md`.

1. **Oracle console, DNS and Google account (task 5.0, user).** Check that the instance is `VM.Standard.A1.Flex` with at most 2 OCPU, 12 GB and a boot volume of at most 50 GB, and is Always Free-eligible. Reserve its public IP. Add ingress rules for TCP 80 and 443 from anywhere and TCP 22 from your own address range. Add an A record for the domain that points at the public IP. In AI Studio, create the key in your own project and set a billing budget alert before live mode is on.
2. **Local settings (task 5.0).** Set `GS_DEPLOY_HOST`, `GS_DEPLOY_USER`, `GS_DEPLOY_KEY` and `GS_DOMAIN` as environment variables, or in `deploy/deploy.local.conf`. `GS_DEPLOY_PORT` is optional and defaults to 22. The file is git-ignored. Each line is `NAME=value`.
3. **Read-only check of the VM (task 5.1, gated).** Run the read-only commands the task lists over SSH. Record the results in "Confirmed facts".
4. **Install Node, Caddy and the folders (task 5.2, gated).** Install the same Node major as the dev machine (`node26`) from `nodejs.org`, checked against `SHASUMS256.txt`. Install Caddy from its official apt repository. Create the folders:
   `sudo install -d -o "$USER" -g "$USER" -m 755 /opt/ghost-shift /var/www/ghost-shift /var/www/ghost-shift/dist "$HOME/gs-stage"` and `sudo install -d -o root -g root -m 700 /etc/ghost-shift`.
5. **Firewall, only if task 5.1 showed 80 or 443 rejected (task 5.3, gated).** Add accept rules for TCP 80 and 443 before the REJECT rule in `INPUT`, and save them.
6. **Create the Env_File (task 5.4, gated, with the user typing the key).** The executor copies `deploy/ghost-shift.env.template` to `/etc/ghost-shift/env` with `sudo install -m 600 -o root -g root`. You then add the key in your own SSH session with a silent prompt:
   `read -rs -p 'Key: ' K; echo; printf 'GEMINI_API_KEY=%s\n' "$K" | sudo tee -a /etc/ghost-shift/env >/dev/null; unset K`
   Check it with `sudo stat -c '%U:%G %a' /etc/ghost-shift/env` (expect `root:root 600`) and `sudo grep -c '^GEMINI_API_KEY=.' /etc/ghost-shift/env` (expect `1`). Never print the file.
7. **First deploy (task 6.1, gated).** See below.

## Deploy

Check the plan first. It connects to nothing:

```powershell
powershell -NoProfile -File deploy/deploy.ps1 -Plan
```

Then deploy:

```powershell
powershell -NoProfile -File deploy/deploy.ps1
```

Add `-SkipBuild` to reuse the last `dist/` and `dist-server/`. The script runs `npm run build` (typecheck, Vite build, `check-bundle`), the server build, renders the Caddyfile, packs one archive with the Windows `tar.exe`, uploads it over `ssh`, installs it on the VM, and checks two status codes: `https://<domain>/` must answer 200, and `GET https://<domain>/api/narrate` must answer 405.

The install step unpacks the archive into `~/gs-stage/release` first, so a failed upload leaves the live site unchanged. The live step then renames the new `dist/` into place and deletes the old one, so a file removed from the build does not stay on the VM. The previous server bundle is kept as `/opt/ghost-shift/server.mjs.prev`.

## Rollback

To put back the previous server bundle, run this over SSH (only with your approval, design: Deploy_Script):

```bash
sudo install -m 755 /opt/ghost-shift/server.mjs.prev /opt/ghost-shift/server.mjs && sudo systemctl restart ghost-shift
```

Static assets roll back by deploying an earlier commit.

## Replace the key

Edit the Env_File in an SSH session, then restart the service:

```bash
sudo -e /etc/ghost-shift/env
sudo systemctl restart ghost-shift
```

Never put the key in a command line, a chat, a log or the repository.

## Idle reclaim and the uptime check

Oracle may reclaim an idle Always Free VM and may close an account that has been idle for 30 days or more. The advisor accepted this risk (Q2) with three measures:

- An external uptime check on `https://<domain>/`. The user chooses the service and owns the account (Q8, still open). Task 7.9 stays unchecked until then.
- A sign-in to the Oracle console at least every 30 days, until 2027-01-29.
- The rebuild runbook in this file, which takes the repository, the local settings and a Gemini key to a working VM.

## Rebuild from nothing

Start from the "One-time setup" list. The repository holds every file the VM needs. The local settings and a Gemini key are the only inputs that do not come from it. Then run the first deploy.

## When something fails

- Site down: `systemctl status ghost-shift --no-pager` and `systemctl status caddy --no-pager` (these print no env values).
- Narrator down: `sudo journalctl -u ghost-shift -n 20 --no-pager`. Look for the `outcome` field and the variable names. Never post the journal in a chat without checking it first.
- Caddy: `sudo journalctl -u caddy -n 20 --no-pager`.
- Deploy script stopped: it names the failing step. Nothing live changed before the install step.

## Server_Bundle build notes

- Node target: `node26`, the same major as the dev machine (Vite 8.3.8, `build.target`).
- Single file: `rollupOptions.output.codeSplitting: false`. The name `inlineDynamicImports` is deprecated in Vite 8 and produced a warning, so it was not used.
- `publicDir: false`. Without it the build copied `public/models/line3.glb` into `dist-server/`.
- One dynamic `import("crypto")` remains in the bundle, from the Gemini SDK. It is a Node built-in and resolves at runtime.
- Some Node built-ins are imported without the `node:` prefix (`fs`, `path`, `fs/promises`). They are built-ins, not packages. The bundle runs outside the repository with only Node (checked on 2026-11-28).

## Confirmed facts

Checked on the dev machine on 2026-11-28. Versions are the values `node`, `npm`, `npx vite` and the tool probes printed.

| Item                       | Value                                                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Node.js                    | v26.4.0 (x64, win32). The Server_Bundle targets Node 26 (`node26`).                                        |
| npm                        | 12.1.0                                                                                                     |
| Vite                       | 8.3.8                                                                                                      |
| `ssh` on PATH              | `C:\Program Files\Git\usr\bin\ssh.exe`, OpenSSH_10.3p1, OpenSSL 3.5.7                                      |
| `tar` on PATH              | `C:\Program Files\Git\usr\bin\tar.exe`, GNU tar 1.35. Not the Windows built-in.                            |
| Windows built-in `tar.exe` | `C:\Windows\System32\tar.exe`, bsdtar 3.8.9 (libarchive 3.8.9). It exists and is the one the design means. |
| `curl.exe` on PATH         | `C:\Program Files\Git\mingw64\bin\curl.exe`                                                                |
| `caddy`                    | Not installed on the dev machine. Nothing was installed.                                                   |

The client code is in `src/ui/narration/`. `router.ts` posts to the relative path `/api/narrate` with `POST` and a JSON body built by `request-body.ts` (`buildNarrateBody`). It probes the route with `GET`, and it accepts only a 405 with a JSON content type (`probeEndpoint`). When a live call fails, times out, returns a non-200 status or gives an invalid reply, `routeQuestion` answers from the local narrator (`narrate()` with the cache, then templates). The player sees testimony with no error message.

### VM facts (task 5.1, 2026-11-28)

Read over SSH, read-only, after the advisor gate. Address omitted.

| Fact | Value |
| --- | --- |
| Release | Ubuntu 24.04.5 LTS |
| CPU | `aarch64`, 2 cores; 11 GiB RAM; 45 GB root disk (6% used) |
| Login | `ubuntu`, matches `GS_DEPLOY_USER`; `sudo -n true` succeeds (F7) |
| Instance firewall | `iptables` INPUT accepts 22 and rejects everything else, so 80 and 443 are closed (F6: yes, task 5.3 needed). No ufw or firewalld |
| Already present | No Node, npm, Caddy, nginx, Apache or Docker; listening only on 22 (sshd), 111 (rpcbind) and local DNS |
| DNS | `ghostshift.<domain>` A record, DNS only (not proxied), resolves to the VM through Cloudflare and 1.1.1.1 |

### VM setup done (tasks 5.2 and 5.3, 2026-11-28)

- Node v26.4.0 (npm 11.17.0) from nodejs.org, SHA-256 checked, in `/usr/local`. The minimal image lacked `libatomic1`, which Node needs; it was installed from apt.
- Caddy v2.11.9 from the official Cloudsmith apt repository; enabled and active.
- Folders: `/opt/ghost-shift`, `/var/www/ghost-shift/dist`, `~/gs-stage` (`ubuntu:ubuntu 755`) and `/etc/ghost-shift` (`root:root 700`).
- Instance firewall: accept rules for TCP 80 and 443 inserted before the REJECT rule and saved with `netfilter-persistent save`.
- VCN security list: ingress TCP 80 and 443 from `0.0.0.0/0` added with the OCI CLI (existing rules kept, etag-guarded update). No NSG is attached.
- Check from outside: `http://<domain>/` answers 200 from Caddy's default page.
- The public IP is reserved (switched from ephemeral with the OCI CLI on 2026-11-28), so it survives a stop. The DNS A record points at the reserved address.

### Last verification (2026-11-28)

Certificate valid to 2027-02-26. Live narrator answers with `source: live`; with `/api/narrate` blocked or the server stopped, cached testimony appears and no error is shown. Reboot: both units return on their own in about 22 s. Exposure audit: 8787 on loopback only, env file `root:root 600`, no key prefix in the journals or any build file. Idle-reclaim policy as accepted (Q2): an external uptime check plus a console sign-in every 30 days, both the user's (task 7.9).

### Uptime check (task 7.9, 2026-11-28)

An UptimeRobot HTTP(s) monitor on the user's account checks the site every 5 minutes and emails the account owner when it goes down. First check: Up. The 30-day Oracle console sign-in stays a reminder for the user.
