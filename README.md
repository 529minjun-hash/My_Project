# My_Project

## Git 학습 메모

나중에 다시 읽고 계속 업데이트하기 위한 Git 정리 문서입니다.

마지막 업데이트: 2026-07-01

## Git 브랜치 사용 원칙

Git은 브랜치를 다양하게 사용해서 작업하는 것이 좋습니다.

- `main` 브랜치
  - 백업용으로 사용합니다.
  - 또는 배포용 원본 파일을 보관하는 용도로 사용합니다.
- 다른 브랜치
  - 테스트용으로 사용합니다.
  - 기능 제작용으로 사용합니다.
  - 새로운 작업을 시도할 때 사용합니다.

## 기본적인 최초 설정

처음 Git과 GitHub 저장소를 만들 때는 AI에게 물어보면서 진행해도 됩니다.

물어볼 내용:

- 내 저장소, 즉 레파지토리 만드는 방법
- 내가 어떤 프로젝트를 만들 것인지 정리하는 방법
- 정리한 프로젝트 내용을 AI에게 설명하는 방법
- VS Code에서 Git을 연결하는 방법
- VS Code와 GitHub에 만든 레파지토리를 연결하는 방법

저장소를 만들기 전에 먼저 내가 만들 프로젝트가 무엇인지 알아야 합니다.
그 내용을 AI에게 알려주면, 저장소 생성과 Git 연결 과정을 더 정확하게 안내받을 수 있습니다.

## 최초 Git 브랜치가 `main`만 있을 경우

현재 브랜치 목록을 확인하는 명령어:

```bash
git branch
```

브랜치 목록에 `main`만 있다면, 새로운 작업용 브랜치를 만들어야 합니다.

새로운 브랜치를 만드는 명령어:

```bash
git switch -c 브랜치명
```

예시:

```bash
git switch -c feat/gorinee
```

## 브랜치 이름 정하는 방법

브랜치 이름은 그 브랜치의 역할에 맞게 정합니다.

생각할 것:

- 현재 브랜치를 만든 이유
- 이 브랜치에서 할 작업
- 만들 기능이나 테스트하려는 내용

예시 상황:

학생 로그인 창을 만들고 싶다면 다음처럼 브랜치 이름을 정할 수 있습니다.

```bash
git switch -c feat/student_login
```

## 로컬 브랜치와 GitHub 업로드

브랜치를 만드는 과정은 기본적으로 로컬 과정입니다.

로컬이란 내 컴퓨터 안에서만 수정된 상태를 의미합니다.
즉, 아직 실제 GitHub 저장소에는 올라가지 않은 상태입니다.

브랜치를 만들고 작업했다면, 이후 실제 GitHub에 올릴 준비를 해야 합니다.

## 사이트 실행

npm 관련 프로젝트로 사이트 제작 시

```bash
npm run dev
```

## Supabase DB 작업 메모

Supabase CLI로 DB 스키마를 올릴 때 사용합니다.

프론트엔드에서 Supabase를 사용하려면 프로젝트 루트의 `.env`에 값을 넣어야 합니다.

```env
VITE_SUPABASE_URL=내_SUPABASE_PROJECT_URL
VITE_SUPABASE_ANON_KEY=내_SUPABASE_ANON_KEY
```

`.env.example`은 샘플 파일입니다.
실제 값은 `.env`에만 넣고 Git에는 올리지 않습니다.
`service_role key`는 절대 프론트엔드 `.env`에 넣지 않습니다.

처음 로그인:

```bash
supabase login
```

프로젝트 연결:

```bash
supabase link --project-ref 프로젝트_REF
```

마이그레이션 파일을 DB에 반영:

```bash
supabase db push
```

현재 기본 스키마 파일:

- `schema.sql`
- `supabase/migrations/202607080001_initial_meeting_schema.sql`

현재 DB 구조:

- `meetings`: 모임 정보
- `participants`: 모임 참가자 정보
- `availability_dates`: 참가자별 가능한 날짜
- `meeting_common_dates`: 모든 참가자가 공통으로 가능한 날짜를 계산하는 view

주의:

현재 정책은 프론트엔드에서 바로 테스트하기 쉽도록 `anon` 권한을 열어둔 MVP용 설정입니다.
배포 전에 수정/삭제 권한은 더 안전하게 제한해야 합니다.
