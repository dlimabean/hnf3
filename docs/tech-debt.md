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
