# 운영

개발과 검사와 배포와 장애 대응 방법을 적습니다.

## 개발 명령

Node.js 22 와 Python 3 에서 씁니다.

```bash
npm ci
```

```bash
npm run dev
```

```bash
npm run check
```

- `npm run check` 는 타입 검사와 린트와 테스트와 빌드를 차례로 돌립니다
- 수집 스크립트 테스트는 `node --test scripts/test-aic-images.mjs` 와 `python3 scripts/test-collect-museums.py` 입니다
- `npm ci` 를 하면 prepare 스크립트가 `.githooks` 를 git hook 경로로 등록합니다. pre-push 훅이 강제 push 와 원격 브랜치 삭제를 막습니다

## 워크플로

| 워크플로 | 파일 | 언제 | 하는 일 |
| --- | --- | --- | --- |
| CI and Deploy | `deploy.yml` | main push 와 PR 과 매일 UTC 20:20 과 수동 실행 | 강제 push 감지와 커밋 메시지 검사와 자료 이어받기와 수집과 검사와 빌드 뒤 main 이면 배포 |

- 자료 수집은 매일 실행과 수동 실행 때만 합니다. 코드 push 때는 배포된 자료를 이어받기만 합니다

## 배포

1. check 작업이 검사를 마치고 dist 를 아티팩트로 남깁니다
2. deploy 작업이 dist 를 gh-pages 브랜치에 일반 커밋으로 올립니다
3. Pages 소스가 GitHub Actions 방식이면 공식 deploy-pages 액션으로 올리고 브랜치 방식이면 Pages 빌드를 요청합니다
4. 배포가 끝나면 https://pauly-archive.github.io/art-lab/ 에 반영됩니다

강제 push 는 어디에서도 쓰지 않습니다. 강제 push 가 감지되면 CI 가 배포하지 않고 실패합니다.

## 커밋 규칙

- 메시지는 `type: 한국어 설명` 형식이고 scope 는 쓰지 않습니다
- `scripts/check-commits.mjs` 가 CI 에서 새 커밋을 검사합니다
- 작성자와 커미터는 실제로 작업한 AI 도구로 적습니다. 자세한 규칙은 AGENTS.md 에 있습니다

## 점검

- pauly-api 저장소의 Monitor 워크플로가 6시간마다 이 사이트의 첫 HTML 과 화면 스크립트와 메트로폴리탄 자료 파일을 확인합니다
- 실패하면 pauly-api 저장소에 monitor 라벨 이슈가 열립니다
- 주간 링크 점검은 https://pauly-archive.github.io/art-lab/routes.json 을 읽습니다. 빌드가 `src/staticPages.ts` 의 주소 목록으로 만들고 첫 화면과 경로별 html 주소를 모두 담습니다. 새 경로를 더하면 `src/staticPages.ts` 만 고치면 목록에도 들어갑니다

## 문제가 생겼을 때

| 증상 | 확인할 곳 | 대응 |
| --- | --- | --- |
| 사이트가 열리지 않음 | 이 저장소 Actions 의 CI and Deploy 기록과 Settings 의 Pages | 실패한 단계를 고쳐 다시 push 합니다 |
| 최근 배포 뒤 화면이 깨짐 | 마지막 커밋 | 그 커밋을 `git revert` 해서 main 에 일반 push 합니다 |
| 한 기관 자료가 늘지 않음 | 매일 실행 기록의 수집 경고 | 기관 페이지나 API 변경을 확인합니다. 이전 자료는 그대로 배포되어 있습니다 |
| 시카고 검색이 안 됨 | 시카고 미술관 API 응답 | 1분 60번 제한이나 미술관 서버 문제면 기다립니다. 박물관 둘러보기는 그대로 동작합니다 |
| 이미지가 안 보임 | 이미지 제공처 응답 | 대체 크기를 시도하고 안내를 띄우므로 기록 기능은 그대로입니다 |
| 동기화 오류 | pauly-api 의 `/health` 와 `/ready` | 서버가 돌아오면 앱이 다시 맞춥니다. 브라우저 기록은 그대로입니다 |

## 알려진 동작

- 화면 주소와 둘러보기 작품 상세 주소는 빌드 때 같은 내용의 html 을 미리 만들어 바로 들어와도 응답 코드가 200 입니다
- 시카고 작품 상세는 `/a?id=<번호>` 이고 `a.html` 이 받아 응답 코드가 200 입니다. 주간 링크 점검이 시카고 검색 화면의 작품 링크 `/a/<번호>` 24건을 404 로 잡아 이 모양으로 바꿨습니다(2026-12-26)
- 예전 주소 `/a/<번호>` 와 목록에 없는 주소로 바로 들어오면 GitHub Pages 가 `404.html` 로 앱을 열기 때문에 응답 코드는 404 이고 화면은 정상입니다. 예전 상세 주소는 앱이 `/a?id=<번호>` 로 옮깁니다
