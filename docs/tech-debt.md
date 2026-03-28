# Tech Debt

## NPM Cache And Install Permissions Issue

### Status

Open

### Summary

Dependency installation in this environment hit Windows permission errors when `npm` tried to use the default global cache location and when package install scripts attempted to spawn child processes.

### What Happened

Observed issues during setup:

- `npm.cmd install` failed trying to create cache directories under `C:\Users\david\AppData\Local\npm-cache`
- Prisma install scripts failed with `spawn EPERM`
- `next build` also failed in this sandbox with `spawn EPERM`

### Local Verification

Verified on 2026-03-14 in a normal local PowerShell session:

- `npm.cmd run dev` started successfully
- `npm.cmd run build` completed successfully with no errors

Current interpretation:

- the app itself is building correctly on the local machine
- the remaining `spawn EPERM` problem appears limited to the restricted sandbox environment used during setup here

### Current Workaround

We used a repository-local npm cache:

```powershell
$env:npm_config_cache='C:\Users\david\OneDrive\Documents\New project\.npm-cache'
```

Then installed dependencies with scripts disabled:

```powershell
npm.cmd install --ignore-scripts
```

After that, Prisma Client was generated manually:

```powershell
.\node_modules\.bin\prisma.cmd generate
```

### Impact

- Initial setup is less reliable than it should be
- Standard `npm install` may fail in some environments
- New contributors may be confused by the install behavior
- Sandbox-based build verification may fail even when the local environment is healthy

### Likely Causes

- Windows permissions on the default npm cache directory
- PowerShell and sandbox restrictions around process spawning
- Possible antivirus or filesystem policy interference

### Recommended Follow-Up

- Confirm whether the project should always use a local npm cache in development
- Add a short setup note for Windows users
- Re-run `npm install` in a normal local shell without workarounds when convenient
- Verify whether Prisma install scripts succeed normally outside the sandbox
- Decide whether a checked-in `.npmrc` should set a project-local cache path

### Suggested Resolution Path

1. Test `npm.cmd install` in a normal PowerShell or Command Prompt session outside the sandbox.
2. If global cache permissions still fail, add a project `.npmrc` using a repo-local cache path.
3. Verify `prisma generate`, `next build`, and later `next dev` in that normal environment.
4. Document the final setup instructions once confirmed.

### Notes

This is environment/setup tech debt, not confirmed application-code breakage. The Prisma schema validates, TypeScript compilation succeeds, and both local `dev` and local `build` were verified successfully on 2026-03-14.

## Production Deploy Safety And Repeatability

### Status

Open

### Summary

The production deployment on the Droplet now works, but the current setup should be made safer and easier to repeat.

### Current Gaps

- The app is currently running under `root` via `systemd`
- Deployment is still a manual sequence of `git pull`, dependency install, Prisma migrate, build, and service restart
- Nginx is using a custom `/etc/nginx/nginx.conf` layout, which makes config changes easier to miss than a more standard include-based setup

### Recommended Follow-Up

- Create a dedicated non-root app user for the `hnf3` service
- Add a small deployment script so updates are consistent and low-risk
- Document the exact production update flow in the repo
- Consider normalizing the server's Node.js installation so `systemd` does not depend on an `nvm`-managed path under `/root`

### Suggested Resolution Path

1. Create a dedicated Unix user for the app and update the `systemd` service to run as that user.
2. Add a deploy script that runs `git pull`, `npm install`, `npx prisma migrate deploy`, `npm run build`, and `systemctl restart hnf3`.
3. Store the production deploy steps in a checked-in runbook.
4. Revisit the Nginx layout so future site additions follow one predictable pattern.

## Persistent `next build` `spawn EPERM` Environment Issue

### Status

Open

### Summary

`next build` can still fail in this environment with `spawn EPERM`, even when Prisma generation succeeds and TypeScript is healthy.

### What Happened

Most recently observed on 2026-03-22 during a UI refactor verification pass:

- `prisma generate` completed successfully
- `next build` started normally
- the build then failed with:

```text
Build error occurred
[Error: spawn EPERM] { errno: -4048, code: 'EPERM', syscall: 'spawn' }
```

This happened after a separate transient Prisma DLL rename error cleared on retry, so the current persistent issue is the later `next build` process-spawn failure.

### Current Interpretation

- the recurring `spawn EPERM` appears environmental rather than tied to the app logic
- it is consistent with the earlier sandbox/restricted-environment build problem
- successful `tsc --noEmit` does not guarantee `next build` can complete in this environment

### Impact

- Codex-side production build verification is unreliable
- a clean refactor can still look partially unverified here
- build confidence depends on running the same command in a normal local shell

### Likely Causes

- Windows process-spawn restrictions in the current execution environment
- sandbox limitations rather than application code defects
- possible interaction with OneDrive or security tooling, though that is not confirmed

### Recommended Follow-Up

- Treat local machine `npm.cmd run build` as the source of truth for now
- If the issue starts reproducing in a normal local shell, investigate process locks, antivirus, and OneDrive interference
- Keep this documented separately from npm-cache and Prisma-client file-lock issues so future debugging starts in the right place

### Notes

As of 2026-03-22, this remains an environment-verification problem, not a confirmed regression in the Hand and Foot app itself.
