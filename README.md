# CosmoNotes

Sticky notes that stay on your computer. Pin a note on top of your other windows, add reminders, drawings, photos and
voice notes, and lock the private ones behind a PIN. Everything is saved on your computer only: no cloud, no account.

Runs on Windows, Mac and Linux.

## Download

| Windows | Mac | Linux |
|---|---|---|
| [**CosmoNotes-Setup.exe**](https://github.com/vkashirski/CosmoNotes/releases/latest/download/CosmoNotes-Setup.exe) | [**CosmoNotes-mac.dmg**](https://github.com/vkashirski/CosmoNotes/releases/latest/download/CosmoNotes-mac.dmg) | [**CosmoNotes-linux.deb**](https://github.com/vkashirski/CosmoNotes/releases/latest/download/CosmoNotes-linux.deb) (Ubuntu, Debian)<br>[**CosmoNotes-linux.AppImage**](https://github.com/vkashirski/CosmoNotes/releases/latest/download/CosmoNotes-linux.AppImage) (other Linux) |
| Windows 10 and 11, 64-bit | macOS 12 or newer, Apple silicon and Intel | 64-bit (x64) |

These links always get the newest version. Older versions are on the
[Releases page](https://github.com/vkashirski/CosmoNotes/releases).

## Install

### Windows

1. Double-click `CosmoNotes-Setup.exe`. It installs and opens CosmoNotes.
2. If Windows says "Windows protected your PC", click **More info**, then **Run anyway**. This shows because the app
   has no paid code-signing certificate.

CosmoNotes updates itself: when a new version is out, Settings → About has an **Install** button.

### Mac

1. Open `CosmoNotes-mac.dmg` and drag CosmoNotes into Applications.
2. Open CosmoNotes from Applications. The first time, macOS says it can't check the app, because it isn't
   registered with Apple. Click **Done** (or **Cancel**).
3. Open **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to CosmoNotes. Confirm
   with your password. On macOS 14 or older you can instead right-click CosmoNotes in Applications and pick **Open**.

You only do this once. If macOS says the app "is damaged", run this in Terminal, then open it again:

```sh
xattr -cr /Applications/CosmoNotes.app
```

CosmoNotes updates itself: when a new version is out, Settings → About has an **Install** button. It closes, puts the
new version in place and opens again. (If you run CosmoNotes from somewhere it can't write to, the button is
**Download** instead: install the new `.dmg` the same way.) Your notes stay.

### Linux

- **Ubuntu, Debian and others that use `.deb`:** double-click `CosmoNotes-linux.deb`, or run
  `sudo apt install ./CosmoNotes-linux.deb`. CosmoNotes is then in your app menu.
- **Any other Linux:** make the AppImage runnable and start it:
  ```sh
  chmod +x CosmoNotes-linux.AppImage
  ./CosmoNotes-linux.AppImage
  ```
  AppImages need FUSE 2. On Ubuntu 22.04 that's `sudo apt install libfuse2`, on 24.04 `sudo apt install libfuse2t64`.
  On Ubuntu 24.04 and newer, use the `.deb` instead: Ubuntu blocks the AppImage's sandbox there.

The tray icon needs a desktop that shows tray icons. On GNOME, install the "AppIndicator and KStatusNotifierItem
Support" extension.

The AppImage updates itself: Settings → About has an **Install** button when a new version is out. The `.deb` says so
and has a **Download** button: install the new file the same way (it needs your password). Your notes stay.

## What works where

Almost everything works on all three. These are the differences:

| | Windows | Mac | Linux |
|---|---|---|---|
| Pin a note over some apps only (right-click the pin) | ✓ | – | – |
| New note from the taskbar button's right-click menu | ✓ | – | – |
| Updates | installs them itself | installs them itself | AppImage: itself · .deb: Download button |
| Start with the computer | ✓ | ✓ | ✓ |

## Where your notes are saved

Only on your computer, in this folder:

- Windows: `%APPDATA%\CosmoNotes`
- Mac: `~/Library/Application Support/CosmoNotes`
- Linux: `~/.config/CosmoNotes`

Uninstalling the app keeps your notes. To move them to another computer, quit CosmoNotes on both and copy the whole
folder over.

## Build it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm ci
npm start              # run it from this folder
npm test               # the tests
npm run dist           # Windows installer (on Windows; build.bat does the same and sets up Node for you)
npm run dist:mac       # Mac .dmg (on a Mac)
npm run dist:linux     # Linux .deb and .AppImage (on Linux)
```

The files land in `dist/`. Each system's files are built on that system.

## License

MIT
