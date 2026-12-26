# 아키텍처

Art Lab 은 브라우저에서 동작하는 정적 단일 페이지 앱입니다. 박물관 자료는 매일 GitHub Actions 가 모아 정적 파일로 배포하고 시카고 작품 검색은 브라우저가 미술관 API 에 직접 묻습니다. 로그인했을 때만 공통 백엔드 pauly-api 와 기록을 맞춥니다.

## 전체 구성

```mermaid
flowchart LR
  U[브라우저] -->|화면과 박물관 자료 파일| P[GitHub Pages art-lab]
  U -->|기록 저장| L[(LocalStorage)]
  U -->|작품 검색과 상세| AIC[시카고 미술관 API]
  U -->|이미지| IMG[각 기관 이미지 서버와 위키미디어 공용]
  U -->|로그인한 경우만| A[pauly-api]
  A --> D[(Cloudflare D1)]
  U -->|ID 토큰| G[Google Identity Services]
  W[매일 수집 워크플로] -->|공개 API 와 공개 페이지| M[네 기관]
  W -->|자료 파일 배포| P
```

- 박물관 자료 파일은 저장소에 커밋하지 않고 배포할 때마다 gh-pages 의 마지막 배포본을 이어받아 더합니다
- 이미지 파일은 저장소에 복제하지 않고 제공처에서 바로 불러옵니다
- pauly-api 나 미술관 서버가 멈춰도 화면과 브라우저 기록은 그대로 동작합니다

## 기술

| 구분 | 기술 |
| --- | --- |
| 화면 | React 19 와 React Router 7 |
| 언어 | TypeScript |
| 빌드 | Vite 8 |
| 스타일 | Tailwind CSS 4 와 CSS 변수 |
| 테스트 | Vitest 와 jsdom. 수집 스크립트는 node test 와 Python 테스트 |
| 린트 | oxlint. 경고도 실패로 봅니다 |
| 수집 | Python 3 과 Node.js 스크립트 |

## 코드 구조

| 파일 | 맡는 일 |
| --- | --- |
| `src/main.tsx` | 앱 시작과 라우터 연결 |
| `src/App.tsx` | 경로와 시카고 작품 검색과 상세와 감상 기록과 퀴즈와 안내 화면 |
| `src/FavoritesPage.tsx` | 즐겨찾기 화면. 거르기와 정렬과 모음과 비교할 작품 고르기 |
| `src/compare.ts` | 비교할 작품 ID 읽기와 기관 공개 API 에서 재료와 크기 받기 |
| `src/ComparePage.tsx` | 비교 보기 화면 |
| `src/favorites.ts` | 두 즐겨찾기 합치기, 제작 연도 읽기, 거르기, 정렬, 모음 다루기 |
| `src/catalogueFiles.ts` | 즐겨찾기 작품의 지금 공개 자료를 필요한 기관 파일만 받아 찾기 |
| `src/ArtImage.tsx` | 이용 조건이 확인된 박물관 자료 이미지 |
| `src/PublicCatalogue.tsx` | 박물관 둘러보기와 박물관 자료 상세 화면 |
| `src/catalogue.ts` | 박물관 자료 모양 검사와 이미지 주소 허용 규칙과 거르기와 내 목록 도구 |
| `src/aic.ts` | 시카고 미술관 API 주소와 요청과 퀴즈 문제 만들기 |
| `src/commons.ts` | 위키미디어 공용 대체 이미지 목록 불러오기와 검사 |
| `src/AicArtworkImage.tsx` | 시카고 작품 이미지와 대체 이미지 고르기 |
| `src/store.ts` | 브라우저 저장과 계정별 공간과 예약 키 |
| `src/common.ts` | pauly-archive 앱 공통 백업 형식과 저장 공간 계산과 최근 문제 기록. 공통 기준본을 옮긴 파일입니다 |
| `src/records.ts` | 동기화하고 백업하는 기록 키와 모양 검사 |
| `src/backup.ts` | 기록 내보내기와 가져오기와 충돌 사본 |
| `src/BackupControls.tsx` | 기록 내보내기와 가져오기와 충돌 사본 내려받기 버튼 |
| `src/status.ts` | 최근 문제 기록(`art-lab:status-log`) |
| `src/StoragePage.tsx` | 저장 상태 화면 |
| `src/sync.ts` | Google 로그인과 pauly-api 동기화와 충돌 처리와 탈퇴 |
| `src/LoginPage.tsx` | 로그인과 동기화 상태와 충돌 선택과 탈퇴 화면 |
| `src/policy.ts` | 이메일 가입 입력 규칙. 서버 연결 전이라 안내에만 씁니다 |
| `src/Layout.tsx` | 머리글과 메뉴와 테마와 기록 내보내기 |
| `src/ui.tsx` | 공통 화면 부품 |
| `scripts/collect-museums.py` | 네 기관 공개 자료 수집 |
| `scripts/collect-aic-images.mjs` | 시카고 작품과 번호가 같은 위키미디어 공용 공개 이미지 수집 |
| `public/data/` | 처음 받은 자료 스냅샷. 실제 배포본은 매일 갱신됩니다 |

## 이미지 고르기

