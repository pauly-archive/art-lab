import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BackupControls } from './BackupControls';
import { formatBytes, minutesLeft, STATUS_KIND_NAMES, STORAGE_LIMIT_BYTES, storageUsage, totalBytes, type UsageRow } from './common';
import { APP, onLocalChange } from './store';
import { statusLog, useStatusEvents } from './status';
import { syncNow, tokenExp, useCloud, type CloudStatus } from './sync';
import { KV, PageHeader, Section } from './ui';

const STATUS_LABEL: Record<CloudStatus, string> = {
  off: '로그인하지 않음',
  reconnect: '다시 연결 필요',
  syncing: '동기화 중',
  synced: '동기화됨',
  error: '동기화 오류',
  conflict: '기록 충돌',
  pending: '저장 대기',
};

const time = (t: number) => new Date(t).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });

/** 저장 공간을 읽지 못하는 브라우저(개인 정보 보호 설정 등)에서도 화면은 그립니다 */
function readUsage(): UsageRow[] | null {
  try {
    return storageUsage(localStorage);
  } catch {
    return null;
  }
}

/** 기록이 바뀌거나 다른 탭이 저장하면 다시 그립니다 */
function useStorageTick() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const off = onLocalChange(bump);
    window.addEventListener('storage', bump);
    window.addEventListener(APP + ':replaced', bump);
    return () => {
      off();
      window.removeEventListener('storage', bump);
      window.removeEventListener(APP + ':replaced', bump);
    };
  }, []);
  return tick;
}

export function StoragePage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="저장 상태" desc="이 브라우저에 저장한 기록과 동기화 상태와 최근 문제를 한곳에서 봅니다." />
      <UsageSection />
      <SyncSection />
      <ProblemSection />
      <Section title="기록 파일">
        <p className="muted mb-2 text-sm">지금 보고 있는 저장 공간의 기록을 pauly-archive 공통 백업 형식 파일로 내보내거나 가져옵니다. 충돌 사본은 있을 때만 내려받을 수 있습니다.</p>
        <BackupControls />
      </Section>
    </div>
  );
}

function UsageSection() {
  useStorageTick();
  const rows = readUsage();
  if (!rows)
    return (
      <Section title="브라우저 저장 공간">
        <p className="muted text-sm">이 브라우저의 저장 공간을 읽지 못했습니다. 개인 정보 보호 설정에서 사이트 저장을 막았는지 확인해 주세요.</p>
      </Section>
    );
  const total = totalBytes(rows);
  const keys = rows.reduce((s, r) => s + r.keys, 0);
  const percent = (total / STORAGE_LIMIT_BYTES) * 100;
  return (
    <Section title="브라우저 저장 공간">
      <p className="muted text-sm">같은 주소의 앱들이 브라우저 저장 공간을 함께 씁니다. 보통 주소마다 약 5 MiB 입니다.</p>
      <div className="mt-2 overflow-x-auto">
        <table className="table-ml">
          <caption className="sr-only">pauly-archive.github.io 의 앱별 브라우저 저장 공간 사용량</caption>
          <thead>
            <tr>
              <th scope="col">앱</th>
              <th scope="col" className="text-right">키 수</th>
              <th scope="col" className="text-right">크기</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.app} className={r.app === APP ? 'bg-[var(--accent-soft)] font-medium' : undefined}>
                <th scope="row" className="border-[var(--border)] text-left font-[inherit] text-[var(--fg)]">
                  {r.app}
                  {r.app === APP ? ' (이 앱)' : ''}
                </th>
                <td className="text-right tabular-nums">{r.keys}</td>
                <td className="text-right tabular-nums">{formatBytes(r.bytes)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="text-left text-[var(--fg)]">합계</th>
              <td className="text-right tabular-nums">{keys}</td>
              <td className="text-right tabular-nums">{formatBytes(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 text-sm">
        합계 {formatBytes(total)}로 약 5 MiB 의 {percent < 0.1 ? '0.1% 미만' : `${percent.toFixed(1)}%`}를 쓰고 있습니다.
      </p>
      <p className="faint mt-1 text-xs">크기는 글자 하나를 2바이트로 센 어림값이고 정확한 한도는 브라우저마다 다릅니다. 다른 앱의 기록은 보여 주기만 하고 지우지 않습니다.</p>
    </Section>
  );
}

function SyncSection() {
  const { enabled, email, name, status, error, lastSyncedAt } = useCloud();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const left = minutesLeft(tokenExp(), now);
  const loggedIn = enabled && left !== null;
  return (
    <Section title="동기화">
      <KV
        rows={[
          ['상태', STATUS_LABEL[status]],
          ['연결된 계정', enabled ? (name ? `${name}, ${email}` : email) : '없음'],
          ['마지막 동기화', lastSyncedAt ? time(lastSyncedAt) : '없음'],
          ['로그인 남은 시간', loggedIn ? `${left}분` : enabled ? '로그인이 끝났습니다' : '로그인하지 않음'],
        ]}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {loggedIn ? (
          <button type="button" className="btn btn-sm" disabled={status === 'syncing'} onClick={() => void syncNow()}>
            지금 동기화
          </button>
        ) : (
          <Link to="/login" className="btn btn-sm">
            {enabled ? '다시 연결' : '로그인'}
          </Link>
        )}
      </div>
      {error ? <p className="mt-2 text-sm text-[var(--bad)]">{error}</p> : null}
      <p className="faint mt-2 text-xs">로그인은 이 탭에서만 유지되고 로그인한 뒤 1시간이 지나면 끝납니다. 남은 시간은 Google 이 준 토큰의 만료 시각으로 셉니다.</p>
    </Section>
  );
}

function ProblemSection() {
  const events = useStatusEvents();
  return (
    <Section
      title="최근 문제"
      aside={
        events.length ? (
          <button type="button" className="btn btn-sm" onClick={() => statusLog.clear()}>
            비우기
          </button>
        ) : null
      }
    >
      {events.length === 0 ? (
        <p className="muted text-sm">최근에 기록된 문제가 없습니다.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {events.map((e, i) => (
            <li key={`${e.at}-${i}`} className="flex flex-wrap items-baseline gap-x-2 py-2 text-sm">
              <time className="faint text-xs tabular-nums" dateTime={new Date(e.at).toISOString()}>
                {time(e.at)}
              </time>
              <span className="tag tag-stone">{STATUS_KIND_NAMES[e.kind]}</span>
              <span className="min-w-0 basis-full sm:basis-auto">{e.message}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="faint mt-2 text-xs">저장 공간 부족, 동기화 오류, 기록 충돌, 로그인 만료나 거절, 가져오기 실패를 최근 20개까지 이 브라우저에만 남깁니다. 서버에는 올리지 않습니다.</p>
    </Section>
  );
}
