const stopwords = new Set(`the and for with this that from are was were have has our we paper study studies find findings results effect effects evidence using use data model analysis impact impacts show also these which their more than between among into about after before been being both can could does each had how its may not other over same should some such then there they through under very what when where who will would you your across estimate estimates based approach economic economics research new`.split(' '));

function vectorize(papers) {
  const counts = papers.map(paper => {
    const tokens = `${paper.title} ${paper.title} ${paper.abstract ?? ''}`.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').split(/[^a-z0-9]+/);
    const counts = new Map();
    for (const token of tokens) if (token.length >= 3 && !stopwords.has(token)) counts.set(token, (counts.get(token) ?? 0) + 1);
    return counts;
  });
  const frequencies = new Map();
  for (const count of counts) for (const token of count.keys()) frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
  return counts.map(count => {
    const vector = new Map([...count].sort(([a], [b]) => a.localeCompare(b)).map(([token, tf]) => [token, (1 + Math.log(tf)) * (1 + Math.log((papers.length + 1) / (frequencies.get(token) + 1)))]));
    const norm = Math.hypot(...vector.values());
    for (const [token, weight] of vector) vector.set(token, weight / norm);
    return vector;
  });
}

const cosine = (a, b) => {
  if (a.size > b.size) [a, b] = [b, a];
  let score = 0;
  for (const [token, weight] of a) score += weight * (b.get(token) ?? 0);
  return score;
};
const overlap = (a = [], b = []) => a.filter(value => b.includes(value)).length;
const tagScore = (a, b) => overlap(a.fields, b.fields) * 6 + overlap(a.methods, b.methods) * 4 + overlap(a.jelCodes, b.jelCodes) * 2 + overlap(a.datasets, b.datasets);

export function computeRelated(papers, { k = 4 } = {}) {
  const sorted = [...papers].sort((a, b) => a.id.localeCompare(b.id));
  const vectors = vectorize(sorted);
  const tie = (a, b) => b.paper.date.localeCompare(a.paper.date) || a.paper.id.localeCompare(b.paper.id);
  return Object.fromEntries(sorted.map((paper, index) => {
    const candidates = sorted.flatMap((other, j) => j === index ? [] : [{ paper: other, score: cosine(vectors[index], vectors[j]) }]);
    const chosen = candidates.filter(candidate => candidate.score >= 0.08).sort((a, b) => b.score - a.score || tie(a, b)).slice(0, k).map(candidate => candidate.paper.id);
    if (chosen.length < k) {
      const fallback = candidates.filter(candidate => !chosen.includes(candidate.paper.id)).map(candidate => ({ ...candidate, score: tagScore(paper, candidate.paper) })).sort((a, b) => b.score - a.score || tie(a, b));
      chosen.push(...fallback.slice(0, k - chosen.length).map(candidate => candidate.paper.id));
    }
    return [paper.id, chosen];
  }));
}
