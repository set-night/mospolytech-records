import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SettingsStore } from '../src/main/settings/store';

const temp = (): string => mkdtempSync(join(tmpdir(), 'mpr-settings-'));

describe('SettingsStore', () => {
  it('starts from defaults and persists updates', () => {
    const dir = temp();
    const file = join(dir, 'settings.json');
    const store = new SettingsStore(file, '/docs/MosPolytech Records');
    expect(store.get()).toMatchObject({ group: '', nickname: 'Слушатель', folder: '/docs/MosPolytech Records', onboarded: false });
    store.update({ group: '231-321', disabledSubjects: ['физика', 'физика'] });
    const reread = new SettingsStore(file, '/other');
    expect(reread.get().group).toBe('231-321');
    expect(reread.get().disabledSubjects).toEqual(['физика']);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ group: '231-321' });
  });

  it('recovers from a damaged file and bad fields', () => {
    const dir = temp();
    const file = join(dir, 'settings.json');
    writeFileSync(file, '{"nickname": "", "quality": "ultra", "folder": "relative/path"');
    expect(new SettingsStore(file, '/docs/R').get()).toMatchObject({ nickname: 'Слушатель', quality: 'medium', folder: '/docs/R' });
    writeFileSync(file, JSON.stringify({ nickname: '', quality: 'ultra', folder: 'relative' }));
    expect(new SettingsStore(file, '/docs/R').get()).toMatchObject({ nickname: 'Слушатель', quality: 'medium', folder: '/docs/R' });
  });

  it('keeps a copy of a file it could not read', () => {
    const file = join(temp(), 'settings.json');
    const broken = '{"group": "231-321", "folder": "/home/me/Lessons"';
    writeFileSync(file, broken);
    const store = new SettingsStore(file, '/docs/R');
    expect(store.damaged).toBe(`${file}.bad`);
    expect(store.get().group).toBe('');
    // The first save replaces the damaged file; the copy stays.
    store.update({ group: '241-111' });
    expect(readFileSync(`${file}.bad`, 'utf8')).toBe(broken);
    expect(new SettingsStore(file, '/docs/R').damaged).toBeNull();

    writeFileSync(file, '[1, 2]');
    expect(new SettingsStore(file, '/docs/R').damaged).toBe(`${file}.bad`);
  });

  it('does not report a first run or bad fields as damage', () => {
    const file = join(temp(), 'settings.json');
    expect(new SettingsStore(file, '/docs/R').damaged).toBeNull();
    writeFileSync(file, JSON.stringify({ quality: 'ultra' }));
    expect(new SettingsStore(file, '/docs/R').damaged).toBeNull();
  });

  it('updates on its own by default and keeps the choice', () => {
    const file = join(temp(), 'settings.json');
    expect(new SettingsStore(file, '/docs/R').get()).toMatchObject({ updates: 'auto', seenVersion: '', announcedVersion: '' });
    new SettingsStore(file, '/docs/R').update({ updates: 'notify' });
    expect(new SettingsStore(file, '/docs/R').get().updates).toBe('notify');
    writeFileSync(file, JSON.stringify({ updates: 'sometimes' }));
    expect(new SettingsStore(file, '/docs/R').get().updates).toBe('auto');
  });

  it('rejects unknown keys from the renderer', () => {
    const store = new SettingsStore(join(temp(), 's.json'), '/docs/R');
    expect(() => store.update({ evil: true })).toThrow();
    expect(() => store.update({ autoStart: 'yes' })).toThrow();
    expect(() => store.update({ updates: 'bogus' })).toThrow();
  });

  it('preserves saved settings when optional patch values are undefined', () => {
    const file = join(temp(), 'settings.json');
    const store = new SettingsStore(file, '/docs/R');
    store.update({ group: '231-321', notifications: false, disabledSubjects: ['физика'] });
    expect(store.update({ group: undefined, notifications: undefined, disabledSubjects: undefined, quality: 'high' }))
      .toMatchObject({ group: '231-321', notifications: false, disabledSubjects: ['физика'], quality: 'high' });
    expect(new SettingsStore(file, '/docs/R').get()).toEqual(store.get());
  });
});
