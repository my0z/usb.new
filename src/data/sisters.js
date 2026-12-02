// 함께 운영하는 쇼핑 사이트 (글 분야와 맞으면 글 아래에 크게 보여 준다)
export const SISTERS = [
  { host: 'https://bodcar.com', name: 'BODCAR', desc: '자동차용품 인기 랭킹', cats: ['car'] },
  { host: 'https://zakgong.com', name: 'ZAKGONG', desc: '작업 공구 인기 랭킹', cats: ['diy', 'lighting', 'power'] },
  { host: 'https://pemily.kr', name: 'PEMILY', desc: '반려동물 용품 인기 랭킹', cats: ['pet'] },
  { host: 'https://vuty.kr', name: '쁘띠.끄', desc: '뷰티와 패션 인기 랭킹', cats: [] },
  { host: 'https://bbping.kr', name: 'BBPING', desc: '아기 용품 인기 랭킹', cats: [] },
  { host: 'https://seareal.kr', name: 'SEAREAL', desc: '해산물과 낚시 인기 랭킹', cats: [] },
  { host: 'https://noridong.com', name: '노리동', desc: '장난감과 놀이 인기 랭킹', cats: ['gaming'] }
];
export const sisterFor = slug => SISTERS.filter(s => slug && s.cats.includes(slug));
