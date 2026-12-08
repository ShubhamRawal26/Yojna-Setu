/**
 * Free, zero-API-key client-side language & translation engine.
 * Prioritizes native Marwari (mwr), Hindi (hi), English (en), and 20+ Indian languages
 * using free public translation endpoints with persistent localStorage caching.
 */

export const APP_LANGUAGES = [
    { code: 'mwr', bcp47: 'hi-IN', native: 'मारवाड़ी', en: 'Marwari', sourcePref: 'hi', featured: true },
    { code: 'hi', bcp47: 'hi-IN', native: 'हिन्दी', en: 'Hindi', sourcePref: 'hi', featured: true },
    { code: 'en', bcp47: 'en-IN', native: 'English', en: 'English', sourcePref: 'en', featured: true },
    { code: 'bn', bcp47: 'bn-IN', native: 'বাংলা', en: 'Bengali', sourcePref: 'en' },
    { code: 'te', bcp47: 'te-IN', native: 'తెలుగు', en: 'Telugu', sourcePref: 'en' },
    { code: 'mr', bcp47: 'mr-IN', native: 'मराठी', en: 'Marathi', sourcePref: 'hi' },
    { code: 'ta', bcp47: 'ta-IN', native: 'தமிழ்', en: 'Tamil', sourcePref: 'en' },
    { code: 'gu', bcp47: 'gu-IN', native: 'ગુજરાતી', en: 'Gujarati', sourcePref: 'hi' },
    { code: 'ur', bcp47: 'ur-IN', native: 'اردو', en: 'Urdu', sourcePref: 'hi' },
    { code: 'kn', bcp47: 'kn-IN', native: 'ಕನ್ನಡ', en: 'Kannada', sourcePref: 'en' },
    { code: 'or', bcp47: 'or-IN', native: 'ଓଡ଼ିଆ', en: 'Odia', sourcePref: 'hi' },
    { code: 'ml', bcp47: 'ml-IN', native: 'മലയാളം', en: 'Malayalam', sourcePref: 'en' },
    { code: 'pa', bcp47: 'pa-IN', native: 'ਪੰਜਾਬੀ', en: 'Punjabi', sourcePref: 'hi' },
    { code: 'as', bcp47: 'as-IN', native: 'অসমীয়া', en: 'Assamese', sourcePref: 'hi' },
    { code: 'mai', bcp47: 'hi-IN', native: 'मैथिली', en: 'Maithili', sourcePref: 'hi' },
    { code: 'bho', bcp47: 'hi-IN', native: 'भोजपुरी', en: 'Bhojpuri', sourcePref: 'hi' },
    { code: 'sat', bcp47: 'hi-IN', native: 'ᱥᱟᱱᱛᱟᱲᱤ', en: 'Santali', sourcePref: 'en' },
    { code: 'ks', bcp47: 'ks-IN', native: 'کٲشُر', en: 'Kashmiri', sourcePref: 'en', apiCode: 'ks', engine: 'mymemory' },
    { code: 'ne', bcp47: 'ne-NP', native: 'नेपाली', en: 'Nepali', sourcePref: 'hi' },
    { code: 'sd', bcp47: 'sd-IN', native: 'سنڌي', en: 'Sindhi', sourcePref: 'hi' },
    { code: 'kok', bcp47: 'kok-IN', native: 'कोंकणी', en: 'Konkani', sourcePref: 'hi' },
    { code: 'doi', bcp47: 'hi-IN', native: 'डोगरी', en: 'Dogri', sourcePref: 'hi' },
    { code: 'mni', bcp47: 'bn-IN', native: 'ꯃꯩꯇꯩꯂꯣꯟ', en: 'Manipuri', sourcePref: 'en', apiCode: 'mni-Mtei' },
    { code: 'sa', bcp47: 'sa-IN', native: 'संस्कृतम्', en: 'Sanskrit', sourcePref: 'hi' },
];

export const LANG_MAP = Object.fromEntries(APP_LANGUAGES.map((l) => [l.code, l]));

const CACHE_KEY = 'yojanasetu_tr_cache_v1';
const memCache = loadPersistentCache();
let saveTimer = null;

