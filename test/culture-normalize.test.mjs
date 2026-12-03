import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanAddress,
  cleanMultilineText,
  compactItem,
  decodeHtmlEntities,
  inferRegion,
  isVisible,
  mergeDuplicates,
  duplicateDateWindowMatches,
  movieTheatricalEnd,
  normalizeItem,
  normalizeTitleForMatch,
  parseDateRange,
  resolveImageUrl,
  venuesMatch,
  isUsefulPosterUrl,
  interparkPosterFromGoods,
  isFallbackOrEmptyPoster,
  timeTicketPosterFromHtml,
  timeTicketPosterNeedsCanonical,
  timeTicketProductUrl
} from '../scripts/lib/culture-normalize.mjs';

test('titles from ticket portals and KOPIS normalize to the same key', () => {
  assert.equal(normalizeTitleForMatch('뮤지컬 〈해몽가〉'), normalizeTitleForMatch('해몽가'));
  assert.equal(normalizeTitleForMatch('연극 〈타인의 삶〉'), normalizeTitleForMatch('타인의 삶'));
  assert.equal(normalizeTitleForMatch('[뮤지컬] 써니텐'), normalizeTitleForMatch('써니텐'));
  assert.equal(normalizeTitleForMatch('늙지 않는 마음 [대학로]'), normalizeTitleForMatch('연극 〈늙지 않는 마음〉'));
  assert.equal(normalizeTitleForMatch('2026 세계음악극축제 : 혜성컴퍼니 〈백만사〉'), normalizeTitleForMatch('세계 음악극 축제, 혜성컴퍼니: 백만사'));
  // Bracket content that IS the title is kept rather than normalizing to nothing.
  assert.equal(normalizeTitleForMatch('[해몽가]'), '해몽가');
  // Different shows under one generic genre word must not collapse together.
  assert.notEqual(normalizeTitleForMatch('뮤지컬 〈해몽가〉'), normalizeTitleForMatch('뮤지컬 〈콰이어 오브 맨〉'));
});

test('venue matching tolerates suffixes and former names but not unrelated halls', () => {
  assert.ok(venuesMatch('예스24 스테이지 구. DCF대명문화공장', '예스24 스테이지'));
  assert.ok(venuesMatch('킨텍스', '일산 킨텍스 제 2전시장'));
  assert.ok(venuesMatch('세티 라이브홀 (SETI LIVE HALL) (세티 라이브홀)', '세티 라이브홀'));
  assert.ok(!venuesMatch('부산시민회관', '서울상상나라 극장'));
  assert.ok(!venuesMatch('홀', '예술의전당 콘서트홀'), 'too-short names never match by containment');
  assert.ok(!venuesMatch('', ''));
});

test('mergeDuplicates merges one run listed twice and keeps separate tours apart', () => {
  const items = [
    { id: 'k1', title: '해몽가', venue: '예스24 스테이지 구. DCF대명문화공장', startDate: '2026-06-25', endDate: '2026-09-13', source: 'kopis', image: '' },
    { id: 'i1', title: '뮤지컬 〈해몽가〉', venue: '예스24 스테이지', startDate: '2026-06-25', endDate: '2026-09-20', source: 'interpark', image: 'https://img/p.jpg', price: '55,000원' },
    { id: 'k2', title: '타인의 삶', venue: 'LG아트센터 서울', startDate: '2026-07-01', endDate: '2026-09-13', source: 'kopis' },
    { id: 'k3', title: '타인의 삶', venue: '부산시민회관', startDate: '2026-11-06', endDate: '2026-11-07', source: 'kopis' }
  ];
  const { items: out, mergedCount } = mergeDuplicates(items);
  assert.equal(mergedCount, 1);
  assert.equal(out.length, 3);
  const haemong = out.find(i => i.id === 'k1');
  assert.ok(haemong, 'first-seen id survives so existing cultureSourceId links keep resolving');
  assert.equal(haemong.image, 'https://img/p.jpg');
  assert.equal(haemong.price, '55,000원');
  assert.equal(haemong.endDate, '2026-09-20', 'merged run covers both listings');
  assert.equal(haemong.source, 'kopis+interpark');
  assert.deepEqual(out.filter(i => i.title === '타인의 삶').map(i => i.id), ['k2', 'k3']);
});

