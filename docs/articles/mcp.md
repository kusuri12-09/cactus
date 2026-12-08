## 연결 주소

아래 주소를 AI 앱의 **서버 URL**에 붙여넣으세요. 전송 방식을 묻는 경우 **Streamable HTTP**, 인증 방식을 묻는 경우 **OAuth**를 선택합니다.

```text
https://moa.kusuri12.workers.dev/api/mcp
```

연결하면 기존 Google 계정으로 로그인한 뒤 클라이언트 이름과 요청 권한을 확인하여 승인합니다. 허용 도메인에 속한 계정만 생성할 수 있습니다. Supabase Secret Key나 DB 비밀번호를 AI에 전달하지 마세요.

OAuth 요청 범위는 기본 인증용 `openid`와 연결 갱신용 `offline_access`입니다. 갱신 토큰을 지원하는 클라이언트는 만료 후 연결을 갱신하며, 지원하지 않거나 연결을 철회한 경우 다시 승인해야 합니다.

## ChatGPT · Gemini · Claude에서 연결

세 앱에서 같은 서버 주소를 사용합니다.

| 앱 | 연결 위치 |
| --- | --- |
| ChatGPT | Plugins의 사용자 지정 MCP 서버 추가에서 주소와 OAuth 인증 선택. 계정·워크스페이스의 연결 및 쓰기 도구 권한 필요 |
| Gemini | 웹앱의 Settings → Connected Apps → Custom apps에서 MCP 주소 입력. 개발 테스트는 Gemini Apps Developer Mode에서도 가능 |
| Claude | Settings → Connectors에서 사용자 지정 원격 커넥터를 추가하고 MCP 주소 입력 |

연결 시 MOA의 허용된 Google 계정으로 로그인하고 도구 권한을 승인합니다. AI 앱에 로그인한 계정과 MOA 로그인 계정은 서로 다를 수 있습니다. 별도 서비스 키는 입력하지 않습니다.

1. AI 앱에서 연결을 시작하고 **로그인** 또는 **연결**을 누릅니다.
2. MOA에 로그인하라는 화면이 열리면 허용된 학교 Google 계정을 선택합니다.
3. MOA의 **AI 연결 승인** 화면에서 클라이언트 이름을 확인하고 **연결 승인**을 누릅니다.
4. AI 앱으로 돌아와 MOA 도구가 표시되는지 확인합니다. 예를 들어 “MOA의 bigdata 문제집에서 첫 2문항과 해설을 읽어줘”라고 요청할 수 있습니다.

## 연결이 안 될 때

| 증상 | 확인할 내용 |
| --- | --- |
| OAuth 정보를 찾을 수 없음 | 서버 URL 끝에 `/api/mcp`가 있는지 확인하세요. 이전에 등록한 연결이라면 새로 등록해 OAuth 정보를 다시 읽게 하세요. |
| 연결 요청이 만료됨 | AI 앱에서 연결을 다시 시작해 새 승인 화면을 여세요. |
| 허용되지 않은 계정 | MOA에서 허용한 학교 Google 계정을 선택하세요. |
| 도구 목록에 문항 조회가 없음 | AI 앱에서 도구 목록을 새로고침하거나 연결을 다시 등록하세요. |
| 클라이언트 ID나 콜백 주소 등록을 요구함 | 해당 앱이 안내하는 OAuth 콜백 주소를 MOA 운영자에게 전달하세요. 운영자는 해당 앱을 Supabase에 등록할 수 있습니다. |