function loadPersistentCache() {
    const map = new Map();
    try {
        if (typeof localStorage !== 'undefined') {
            const raw = localStorage.getItem(CACHE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                for (const [k, v] of Object.entries(parsed)) {
                    map.set(k, v);
                }
            }
        }
    } catch {
        // ignore storage access issues
    }
    return map;
}

function scheduleSaveCache() {
    if (typeof localStorage === 'undefined' || saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try {
            const entries = Array.from(memCache.entries()).slice(-1200);
            localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
        } catch {
            // ignore quota exceeded
        }
    }, 400);
}

async function fetchGoogleFreeSingle(text, sourceLang, apiTargetLang) {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(apiTargetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP_${resp.status}`);
    const data = await resp.json();
    if (!Array.isArray(data?.[0])) throw new Error('INVALID_TRANSLATE_RESPONSE');
    return data[0].map((chunk) => chunk?.[0] || '').join('');
}

async function fetchMyMemorySingle(text, sourceLang, apiTargetLang) {
    const pair = `${sourceLang}|${apiTargetLang}`;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(pair)}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`MM_HTTP_${resp.status}`);
    const data = await resp.json();
    const out = data?.responseData?.translatedText;
    if (!out || typeof out !== 'string') throw new Error('MM_EMPTY');
    return out;
}

async function translateSingleSafe(text, sourceLang, targetMeta) {
    const apiTarget = targetMeta?.apiCode || targetMeta?.code || 'hi';
    if (targetMeta?.engine === 'mymemory') {
        return fetchMyMemorySingle(text, sourceLang, apiTarget);
    }
    try {
        return await fetchGoogleFreeSingle(text, sourceLang, apiTarget);
    } catch {
        return fetchMyMemorySingle(text, sourceLang, apiTarget);
    }
}

/**
 * Translates an array of texts without any API key using batching + per-item fallback + persistent cache.
 */
export async function translateTexts(texts = [], sourceLang = 'hi', targetLang = 'mwr') {
    if (!Array.isArray(texts) || texts.length === 0) return [];
    if (sourceLang === targetLang) return texts;

    const targetMeta = LANG_MAP[targetLang] || { code: targetLang, apiCode: targetLang };
    const results = new Array(texts.length);
    const pending = [];

    texts.forEach((raw, idx) => {
        const clean = String(raw ?? '').replace(/\s*\r?\n+\s*/g, ' ').trim();
        if (!clean) {
            results[idx] = '';
            return;
        }
        const key = `${sourceLang}->${targetLang}::${clean}`;
        if (memCache.has(key)) {
            results[idx] = memCache.get(key);
        } else {
            pending.push({ idx, clean, key });
        }
    });

    if (pending.length === 0) return results;

    // Batch in groups of 10 with delimiter; fall back cleanly to parallel singles if delimiter count differs
    const batchSize = 10;
    const batches = [];
    for (let i = 0; i < pending.length; i += batchSize) {
        batches.push(pending.slice(i, i + batchSize));
    }

    await Promise.all(
        batches.map(async (group) => {
            const apiTarget = targetMeta.apiCode || targetLang;
            if (targetMeta.engine !== 'mymemory' && group.length > 1) {
                try {
                    const joined = group.map((g) => g.clean).join('\n|||\n');
                    const translatedJoined = await fetchGoogleFreeSingle(joined, sourceLang, apiTarget);
                    const parts = translatedJoined.split(/\s*\|\|\|\s*/);
                    if (parts.length === group.length) {
                        group.forEach((item, k) => {
                            const val = parts[k].trim() || item.clean;
                            results[item.idx] = val;
                            memCache.set(item.key, val);
                        });
                        return;
                    }
                } catch {
                    // fall back to individual calls below
                }
            }

            await Promise.all(
                group.map(async (item) => {
                    try {
                        const val = (await translateSingleSafe(item.clean, sourceLang, targetMeta)).trim() || item.clean;
                        results[item.idx] = val;
                        memCache.set(item.key, val);
                    } catch {
                        results[item.idx] = item.clean;
                    }
                })
            );
        })
    );

    scheduleSaveCache();
    return results;
}
