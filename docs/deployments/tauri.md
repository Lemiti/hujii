# Agent (Tauri): building and distributing the installer

The agent is not hosted anywhere. You build an installer and give it to each company. The server address is typed on the setup screen, so **one installer works for every deployment**.

## Build for Windows

Needs Node, Rust (stable) and the Microsoft C++ build tools.

```powershell
cd client
npm install
npm run tauri build
```

Result: `client/src-tauri/target/release/bundle/nsis/Hujii Agent_<version>_x64-setup.exe`

If the build reports "mismatched Tauri packages", align the two versions it names, for example `npm install @tauri-apps/api@~2.12`.

## Signing key (needed for every build)

Updates are signed. The app installs an update only if it matches the public key in `client/src-tauri/tauri.conf.json`. The private key is **not** in the repository; on the original build machine it is at `%USERPROFILE%\.tauri\hujii-agent.key` and has no password.

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content "$env:USERPROFILE\.tauri\hujii-agent.key" -Raw
npm run tauri -- build --ci
```

**Back the key up somewhere safe and private.** If it is lost, installed apps can never be updated again and every computer needs a manual reinstall. Anyone who has it, and control of the server, can push software to every computer.

## Release a new version

1. Raise `version` in `client/src-tauri/Cargo.toml`.
2. Build as above. Next to the installer is a `.sig` file.
3. Upload the installer to a public `https://` address, for example a GitHub Release in a public repository.
4. Sign in as platform admin, open **App updates** (`/admin/updates`), and enter the version, the download link and the contents of the `.sig` file.
5. Publish. Running apps check every minute, open their window and ask the person to update. **Update now** downloads, verifies, installs and restarts. Enrollment is kept.

**Withdraw** stops a version being offered. It does not downgrade computers that already installed it; publish a higher version to fix a bad release.

Version 0.1.x has no updater, so those computers need the new installer run by hand once.

## Code signing

The installer is **unsigned**. Windows SmartScreen shows "Windows protected your PC" (More info → Run anyway), and antivirus products may flag it, because it captures the screen, counts input and closes programs.

Before giving it to a customer, sign it with a code-signing certificate from a certificate authority, or a signing service such as Microsoft's. See Tauri's "Windows code signing" guide. Signing lowers the warnings but does not guarantee antivirus will stay quiet; if it flags the app, submit it to that vendor as a false positive.

## What the employee sees

- A setup screen listing what is collected, with a box they must tick.
- A tray icon while the agent runs. Closing the window keeps it running; **Quit** in the tray stops it.

Keep these. Monitoring people without telling them is illegal in many places.

## Limits today

- Only Windows has been built. macOS and Linux would need their own build machine, screen-recording and input permissions, and testing.
- It does not start automatically after a reboot; the user must open it.
- Traffic is encrypted only if the server address is `https://`. Use `https` for anything beyond a test on your own network.

## Uninstall

Windows **Settings → Apps → Hujii Agent → Uninstall**. To also forget the enrollment, delete `%LOCALAPPDATA%\hujii`. Then revoke the computer on the dashboard.