test('non-overlapping dates at the same venue stay separate', () => {
  const { items: out } = mergeDuplicates([
    { id: 'a', title: '11시 콘서트 (9월)', venue: '예술의전당', startDate: '2026-09-10', endDate: '2026-09-10', source: 'kopis' },
    { id: 'b', title: '11시 콘서트 (10월)', venue: '예술의전당', startDate: '2026-10-08', endDate: '2026-10-08', source: 'kopis' }
  ]);
  assert.equal(out.length, 2);
});

test('an open-run ticket listing merges with the dated canonical listing and keeps every booking source', () => {
  const { items: out, mergedCount } = mergeDuplicates([
    {
      id: 'k-open', title: '김종욱 찾기', venue: '틴틴홀', startDate: '2026-03-07', endDate: '2026-10-31',
      source: 'kopis', link: 'https://www.kopis.or.kr/performance/k-open', isOpenEnded: false
    },
    {
      id: 'tt-open', title: '뮤지컬 〈김종욱찾기〉', venue: '틴틴홀', startDate: null, endDate: null,
      source: 'timeticket', link: 'https://timeticket.co.kr/product/123', openEnded: true, isOpenEnded: true
    }
  ]);
  assert.equal(mergedCount, 1);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'k-open', 'the canonical id remains stable for calendar deep links');
  assert.equal(out[0].source, 'kopis+timeticket');
  assert.equal(out[0].canonicalSource, 'kopis');
  assert.equal(out[0].bookingLinkCount, 2);
  assert.deepEqual(out[0].sourceListings.map(item => item.source), ['kopis', 'timeticket']);
  assert.ok(duplicateDateWindowMatches(out[0], { startDate: null, endDate: null, openEnded: true }));
});

test('same title at different venues remains separate even when one listing is open-run', () => {
  const { items: out, mergedCount } = mergeDuplicates([
    { id: 'a', title: '보물찾기', venue: '아트포레스트', startDate: '2025-11-07', endDate: '2026-10-31', source: 'kopis' },
    { id: 'b', title: '보물찾기', venue: '아산아트홀', startDate: null, endDate: null, source: 'timeticket', openEnded: true, isOpenEnded: true }
  ]);
  assert.equal(mergedCount, 0);
  assert.equal(out.length, 2);
});

test('overlapping runs from different listings at one provider retain their dates and IDs', () => {
  const base = { id: 'seongsu', title: 'Special GIG [성수]', venue: 'entry55',
    startDate: '2024-08-31', endDate: '2026-12-19', source: 'kopis', link: 'https://www.kopis.or.kr/event/PF247431' };
  const separate = { ...base, id: 'sadang', title: 'Special GIG [사당]',
    startDate: '2023-01-28', link: 'https://www.kopis.or.kr/event/PF209512' };
  const alias = { ...base, id: 'same-booking' };
  const result = mergeDuplicates([base, separate, alias]);
  assert.deepEqual(result.items.map(({ id, startDate }) => [id, startDate]), [
    ['seongsu', '2024-08-31'], ['sadang', '2023-01-28'],
  ]);
  assert.equal(result.mergedCount, 1);
});

test('HTML entities (including double-encoded ones) and tags are cleaned', () => {
  assert.equal(decodeHtmlEntities('상설전시 &&#35;39;깨달음&&#35;39;'), "상설전시 '깨달음'");
  assert.equal(decodeHtmlEntities('동탄공룡월드&amp;키즈카페'), '동탄공룡월드&키즈카페');
  assert.equal(cleanMultilineText('[공연소개]&#13;\n&#13;\n<b>오직</b> 6명<br/>만의'), '[공연소개]\n\n오직 6명\n만의');
  assert.equal(cleanMultilineText('a'.repeat(700), 600).length, 600);
});