- 박물관 자료는 `artworkImage` 가 기관별로 허용한 호스트와 경로의 주소만 씁니다
- 국립중앙박물관 이미지는 작품마다 공공누리 제1유형 표시를 확인한 주소만 씁니다
- 시카고 작품은 공식 작품 번호와 일치하는 위키미디어 공용 공개 도메인 이미지가 있으면 먼저 쓰고 없으면 시카고 미술관 IIIF 주소를 씁니다
- 큰 이미지를 받지 못하면 작은 이미지를 다시 시도하고 그래도 안 되면 안내 글을 보여 줍니다

## 브라우저 저장 구조

| 키 | 내용 | 서버에 올림 |
| --- | --- | --- |
| `art-lab:favorites` | 시카고 작품 즐겨찾기 | 로그인하면 올림 |
| `art-lab:journal` | 시카고 작품 감상 기록 | 로그인하면 올림 |
| `art-lab:quiz-score` | 퀴즈 맞힌 수와 푼 수 | 로그인하면 올림 |
| `art-lab:public-museum-records` | 박물관 둘러보기 내 목록과 감상 | 로그인하면 올림 |
| `art-lab:collections` | 즐겨찾기 모음. `{ id, name, items: 작품 키[], createdAt }` 목록이고 작품 키는 `met-1`, `aic-27992` 처럼 둘러보기와 같은 모양 | 로그인하면 올림 |
| `art-lab:theme` | 테마 | 올리지 않음 |
| `art-lab:cloud` | 로그인 연결 정보 | 올리지 않음 |
| `art-lab:sync-meta` | 마지막으로 맞춘 버전과 지문 | 올리지 않음 |
| `art-lab:conflict-backup` | 충돌이나 가져오기 때 남긴 기록 사본. 공통 백업 형식이고 저장 공간마다 한 칸 | 올리지 않음 |
| `art-lab:active-owner` | 지금 로그인한 내부 사용자 ID | 올리지 않음 |
| `art-lab:status-log` | 최근 문제 20개. 계정 공간이 아니라 앱 전체에 하나 | 올리지 않음 |

- 로그인하면 기록 키 앞에 `art-lab:account:<내부 ID>:` 가 붙어 계정마다 따로 저장합니다
- 내 목록 항목은 담을 때의 자료 정보를 함께 저장합니다. 공개 자료를 받지 못해도 제목과 감상은 보이지만 이미지 허용은 다시 확인하기 전까지 쓰지 않습니다
- 즐겨찾기와 내 목록에 새로 담는 항목은 담은 시각 `addedAt` 을 함께 저장합니다. 예전 항목에는 없고 없어도 읽습니다
- 저장한 값은 읽을 때마다 모양을 검사하고 틀린 값은 버리고 기본값을 씁니다
- 예약 키(`theme`, `cloud`, `sync-meta`, `conflict-backup`, `active-owner`, `status-log` 와 콜론이 든 키)는 기록으로 읽거나 쓰지 않아 동기화와 백업 파일에 섞이지 않습니다
- 화면이 `useStored` 로 쓰는 계정 기록 키는 `src/records.ts` 의 목록에 있어야 하고 빠지면 `src/backup.test.ts` 가 잡습니다

## 경로

- Vite 의 base 는 `/art-lab/` 입니다
- GitHub Pages 는 단일 페이지 앱 경로를 모르므로 빌드 때 `index.html` 을 `404.html` 로 복사합니다. 그래서 목록에 없는 주소로 바로 들어오면 서버 응답 코드는 404 이지만 화면은 정상으로 열립니다
- 빌드 때 `src/staticPages.ts` 가 고른 주소마다 `index.html` 과 같은 내용의 html 도 만듭니다. 화면 주소와 둘러보기 자료 여섯 파일에 있는 작품과 전시의 `/museum/<ID>` 주소는 바로 들어와도 응답 코드가 200 입니다. 매일 자료를 새로 받는 배포도 빌드를 거치므로 새 작품 주소가 함께 생깁니다
- 시카고 미술관 API 에서 그때그때 찾는 작품은 번호를 미리 알 수 없어 `/a/<번호>` 대신 `a.html` 이 받는 `/a?id=<번호>` 로 엽니다. 앱 안의 링크는 모두 이 모양이고(`src/aic.ts` 의 `aicPath`), 예전 주소 `/a/<번호>` 로 들어오면 `404.html` 로 앱이 열린 뒤 새 주소로 옮깁니다
- `src/staticPages.test.ts` 가 `App.tsx` 의 경로와 둘러보기 화면이 읽는 자료 파일 목록을 빠짐없이 다루는지 확인합니다
- 빌드는 같은 목록으로 `dist/routes.json` 도 씁니다. 모양은 `{ "app": "art-lab", "routes": ["", "about", "aic", ...] }` 이고 첫 화면 `""` 과 경로별 html 이 받는 주소를 모두 담습니다. GitHub Pages 는 `/art-lab/aic/` 처럼 끝에 빗금이 붙은 주소를 404 로 돌려주므로 빗금을 붙이지 않습니다. 생성 시각 같은 바뀌는 값은 넣지 않습니다
