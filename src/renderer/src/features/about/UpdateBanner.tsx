import { Download, RefreshCw } from 'lucide-react';
import type { RecorderStatus, UpdateMode, UpdateState } from '@shared/types';
import { useAction } from '../../shared/hooks';
import { Button, ErrorText } from '../../shared/ui';
import { isNews } from './update';

const AVAILABLE_HINT: Record<UpdateMode, string> = {
  auto: 'Обновление скачается в фоне. Оно установится, когда приложение свёрнуто и нет записи.',
  ask: 'Обновление скачается в фоне. Чтобы установить его, перезапусти приложение после загрузки.',
  notify: 'Нажми «Скачать», чтобы загрузить обновление.',
};

/** A new version: what is going on with it and the one button that moves it forward. */
export function UpdateBanner({ update, status, mode }: { update: UpdateState | null; status: RecorderStatus | null; mode: UpdateMode }) {
  const download = useAction(() => window.api.downloadUpdate());
  const install = useAction(() => window.api.installUpdate());
  if (!isNews(update)) return null;
  const busy = status !== null && status.state !== 'idle';
  const version = update.latest;

  if (update.stage === 'downloading') {
    return (
      <div className="update-banner">
        <Download size={20} />
        <div>
          <strong>Скачиваю версию {version}</strong>
          <span className="muted small">Это происходит в фоне. Ничего делать не нужно.</span>
          <progress max={100} value={update.percent ?? 0} aria-label="Загрузка обновления" />
        </div>
      </div>
    );
  }

  if (update.stage === 'ready') {
    return (
      <div className="update-banner">
        <RefreshCw size={20} />
        <div>
          <strong>Версия {version} готова к установке</strong>
          <span className="muted small">
            {busy ? 'Перезапустить приложение можно после пары.' : 'Перезапусти приложение, чтобы установить обновление.'}
          </span>
          <ErrorText>{install.error}</ErrorText>
        </div>
        <Button variant="primary" disabled={busy || install.busy} onClick={() => void install.run()}>Перезапустить</Button>
      </div>
    );
  }

  if (update.stage === 'available') {
    return (
      <div className="update-banner">
        <Download size={20} />
        <div>
          <strong>Вышла версия {version}</strong>
          <span className="muted small">
            {busy ? 'Скачать обновление можно после пары.' : `У тебя ${update.current}. ${AVAILABLE_HINT[mode]}`}
          </span>
          <ErrorText>{update.error ?? download.error}</ErrorText>
        </div>
        {!busy && <Button variant="primary" disabled={download.busy} onClick={() => void download.run()}>Скачать</Button>}
      </div>
    );
  }

  return (
    <div className="update-banner">
      <Download size={20} />
      <div>
        <strong>Вышла версия {version}</strong>
        <span className="muted small">У тебя {update.current}. Скачай установщик и запусти его — записи и настройки сохранятся.</span>
      </div>
      <Button variant="primary" onClick={() => window.open(update.url)}>Скачать установщик</Button>
    </div>
  );
}
