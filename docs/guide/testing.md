# Test guide: a working day with two or three computers

A rehearsal of real use. Each step says what you should see. Note anything that differs.

## The cast

| Computer | Who | Runs |
|---|---|---|
| **A** (yours) | Platform owner and company owner | Backend and dashboard |
| **B** | Employee "Hanna" | Agent |
| **C** (optional) | Employee "Dawit" | Agent |

Use only computers you own or whose user has agreed. The agent takes screenshots, so close anything private on B and C first.

Allow about 45 minutes.

## Accounts

| Role | Email | Password |
|---|---|---|
| Super-admin | `admin@hujii.test` | printed by the seed script |
| Company owner | `owner@testco.test` | printed by the seed script |

To create them on a new database: `cargo +1.90 run --example seed` in `backend/`. Passwords are shown once. These are for testing only.

---

## Part 0: Prepare (computer A)

1. Put all computers on the **same Wi-Fi**. Guest and public networks often stop devices talking to each other; a phone hotspot is a good fallback.
2. Find A's address: run `ipconfig` and take the **IPv4 Address** under Wi-Fi (for example `10.5.244.152`). Below it is called `A-IP`.
3. Start the backend in one terminal:

   ```powershell
   cd d:\hujii\backend
   cargo +1.90 run
   ```

   Wait for `Server listening on http://0.0.0.0:8080`.
4. Start the dashboard in a second terminal:

   ```powershell
   cd d:\hujii\dashboard
   npm run dev
   ```
5. Allow the other computers in. If Windows asks, allow **Private networks**. If it does not ask and B cannot connect, run in an **Administrator** PowerShell:

   ```powershell
   New-NetFirewallRule -DisplayName "Hujii test 8080" -Direction Inbound -Protocol TCP -LocalPort 8080 -Profile Private -Action Allow
   ```

   Your Wi-Fi must be set to "Private network" for this rule to apply.
6. **Check from computer B:** open `http://A-IP:8080` in a browser. You should see the Hujii page. **Do not continue until this works.**
7. Copy `client\src-tauri\target\release\bundle\nsis\Hujii Agent_0.1.0_x64-setup.exe` to B and C.

## Part 1: The platform owner

1. On A open `http://localhost:5173` in a **private window** and sign in as the super-admin.
2. **Expect:** the Companies page with "Test Company" marked *trial*.
3. Keep this window for Part 6.

## Part 2: The company owner sets up

1. In a **normal window**, sign in as the company owner.
2. **Expect:** Overview with "No computers enrolled yet".
3. **Settings:** rename the company. **Expect:** the new name in the bottom-left corner.
4. **People → Add person:** "Hanna". **Expect:** a code like `K7F2-9QXM`, valid for 15 minutes, used once.

## Part 3: Employee enrolls (computer B)

1. Run the installer. On the warning, choose **More info → Run anyway**.
2. Open **Hujii**. **Expect:** the list of what will be collected, and **Start** disabled until the box is ticked.
3. Server address `http://A-IP:8080`, the code, tick the box, **Start**.
4. **Expect on B:** "Monitoring is on" and a tray icon.
5. **Expect on A** within about 15 seconds: Hanna shows **Online** with her computer name.
6. Close the window on B. **Expect:** the tray icon stays and Hanna stays online.
7. Try the same code again from C. **Expect:** it is refused.
8. For C: add "Dawit", get a new code, enroll.

## Part 4: A working morning

Do ordinary things on B for five minutes: type in Notepad or Word, browse, switch apps. Open a YouTube page for a minute.

| Check on A | When to expect it |
|---|---|
| People shows Hanna's last app | within 30 s of switching |
| Activity lists apps and window titles | a new row about every 30 s |
| Screenshots shows an *Interval* capture | about 20 s after enrolling, then every 5 min |
| Click a screenshot | opens large and readable |
| Hanna → **Capture now** | an *On demand* capture within about 15 s |
| Overview "Online now" and top apps | updates within 10 s |
| Hanna → Productivity: active share, key and click counts | after 1 to 2 minutes |
| Reports → Today, then **Export CSV** | totals per person; the file opens in Excel |

With C enrolled, also check that each person's page shows **only their own** activity.

**Idle:** leave B untouched for 4 minutes. **Expect:** Hanna shows **Idle**, and no new activity rows. Move the mouse: **Online** again within about a minute.

## Part 5: Block rules

Save your work on B first: matching apps are force-closed.

1. **Block rules:** add `notepad`, confirm.
2. Wait 30 seconds, then open Notepad on B.
3. **Expect:** it closes within a few seconds, and Screenshots shows a *Block event*.
4. Overview "Blocked attempts today" goes up.
5. Switch the rule to **Paused**, wait 30 seconds, open Notepad. **Expect:** it stays open.
6. Delete the rule.

A rule matches window titles too. `youtube` closes the **whole browser**, not one tab.

## Part 6: Things that go wrong in real life

**Network drop**
1. Turn off Wi-Fi on B for 3 minutes and keep working.
2. **Expect:** the agent says the server is unreachable and "Waiting to send" rises. A marks Hanna offline after about a minute.
3. Reconnect. **Expect:** the queued activity appears. Screenshots and active/idle totals from the offline period are not kept.

**Restart:** quit the agent from the tray. **Expect:** Hanna goes offline. Open Hujii again. **Expect:** monitoring resumes without a new code. (It does not start by itself after a reboot.)

**Suspension (super-admin window)**
1. Open Test Company → **Suspend**.
2. **Expect:** the owner's pages show "This company account is suspended" and B shows **Paused** within about 15 seconds.
3. **Reactivate.** **Expect:** both recover.

**Computer retired:** Hanna → **Revoke computer**. **Expect:** B returns to the setup screen within about 15 seconds.

**Person leaves:** Dawit → **Remove person**. **Expect:** gone from People, and C returns to setup.

## Part 7: Sign-up and public pages

1. Sign out, then **Start free trial** and create a second company.
2. **Expect:** it starts empty and shows none of Test Company's people or data.
3. Check Pricing, Terms, Privacy and EULA. Billing payments will fail until Chapa or SantimPay keys are set.

## Part 8: Clean up

1. Uninstall the agent on B and C, and delete `%LOCALAPPDATA%\hujii` on each.
2. Stop both terminals on A with Ctrl+C.
3. Remove the firewall rule: `Remove-NetFirewallRule -DisplayName "Hujii test 8080"`
4. Delete the test screenshots: in Cloudinary's media library under the `hujii` folder if Cloudinary keys are set, otherwise the `backend\uploads\` folder.

## Testing a deployed setup

After [deploying](../deployments/README.md), repeat Parts 1 to 8 with the dashboard address in the browser and the `https://` backend address on the agent. Computers can then be on different networks, and Part 0 is not needed.

## If something fails

| Symptom | Check |
|---|---|
| B cannot open `http://A-IP:8080` | Same Wi-Fi, firewall rule, Private network, A's address unchanged |
| "Code has expired or was already used" | Generate a new one (15 minutes, one use) |
| Online but no activity | Use B for a full minute; idle computers record nothing |
| No screenshots | Antivirus on B; the backend terminal for errors |
| Dashboard "Can't reach the Hujii server" | The backend terminal is still running |

Record for each problem: the step number, what you saw, the time, and the last lines of the backend terminal.

## Sign-off

- [ ] Enrollment on B (and C)
- [ ] Activity, screenshots, capture now
- [ ] Idle detection
- [ ] Block rule closes and pauses
- [ ] Offline and recovery
- [ ] Suspend, revoke, remove
- [ ] Second company sees no data from the first
