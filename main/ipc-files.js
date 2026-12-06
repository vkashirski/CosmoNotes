'use strict';
const { BrowserWindow, clipboard, ipcMain, nativeImage, net, shell, dialog } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const { ATT_EXT } = require('./constants');
const { attachmentBytes, mimeOf, openableCopy } = require('./crypt');
const { senderNote } = require('./ipc-common');
const { isLocked } = require('./locks');
const recordings = require('./recordings');
const { openExternal } = require('./web');
const { S } = require('./state');

function registerFileIpc() {
  ipcMain.handle('att:save', (e, bytes, ext) => {
    ext = String(ext || '').toLowerCase();
    if (!ATT_EXT.includes(ext)) throw new Error('Unsupported file type');
    const buf = Buffer.from(bytes);
    if (buf.length > 200 * 1024 * 1024) throw new Error('File too large');
    return S.store.saveAttachment(buf, ext);
  });
  // 1.2.4: a voice recording goes to disk while it is made (main/recordings.js)
  ipcMain.handle('rec:start', (e) => {
    const { win, note } = senderNote(e);
    if (!note || (isLocked(note) && !win.revealed)) return null;
    return recordings.start(note.id, win);
  });
  ipcMain.on('rec:chunk', (e, id, bytes) => {
    const { win } = senderNote(e);
    if (win) recordings.chunk(win, id, bytes);
  });
  ipcMain.handle('rec:end', (e, id, mode) => {
    const { win } = senderNote(e);
    return win ? recordings.end(win, id, ['save', 'discard', 'kept'].includes(mode) ? mode : 'kept') : null;
  });
  ipcMain.handle('rec:done', (e, id) => {
    const { note } = senderNote(e);
    return note ? recordings.done(note.id, id) : false;
  });
  ipcMain.handle('att:pick-images', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, {
      title: 'Add photos',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] }],
    });
    if (r.canceled) return [];
    const urls = [];
    for (const p of r.filePaths) {
      try { urls.push(S.store.importFile(p)); } catch (err) { console.error(err); }
    }
    return urls;
  });
  ipcMain.handle('att:open', (e, url) => {
    const p = S.store.attachmentPathFromUrl(url);
    if (!p || !fs.existsSync(p)) return;
    // 1.1.30: an encrypted photo or clip opens from a plain copy in a temp folder (nothing opens before the PIN)
    const q = openableCopy(p);
    if (q) shell.openPath(q);
  });
  ipcMain.handle('open-external', (e, url) => openExternal(url));
  // 1.4.3: right-click a photo → Copy image. The note's page (file://) can't read its own photo: stickyfile:// and web
  // pictures are other origins, so fetch() fails and a canvas they are drawn on can't be read. Main reads the picture
  // (att:image), the note turns it into a PNG (any format), and main puts that on the clipboard (clip:image; Electron's
  // clipboard needs no focus or permission). Nothing goes to a hidden locked note's window.
  ipcMain.handle('att:image', async (e, url) => {
    const { win, note } = senderNote(e);
    if (!note || (isLocked(note) && !win.revealed) || typeof url !== 'string') return null;
    const p = S.store.attachmentPathFromUrl(url);
    if (p) {
      if (!mimeOf(p).startsWith('image/') || !fs.existsSync(p)) return null;
      const sealed = attachmentBytes(p); // an encrypted photo: its plain bytes once the PIN was typed, false before
      if (sealed === false) return null;
      return sealed || fs.readFileSync(p);
    }
    if (!/^https?:\/\//i.test(url)) return null; // a picture pasted from a web page keeps its web address
    try {
      const r = await net.fetch(url);
      if (!r.ok) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      return buf.length && buf.length <= PIC_MAX ? buf : null;
    } catch { return null; }
  });
  ipcMain.handle('clip:image', (e, png, gif) => {
    if (!(png instanceof Uint8Array) || !png.length || png.length > PIC_MAX) return false;
    const img = nativeImage.createFromBuffer(Buffer.from(png));
    if (img.isEmpty()) return false;
    clipboard.writeImage(img);
    clipGif = isGif(gif) ? { bytes: Buffer.from(gif), mark: markOf(img) } : null;
    return true;
  });
  // 1.4.54: Copy image on a GIF. The clipboard holds pictures only as still images (Electron 39 can't put the file itself
  // there), so other apps get its first frame; main keeps the GIF, and a note it is pasted into gets that (the note asks
  // when the clipboard holds just one PNG) while the clipboard still holds the same picture.
  ipcMain.handle('clip:gif', (e) => {
    const { win, note } = senderNote(e);
    if (!clipGif || !note || (isLocked(note) && !win.revealed)) return null;
    const now = clipboard.readImage();
    if (!now || now.isEmpty() || markOf(now) !== clipGif.mark) { clipGif = null; return null; } // something else copied since
    return clipGif.bytes;
  });
}
const PIC_MAX = 200 * 1024 * 1024;
let clipGif = null; // the GIF of the picture main last put on the clipboard: { bytes, mark }
const isGif = (b) => b instanceof Uint8Array && b.length > 4 && b.length <= PIC_MAX && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38;
// a picture's size and pixels, to know it again. Read back from the clipboard, a see-through pixel's colour may differ
// (Windows keeps pre-multiplied colours): see-through counts as see-through (a GIF's pixels are fully see-through or not)
function markOf(img) {
  const { width, height } = img.getSize();
  const px = Buffer.from(img.toBitmap());
  for (let i = 0; i + 3 < px.length; i += 4) { if (px[i + 3] < 128) px.writeUInt32LE(0, i); else px[i + 3] = 255; }
  return `${width}x${height}:${crypto.createHash('sha1').update(px).digest('hex')}`;
}

module.exports = { registerFileIpc };
