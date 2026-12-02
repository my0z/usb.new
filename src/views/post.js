import { html, raw, formatDate } from '../lib/html.js';
import { layout } from './layout.js';
import { cardGrid, imgProxy, imgSrc, metaLine, outUrl, productBlock, sectionHead, typeLabel, won, ICON_ROCKET, ICON_ARROW } from './components.js';
import { categoryOfPost } from '../data/categories.js';
import { paragraphs, excerpt } from '../data/store.js';
import { bestUrl } from './best.js';
import { sisterFor } from '../data/sisters.js';

/** 본문 문단 사이에 상품 블록을 고르게 끼워 넣는다. 기존 사이트의 배치 규칙을 따른다. */
function flow(p) {
  const segments = [...paragraphs(p.intro)];
  (p.sections ?? []).forEach((s, i) => {
    const paras = paragraphs(s.body_html);
    segments.push(`<h2 id="section-${i}">${s.heading ?? ''}</h2>${paras[0] ?? ''}`);
    for (let k = 1; k < paras.length; k += 1) segments.push(paras[k]);
  });
  const products = p.products ?? [];
  const groups = [];
  for (let i = 0; i < products.length; i += 2) groups.push(products.slice(i, i + 2).map((prod, k) => ({ prod, idx: i + k })));
  const points = new Set();
  const insertAt = groups.map((_, g) => {
    let t = Math.round(((g + 1) * segments.length) / (groups.length + 1));
    t = Math.max(1, Math.min(segments.length, t));
    while (points.has(t) && t < segments.length) t += 1;
    points.add(t);
    return t;
  });
  const out = [];
  let g = 0;
  segments.forEach((seg, i) => {
    out.push(raw(seg));
    while (g < groups.length && insertAt[g] === i + 1) {
      out.push(html`<div class="ppair">${groups[g].map(({ prod, idx }) => productBlock(prod, p.slug, { top: idx === 0 && products.length > 1, rank: idx + 1 }))}</div>`);
      g += 1;
    }
  });
  while (g < groups.length) {
    out.push(html`<div class="ppair">${groups[g].map(({ prod, idx }) => productBlock(prod, p.slug, { top: idx === 0 && products.length > 1, rank: idx + 1 }))}</div>`);
    g += 1;
  }
  return out;
}

function compareTable(p) {
  const products = p.products ?? [];
  if (products.length < 2) return '';
  const naver = products.some((x) => x.naverPrice > 0);
  return html`<section class="compare reveal" aria-labelledby="compare-title">
    <div class="specs__head">
      <h2 class="specs__title" id="compare-title">한눈에 비교</h2>
      <span class="specs__note">${naver ? 'COUPANG · NAVER' : 'COUPANG PRICE'}</span>
    </div>
    <div class="compare__scroll">
      <table>
        <thead><tr><th>제품</th><th class="num">쿠팡 가격</th>${naver ? html`<th class="num">네이버 최저가</th>` : ''}<th>배송</th><th><span class="sr-only">구매</span></th></tr></thead>
        <tbody>
          ${products.map(
            (prod, i) => html`<tr class="${i === 0 ? 'is-top' : ''}">
              <td>${i === 0 ? html`<span class="compare__crown">추천</span>` : ''}${prod.brand ? html`<small class="compare__brand">${prod.brand}</small>` : ''}${prod.name}</td>
              <td class="num">${won(prod.price)}</td>
              ${naver ? html`<td class="num ${prod.naverPrice > 0 && prod.naverPrice < prod.price ? 'is-lower' : ''}">${prod.naverPrice > 0 ? won(prod.naverPrice) : '-'}</td>` : ''}
              <td>${prod.isRocket ? html`<span class="ship ship--rocket">${ICON_ROCKET} 로켓</span>` : prod.isFreeShipping ? html`<span class="ship">무료배송</span>` : ''}</td>
              <td><a class="compare__go" href="${outUrl(prod, p.slug)}" target="_blank" rel="nofollow sponsored noopener">보러가기 →</a></td>
            </tr>`,
          )}
        </tbody>
      </table>
    </div>
  </section>`;
}

/** SDK 없이 되는 공유 링크만. 카카오톡은 앱 키가 있어야 해서 뺐고 모바일은 기기 공유창(share 버튼)으로 대신한다. */
function shareBar(title, url) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const links = [
    ['X', `https://twitter.com/intent/tweet?text=${t}&url=${u}`],
    ['Threads', `https://www.threads.net/intent/post?text=${t}%20${u}`],
    ['페이스북', `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    ['네이버', `https://share.naver.com/web/shareView?url=${u}&title=${t}`],
    ['라인', `https://social-plugins.line.me/lineit/share?url=${u}&text=${t}`],
    ['텔레그램', `https://t.me/share/url?url=${u}&text=${t}`],
  ];
  return html`<div class="sharebar" aria-label="공유">
    <p class="verdict__label">공유</p>
    <div class="sharebar__row">
      ${links.map(([name, href]) => html`<a href="${href}" target="_blank" rel="noopener nofollow">${name}</a>`)}
      <button type="button" class="share" data-title="${title}">링크 복사</button>
    </div>
  </div>`;
}

