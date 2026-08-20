# cherish — 프로젝트 허브

내가 만들고 있는 사이트들을 카드 한 장씩으로 세워두고, 완성되는 대로 링크를 꽂아 한 화면에서 드나드는 개인 허브.
설계 배경과 전체 요구사항은 [`../PRD_8.md`](../PRD_8.md) 참조.

## 실행

```bash
npx serve .
# 또는
python3 -m http.server 5173
```

`file://`로 직접 열면 서비스워커가 등록되지 않는다. 설치·오프라인 테스트는 반드시 `http://localhost`에서 한다.

## 카드 채우기

`index.html` 안의 `projects` 배열에 한 줄씩 추가한다. 화면 하단 "이렇게 채운다" 블록에 예시가 있다.
`MIN_SLOTS`(기본 6)보다 항목이 적으면 나머지는 빈 슬롯 카드로 자동으로 채워진다.

## 코드 수정 후 화면이 그대로일 때

`sw.js`의 `CACHE = "hub-v2"` 버전 문자열을 올린다.

## 인트로 문구 바꾸기

```bash
npm install
npm run intro -- "문구" 240
```

`assets/cherish.path.js`가 다시 생성된다. 원본 폰트는 `tools/fonts/`의 Cormorant Garamond Light Italic(OFL)이다.
