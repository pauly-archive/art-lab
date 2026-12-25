import { useRef, useState } from 'react';
import { conflictBackupFile, downloadBackup, exportBackup, importBackup, readBackup } from './backup';
import { describeRecords } from './records';
import { isQuotaError, statusLog } from './status';

/** 기록 내보내기, 가져오기, 충돌 사본 내려받기 버튼. 바닥글과 저장 상태 화면에서 같이 씁니다 */
export function BackupControls() {
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  // 충돌 사본은 가져오기나 충돌 해결 뒤에 생기므로 그릴 때마다 확인합니다
  const copy = conflictBackupFile();

  const onFile = async (file: File) => {
    const result = readBackup(await file.text());
    if (!result.ok) {
      setMsg(`가져오지 못했습니다. ${result.error}`);
      statusLog.add('import', `${file.name}: ${result.error}`);
      return;
    }
    const lines = [
      `${file.name} 파일에서 다음 기록을 가져옵니다: ${describeRecords(result.data)}.`,
      '같은 항목은 파일 내용으로 바뀌고 나머지 기록은 그대로 둡니다.',
      '지금 기록은 충돌 사본으로 남겨 두어 내려받을 수 있습니다.',
    ];
    if (copy) lines.push('이미 있는 충돌 사본은 이번 사본으로 바뀝니다. 먼저 받아 두려면 취소해 주세요.');
    if (result.dropped) lines.push(`모양이 맞지 않는 ${result.dropped}개는 가져오지 않습니다.`);
    lines.push('가져올까요?');
    if (!window.confirm(lines.join('\n'))) {
      setMsg('가져오기를 취소했습니다.');
      return;
    }
    try {
      importBackup(result.data);
    } catch (e) {
      const message = isQuotaError(e) ? '브라우저 저장 공간이 부족해 가져오지 못했습니다. 지금 기록은 바뀌지 않았습니다.' : '가져오지 못했습니다. 지금 기록은 바뀌지 않았습니다.';
      setMsg(message);
      statusLog.add(isQuotaError(e) ? 'storage' : 'import', message);
      return;
    }
    setMsg(
      `가져왔습니다: ${describeRecords(result.data)}.` +
        (result.dropped ? ` 모양이 맞지 않는 ${result.dropped}개는 버렸습니다.` : '') +
        (result.legacy ? ' 예전 형식 파일입니다.' : '') +
        ' 가져오기 전 기록은 충돌 사본으로 남겼습니다.',
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-sm" onClick={() => downloadBackup(exportBackup())}>
        기록 내보내기
      </button>
      <button type="button" className="btn btn-sm" onClick={() => input.current?.click()}>
        기록 가져오기
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="가져올 기록 파일"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void onFile(file);
        }}
      />
      {copy ? (
        <button type="button" className="btn btn-sm" onClick={() => downloadBackup(copy)}>
          충돌 사본 내려받기
        </button>
      ) : null}
      <span role="status" aria-live="polite">
        {msg}
      </span>
    </div>
  );
}