export function postPage(p, { canonical, related, views, best = null }) {
  const first = p.products?.[0];
  const cat = categoryOfPost(p);
  const cover = first?.image ? imgProxy(first.image) : null;
  const description = p.metaDescription || p.tldr || excerpt(p.intro, 150);

  const origin = new URL(canonical).origin;
  const abs = (u) => (u ? new URL(u, origin).href : null);
  const text = (h) => String(h ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const body = html`<article class="post">
    <header class="post__head shell">
      <nav class="crumbs" aria-label="현재 위치"><a href="/">홈</a>${cat ? html` › <a href="/category/${cat.slug}">${cat.name}</a>` : ''} › <span aria-current="page">${p.keyword}</span></nav>
      <p class="post__cat">${cat ? html`<a href="/category/${cat.slug}">${cat.name}</a>` : p.keyword}</p>
      <h1 class="post__title">${p.title}</h1>
      ${p.tldr ? html`<p class="post__sub">${p.tldr}</p>` : ''}
      ${metaLine(p, views >= 10 ? html`<span class="meta__views">조회 ${Number(views).toLocaleString('ko-KR')}</span>` : null)}
    </header>

    ${first
      ? html`<figure class="post__cover post__cover--product reveal">
          <a href="${outUrl(first, p.slug)}" target="_blank" rel="nofollow sponsored noopener">
            <img ${imgSrc(first.image, 440)} alt="${first.altText || first.name}" width="600" height="600" fetchpriority="high" />
          </a>
          <figcaption><span>${first.name}</span><span>${won(first.price)}</span></figcaption>
        </figure>`
      : ''}

    <div class="shell post__layout">
      <aside class="post__side">
        <div class="verdict reveal">
          ${first
            ? html`<div class="verdict__product">
                <img ${imgSrc(first.image, 200)} alt="" loading="lazy" width="200" height="200" />
                <p class="verdict__pname">${first.name}</p>
                <p class="verdict__pprice">${won(first.price)}</p>
                ${first.isRocket ? html`<span class="ship ship--rocket">${ICON_ROCKET} 로켓배송</span>` : first.isFreeShipping ? html`<span class="ship">무료배송</span>` : ''}
                <a class="btn btn--primary btn--block" href="${outUrl(first, p.slug)}" target="_blank" rel="nofollow sponsored noopener">쿠팡에서 보기 ${ICON_ARROW}</a>
              </div>`
            : ''}
          ${p.sections?.length >= 3
            ? html`<nav class="toc" aria-label="목차">
                <p class="verdict__label">목차</p>
                <ol>${p.sections.map((s, i) => html`<li><a href="#section-${i}">${s.heading}</a></li>`)}</ol>
              </nav>`
            : ''}
          <dl class="verdict__facts">
            <div><dt>유형</dt><dd>${typeLabel(p.type)}</dd></div>
            <div><dt>키워드</dt><dd>${p.keyword}</dd></div>
            <div><dt>게재</dt><dd><time datetime="${p.createdAt}">${formatDate(String(p.createdAt).slice(0, 10))}</time></dd></div>
            ${p.products?.length ? html`<div><dt>제품</dt><dd>${p.products.length}개</dd></div>` : ''}
          </dl>
          ${best ? html`<a class="btn btn--ghost btn--block" href="${bestUrl(best.keyword)}">${best.keyword} 추천 TOP ${best.items.length} 보기 ${ICON_ARROW}</a>` : ''}
          ${shareBar(p.title, canonical)}
        </div>
      </aside>

      <div class="post__main">
        ${p.tldr ? html`<div class="tldr reveal"><span class="tldr__label">✦ 한줄요약</span><p>${p.tldr}</p></div>` : ''}
        ${p.verdict
          ? html`<section class="quick reveal" aria-label="결론">
              <p class="quick__verdict">${p.verdict}</p>
              ${p.fit?.length || p.unfit?.length
                ? html`<div class="quick__fit">
                    ${p.fit?.length ? html`<div><b>이런 분께</b><ul>${p.fit.map((x) => html`<li>${x}</li>`)}</ul></div>` : ''}
                    ${p.unfit?.length ? html`<div><b>이런 분께는 아님</b><ul>${p.unfit.map((x) => html`<li>${x}</li>`)}</ul></div>` : ''}
                  </div>`
                : ''}
              ${p.pros?.length || p.cons?.length
                ? html`<div class="quick__pc">
                    ${p.pros?.length ? html`<div class="quick__pros"><b>장점</b><ul>${p.pros.map((x) => html`<li>${x}</li>`)}</ul></div>` : ''}
                    ${p.cons?.length ? html`<div class="quick__cons"><b>단점</b><ul>${p.cons.map((x) => html`<li>${x}</li>`)}</ul></div>` : ''}
                  </div>`
                : ''}
            </section>`
          : ''}
        ${p.specs?.length
          ? html`<section class="specs2 reveal" aria-label="주요 사양">
              <h2 class="specs__title">주요 사양</h2>
              <dl>${p.specs.map((r) => html`<div><dt>${r.k}</dt><dd>${r.v}</dd></div>`)}</dl>
              <p class="specs2__note">제품명 · 게재 시점 가격 · 참고 자료에서 확인된 항목만 적는다.</p>
            </section>`
          : ''}
        ${p.video?.id && /^[\w-]{11}$/.test(p.video.id)
          ? html`<figure class="video reveal">
              <button class="video__play" type="button" data-id="${p.video.id}" aria-label="영상 재생: ${p.video.title ?? '제품 영상'}">
                <img ${imgSrc(`https://i.ytimg.com/vi/${p.video.id}/hqdefault.jpg`, 600)} alt="" loading="lazy" decoding="async" width="480" height="360" />
                <span class="video__btn" aria-hidden="true">▶</span>
              </button>
              <figcaption>
                <span>${p.video.match === 'product' ? '' : html`<em class="video__note">참고용 영상 · 이 글의 제품과 다를 수 있다</em>`}${p.video.title ?? ''}${p.video.channel ? html` · ${p.video.channel}` : ''}</span>
                <a class="video__out" href="https://www.youtube.com/watch?v=${p.video.id}" target="_blank" rel="noopener">유튜브에서 보기 ↗</a>
              </figcaption>
            </figure>`
          : ''}
        ${compareTable(p)}
        <div class="prose prose--post">${flow(p)}</div>
        ${p.outro ? html`<div class="prose prose--outro">${raw(p.outro)}</div>` : ''}

        ${p.alternatives?.length
          ? html`<section class="alts reveal" aria-labelledby="alts-title">
              <h2 class="alts__title" id="alts-title">함께 볼 만한 제품</h2>
              <div class="alts__grid">
                ${p.alternatives.map(
                  (a) => html`<a class="alt" href="${outUrl(a, p.slug)}" target="_blank" rel="nofollow sponsored noopener">
                    <img ${imgSrc(a.image, 200)} alt="${a.name}" loading="lazy" width="200" height="200" />
                    <span class="alt__name">${a.name}</span>
                    <span class="alt__price">${won(a.price)}</span>
                  </a>`,
                )}
              </div>
            </section>`
          : ''}

        ${p.tips?.length
          ? html`<section class="tips reveal" aria-label="구매 팁">
              <h2 class="specs__title">구매 전 확인</h2>
              <ul>${p.tips.map((x) => html`<li>${x}</li>`)}</ul>
            </section>`
          : ''}
        ${p.sources?.length
          ? html`<section class="sources reveal" aria-labelledby="sources-title">
              <h2 class="sources__title" id="sources-title">참고 자료</h2>
              <ul>${p.sources.map((s) => html`<li><a href="${s.link}" target="_blank" rel="nofollow noopener">${s.title}</a><small>${{ news: '뉴스', web: '웹' }[s.kind] ?? '블로그'}</small></li>`)}</ul>
            </section>`
          : ''}
        ${p.faq?.length
          ? html`<section class="faq reveal" aria-labelledby="faq-title">
              <h2 class="faq__title" id="faq-title">자주 묻는 질문</h2>
              ${p.faq.map((f) => html`<details class="faq__item"><summary>${f.q}</summary><div class="faq__a">${raw(f.a ?? '')}</div></details>`)}
            </section>`
          : ''}

        ${first
          ? html`<aside class="final reveal" aria-labelledby="final-title">
              <p class="verdict__label" id="final-title">결론</p>
              <div class="final__row">
                <img ${imgSrc(first.image, 96)} alt="" loading="lazy" width="96" height="96" />
                <div class="final__body">
                  <b class="final__name">${first.name}</b>
                  <span class="final__price">${won(first.price)}${first.isRocket ? html`<span class="ship ship--rocket">${ICON_ROCKET} 로켓배송</span>` : first.isFreeShipping ? html`<span class="ship">무료배송</span>` : ''}</span>
                  <small>가격은 게재 시점 기준이다. 지금 가격과 재고는 쿠팡에서 확인한다.</small>
                </div>
                <a class="btn btn--primary" href="${outUrl(first, p.slug)}" target="_blank" rel="nofollow sponsored noopener">쿠팡 최저가 확인 ${ICON_ARROW}</a>
              </div>
            </aside>`
          : ''}
        ${best
          ? html`<p class="bestlink reveal"><a href="${bestUrl(best.keyword)}"><b>${best.keyword} 추천 TOP ${best.items.length}</b><span>리뷰한 ${best.keyword} ${best.items.length}개를 많이 본 순서로 모았다 →</span></a></p>`
          : ''}
        <p class="disclosure">
          이 글은 쿠팡 파트너스 활동의 일환으로 일정액의 수수료를 제공받을 수 있다. 가격과 재고는 게재 시점 기준이며 실제 구매 페이지에서 다시 확인하기를 권한다.
        </p>
      </div>
    </div>

    ${cat && sisterFor(cat.slug).length ? html`<div class="shell"><aside class="sister" style="margin:28px 0;padding:18px 20px;border:1px solid var(--line,#e5e5e5);border-radius:16px"><b>${cat.name} 관련 인기 상품 더 보기</b><ul style="margin:10px 0 0;padding-left:18px">${sisterFor(cat.slug).map((x) => html`<li><a href="${x.host}/?utm_source=usb.kr&utm_medium=post">${x.name}</a> ${x.desc}</li>`)}</ul></aside></div>` : ''}
    ${related.length ? html`<div class="shell">${sectionHead('→', '이어서 읽기', cat ? `${cat.name} 글 더 보기` : '관련 글')} ${cardGrid(related, { variant: 'compact' })}</div>` : ''}
    ${first
      ? html`<div class="stickycta">
          <img ${imgSrc(first.image, 44)} alt="" loading="lazy" width="44" height="44" />
          <span class="stickycta__text"><b>${won(first.price)}</b><small>${first.name}</small></span>
          <a class="btn btn--primary btn--sm" href="${outUrl(first, p.slug)}" target="_blank" rel="nofollow sponsored noopener">최저가 보기 ${ICON_ARROW}</a>
        </div>`
      : ''}
  </article>`;

  return layout({
    title: p.title,
    description,
    canonical,
    active: cat?.slug ?? '',
    body,
    progress: true,
    ogImage: abs(cover),
    preload: first?.image ? imgSrc(first.image, 440) : cover,
    article: { published: p.createdAt, section: cat?.name ?? p.keyword, keywords: [p.keyword, cat?.name, ...(p.products ?? []).slice(0, 3).map((x) => x.name.split(',')[0])].filter(Boolean).join(', ') },
    jsonLd: [
      {
        '@type': 'Article',
        '@id': `${canonical}#article`,
        headline: p.title,
        description,
        inLanguage: 'ko',
        datePublished: p.createdAt,
        dateModified: p.updatedAt ?? p.createdAt,
        articleSection: cat?.name ?? p.keyword,
        keywords: [p.keyword, ...(p.products ?? []).map((x) => x.name)].filter(Boolean).slice(0, 6).join(', '),
        wordCount: text([p.intro, ...(p.sections ?? []).map((s) => s.body_html), p.outro].join(' ')).length,
        author: { '@type': 'Organization', name: 'USB.KR', url: `${origin}/about` },
        publisher: { '@type': 'Organization', name: 'USB.KR', url: origin, logo: { '@type': 'ImageObject', url: `${origin}/assets/favicon.svg` } },
        mainEntityOfPage: canonical,
        ...(cover ? { image: [abs(cover)] } : {}),
        ...(p.tldr ? { abstract: p.tldr, speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.post__title', '.tldr p'] } } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '홈', item: `${origin}/` },
          ...(cat ? [{ '@type': 'ListItem', position: 2, name: cat.name, item: `${origin}/category/${cat.slug}` }] : []),
          { '@type': 'ListItem', position: cat ? 3 : 2, name: p.title, item: canonical },
        ],
      },
      ...(p.faq?.length
        ? [{ '@type': 'FAQPage', mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: text(f.a) } })) }]
        : []),
      ...(p.products?.length
        ? [
            {
              '@type': 'ItemList',
              name: p.title,
              itemListOrder: 'https://schema.org/ItemListOrderAscending',
              numberOfItems: p.products.length,
              itemListElement: p.products.map((x, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                item: {
                  '@type': 'Product',
                  name: x.name,
                  ...(x.image ? { image: abs(imgProxy(x.image)) } : {}),
                  ...(Number(x.price) > 0 ? { offers: { '@type': 'Offer', price: Number(x.price), priceCurrency: 'KRW', availability: 'https://schema.org/InStock', url: x.affiliateUrl || undefined } } : {}),
                },
              })),
            },
          ]
        : []),
    ],
  });
}
