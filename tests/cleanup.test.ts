import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RecordingMeta } from '../src/shared/types';
import { cleanupRecordings, META_DIR, writeMeta } from '../src/main/recordings/library';

const DAY = 24 * 60 * 60_000;
const NOW = Date.UTC(2026, 10, 2, 12);

function own(folder: string, name: string, startedAt: number): string {
  const file = join(folder, name);
  writeFileSync(file, 'video');
  const meta: RecordingMeta = {
    lessonId: name, subject: 'Физика', type: 'Лекция', teacher: '', date: '2026-09-01', startTime: '09:00', endTime: '10:30',
    link: '', startedAt, finishedAt: startedAt + DAY / 16, status: 'done', note: null,
  };
  writeMeta(folder, file, meta);
  return file;
}

const trash = async (path: string): Promise<void> => rmSync(path);

describe('cleanupRecordings', () => {
  it('trashes only old recordings the app made', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'mpr-cleanup-'));
    const old = own(folder, 'old.mp4', NOW - 40 * DAY);
    const fresh = own(folder, 'fresh.mp4', NOW - 5 * DAY);
    const live = own(folder, 'live.mp4', NOW - 40 * DAY);
    const manual = join(folder, 'manual.mp4');
    writeFileSync(manual, 'video');

    expect(await cleanupRecordings(folder, 30, NOW, live, trash)).toBe(1);
    expect(existsSync(old)).toBe(false);
    expect(existsSync(join(folder, '.mospolytech-records', 'old.mp4.json'))).toBe(false);
    expect([fresh, live, manual].every((file) => existsSync(file))).toBe(true);
  });

  it('keeps everything when keepDays is 0', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'mpr-cleanup-'));
    const old = own(folder, 'old.mp4', NOW - 400 * DAY);
    expect(await cleanupRecordings(folder, 0, NOW, null, trash)).toBe(0);
    expect(existsSync(old)).toBe(true);
  });

  it('keeps a hand-imported video given the same name as a moved recording', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'mpr-cleanup-'));
    const name = 'old.mp4';
    const file = own(folder, name, NOW - 40 * DAY);
    const archive = join(folder, 'archive');
    mkdirSync(archive);
    renameSync(file, join(archive, name));
    writeFileSync(file, 'import');

    expect(await cleanupRecordings(folder, 30, NOW, null, trash)).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe('import');
  });

  it('keeps a recording whose video content was replaced', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'mpr-cleanup-'));
    const file = own(folder, 'old.mp4', NOW - 40 * DAY);
    writeFileSync(file, 'replacement');

    expect(await cleanupRecordings(folder, 30, NOW, null, trash)).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe('replacement');
  });

  it('still cleans up older recordings saved without a file identity', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'mpr-cleanup-'));
    const old = own(folder, 'old.mp4', NOW - 40 * DAY);
    const sidecar = join(folder, META_DIR, 'old.mp4.json');
    const legacy = JSON.parse(readFileSync(sidecar, 'utf8')) as { finishedAt: number; fileIdentity?: string; fileSnapshot?: string };
    delete legacy.fileIdentity;
    delete legacy.fileSnapshot;
    writeFileSync(sidecar, JSON.stringify(legacy));
    utimesSync(old, legacy.finishedAt / 1_000, legacy.finishedAt / 1_000);

    expect(await cleanupRecordings(folder, 30, NOW, null, trash)).toBe(1);
    expect(existsSync(old)).toBe(false);
  });
});