test('region is backfilled from the address or a venue tag', () => {
  assert.equal(inferRegion({ region: 'etc', address: '세종특별자치시 국립박물관로 21' }), 'sejong');
  assert.equal(inferRegion({ region: 'etc', address: '전남광주통합특별시 북구 북문대로 60' }), 'gwangju');
  assert.equal(inferRegion({ region: 'etc', address: '전남광주통합특별시 여수시 예울마루로 100' }), 'jeonnam');
  assert.equal(inferRegion({ region: 'etc', address: 'etc 녹천탕 [부산 서구]', venue: '녹천탕 [부산 서구]' }), 'busan');
  assert.equal(inferRegion({ region: 'seoul', address: '부산광역시 중구' }), 'seoul', 'a valid upstream code is trusted');
  assert.equal(inferRegion({ region: 'etc', address: 'etc 카페245', venue: '카페245' }), 'etc');
  assert.equal(cleanAddress('etc 카페245'), '');
  assert.equal(cleanAddress('정보 없음'), '');
});

test('dates: reversed ranges are repaired, grace window and open runs are kept', () => {
  assert.deepEqual(parseDateRange('2026.09.10 (목) ~ 2026.09.01 (화)'), { startDate: '2026-09-01', endDate: '2026-09-10' });
  assert.ok(isVisible('2026-09-01', '2026-08-01', '2026-09-25'));
  assert.ok(!isVisible('2026-08-01', '2026-07-01', '2026-09-25'));
  assert.ok(isVisible(null, null, '2026-09-25', { openEnded: true }));
});

test('normalizeItem + compactItem drop empty fields but keep explicit booleans', () => {
  const { item } = normalizeItem({
    id: 'kopis_1', title: ' ［제주］  아쿠아플라넷 ', date: '2026.07.10 (금) ~ 2028.07.08 (토)',
    link: 'https://example.com/x', venue: '아쿠아플라넷', address: '제주특별자치도 서귀포시 성산읍',
    region: 'etc', genre: 'activity', image: '/images/posters/a.webp', source: 'interpark'
  });
  assert.equal(item.title, '[제주] 아쿠아플라넷');
  assert.equal(item.region, 'jeju');
  assert.equal(item.image, 'https://pyw31337.github.io/culture/images/posters/a.webp');
  const compact = compactItem(item);
  assert.equal(compact.isOpenEnded, false, 'readers treat a missing isOpenEnded as open-ended');
  assert.ok(!('homeTeam' in compact));
  assert.ok(!('cast' in compact));
  assert.ok(!('posterSources' in compact));
});

test('undated films are kept and labeled 개봉 미정', () => {
  const { item, openEnded } = normalizeItem({ id: 'movie_x', title: '사피엔스', date: '', link: 'https://example.com', genre: 'movie', source: 'movie', address: '정보 없음' });
  assert.equal(openEnded, true);
  assert.equal(item.dateLabel, '개봉 미정');
  assert.equal(item.address, '');
  assert.equal(item.isOpenEnded, true);
});

test('a released film is not open-ended past its theatrical window', () => {
  const { item, openEnded } = normalizeItem({
    id: 'movie_zombie', title: '우리 아빠 좀비', date: '2026.07.05 (일)', link: 'https://example.com', genre: 'movie', source: 'movie'
  });
  assert.equal(openEnded, false);
  assert.equal(item.isOpenEnded, false);
  assert.equal(item.releaseDate, '2026-07-05');
  assert.equal(item.endDate, movieTheatricalEnd('2026-07-05'));
  assert.equal(item.endDate, '2026-08-02');
  assert.ok(!isVisible(item.endDate, item.startDate, '2026-09-30'));
});

