/** JSONB changes object key order; freshness must depend on values rather than serialization order. */
export function stableStringify(value:unknown){const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,stable(v)])):v;return JSON.stringify(stable(value));}
