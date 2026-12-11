// Cutroom — alerts outside the window: Windows notifications (the toasts in the corner / Action Center),
// a small badge on the taskbar button, and flashing the taskbar button. Used for "a new Cutroom is out".
const path = require('path');
const { Notification, nativeImage } = require('electron');

function create({ app, ipcMain, getWin, send }) {
  // Windows matches notifications to the Start-menu shortcut by this id (the installer gives the shortcut the same one)
  if (process.platform === 'win32' && app.isPackaged) app.setAppUserModelId('app.cutroom.editor');
  const icon = path.join(__dirname, '..', 'build', 'icon.png');
  const live = new Set(); // keep notifications alive until they close, or their click is lost
  const focus = () => { const w = getWin(); if (!w || w.isDestroyed()) return; if (w.isMinimized()) w.restore(); w.show(); w.focus(); };

  ipcMain.handle('alert:notify', (_e, o = {}) => {
    try {
      if (!Notification.isSupported()) return { ok: false, error: 'not supported' };
      const n = new Notification({ title: String(o.title || 'Cutroom').slice(0, 120), body: String(o.body || '').slice(0, 300), icon, silent: !!o.silent });
      live.add(n);
      const drop = () => live.delete(n);
      n.on('click', () => { focus(); send('alert:click', String(o.tag || '')); drop(); });
      n.on('close', drop); n.on('failed', drop);
      n.show();
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  });
  // badge: { png: dataURL of a small picture, text: what screen readers say } — null clears it
  ipcMain.handle('alert:badge', (_e, o) => {
    const w = getWin(); if (!w || w.isDestroyed()) return false;
    try {
      if (process.platform === 'win32') w.setOverlayIcon(o && o.png ? nativeImage.createFromDataURL(o.png) : null, o ? String(o.text || '') : '');
      else if (process.platform === 'darwin' && app.dock) app.dock.setBadge(o ? '1' : '');
      else app.setBadgeCount(o ? 1 : 0);
      if (o && o.flash && !w.isFocused()) w.flashFrame(true);
    } catch (_) {}
    return true;
  });
  app.on('browser-window-created', (_e, w) => { w.on('focus', () => { try { w.flashFrame(false); } catch (_) {} }); });
}

module.exports = { create };