운영자는 [OAuth 리소스 메타데이터](https://moa.kusuri12.workers.dev/.well-known/oauth-protected-resource/api/mcp)가 JSON을 반환하고 `authorization_servers`에 Supabase Auth 주소가 있는지 확인할 수 있습니다. 토큰 없이 MCP에 요청하면 서버는 `401`과 해당 메타데이터 주소를 응답합니다.

Gemini의 일반 사용자용 Custom apps는 Google이 지역·나이·계정 유형에 따라 제공을 제한합니다. 현재 공식 안내는 미국의 18세 이상 개인 Google 계정과 기록 활성화를 요구합니다. 해당 메뉴가 없다면 Gemini CLI 등 MCP를 지원하는 개발 도구를 사용하거나 Google의 제공 범위를 확인하세요. MOA 서버가 해당 앱의 이용 제한을 해제할 수는 없습니다.

`127.0.0.1`은 외부 AI 서비스가 접속할 수 없습니다. ChatGPT·Gemini·Claude 웹 연결을 시험하려면 공개 HTTPS 배포 주소가 필요합니다. 주소를 정한 뒤 앱·Supabase Site URL을 맞추고 `npm run mcp:configure`를 다시 실행하세요. 클라이언트별 OAuth 로그인·도구 호출·생성 확인·접근 철회를 실제로 확인한 뒤 호환 검증 완료로 취급합니다.

공식 연결 안내: [ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt), [Gemini](https://support.google.com/gemini/answer/17209137?hl=en), [Gemini 개발 모드](https://developers.google.com/connected-apps/mcp/dev-mode/usage), [Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

## 제공 도구

| 도구 | 동작 |
| --- | --- |
| `get_workbook_schema` | JSON Schema와 예제 제공 |
| `read_workbook_questions` | 기본은 정답·해설 없는 문제 조회. 공동 편집 시 `forEditing: true`를 명시하면 정답 열람 |
| `list_workbooks` | 공개 문제집 목록과 제목·소개·태그 검색 |
| `get_workbook_metadata` | 작성자 표시 이름, 인증 여부, 최신 버전, 수정일, 유형별 문항 수 조회 |
| `update_workbook` | 수정안을 검토한 뒤 새 버전으로 저장 |
| `delete_workbook` | 최초 작성자에게 MOA 삭제 확인 링크 제공 |
| `list_my_attempts` | 연결한 계정의 풀이 목록·완료 점수 조회 |
| `list_my_incorrect_answers` | 선택한 완료 풀이에서 제출한 오답과 당시 정답·해설 조회 |
| `validate_workbook` | 저장 없이 검증하고 제목·문항 수 제공 |
| `create_workbook` | 내 계정으로 공개 문제집 생성 |

AI에게 문제집을 요청하면 먼저 규격을 읽고 JSON을 검증하도록 하세요. 생성 전 제목·문항 수·내용을 확인하고 공개 생성을 승인하세요. MCP 클라이언트의 쓰기 도구 확인 기능을 활성화하는 것을 권장합니다. OAuth 연결 승인은 매번의 게시 확인을 대신하지 않습니다.

`create_workbook`은 `workbook`과 UUID 형식의 `requestId`를 받습니다. 같은 생성을 재시도할 때는 같은 `requestId`를 사용하세요. 같은 키로 다른 내용을 보내면 충돌 오류가 발생합니다. 생성 후 문제집 ID, 제목, 상세 주소, 버전, 문항 수를 반환합니다.

`read_workbook_questions`의 `bookId`는 문제집 주소의 `/books/` 뒤에 있는 값입니다. 예를 들어 `{"bookId":"bigdata","start":1,"limit":10}`은 첫 10문항을 조회합니다. `start`는 1부터 시작하고, `limit`은 기본 20문항이며 한 번에 최대 25문항까지 읽을 수 있습니다. `nextStart`가 있으면 다음 호출의 `start`로 사용하세요.

`list_workbooks`의 `query`를 생략하면 공개 목록을 조회합니다. 반환된 `bookId`를 메타데이터·문항 조회에 사용하세요. 목록 도구의 응답에 `nextOffset`이 있으면 다음 호출의 `offset`으로 사용합니다.

`update_workbook`에는 최신 버전 번호 `expectedVersion`, 수정 이유 `summary`, 변경 항목 `changes`를 입력합니다. 예를 들어 `{"bookId":"bigdata","expectedVersion":1,"summary":"태그 정리","changes":{"tags":["빅데이터"]}}`는 태그만 바꿉니다. 문항의 `number`를 지정하면 해당 문항을 교체하고, 생략하면 뒤에 추가합니다. 삭제는 최초 작성자가 반환된 링크에서 직접 확인하며 기존 풀이와 결과는 보존됩니다.

학습 기록을 조회하려면 [AI 연결 관리](/oauth/connections)에서 해당 앱의 **학습 기록 공유 허용**을 누르세요. `list_my_attempts`에서 `attemptId`를 찾은 뒤 `list_my_incorrect_answers`에 전달하면 완료한 풀이의 오답을 볼 수 있습니다. 미응답 문항은 오답 목록에서 제외합니다. 같은 화면에서 언제든 공유를 중단할 수 있습니다.

인증 마크 부여와 파일 업로드는 웹에서 처리하세요.

## 운영자 연결 설정

1. Supabase Authentication의 OAuth Server를 활성화하고 Authorization Path를 `/oauth/consent`로 설정합니다.
2. Supabase Site URL과 앱의 `NEXT_PUBLIC_SITE_URL`을 같은 사이트로 설정하고, Supabase Redirect URLs에 `https://moa.kusuri12.workers.dev/auth/callback`을 추가합니다.
3. 사용할 MCP 클라이언트를 등록하거나 필요한 경우 Dynamic Client Registration을 활성화합니다.
4. `npm run db:migrate`와 `npm run mcp:configure`를 실행하고 Custom Access Token Hook을 `public.moa_mcp_access_token_hook`으로 연결합니다. 이 프로젝트의 OAuth 앱 토큰 대상은 MOA의 `/api/mcp`로 제한됩니다. 일반 Google 로그인 토큰은 변경하지 않습니다. 사이트 주소 변경 시 `mcp:configure`를 다시 실행하세요.
5. 비대칭 JWT 서명 키를 사용합니다. MCP에서는 서명·발급자·대상 서비스·만료·OAuth 클라이언트·허용 도메인을 검증합니다.

설정이 끝나기 전에는 MCP 인증이 거부될 수 있습니다. Google 로그인 성공만으로 MCP OAuth 설정까지 완료되는 것은 아닙니다.

연결을 해제하려면 OAuth 동의 화면의 **연결 관리**에서 해당 클라이언트의 접근을 철회하세요.
