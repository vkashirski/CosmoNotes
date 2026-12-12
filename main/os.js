'use strict';
// 1.5.0: which system CosmoNotes runs on. Windows is the home system: every feature works there. On a Mac and on Linux
// the app runs too, without the parts that only Windows has (architecture.md → "Mac and Linux"):
// - app pins (main/app-pin.js): reading other apps' windows asks for Screen Recording on a Mac, a screen share on Linux;
// - the taskbar's New note / New reminder (main/tray.js setJumpList);
// - its installer (main/updater.js `how`): a Mac and an AppImage put the new app in place themselves ('swap'); a .deb
//   gets Download (it needs an admin's password).
// Read it at the point of use (os()), never once at the top of a file: the tests play the other systems with setOs.
let forced = null;
const os = () => forced || process.platform;
const isWin = () => os() === 'win32';
const isMac = () => os() === 'darwin';
const isLinux = () => os() === 'linux';
// tests only: play another system ('win32', 'darwin', 'linux'); null = the real one
function setOs(p) { forced = p || null; }

// 1.5.1: a Mac keeps each window on the desktop (Space) it opened on, and a full-screen app is a Space of its own: an
// on-top window (a pinned note, its drawing layer, a ringing reminder) is put on every Space and over full-screen apps
// with it, and back on one when it comes down. skipTransformProcessType: without it each call hides the Dock icon and
// the windows for a moment. Nothing elsewhere (Windows has one desktop for this; Linux keeps on-top windows itself).
function onEverySpace(win, on) {
  if (!isMac() || !win || win.isDestroyed() || typeof win.setVisibleOnAllWorkspaces !== 'function') return;
  try { win.setVisibleOnAllWorkspaces(!!on, { visibleOnFullScreen: true, skipTransformProcessType: true }); } catch { /* fine */ }
}

// 1.5.1: Linux in a Wayland session. Electron draws there with Wayland itself, and Wayland desktops (GNOME) ignore a
// window that asks to stay on top: a pinned note would be a normal window. Through XWayland (X11 inside the Wayland
// session) on-top works. Electron picks how it draws before main.js runs, so the switch must be on the command line:
// package.json linux.executableArgs (the .deb's menu entry), tray.js linuxAutostart (at login), and else (an AppImage
// double-clicked, a terminal) main.js starts CosmoNotes again with it, before anything opens. Only with an X server to
// use (DISPLAY); a session without XWayland stays on Wayland.
const X11 = '--ozone-platform=x11';
function needsX11(argv = process.argv, env = process.env) {
  return isLinux() && !argv.includes(X11) && !!env.DISPLAY && (env.XDG_SESSION_TYPE === 'wayland' || !!env.WAYLAND_DISPLAY);
}

module.exports = { X11, isLinux, isMac, isWin, needsX11, onEverySpace, os, setOs };
