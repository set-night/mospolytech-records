import { useEffect, useState, type ReactNode } from 'react';
import { Bell, FolderOpen, Gauge, Power, RefreshCw, Trash2, UserRound, Users } from 'lucide-react';
import type { DiskSpace, Quality, Settings, UpdateMode } from '@shared/types';
import { errorText } from '@shared/errors';
import { fileSize, plural } from '../../shared/format';
import { useAction, useUpdate } from '../../shared/hooks';
import { Button, ErrorText, PageHeader, Switch } from '../../shared/ui';

const QUALITY: { value: Quality; label: string; hint: string }[] = [
  { value: 'low', label: 'Экономно', hint: '≈ 0,5 ГБ за пару' },
  { value: 'medium', label: 'Обычное', hint: '≈ 1 ГБ за пару' },
  { value: 'high', label: 'Чётко', hint: '≈ 2 ГБ за пару' },
];

const KEEP: { value: number; label: string }[] = [
  { value: 0, label: 'Всегда' },
  { value: 30, label: 'Месяц' },
  { value: 90, label: '3 мес.' },
  { value: 180, label: 'Полгода' },
];

const UPDATES: { value: UpdateMode; label: string; hint: string }[] = [
  { value: 'auto', label: 'Сами', hint: 'Скачиваю в фоне и ставлю, пока приложение свёрнуто и пар нет' },
  { value: 'ask', label: 'Спрашивать', hint: 'Скачиваю в фоне, а перезапуск — по твоей кнопке' },
  { value: 'notify', label: 'Только сообщать', hint: 'Сообщаю о новой версии, остальное — по твоей кнопке' },
];

function spaceHint(space: DiskSpace | null): ReactNode {
  if (space?.free == null || space.lessons == null) return 'Новые записи будут сохраняться сюда';
  const text = `Свободно ${fileSize(space.free)} — хватит примерно на ${space.lessons} ${plural(space.lessons, 'пару', 'пары', 'пар')}`;
  return space.lessons < 2 ? <span className="disk-low">{text}</span> : text;
}

