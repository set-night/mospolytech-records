import { randomUUID } from 'node:crypto';
import { closeSync, lstatSync, mkdirSync, openSync, renameSync, rmSync, writeFileSync, type Stats } from 'node:fs';
import { lstat, readdir, readFile, rm } from 'node:fs/promises';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { z } from 'zod';
import type { Lesson, Recording, RecordingMeta } from '@shared/types';

/** Metadata lives in a sidecar folder so the recordings folder holds only videos. */
export const META_DIR = '.mospolytech-records';
const VIDEO = new Set(['.mp4', '.webm', '.mkv']);
// Leave room in a 255-byte component for a collision suffix and the .json extension.
const MAX_RECORDING_NAME_BYTES = 235;
const calendarDate = z.iso.date();
const clockTime = z.iso.time({ precision: -1 });

const metaSchema = z.object({
  lessonId: z.string(),
  subject: z.string(),
  type: z.string(),
  teacher: z.string(),
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  link: z.string(),
  startedAt: z.number(),
  finishedAt: z.number().nullable(),
  status: z.enum(['recording', 'done', 'partial']),
  note: z.string().nullable(),
  fileIdentity: z.string().optional(),
  fileSnapshot: z.string().optional(),
}).transform(({ fileIdentity, fileSnapshot, ...meta }) => ({ fileIdentity, fileSnapshot, meta }));

