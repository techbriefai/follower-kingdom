# 팔로워 왕국

구독자·팔로워 1명이 국민 1명인 공개 페이지입니다. Cloudflare Pages 정적 사이트로 올립니다. 빌드 명령 없음, 출력 폴더는 public 입니다.

- `public/index.html` 화면
- `public/world.json` 숫자 기록과 이벤트. 이 파일만 고쳐서 올리면 나라가 바뀝니다.

## world.json

- `history`: 숫자가 바뀐 시각마다 한 줄. `{ "t": "2026-12-05T21:00:00+09:00", "yt": 3, "tt": 0, "ig": 12 }`
- `events`: 이벤트 한 줄씩. `{ "t": "...", "to": "yt|tt|ig|all", "type": "festival|storm|meteor|sparkle|build|news", "text": "문구", "hours": 6, "boost": 2, "dev": 500, "name": "건물 이름" }`
