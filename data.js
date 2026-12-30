/* ============================================================
   SPIDER-MAN: 민규의 구출 작전 — data.js
   Stages, enemies, bosses, upgrades, girlfriends, story scripts
   ============================================================ */
(function () {
  'use strict';

  var DATA = {};

  DATA.VH = 270;
  DATA.GROUND_Y = 224;
  DATA.VW_BASE = 584;
  DATA.ARENA_W = 640;

  /* ---------------- Girlfriends (8) ---------------- */
  DATA.girlfriends = [
    { name: '예린',  hair: '#ff8fb1', style: 'long',     outfit: '#ffd1e8', accent: '#ff5d8f', line: '민규야! 역시 왔구나!' },
    { name: '유나',  hair: '#ffd36b', style: 'twintail', outfit: '#fff3b0', accent: '#ffb52e', line: '으앙… 무서웠어!' },
    { name: '지아',  hair: '#7ad1ff', style: 'bob',      outfit: '#cdefff', accent: '#3fa7ff', line: '날 구하러 와줄 줄 알았어!' },
    { name: '수빈',  hair: '#b58cff', style: 'ponytail', outfit: '#e4d4ff', accent: '#8b5cf6', line: '민규 오빠 최고!!' },
    { name: '하은',  hair: '#ff9f6b', style: 'wavy',     outfit: '#ffe0cc', accent: '#ff7a2e', line: '이제 집에 가자…!' },
    { name: '다인',  hair: '#6bffb0', style: 'bun',      outfit: '#d4ffe8', accent: '#22c97a', line: '기다렸단 말이야!' },
    { name: '서아',  hair: '#ff6b8a', style: 'braid',    outfit: '#ffd6e0', accent: '#e83a63', line: '네가 있어서 다행이야!' },
    { name: '민서',  hair: '#c9c9ff', style: 'short',    outfit: '#e8e8ff', accent: '#6c6cff', line: '이게 다 무슨 일이야…?' }
  ];

  /* ---------------- Enemy definitions (5 types) ---------------- */
  DATA.enemies = {
    grunt:   { id: 'grunt',   name: '일반 괴물',     hp: 22, w: 16, h: 18, dmg: 9,  speed: 0.58, score: 60,  color: '#9a6bff' },
    dasher:  { id: 'dasher',  name: '빠른 괴물',     hp: 14, w: 20, h: 14, dmg: 10, speed: 3.35, score: 80,  color: '#ff7a3c' },
    spitter: { id: 'spitter', name: '원거리 괴물',   hp: 20, w: 16, h: 19, dmg: 8,  speed: 0.0,  score: 90,  color: '#4dff9e' },
    brute:   { id: 'brute',   name: '대형 괴물',     hp: 66, w: 28, h: 30, dmg: 14, speed: 0.36, score: 180, color: '#8b84a8' },
    special: { id: 'special', name: '특수 괴물',     hp: 34, w: 18, h: 25, dmg: 11, speed: 0.62, score: 150, color: '#5df0e0' }
  };

  /* ---------------- Boss definitions (4) ---------------- */
  DATA.bosses = {
    crusher: { id: 'crusher', name: '철갑 괴물 크러셔',             short: 'CRUSHER',   hp: 840,  w: 74, h: 56, score: 2000, color: '#ff5a4d' },
    mecha:   { id: 'mecha',   name: '조립장 지배자 메카-하트',       short: 'MECHA-HEART', hp: 1040, w: 66, h: 66, score: 2600, color: '#ff4fa3' },
    cupid:   { id: 'cupid',   name: '변이체 큐피드-X',              short: 'CUPID-X',   hp: 1240, w: 56, h: 58, score: 3200, color: '#ff7ad9' },
    solo:    { id: 'solo',    name: '닥터 솔로 & 거대 하트브레이커 메크', short: 'HEARTBREAKER', hp: 2880, w: 92, h: 88, score: 5000, color: '#c04dff' }
  };

  /* ---------------- Upgrades ---------------- */
  DATA.upgrades = [
    { id: 'web', name: '거미줄 화력',   icon: 'web', desc: '거미줄 데미지 +25% · 연사 속도 증가', max: 5, costs: [300, 600, 1000, 1500, 2200] },
    { id: 'leg', name: '거미다리 강화', icon: 'leg', desc: '근접 데미지 +30% · 공격 범위 증가',   max: 5, costs: [350, 700, 1100, 1600, 2300] },
    { id: 'hp',  name: '최대 체력',     icon: 'hp',  desc: '최대 체력 +25 · 즉시 전체 회복',      max: 4, costs: [400, 800, 1300, 2000] },
    { id: 'ult', name: '필살기 충전',   icon: 'ult', desc: '게이지 충전 +25% · 필살기 데미지 +20%', max: 4, costs: [300, 650, 1100, 1700] }
  ];

  /* ---------------- Stages (4) ---------------- */
  DATA.stages = [
    /* ================= STAGE 1 ================= */
    {
      id: 1, name: 'STAGE 1', title: '습격당한 도시', theme: 'city',
      sub: '노을빛으로 물든 도시 거리. 괴물들이 여자친구들을 끌고 가고 있다!',
      length: 3000,
      platforms: [
        { x: 560,  y: 172, w: 96 },
        { x: 1040, y: 152, w: 80 },
        { x: 1360, y: 170, w: 112 },
        { x: 1700, y: 146, w: 96 },
        { x: 2060, y: 166, w: 92 }
      ],
      anchors: [
        { x: 640, y: 116 }, { x: 1120, y: 98 }, { x: 1450, y: 112 },
        { x: 1800, y: 92 }, { x: 2140, y: 108 }
      ],
      girls: [ { x: 940 }, { x: 1830 } ],
      crates: [
        { x: 360, drop: 'score' }, { x: 660, drop: 'heart' }, { x: 1000, drop: null },
        { x: 1250, drop: 'core' }, { x: 1500, drop: 'orb' }, { x: 1780, drop: null },
        { x: 2040, drop: 'score' }, { x: 2270, drop: 'orb' }
      ],
      barrels: [ { x: 770 }, { x: 1440 }, { x: 1930 } ],
      spawns: [
        { x: 430, t: 'grunt' }, { x: 520, t: 'grunt' }, { x: 700, t: 'dasher' },
        { x: 850, t: 'grunt' }, { x: 1070, t: 'spitter' }, { x: 1180, t: 'grunt' },
        { x: 1310, t: 'dasher' }, { x: 1430, t: 'grunt' }, { x: 1560, t: 'brute' },
        { x: 1690, t: 'spitter' }, { x: 1880, t: 'grunt' }, { x: 1960, t: 'dasher' },
        { x: 2080, t: 'special' }, { x: 2180, t: 'grunt' }, { x: 2250, t: 'spitter' }
      ],
      boss: 'crusher',
      clue: {
        speaker: '내레이션',
        text: '괴물들의 몸에서 빛나는 "L-01 연애 에너지" 캡슐이 발견됐다! 대체 이 에너지를 왜 모으는 걸까…?'
      }
    },

    /* ================= STAGE 2 ================= */
    {
      id: 2, name: 'STAGE 2', title: '괴물의 공장', theme: 'factory',
      sub: '컨베이어 벨트와 증기, 용광로의 붉은 빛. 납치된 여자친구들이 이 안 어딘가에…',
      length: 3200,
      platforms: [
        { x: 480,  y: 174, w: 104, conveyor: 1 },
        { x: 900,  y: 158, w: 90 },
        { x: 1240, y: 172, w: 110, conveyor: -1 },
        { x: 1620, y: 148, w: 86 },
        { x: 1980, y: 170, w: 100, conveyor: 1 },
        { x: 2300, y: 156, w: 90 }
      ],
      anchors: [
        { x: 560, y: 112 }, { x: 1000, y: 98 }, { x: 1340, y: 116 },
        { x: 1700, y: 90 }, { x: 2060, y: 112 }, { x: 2380, y: 100 }
      ],
      girls: [ { x: 880 }, { x: 1900 } ],
      crates: [
        { x: 330, drop: 'orb' }, { x: 640, drop: null }, { x: 1060, drop: 'heart' },
        { x: 1400, drop: 'score' }, { x: 1740, drop: 'core' }, { x: 2090, drop: 'score' },
        { x: 2400, drop: 'orb' }
      ],
      barrels: [ { x: 560 }, { x: 1320 }, { x: 2010 }, { x: 2260 } ],
      spawns: [
        { x: 420, t: 'grunt' }, { x: 540, t: 'spitter' }, { x: 700, t: 'dasher' },
        { x: 800, t: 'grunt' }, { x: 1020, t: 'brute' }, { x: 1180, t: 'grunt' },
        { x: 1300, t: 'special' }, { x: 1460, t: 'dasher' }, { x: 1560, t: 'spitter' },
        { x: 1760, t: 'grunt' }, { x: 1850, t: 'dasher' }, { x: 2040, t: 'brute' },
        { x: 2160, t: 'spitter' }, { x: 2280, t: 'special' }, { x: 2380, t: 'grunt' },
        { x: 2460, t: 'grunt' }
      ],
      boss: 'mecha',
      clue: {
        speaker: '내레이션',
        text: '공장의 거대한 기계가 납치된 여자친구들에게서 "집착·인연 에너지"를 뽑아내고 있다! 이 모든 것을 꾸민 자가 있다…'
      }
    },

    /* ================= STAGE 3 ================= */
    {
      id: 3, name: 'STAGE 3', title: '비밀 연구소', theme: 'lab',
      sub: '푸른 액체가 가득한 유리 탱크와 레이저. 이곳에서 무언가 끔찍한 실험이…',
      length: 3300,
      platforms: [
        { x: 460,  y: 168, w: 84 },
        { x: 760,  y: 144, w: 76 },
        { x: 1140, y: 166, w: 96 },
        { x: 1480, y: 146, w: 84 },
        { x: 1820, y: 170, w: 90 },
        { x: 2150, y: 148, w: 80 },
        { x: 2440, y: 164, w: 84 }
      ],
      anchors: [
        { x: 520, y: 108 }, { x: 820, y: 88 }, { x: 1220, y: 108 }, { x: 1560, y: 90 },
        { x: 1900, y: 112 }, { x: 2230, y: 92 }, { x: 2510, y: 104 }
      ],
      girls: [ { x: 900 }, { x: 2050 } ],
      crates: [
        { x: 320, drop: 'score' }, { x: 620, drop: 'heart' }, { x: 1040, drop: null },
        { x: 1360, drop: 'core' }, { x: 1700, drop: 'orb' }, { x: 1960, drop: 'score' },
        { x: 2280, drop: 'heart' }, { x: 2520, drop: 'orb' }
      ],
      barrels: [ { x: 560 }, { x: 1260 }, { x: 1860 }, { x: 2360 } ],
      spawns: [
        { x: 400, t: 'grunt' }, { x: 500, t: 'dasher' }, { x: 680, t: 'spitter' },
        { x: 820, t: 'special' }, { x: 1000, t: 'grunt' }, { x: 1180, t: 'brute' },
        { x: 1300, t: 'grunt' }, { x: 1420, t: 'dasher' }, { x: 1580, t: 'spitter' },
        { x: 1700, t: 'special' }, { x: 1880, t: 'grunt' }, { x: 2000, t: 'dasher' },
        { x: 2160, t: 'brute' }, { x: 2300, t: 'spitter' }, { x: 2420, t: 'special' },
        { x: 2520, t: 'grunt' }, { x: 2580, t: 'dasher' }
      ],
      boss: 'cupid',
      clue: {
        speaker: '내레이션',
        text: '연구소 기록: "8개의 인연을 가진 저 남자가 부럽다… 아니, 용서할 수 없다!" — 고독한 천재 "닥터 솔로(솔로군단장)"의 소행이다!'
      }
    },

    /* ================= STAGE 4 (FINAL) ================= */
    {
      id: 4, name: 'FINAL STAGE', title: '최후의 결전', theme: 'fortress',
      sub: '폭풍우가 몰아치는 요새 옥상. 마지막 두 명의 여자친구와 최종 보스가 기다린다!',
      length: 3400,
      enemyHpMul: 2, // FINAL STAGE: all regular mobs spawn with 2x HP (incl. boss-summoned ones)
      platforms: [
        { x: 440,  y: 170, w: 86 },
        { x: 800,  y: 148, w: 80 },
        { x: 1180, y: 168, w: 92 },
        { x: 1520, y: 146, w: 80 },
        { x: 1860, y: 170, w: 88 },
        { x: 2180, y: 150, w: 84 },
        { x: 2500, y: 166, w: 86 }
      ],
      anchors: [
        { x: 500, y: 110 }, { x: 860, y: 90 }, { x: 1260, y: 112 }, { x: 1600, y: 92 },
        { x: 1940, y: 114 }, { x: 2260, y: 94 }, { x: 2580, y: 108 }
      ],
      girls: [ { x: 900 }, { x: 3340, locked: true } ],
      crates: [
        { x: 300, drop: 'heart' }, { x: 620, drop: 'orb' }, { x: 1060, drop: 'core' },
        { x: 1400, drop: 'score' }, { x: 1760, drop: 'heart' }, { x: 2100, drop: 'orb' },
        { x: 2420, drop: 'core' }, { x: 2660, drop: 'score' }
      ],
      barrels: [ { x: 540 }, { x: 1300 }, { x: 1900 }, { x: 2440 } ],
      spawns: [
        { x: 390, t: 'grunt' }, { x: 480, t: 'dasher' }, { x: 660, t: 'spitter' },
        { x: 800, t: 'brute' }, { x: 1000, t: 'special' }, { x: 1160, t: 'grunt' },
        { x: 1300, t: 'dasher' }, { x: 1460, t: 'spitter' }, { x: 1600, t: 'brute' },
        { x: 1740, t: 'special' }, { x: 1900, t: 'grunt' }, { x: 2040, t: 'dasher' },
        { x: 2200, t: 'spitter' }, { x: 2340, t: 'brute' }, { x: 2460, t: 'special' },
        { x: 2580, t: 'grunt' }, { x: 2670, t: 'dasher' }, { x: 2720, t: 'special' }
      ],
      boss: 'solo',
      clue: {
        speaker: '닥터 솔로',
        text: '"…나는 그저, 너의 8개의 인연이 부러웠을 뿐이다… 8명이나 되는 여자친구라니… 나는 평생 솔로였는데…!"'
      }
    }
  ];

  /* ---------------- Opening cutscene script (6 scenes) ---------------- */
  DATA.opening = {
    scenes: [
      {
        id: 1, title: '평범하지 않은 남자',
        steps: [
          { speaker: '내레이션', text: '세상에는 수많은 남자가 있지만 그중에서도 유독 특별한 남자가 있었다. 그의 이름은 김민규.' }
        ]
      },
      {
        id: 2, title: '양다리를 넘어선 남자',
        steps: [
          { speaker: '김민규', text: '양다리? 그건 너무 평범하잖아.' }
        ]
      },
      {
        id: 3, title: '거미다리의 각성',
        steps: [
          { speaker: '내레이션', text: '양다리를 넘어 거미다리에 도달한 남자. 그는 마침내 인간의 한계를 초월했다.' },
          { speaker: '김민규', text: '나는… 스파이더맨 김민규다!' }
        ]
      },
      {
        id: 4, title: '대표 대사',
        steps: [
          { speaker: '김민규', text: '큰 힘에는 큰 책임이 따른다.', pause: 1.6 },
          { speaker: '김민규', text: '그리고 많은 여자친구에는… 더 큰 책임이 따른다.' }
        ]
      },
      {
        id: 5, title: '여자친구들의 납치',
        steps: [
          { speaker: '김민규', text: '기다려! 내가 반드시 구하러 갈게!' }
        ]
      },
      {
        id: 6, title: '게임 시작', final: true,
        steps: []
      }
    ]
  };

  /* ---------------- Ending cutscene script (5 scenes) ---------------- */
  DATA.ending = {
    scenes: [
      {
        id: 1, title: '임무 완료',
        steps: [
          { speaker: '김민규', text: '드디어… 모두 구해냈어!' }
        ]
      },
      {
        id: 2, title: '이별 통보',
        steps: [
          { speaker: '여자친구들', text: '민규야. 우리 이제 그만 만나자.' },
          { speaker: '김민규', text: '뭐… 뭐라고?' },
          { speaker: '여자친구들', text: '우리는 더 이상 너와 함께할 수 없어.' }
        ]
      },
      {
        id: 3, title: '능력의 상실',
        steps: [
          { speaker: '내레이션', text: '그의 힘은 수많은 관계 속에서 태어났다. 그리고 그 관계가 끝나자, 그의 힘도 함께 사라졌다.' }
        ]
      },
      {
        id: 4, title: '평범한 남자',
        steps: [
          { speaker: '김민규', text: '나는… 이제 아무것도 아니야.' }
        ]
      },
      {
        id: 5, title: '최종 타이틀', final: true,
        typography: [
          'SPIDER-MAN: 민규의 구출 작전',
          'ALL GIRLFRIENDS RESCUED',
          'ALL POWERS LOST',
          '"그는 세상을 구했지만, 자신은 구하지 못했다."'
        ],
        steps: [
          { speaker: '내레이션', text: '큰 힘에는 큰 책임이 따른다.' },
          { speaker: '내레이션', text: '그리고 많은 여자친구에는… 더 큰 책임이 따른다.' }
        ]
      }
    ]
  };

  /* ---------------- Control hints / misc ---------------- */
  DATA.tips = [
    '거미줄 노드나 적 근처에서 점프를 누르면 거미줄 이동!',
    '공중에서 점프 한 번 더 = 거미줄 이동 / 공중 점프',
    '특수(거미다리)는 적 탄환도 지워버린다!',
    '필살기 게이지는 적을 공격하면 차오른다!'
  ];

  window.DATA = DATA;
})();