/** Characters Windows, macOS and Linux all accept in a file name. */
function safeName(value: string, maxBytes: number): string {
  const clean = value.normalize('NFC').replace(/[<>:"/\\|?*\p{Cc}\p{Cs}]/gu, ' ').replace(/\s+/g, ' ').trim();
  let result = '';
  let bytes = 0;
  for (const character of clean) {
    bytes += Buffer.byteLength(character);
    if (bytes > maxBytes) break;
    result += character;
  }
  return result.replace(/[. ]+$/, '');
}

/** `2026-11-02 09-00 Физика (Лекция).mp4`, with a part number for reconnects. */
export function recordingName(lesson: Lesson, part: number, ext: string): string {
  const prefix = `${lesson.date} ${lesson.startTime.replace(':', '-')} `;
  const type = safeName(lesson.type, 80);
  const suffix = `${type ? ` (${type})` : ''}${part > 1 ? ` — часть ${part}` : ''}.${ext}`;
  const subject = safeName(lesson.subject, MAX_RECORDING_NAME_BYTES - Buffer.byteLength(prefix + suffix));
  return `${prefix}${subject || 'Пара'}${suffix}`;
}

/** A file name that does not exist yet in `folder`. */
export function freePath(folder: string, name: string): string {
  const ext = extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  for (let index = 1; ; index += 1) {
    const candidate = join(folder, index === 1 ? name : `${stem} (${index})${ext}`);
    if (!lstatSync(candidate, { throwIfNoEntry: false })) return candidate;
  }
}

function metaPath(folder: string, file: string): string {
  return join(folder, META_DIR, `${basename(file)}.json`);
}

/** Synchronous on purpose: the recorder writes it at the exact moment a part starts or ends. */
export function writeMeta(folder: string, file: string, meta: RecordingMeta, original?: Stats): void {
  const path = metaPath(folder, file);
  const directory = join(folder, META_DIR);
  mkdirSync(directory, { recursive: true });
  if (!lstatSync(directory).isDirectory()) throw new Error('Папка метаданных недоступна');
  const info = lstatSync(file);
  if (!info.isFile()) throw new Error('Файл записи недоступен');
  if (original && fileIdentity(info) !== fileIdentity(original)) throw new Error('Файл записи был заменён');
  const temp = join(directory, `${randomUUID()}.tmp`);
  const fd = openSync(temp, 'wx');
  try {
    try {
      const fileSnapshot = meta.finishedAt === null ? undefined : snapshot(info);
      writeFileSync(fd, JSON.stringify({ ...meta, fileIdentity: fileIdentity(info), fileSnapshot }, null, 2));
    } finally {
      closeSync(fd);
    }
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

function fileIdentity(info: Stats): string {
  return `${info.ino}:${info.birthtimeMs}`;
}

function snapshot(info: Stats): string {
  return `${fileIdentity(info)}:${info.size}:${info.mtimeMs}`;
}

async function readMeta(folder: string, file: string): Promise<z.infer<typeof metaSchema> | null> {
  try {
    const path = metaPath(folder, file);
    if (!(await recordingInfo(path))) return null;
    return metaSchema.parse(JSON.parse(await readFile(path, 'utf8')));
  } catch {
    return null;
  }
}

/** Guards IPC input: only files directly inside the recordings folder. */
export function insideFolder(folder: string, file: string): string | null {
  if (!isAbsolute(file) || file.includes('\0')) return null;
  const path = resolve(file);
  const rel = relative(resolve(folder), path);
  const direct = rel && !isAbsolute(rel) && !rel.includes(sep) && (process.platform !== 'win32' || !rel.includes(':'));
  return direct && VIDEO.has(extname(path).toLowerCase()) ? path : null;
}

/** Links and other special files are outside the library. */
export async function recordingInfo(path: string): Promise<Stats | null> {
  const info = await lstat(path).catch(() => null);
  return info?.isFile() ? info : null;
}

async function hasMetaDirectory(folder: string): Promise<boolean> {
  const info = await lstat(join(folder, META_DIR)).catch(() => null);
  return info?.isDirectory() ?? false;
}

interface Scanned {
  recording: Recording;
  /** File state to verify again before trashing a recording made by the app. */
  ownSnapshot: string | null;
}

async function scan(folder: string, recordingFile: string | null): Promise<Scanned[]> {
  let names: string[];
  try {
    names = await readdir(folder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const hasMeta = await hasMetaDirectory(folder);
  const videos = names.filter((name) => VIDEO.has(extname(name).toLowerCase()));
  const scanned = await Promise.all(videos.map(async (name): Promise<Scanned | null> => {
    const file = join(folder, name);
    const info = await recordingInfo(file);
    if (!info) return null;
    const stored = hasMeta ? await readMeta(folder, file) : null;
    const sameFile = stored?.fileIdentity === fileIdentity(info);
    const current = snapshot(info);
    const own = stored && (stored.fileIdentity
      ? sameFile && (!stored.fileSnapshot || stored.fileSnapshot === current)
      : legacyRecordingMatches(stored.meta, info));
    const meta = stored && (!stored.fileIdentity || sameFile || file === recordingFile) ? stored.meta : fallbackMeta(name, info.mtimeMs);
    const date = calendarDate.safeParse(meta.date).success ? meta.date : fallbackMeta(name, info.mtimeMs).date;
    // A crash leaves `recording` behind; only the live session may claim it.
    const status = meta.status === 'recording' && file !== recordingFile ? 'partial' : meta.status;
    return { recording: { ...meta, date, status, file, name, size: info.size }, ownSnapshot: own ? current : null };
  }));
  return scanned.filter((item) => item !== null).sort((a, b) => b.recording.startedAt - a.recording.startedAt);
}

function legacyRecordingMatches(meta: RecordingMeta, info: Stats): boolean {
  // Older sidecars had no file identity. FAT timestamps can be rounded to the nearest two seconds.
  const tolerance = 2_000;
  return meta.finishedAt !== null && info.mtimeMs >= meta.startedAt - tolerance && info.mtimeMs <= meta.finishedAt + tolerance;
}

/** Videos in the folder, newest first; files dropped in by hand are listed too. */
export async function listRecordings(folder: string, recordingFile: string | null): Promise<Recording[]> {
  return (await scan(folder, recordingFile)).map((item) => item.recording);
}

function fallbackMeta(name: string, mtime: number): RecordingMeta {
  const match = /^(\d{4}-\d{2}-\d{2}) (\d{2})-(\d{2}) (.+?)(?: \(([^)]+)\))?(?: — часть \d+)?(?: \(\d+\))?\.\w+$/.exec(name);
  const time = match ? `${match[2]}:${match[3]}` : '';
  const valid = !!match && calendarDate.safeParse(match[1]).success && clockTime.safeParse(time).success;
  // The name keeps the lesson start in Moscow time; mtime changes when a file is copied or moved.
  const named = valid ? Date.parse(`${match[1]}T${time}:00+03:00`) : mtime;
  return {
    lessonId: '',
    subject: match?.[4] ?? name.replace(/\.\w+$/, ''),
    type: match?.[5] ?? '',
    teacher: '',
    date: valid && match[1] ? match[1] : new Date(mtime).toISOString().slice(0, 10),
    startTime: valid ? time : '',
    endTime: '',
    link: '',
    startedAt: named,
    finishedAt: mtime,
    status: 'done',
    note: null,
  };
}

/** Moves a recording to the system trash (`trash` is `shell.trashItem`) and drops its metadata. */
export async function trashRecording(
  folder: string,
  file: string,
  trash: (path: string) => Promise<void>,
  expectedSnapshot?: string,
): Promise<void> {
  const path = insideFolder(folder, file);
  if (!path) throw new Error('Файл не из папки с записями');
  const info = await recordingInfo(path);
  if (!info || (expectedSnapshot && snapshot(info) !== expectedSnapshot)) throw new Error('Файл записи недоступен');
  await trash(path);
  if (await hasMetaDirectory(folder)) await rm(metaPath(folder, path), { force: true });
}

const DAY = 24 * 60 * 60_000;

/**
 * Trashes recordings this app made more than `keepDays` ago. Videos dropped into the
 * folder by hand and the one being written now are never touched. Returns how many went.
 */
export async function cleanupRecordings(
  folder: string,
  keepDays: number,
  now: number,
  recordingFile: string | null,
  trash: (path: string) => Promise<void>,
): Promise<number> {
  if (keepDays <= 0) return 0;
  let removed = 0;
  for (const { recording, ownSnapshot } of await scan(folder, recordingFile)) {
    if (!ownSnapshot || recording.file === recordingFile || now - recording.startedAt < keepDays * DAY) continue;
    try {
      await trashRecording(folder, recording.file, trash, ownSnapshot);
      removed += 1;
    } catch {
      // Locked by a player or already gone: try again next time.
    }
  }
  return removed;
}
