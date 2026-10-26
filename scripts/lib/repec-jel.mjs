export function extractIdeasJel(html) {
  const codes = [];
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs = Object.fromEntries([...tag.matchAll(/([\w-]+)\s*=\s*(["'])(.*?)\2/g)].map(m => [m[1].toLowerCase(), m[3]]));
    if (attrs.name?.toLowerCase() !== 'jel_code') continue;
    codes.push(...(attrs.content ?? '').split(/[;,]/).map(s => s.trim()).filter(s => /^[A-Z]\d{0,2}$/.test(s)));
  }
  return [...new Set(codes)];
}

export function ideasUrlsForPaper(paper) {
  return [...new Set((paper.versions ?? []).flatMap(v => {
    const id = v.sourceId ?? '';
    const series = { NBER: ['w', 'nbr/nberwo'], CEPR: ['dp', 'cpr/ceprdp'], WPS: ['wps', 'wbk/wbrwps'] }[v.source];
    const number = series && id.match(new RegExp('^' + series[0] + '(\\d+)$', 'i'))?.[1];
    if (number) return [`https://ideas.repec.org/p/${series[1]}/${number}.html`];
    const serial = { JPE: 'jpolec', JOLE: 'jlabec' }[v.source];
    if (serial && /^10\./.test(id)) return [`https://ideas.repec.org/a/ucp/${serial}/doi${id.toLowerCase().replace('/', '-')}.html`];
    return [];
  }))];
}
