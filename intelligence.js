// Explainable baseline pattern detector. It is NOT a trained semantic model or causal proof.
const STOP = new Set(("the and for with from this that have your was are were not but can all has had our into about issue problem please when where there their they been keeps keep very much then than also after before during while unable unavailable report complaint complaints issue issues problem problems happening happens happened affecting affected service services system systems please kindly" ).split(/\s+/));
const SYNONYMS = {
  wifi: "network", "wi-fi": "network", internet: "network", connectivity: "network", disconnecting: "network", disconnected: "network",
  leakage: "water", tap: "water", taps: "water", drinking: "water", cooler: "water",
  queue: "waiting", queued: "waiting", delay: "waiting", delayed: "waiting", crowded: "waiting"
};
function tokens(text) {
  return new Set(String(text || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/)
    .map(w => SYNONYMS[w] || w).filter(w => w.length > 2 && !STOP.has(w)));
}
function similarity(a, b) {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let intersection = 0; A.forEach(w => { if (B.has(w)) intersection++; });
  return intersection / (A.size + B.size - intersection);
}
function textOf(c) { return `${c.title || ""} ${c.description || ""}`; }
function dateValue(c) { return c.createdAt?.toDate ? c.createdAt.toDate().getTime() : 0; }
function causeHint(keywords, departments) {
  const k = keywords.join(" ");
  if (/network|signal|router|internet/.test(k)) return "Investigate shared network capacity, access-point coverage, configuration changes and service interruptions.";
  if (/water|cooler|tap|leak/.test(k)) return "Inspect the shared water asset, maintenance history, supply line and recent repair records.";
  if (/waiting|entry|gate|access/.test(k)) return "Compare peak-hour demand, staffing levels, queue duration and access-control logs.";
  if (departments.length === 1) return `Investigate the shared process or service owned by ${departments[0]}.`;
  return "Investigate cross-department dependencies and compare incident timelines before assigning a root cause.";
}
export function buildClusters(complaints) {
  const groups = [];
  const eligible = complaints.filter(c => c.status !== "Resolved");
  eligible.forEach(c => {
    const candidate = textOf(c);
    let best = null, bestScore = 0;
    for (const group of groups) {
      const score = Math.max(...group.items.map(item => similarity(candidate, textOf(item))));
      if (score > bestScore) { bestScore = score; best = group; }
    }
    if (best && bestScore >= 0.20) { best.items.push(c); best.pairScores.push(bestScore); }
    else groups.push({ items: [c], pairScores: [] });
  });
  return groups.filter(g => g.items.length >= 2).map(g => {
    const counts = {};
    g.items.forEach(c => tokens(textOf(c)).forEach(w => counts[w] = (counts[w] || 0) + 1));
    const keywords = Object.entries(counts).sort((a,b) => b[1]-a[1]).slice(0,5).map(x => x[0]);
    const locations = [...new Set(g.items.map(c => c.location).filter(Boolean))];
    const departments = [...new Set(g.items.map(c => c.department).filter(Boolean))];
    const avgSimilarity = g.pairScores.length ? g.pairScores.reduce((a,b)=>a+b,0)/g.pairScores.length : 0;
    const signal = Math.round(Math.min(95, 30 + g.items.length * 7 + avgSimilarity * 25 + Math.max(0, locations.length - 1) * 3));
    const stableKey = (keywords[0] || "pattern").replace(/[^a-z0-9]/g, "");
    return {
      id: `cluster-${stableKey}-${g.items.map(x=>x.id).sort()[0].slice(0,6)}`,
      items: g.items.sort((a,b)=>dateValue(b)-dateValue(a)), keywords, locations, departments,
      signal, averageSimilarity: Math.round(avgSimilarity * 100),
      probableCause: causeHint(keywords, departments),
      recommendedCheck: "Compare timestamps, affected locations, asset/service logs and earlier corrective actions. An authorised officer must verify this hypothesis."
    };
  }).sort((a,b) => b.items.length - a.items.length);
}