function Row({ icon, title, hint, children }: { icon: ReactNode; title: string; hint: ReactNode; children: ReactNode }) {
  return (
    <div className="setting">
      <div className="setting-icon">{icon}</div>
      <div className="setting-text">
        <strong>{title}</strong>
        <span className="muted small">{hint}</span>
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
}

export function SettingsPage({ settings }: { settings: Settings }) {
  const [group, setGroup] = useState(settings.group);
  const [nickname, setNickname] = useState(settings.nickname);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const save = useAction((patch: Partial<Settings>) => window.api.saveSettings(patch));
  const choose = useAction(async () => {
    const folder = await window.api.chooseFolder();
    if (folder) await window.api.saveSettings({ folder });
  });

  const update = useUpdate();
  const [space, setSpace] = useState<DiskSpace | null>(null);
  useEffect(() => {
    let current = true;
    window.api.getDiskSpace().then((value) => current && setSpace(value), () => undefined);
    return () => {
      current = false;
    };
  }, [settings.folder, settings.quality]);

  // Saved elsewhere (tray, onboarding): take the new value into the field.
  const [seen, setSeen] = useState(settings);
  if (seen !== settings) {
    setSeen(settings);
    if (seen.group !== settings.group) setGroup(settings.group);
    if (seen.nickname !== settings.nickname) setNickname(settings.nickname);
  }

  async function saveGroup(): Promise<void> {
    setGroupError(null);
    setChecking(true);
    try {
      const found = await window.api.checkGroup(group);
      if (!found) return setGroupError('Такой группы нет на rasp.dmami.ru');
      setGroup(found);
      await window.api.saveSettings({ group: found });
    } catch (caught) {
      setGroupError(errorText(caught));
    } finally {
      setChecking(false);
    }
  }

  const groupChanged = group.trim() !== settings.group && group.trim().length > 0;
  const nicknameChanged = nickname.trim() !== settings.nickname && nickname.trim().length > 0;

  return (
    <div className="page">
      <PageHeader title="Настройки" subtitle="Всё сохраняется сразу" />
      <div className="settings">
        <Row icon={<Users size={18} />} title="Группа" hint="Расписание берётся с rasp.dmami.ru">
          <form className="inline-form" onSubmit={(event) => { event.preventDefault(); if (groupChanged && !checking) void saveGroup(); }}>
            <input value={group} maxLength={40} disabled={checking} onChange={(event) => setGroup(event.target.value)} aria-label="Номер группы" />
            {(checking || groupChanged) && <Button type="submit" variant="primary" disabled={checking}>{checking ? 'Проверяю…' : 'Сохранить'}</Button>}
          </form>
        </Row>
        <ErrorText>{groupError}</ErrorText>

        <Row icon={<FolderOpen size={18} />} title="Папка для записей" hint={spaceHint(space)}>
          <div className="folder-picker">
            <code title={settings.folder}>{settings.folder}</code>
            <Button disabled={choose.busy} onClick={() => void choose.run()}>Изменить…</Button>
          </div>
        </Row>

        <Row icon={<UserRound size={18} />} title="Имя в вебинаре" hint="Так тебя увидят в списке участников">
          <form className="inline-form" onSubmit={(event) => { event.preventDefault(); if (nicknameChanged && !save.busy) void save.run({ nickname: nickname.trim() }); }}>
            <input value={nickname} maxLength={60} onChange={(event) => setNickname(event.target.value)} aria-label="Имя в вебинаре" />
            {nicknameChanged && <Button type="submit" variant="primary" disabled={save.busy}>Сохранить</Button>}
          </form>
        </Row>

        <Row icon={<Gauge size={18} />} title="Качество видео" hint="Влияет на размер файлов">
          <div className="segmented" role="radiogroup" aria-label="Качество видео">
            {QUALITY.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={settings.quality === option.value}
                className={settings.quality === option.value ? 'segmented-on' : ''}
                title={option.hint}
                onClick={() => void save.run({ quality: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </Row>

        <Row icon={<Trash2 size={18} />} title="Хранить записи" hint="Старые записи сами уйдут в корзину. Файлы, добавленные вручную, не трогаем">
          <div className="segmented" role="radiogroup" aria-label="Хранить записи">
            {KEEP.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={settings.keepDays === option.value}
                className={settings.keepDays === option.value ? 'segmented-on' : ''}
                onClick={() => void save.run({ keepDays: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </Row>

        <Row icon={<Bell size={18} />} title="Уведомления" hint="Когда запись началась, сохранена или не удалась. О нехватке места предупредим всегда">
          <Switch label="Уведомления" checked={settings.notifications} onChange={(notifications) => void save.run({ notifications })} />
        </Row>

        <Row icon={<Power size={18} />} title="Запускать вместе с компьютером" hint="Приложение тихо стартует в трее и ничего не пропустит">
          <Switch label="Автозапуск" checked={settings.autoStart} onChange={(autoStart) => void save.run({ autoStart })} />
        </Row>
        {update?.selfUpdating === false ? (
          <Row icon={<RefreshCw size={18} />} title="Обновления" hint="Эта сборка обновляется вручную: сообщу о новой версии и дам ссылку на установщик">
            <span className="muted small">Вручную</span>
          </Row>
        ) : (
          <Row icon={<RefreshCw size={18} />} title="Обновления" hint={UPDATES.find((option) => option.value === settings.updates)?.hint ?? ''}>
            <div className="segmented" role="radiogroup" aria-label="Обновления">
              {UPDATES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={settings.updates === option.value}
                  className={settings.updates === option.value ? 'segmented-on' : ''}
                  onClick={() => void save.run({ updates: option.value })}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </Row>
        )}
        <ErrorText>{save.error ?? choose.error}</ErrorText>
      </div>
    </div>
  );
}
