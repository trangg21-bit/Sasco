# SASCO Passport Reader (Access-IS x64)

Windows bridge for the POS **Đọc thông tin Hộ chiếu** dialog. Reads optical MRZ using Access-IS SDK 5.5.0.1; does not authenticate the ePassport chip. No NestJS changes or database migration is required. The existing order form receives the fields only after the operator confirms them.

## Build and package

Requires .NET SDK 8 or later on the build machine. Extract the vendor's x64 MSI to a local SDK folder using an administrative extraction (`msiexec /a ... /qn TARGETDIR=...`), without installing drivers. Do not commit vendor binaries or sample source code.

```powershell
.\build.ps1 -SdkRoot 'D:\path\to\extracted\test'
.\dist\PassportReader.exe --probe
```

`SdkRoot` contains `Bin\VideoOCR.dll` and `License`. The default is the local extraction in `.local/accessis-sdk/test`. The output contains a self-contained Windows x64 application, SDK DLLs and vendor license notices. Distribute the **entire dist folder**. Vendor native dependencies may still require the Microsoft VC++ runtime; `--probe` checks native loading before starting a server. See vendor EULA section 1.6 for compiled application distribution with original Access-IS hardware.

## One-time integration on a Windows workstation

Keep the packaged folder at a stable location. Run the bundled `Install.ps1` once for the current Windows user (no administrator required). Supply `-Origin 'https://your-sasco-site'` when using a deployed site. This registers `sasco-passport://start` to the packaged executable and stores allowed origins in its `appsettings.json`. No Windows Service, driver or startup task is installed. Moving the folder requires running Install.ps1 again.

Click **Quét hộ chiếu** in SASCO: the web app first checks the local reader, and opens the registered app only when it is unavailable. The executable runs without a console window. The browser may ask to open SASCO Passport Reader the first time; this browser permission cannot be bypassed by a web app. An unregistered workstation gets setup instructions after a bounded 12-second startup check. Closing the dialog cancels polling and capture.

The URL handler accepts only `sasco-passport://start` with no query parameters or additional CLI arguments. It cannot change allowed origins or trigger capture. A per-user-session named mutex prevents duplicate reader instances. Upgrade an older running console reader by closing it before using the new package.

## Run manually for diagnostics

Obtain user confirmation before starting a server, as required by the root AGENTS.md.

```powershell
.\dist\PassportReader.exe --origins 'http://localhost:5173;http://127.0.0.1:5173'
```

At first startup the bridge copies missing SDK configuration/data files into `C:\ProgramData\Access-IS\DocumentReader`, the fixed SDK location documented in Programmer's Guide 2.2. Existing files are preserved. Bundled defaults disable diagnostic logging. If an existing SDK installation enables logging, review its configuration separately. A write permission error is reported on stderr and stops startup; no Windows driver or registry changes are made.

Default origins allow localhost/127.0.0.1 on ports 5173 and 8080. For a deployed SASCO site, pass its exact origin (scheme, host and port) with `--origins`. Restart the bridge after changing this setting. The bridge binds only to `127.0.0.1:18765`; do not expose it to the LAN. The browser may ask for local network access. Browser policy can block this access; validate on the actual deployed origin before rollout.

Open POS → passenger information → read passport, place the document face down, and click **Quét hộ chiếu**. Review the result and click **Điền vào đơn hàng**. To stop the hidden reader, end PassportReader.exe in Task Manager. It starts on demand from the Scan button, not at Windows login.

## Contract and lifecycle

- `GET /health` reports whether the SDK DLL exists, protocol version, busy state and last scan timings in milliseconds; it does not report hardware readiness or passport data. Successful scans also include `Server-Timing` for readiness and MRZ acquisition.
- `POST /scan`, JSON body `{}`, waits up to 20 seconds for camera readiness and 60 seconds for MRZ; returns `{ "mrz": "..." }` or `{ "code": "...", "message": "..." }` with non-2xx status.
- Require an allowed Origin on every request; reject unrecognized Host. No wildcard CORS, cookies, remote listening, data logging, image capture, or stored passport history.
- One scan at a time; a concurrent request gets HTTP 409. Client disconnect cancels the scan and releases the reader. Device readiness is checked through `voQueryReaderState` before calling `voStartRead`, per VIDEOOCR API V2.5 section 2.1.1.
- Callback ABI follows `Includes/VideoOCR.h` (`LPVOID` context, BSTR MRZ); callback strings are copied before returning. All SDK calls execute on one persistent STA thread with a Windows message pump, per Programmer's Guide p4. Camera initialisation begins when the bridge starts. Capture stops after each request; the SDK stays loaded until the bridge exits. Results return before cleanup, avoiding native teardown on the response path.
- Disable automatic sound using `voSetSounder(false)`, then use `voSounderDirect` (VIDEOOCR API 2.5.3): tone 1 immediately after decoded MRZ, before returning data; tone 2 when bad-decode status arrives. All sound commands execute on the SDK's STA thread. This avoids late or duplicate automatic beeps when full capture processing finishes. Airport mode retains document feedback. ProcessingComplete still gates capture cleanup (bounded to three seconds), independently of sound. Health timings report sound-command duration and acceptance; physical audible timing still needs device verification.
- UI accepts TD3 passport MRZ only (2 × 44), verifies check digits and calendar dates. Two-digit birth years use the most recent non-future date; expiry uses the nearest century within 50 years. Operator must verify dates against the printed passport, especially centenarian dates of birth. Unsupported formats require manual entry.

Closing other Access-IS applications may be necessary to release the camera. Hardware scan success must be verified with a physical document; build/probe success alone does not establish this.

Run native lifecycle tests without hardware or a server using `dotnet .../PassportReader.dll --self-test`. They cover SDK reuse, sound configuration, native thread ownership, busy rejection and cancellation.