test('timeticket posters come from og:image, not a retired list thumb or a made-up path', () => {
  const page = `<!DOCTYPE html><html><head>
    <meta property="og:image" content="https://timeticket.co.kr/wys2/file_attach_thumb/6000/6800/6816/6816-01-260811c2-700x700.jpg">
  </head><body></body></html>`;
  assert.equal(
    timeTicketPosterFromHtml(page, 'https://timeticket.co.kr/product/6816'),
    'https://timeticket.co.kr/wys2/file_attach_thumb/6000/6800/6816/6816-01-260811c2-700x700.jpg'
  );
  const swapped = `<meta content="https://timeticket.co.kr/wys2/file_attach/poster.jpg" property="og:image">`;
  assert.equal(timeTicketPosterFromHtml(swapped), 'https://timeticket.co.kr/wys2/file_attach/poster.jpg');
  const relative = `<meta property="og:image" content="/wys2/file_attach_thumb/1/1-01-700x700.jpg">`;
  assert.equal(
    timeTicketPosterFromHtml(relative, 'https://timeticket.co.kr/product/1'),
    'https://timeticket.co.kr/wys2/file_attach_thumb/1/1-01-700x700.jpg'
  );
  assert.equal(timeTicketPosterFromHtml('<html></html>'), '', 'no poster in the document stays empty');
  assert.equal(timeTicketPosterFromHtml('<meta property="og:image" content="https://timeticket.co.kr/logo.png">'), '');
  assert.equal(isUsefulPosterUrl(''), false);
});

test('timeticket img fallback reads lazy src and srcset when og:image is absent', () => {
  const html = `<img class="tt-thumb" src="/images/blank.gif" data-src="/wys2/file_attach/real.jpg" srcset="/wys2/file_attach/real-2x.jpg 2x">`;
  assert.equal(
    timeTicketPosterFromHtml(html, 'https://timeticket.co.kr/product/9'),
    'https://timeticket.co.kr/wys2/file_attach/real.jpg'
  );
  const srcsetOnly = `<img srcset="/wys2/file_attach/from-set.jpg 255w, /wys2/file_attach/from-set-lg.jpg 700w">`;
  assert.equal(
    timeTicketPosterFromHtml(srcsetOnly, 'https://timeticket.co.kr/product/9'),
    'https://timeticket.co.kr/wys2/file_attach/from-set.jpg'
  );
});

test('only a timeticket product whose image is missing or still on timeticket is refreshed', () => {
  assert.equal(timeTicketProductUrl({ link: 'https://timeticket.co.kr/product/6816?from=list' }), 'https://timeticket.co.kr/product/6816');
  assert.equal(timeTicketProductUrl({ link: 'https://tickets.interpark.com/goods/1' }), '');
  assert.equal(timeTicketPosterNeedsCanonical({ link: 'https://timeticket.co.kr/product/1', image: '' }), true);
  assert.equal(timeTicketPosterNeedsCanonical({
    link: 'https://timeticket.co.kr/product/1',
    image: 'https://timeticket.co.kr/wys2/file_attach_thumb/1/1-00-255x357.jpg'
  }), true);
  assert.equal(timeTicketPosterNeedsCanonical({
    link: 'https://timeticket.co.kr/product/1',
    source: 'timeticket+interpark',
    image: 'https://ticketimage.interpark.com/poster.jpg'
  }), false);
});

test('interpark goods code extraction and poster resolution handles diverse URL and code formats', () => {
  assert.equal(interparkPosterFromGoods('https://tickets.interpark.com/goods/26005759'), 'https://ticketimage.interpark.com/Play/image/large/26/26005759_p.gif');
  assert.equal(interparkPosterFromGoods('https://tickets.interpark.com/goods/Y6001085'), 'https://ticketimage.interpark.com/Play/image/large/Y6/Y6001085_p.gif');
  assert.equal(interparkPosterFromGoods('http://ticket.interpark.com/Goods/GoodsInfo.asp?GoodsCode=24001234'), 'https://ticketimage.interpark.com/Play/image/large/24/24001234_p.gif');
  assert.equal(interparkPosterFromGoods('26005759'), 'https://ticketimage.interpark.com/Play/image/large/26/26005759_p.gif');
  assert.equal(interparkPosterFromGoods('https://tickets.interpark.com/'), '');
});

