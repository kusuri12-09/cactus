# MOA

학생들이 문제집을 함께 만들고 반복해서 풀 수 있는 반응형 웹입니다.

## 실행

```sh
npm ci
npm run dev
```

[로컬 화면](http://127.0.0.1:3000)을 엽니다. 현재 화면 구현 단계에서는 환경변수가 필요하지 않습니다.

## 구현한 화면

| 경로                      | 화면                                                           |
| ------------------------- | -------------------------------------------------------------- |
| `/`                       | 추천 문제집, 제목·소개·태그 검색, 12개 단위 페이지와 정렬      |
| `/books/bigdata`          | 기존 50문항 문제집 상세, 참고자료, 투표, 삭제·인증             |
| `/books/:id/history`      | 수정 이력, 이유 입력 후 롤백                                   |
| `/books/:id/compare`      | 두 버전의 콘텐츠 비교                                          |
| `/new`, `/books/:id/edit` | 문제집 정보, 네 가지 문제 유형, 정답·해설·이미지·참고자료 편집 |
| `/practice/:id`           | 유형·문항 수별 출제, 즉시/일괄 채점, 현황과 문항 이동          |
| `/results/:id`            | 점수·답안·정답·해설과 다시 풀기                                |
| `/progress`               | 진행 중·완료된 여러 풀이 기록                                  |
| `/profile`                | 닉네임·프로필 사진 변경, 내 문제집과 로그아웃                  |

실제 Google 로그인을 사용합니다. 허용 도메인은 서버에서 검증하며 관리자 권한은 `ADMIN_GOOGLE_EMAILS`로 결정합니다. 기본 이름·사진은 Google 계정을 따르고 플랫폼에서 변경한 정보는 별도로 저장합니다.

## Supabase 연결

1. `.env.example`을 `.env.local`로 복사하고 값을 입력합니다. `SUPABASE_DB_URL`은 Supabase **Connect → Session pooler**의 DB 연결 문자열입니다.
2. `npm run db:migrate`로 테이블·비공개 파일 저장소·트랜잭션 함수를 생성합니다.
3. `npm run db:seed`로 기존 문제를 등록합니다. 기존 ID는 덮어쓰지 않으며 초기 문제집은 MOA 작성, 미인증 상태입니다.
4. Supabase에서 Google 제공자를 활성화하고 Google Cloud에는 Supabase의 `/auth/v1/callback` 주소를 등록합니다. Supabase의 Site URL과 Redirect URLs에는 각각 사이트 주소와 그 주소의 `/auth/callback`을 등록합니다.
5. `npm run dev`를 실행합니다. 브라우저 주소는 `NEXT_PUBLIC_SITE_URL`의 호스트와 포트에 맞춥니다.

`SUPABASE_SECRET_KEY`와 DB 연결 문자열은 서버·CLI에서만 사용합니다. DB 테이블과 RPC는 공개 키로 직접 접근할 수 없으며, 서버가 매 요청의 Google 계정·도메인·소유권·관리자 권한을 확인합니다. 환경변수가 누락되면 실제 서버는 연결 오류를 표시합니다.

## 저장 방식

메인 첫 페이지의 공개 목록은 서버에서 렌더링합니다. 공개 목록·작성자 표시 정보·추천 합계는 검색어·정렬·페이지별로 서버에서 30초 캐시하며, 문제집 생성·수정·삭제·추천 및 프로필 변경이 성공하면 즉시 무효화합니다. 사용자 상태·본인 투표·풀이 기록은 별도로 초기화하고 공유 캐시에 넣지 않습니다. `202612140001_public_catalog.sql` 마이그레이션이 필요합니다.

- 문제집·변경 이력·개인 풀이·추천·프로필은 Supabase PostgreSQL에 저장합니다. 버전 변경·투표·풀이 저장은 트랜잭션으로 처리하며 동시 변경은 덮어쓰지 않고 오류를 안내합니다.
- 문서와 업로드 이미지는 비공개 Storage에 보관합니다. 문서는 다운로드만 제공하고, 제거된 첨부파일은 이전 버전에서도 다운로드할 수 없습니다. 문제·표지 이미지는 이력과 개인 풀이 보존을 위해 유지합니다.
- 미인증 풀이는 IndexedDB에 저장합니다. 로그인 시 확인 후 별도 기록으로 이관하며, 같은 문제집의 기존 계정 기록을 덮어쓰지 않습니다.
- 연결 전 미리보기 데이터는 IndexedDB `state`의 `pre-cloud-backup` 키에 보관합니다. 이전 미리보기 풀이와 서버에 저장되지 못한 계정 답안은 게스트 사본으로 남겨 확인 후 이관할 수 있게 합니다. 서버에 존재하지 않는 문제집의 로컬 기록은 서버 이관 대상이 될 수 없습니다.
- 서버 저장 실패 시 현재 답안을 로컬에도 보관하고 재시도를 제공합니다. 브라우저 데이터를 지우면 아직 서버에 저장되지 않은 기록과 게스트 기록은 사라집니다.
- 공개 문제집과 개인 풀이를 보호하기 위해 새 풀이·이어풀기는 삭제된 문제집에서 제한됩니다. 기존 결과는 소유자에게 보존됩니다.
- 업로드 후 저장하지 않은 초안의 파일은 Storage에 남을 수 있으므로 운영 시 오래된 미사용 업로드 정리가 필요합니다.

문제 내용·지문·보기·선택지·해설은 Markdown, 코드 블록, 인라인 코드와 LaTeX 수식을 지원합니다. 허용 정답은 쉼표로 구분하며, 단답·빈칸 채점은 모든 공백을 무시합니다.

## JSON · 공식 문서 · MCP

제작 화면의 **JSON 가져오기**는 붙여넣기·JSON 파일을 검증한 뒤 기존 편집기로 반영합니다. `/docs`에서 사용법·네 유형 예제·MCP 연결 안내를 제공합니다. `/api/workbook-schema`는 공통 규격을 JSON Schema로 반환합니다.

MCP 엔드포인트는 `/api/mcp`이며 문제집 검색·메타데이터·문항 조회, 생성·수정·삭제 확인 링크, 별도 동의를 받은 본인 학습 기록 조회를 제공합니다. DB 마이그레이션 후 `npm run mcp:configure`를 실행하고 Supabase OAuth Server의 Authorization Path를 `/oauth/consent`로, Custom Access Token Hook을 `public.moa_mcp_access_token_hook`으로 연결하세요. 비대칭 서명 키와 클라이언트 등록도 필요합니다. 상세 설정은 `docs/articles/mcp.md`를 따릅니다. OAuth 연결 관리·철회는 프로필의 **AI 연결 관리**에서 제공합니다.

`NEXT_PUBLIC_SITE_URL`이 바뀌면 `mcp:configure`를 다시 실행해야 합니다. 이 프로젝트의 OAuth 앱 토큰은 MOA MCP 전용으로 제한되며 일반 Google 로그인 토큰은 변경하지 않습니다.

## 확인 명령

```sh
npm run lint
npm run typecheck
npm test
npm run db:check
npm run test:e2e
```

E2E는 빌드 후 별도 3100 포트의 명시적 미리보기 서버에서 실행하여 실제 Supabase 데이터와 분리합니다. `MOA_PREVIEW_MODE=true`는 테스트 서버에서만 사용합니다. Windows의 Microsoft Edge로 PC·모바일 크기를 확인합니다. 다른 환경에서는 `playwright.config.ts`의 브라우저 채널을 변경해야 합니다.

## 확정한 구성

Next.js App Router, React, TypeScript strict, Tailwind CSS, shadcn 방식의 Radix UI 구성 요소, IndexedDB, Vitest, Playwright를 사용합니다. Supabase PostgreSQL·Google Auth·Storage를 연결합니다. 코드 컨벤션은 `.agents/skills/coding-standards/SKILL.md`와 `AGENTS.md`를 따릅니다.

## 디자인 기록

[Mochi](https://mochi.cards/)의 실제 앱을 참고해 중립적인 사이드바, 낮은 채도의 카드, 가는 테두리와 간결한 도구 모음을 적용했습니다. 목록은 커버·제목·태그·작성자·인증 마크·문항 수·추천 수를 표시합니다. 선인장 로고·파비콘과 기본 표지를 제공하며, 상세의 수정·역사·삭제는 제목 옆 메뉴에서 접근합니다.

기본 화면은 기기의 밝은/어두운 테마 설정을 따릅니다. 상단의 테마 버튼으로 전환하면 현재 브라우저에 선택을 저장합니다. 화면·기능과 권한 규칙은 유지합니다. 디자인 검사에서 카드·문항 수 외의 작은 메타데이터만 11~12px을 사용하며, 메인에는 차트가 없어 `no-data-hue` 규칙은 적용하지 않습니다.

같은 행의 문제집은 제목·소개를 두 줄 기준으로 맞추고, 작성자와 추천 수를 하단에 정렬합니다. 소개가 짧은 카드의 작은 여백은 이 기준선을 유지하기 위한 의도적인 공간입니다.
