import { mkdir } from 'node:fs/promises';
import { relative } from 'node:path';
import { app, dialog, ipcMain, shell } from 'electron';
import { z } from 'zod';
import type { Api, ApiChannel } from '@shared/api';
import { API_CHANNELS } from '@shared/api';
import { chatText } from '@shared/live';
import { LESSON_BYTES, REPO_URL } from '@shared/types';
import type { Recorder } from './recorder/recorder';
import { freeSpace } from './recordings/disk';
import { insideFolder, listRecordings, recordingInfo, trashRecording } from './recordings/library';
import { fetchGroups, fetchSchedule, GroupNotFoundError, normalizeGroup } from './schedule/dmami';
import type { ScheduleService } from './schedule/service';
import type { SettingsStore } from './settings/store';
import { defaultFolder } from './settings/store';
import type { Updater } from './updates/updater';
import type { MainWindow } from './window';

export interface Context {
  settings: SettingsStore;
  schedule: ScheduleService;
  recorder: Recorder;
  updater: Updater;
  window: MainWindow;
  logFile: string;
  /** Quits the app, installing a downloaded update and starting again if asked. */
  quit: (restart: boolean) => Promise<void>;
}

type Handlers = { [K in ApiChannel]: (args: unknown[]) => ReturnType<Api[K]> | Awaited<ReturnType<Api[K]>> };

const text = z.string().min(1).max(1000);
const groupSchema = z.string().trim().min(1).max(40);
const filePath = z.string().min(1).max(32_767);

/** Only an absolute file directly inside the recordings folder may cross the boundary. */
async function recordingFile(folder: string, value: unknown): Promise<string> {
  const path = insideFolder(folder, filePath.parse(value));
  if (!path) throw new Error('Файл не из папки с записями');
  if (!(await recordingInfo(path))) throw new Error('Файл записи недоступен');
  return path;
}

export async function openRecordingsFolder(folder: string): Promise<void> {
  await mkdir(folder, { recursive: true });
  const error = await shell.openPath(folder);
  if (error) throw new Error(error);
}

let groups: Promise<string[]> | null = null;

function handlers(context: Context): Handlers {
  const { settings, schedule, recorder, updater } = context;
  return {
    getInfo: () => ({ version: app.getVersion(), platform: process.platform, repo: REPO_URL, defaultFolder: defaultFolder(app.getPath('documents')) }),
    getSettings: () => settings.get(),
    saveSettings: ([patch]) => settings.update(patch),
    chooseFolder: async () => {
      const window = context.window.native;
      const options = { properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'>, defaultPath: settings.get().folder };
      const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
    listGroups: () => {
      groups ??= fetchGroups().catch((error: unknown) => {
        groups = null;
        throw error;
      });
      return groups;
    },
    checkGroup: async ([value]) => {
      const group = normalizeGroup(groupSchema.parse(value));
      try {
        await fetchSchedule(group);
        return group;
      } catch (error) {
        // Only "no such group" is an answer; being offline is an error the UI shows as such.
        if (error instanceof GroupNotFoundError) return null;
        throw error;
      }
    },
    getSchedule: () => schedule.state(),
    refreshSchedule: () => schedule.refresh(),
    setSubjectEnabled: ([key, enabled]) => {
      const subject = z.string().min(1).max(300).parse(key);
      const on = z.boolean().parse(enabled);
      const disabled = new Set(settings.get().disabledSubjects);
      if (on) disabled.delete(subject);
      else disabled.add(subject);
      return settings.update({ disabledSubjects: [...disabled] });
    },
    getStatus: () => recorder.status(),
    getPreview: () => recorder.preview(),
    stopRecording: () => recorder.stopCurrent(),
    recordNow: ([id]) => recorder.recordNow(text.parse(id)),
    watchLesson: () => recorder.watch(),
    sendChat: ([message]) => recorder.sendChat(chatText(message)),
    listRecordings: () => listRecordings(settings.get().folder, recorder.status().file),
    openFolder: () => openRecordingsFolder(settings.get().folder),
    getDiskSpace: async () => {
      const { folder, quality } = settings.get();
      const free = await freeSpace(folder);
      return { free, lessons: free === null ? null : Math.floor(free / LESSON_BYTES[quality]) };
    },
    showRecording: async ([file]) => shell.showItemInFolder(await recordingFile(settings.get().folder, file)),
    openExternalPlayer: async ([file]) => {
      const error = await shell.openPath(await recordingFile(settings.get().folder, file));
      if (error) throw new Error(error);
    },
    trashRecording: ([file]) => trashRecording(settings.get().folder, filePath.parse(file), (path) => {
      const current = recorder.status().file;
      if (current && !relative(path, current)) throw new Error('Эта запись ещё идёт');
      return shell.trashItem(path);
    }),
    openRepo: () => shell.openExternal(REPO_URL),
    showLog: () => shell.showItemInFolder(context.logFile),
    getUpdate: () => updater.state(),
    checkUpdates: () => updater.check(),
    downloadUpdate: () => {
      void updater.download();
    },
    installUpdate: async () => {
      if (recorder.status().state !== 'idle') throw new Error('Сейчас идёт пара — обновлю после неё');
      if (updater.state().stage !== 'ready') throw new Error('Обновление ещё не скачано');
      await context.quit(true);
    },
    dismissWhatsNew: () => updater.dismissWhatsNew(),
  };
}

export function registerIpc(context: Context): void {
  const table = handlers(context);
  for (const channel of API_CHANNELS) {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (!context.window.owns(event.sender) || event.senderFrame !== event.sender.mainFrame) throw new Error('Forbidden');
      return table[channel](args);
    });
  }
}