test('isFallbackOrEmptyPoster catches fallbacks, placeholders, and corrupted URLs', () => {
  assert.equal(isFallbackOrEmptyPoster(''), true);
  assert.equal(isFallbackOrEmptyPoster('/images/fallbacks/tourism-template.svg'), true);
  assert.equal(isFallbackOrEmptyPoster('https://ticketimage.interpark.com/Play/image/large/ht/https_p.gif'), true);
  assert.equal(isFallbackOrEmptyPoster('https://www.culture.go.kr/upload/rdf/26/01/rdf_2026010821244330374.jpg'), true);
  assert.equal(isFallbackOrEmptyPoster('https://search.pstatic.net/common/?src=https%3A%2F%2Fblogpfthumb-phinf.pstatic.net%2Ffoo.png'), true);
  assert.equal(isFallbackOrEmptyPoster('https://example.com/images/default_poster.png'), true);
  assert.equal(isFallbackOrEmptyPoster('https://ticketimage.interpark.com/Play/image/large/26/26005759_p.gif'), false);
  assert.equal(isFallbackOrEmptyPoster('https://pyw31337.github.io/culture/images/posters/remote-cache/kopis/perf_123.webp'), false);
});

test('resolveImageUrl decodes HTML entities and normalizeItem preserves backupPoster', () => {
  assert.equal(
    resolveImageUrl('https://search.pstatic.net/common?type=f208_312&amp;src=https%3A%2F%2Fs.pstatic.net%2Fmovie.jpg'),
    'https://search.pstatic.net/common?type=f208_312&src=https%3A%2F%2Fs.pstatic.net%2Fmovie.jpg'
  );
  const { item } = normalizeItem({
    id: 'perf_1',
    title: '테스트 공연',
    date: '2026.10.13 (화) ~ 2026.10.20 (화)',
    venue: '예술의전당',
    address: '서울 서초구 남부순환로 2406',
    genre: 'musical',
    image: '/images/posters/remote-cache/kopis/perf_1.webp',
    backupPoster: 'https://www.kopis.or.kr/upload/pfmPoster/PF_PF123456.jpg',
    link: 'https://tickets.interpark.com/goods/26005759'
  });
  assert.equal(item.image, 'https://pyw31337.github.io/culture/images/posters/remote-cache/kopis/perf_1.webp');
  assert.equal(item.backupPoster, 'https://www.kopis.or.kr/upload/pfmPoster/PF_PF123456.jpg');
  assert.equal(
    resolveImageUrl('/culture/images/posters/remote-cache/timeticket/perf_test.webp'),
    'https://pyw31337.github.io/culture/images/posters/remote-cache/timeticket/perf_test.webp'
  );
  assert.equal(isFallbackOrEmptyPoster('https://timeticket.co.kr/wys2/file_attach/2023/06/13/1686631618-67-0_wonbon_N_7_600x600_70_2.jpg'), true);
  assert.equal(isFallbackOrEmptyPoster('https://timeticket.co.kr/wys2/user_review/2026/02/15/1771124658-92-0_N_7_500x500_70_2.jpg'), true);
  assert.equal(isFallbackOrEmptyPoster('https://timeticket.co.kr/upload/product/6000/6900/6925/6925-01-261012e2-700x700.jpg'), false);

  const tt = normalizeItem({
    id: 'perf_불편한_편의점2',
    title: '불편한 편의점2',
    date: '2026.10.03 (토) ~ 2026.10.31 (토)',
    venue: '시작 30분 전부터 대학로 후암씨어터 매표소에서 티켓 배부 좌석배정 예매순',
    address: '서울 종로구 대학로11길 23 (명륜4가) 3층 후암씨어터',
    description: '장소안내 장소 후암씨어터 주소 서울 종로구 대학로11길 23\n\n불편한 편의점2 | 후암씨어터 | 2026.10.03 ~ 2026.10.31 | 지금 타임티켓에서 만나보세요.',
    genre: 'play',
    source: 'timeticket',
    image: '/images/posters/remote-cache/timeticket/perf_불편한_편의점2_abc123.webp',
    backupPoster: 'https://timeticket.co.kr/upload/product/6000/6900/6925/6925-01-261012e2-700x700.jpg',
    link: 'https://timeticket.co.kr/product/6925'
  }).item;
  assert.equal(tt.venue, '후암씨어터');
  assert.equal(tt.image, 'https://timeticket.co.kr/upload/product/6000/6900/6925/6925-01-261012e2-700x700.jpg');
  assert.equal(tt.backupPoster, 'https://pyw31337.github.io/culture/images/posters/remote-cache/timeticket/perf_불편한_편의점2_abc123.webp');
});

