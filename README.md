# 팔로워 왕국

구독자·팔로워 1명이 국민 1명인 공개 페이지입니다. Cloudflare Pages 정적 사이트로 올립니다. 빌드 명령 없음, 출력 폴더는 public 입니다.

- `public/index.html` 화면
- `public/world.json` 숫자 기록과 이벤트. 이 파일만 고쳐서 올리면 나라가 바뀝니다.
- `public/world-s1.json` 시즌 1 기록. `/map3d.html?season=1` 이 읽습니다. 고치지 않습니다.
- 시즌 2 지도에는 `events` 에 적은 것만 생깁니다. 자리를 직접 정하려면 사건에 `x`, `z`(섬 가운데가 0, 대략 ±15 안)를 적습니다.
- `public/citizens.json` 의 `job` 은 시즌 1 직업, `job2` 는 시즌 2 직업입니다.

## world.json

- `history`: 숫자가 바뀐 시각마다 한 줄. `{ "t": "2026-12-05T21:00:00+09:00", "yt": 3, "tt": 0, "ig": 12 }`
- `events`: 이벤트 한 줄씩. `{ "t": "...", "to": "yt|tt|ig|all", "type": "festival|storm|meteor|sparkle|build|news", "text": "문구", "hours": 6, "boost": 2, "dev": 500, "name": "건물 이름" }`
