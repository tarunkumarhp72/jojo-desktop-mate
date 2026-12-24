/** Channel names shared by main, preload and renderers. */
export const IPC = {
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  settingsChanged: 'settings:changed',

  remindersList: 'reminders:list',
  remindersCreate: 'reminders:create',
  remindersUpdate: 'reminders:update',
  remindersDelete: 'reminders:delete',
  remindersReset: 'reminders:reset',
  remindersFireNow: 'reminders:fire-now',
  remindersAck: 'reminders:ack',
  remindersPause: 'reminders:pause',
  remindersStatus: 'reminders:status',
  remindersFired: 'reminders:fired',
  remindersStatusChanged: 'reminders:status-changed',

  calendarGet: 'calendar:get',
  calendarSave: 'calendar:save',
  calendarRemove: 'calendar:remove',
  calendarClearMissed: 'calendar:clear-missed',
  calendarConnectGoogle: 'calendar:connect-google',
  calendarCancelGoogle: 'calendar:cancel-google',
  calendarDisconnectGoogle: 'calendar:disconnect-google',
  calendarGoogleEvents: 'calendar:google-events',
  calendarOpenInGoogle: 'calendar:open-in-google',
  calendarChanged: 'calendar:changed',

  weatherGet: 'weather:get',
  weatherSearch: 'weather:search',
  weatherOpenSettings: 'weather:open-settings',
  weatherChanged: 'weather:changed',

  statsGet: 'stats:get',
  statsChanged: 'stats:changed',
  statsClear: 'stats:clear',

  shiftStatus: 'shift:status',
  shiftLogin: 'shift:login',
  shiftLogout: 'shift:logout',
  shiftRefresh: 'shift:refresh',
  shiftPhotoFailed: 'shift:photo-failed',
  shiftManual: 'shift:manual',
  shiftDayType: 'shift:day-type',
  shiftChanged: 'shift:changed',

  windowIgnoreMouse: 'window:ignore-mouse',
  windowDragStart: 'window:drag-start',
  windowDragEnd: 'window:drag-end',
  windowResizeStart: 'window:resize-start',
  windowResizeEnd: 'window:resize-end',
  windowCorner: 'window:corner',
  windowSnap: 'window:snap',
  windowHide: 'window:hide',
  windowCursorProbe: 'window:cursor-probe',

  appOpenSettings: 'app:open-settings',
  appVersion: 'app:version',

  modelLoadBytes: 'model:load-bytes',

  dataLocation: 'data:location',

  avatarPlay: 'avatar:play',
  avatarMotion: 'avatar:motion',

  windowLeave: 'window:leave',

  updateState: 'update:state',
  updateCheck: 'update:check',
  updateDownload: 'update:download',
  updateInstall: 'update:install',
  updateChanged: 'update:changed',

  topBarPreview: 'topbar:preview',
  topBarClosed: 'topbar:closed',
  topBarShape: 'topbar:shape',
  topBarBackdrop: 'topbar:backdrop',
} as const
