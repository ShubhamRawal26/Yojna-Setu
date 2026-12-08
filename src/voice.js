/**
 * Free Client-Side Speech-to-Text (Web Speech API) & Text-to-Speech (SpeechSynthesis)
 * Focused on Marwari (mwr -> Devanagari hi-IN voice), Hindi (hi), English (en), and 20+ Indian languages
 * with automatic translation normalization when needed.
 */
import { LANG_MAP, translateTexts } from './translate.js';

let cachedVoices = [];

export function isTTSSupported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function isSTTSupported() {
    return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

function loadVoices() {
    if (!isTTSSupported()) return [];
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) cachedVoices = list;
    return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    loadVoices();
    if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    } else {
        window.speechSynthesis.onvoiceschanged = loadVoices;
    }
}

function getBcp47(lang) {
    if (lang === 'mwr') return 'hi-IN'; // Marwari uses Devanagari -> Hindi IN speech engine reads it natively
    return LANG_MAP[lang]?.bcp47 || (lang === 'hi' ? 'hi-IN' : 'en-IN');
}

function pickBestVoice(lang) {
    const voices = loadVoices();
    if (!voices.length) return null;

    const targetBcp = getBcp47(lang);
    const exact = voices.find((v) => v.lang?.toLowerCase() === targetBcp.toLowerCase());
    if (exact) return exact;

    const basePrefix = targetBcp.split('-')[0];
    const loose = voices.find((v) => new RegExp(`^${basePrefix}\\b`, 'i').test(v.lang || ''));
    if (loose) return loose;

    if (lang === 'mwr' || lang === 'hi') {
        return voices.find((v) => /hindi|हिन्दी/i.test(v.name || '')) || null;
    }
    return voices.find((v) => /^en[-_](IN|GB|US)$/i.test(v.lang || '')) || null;
}

export function stopSpeaking() {
    if (!isTTSSupported()) return;
    window.speechSynthesis.cancel();
}

/**
 * Speaks text client-side with zero API keys (Devanagari Marwari & Hindi speak via hi-IN Indian voice).
 */
export function speakText(text, lang = 'mwr', callbacks = {}) {
    if (!isTTSSupported() || !text) {
        callbacks.onError?.('unsupported');
        callbacks.onEnd?.();
        return false;
    }

    stopSpeaking();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = getBcp47(lang);
    utter.rate = 0.94;
    utter.pitch = 1;
    utter.volume = 1;

    const voice = pickBestVoice(lang);
    if (voice) utter.voice = voice;

    utter.onstart = () => callbacks.onStart?.();
    utter.onend = () => callbacks.onEnd?.();
    utter.onerror = (e) => {
        if (e?.error !== 'canceled' && e?.error !== 'interrupted') {
            callbacks.onError?.(e?.error || 'tts_error');
        }
        callbacks.onEnd?.();
    };

    window.__ysActiveUtterance = utter;
    window.speechSynthesis.speak(utter);
    return true;
}

/**
 * Normalizes spoken text in regional languages to English/Hindi keywords using free translation.
 */
export async function normalizeSpokenForIntent(spokenText, lang) {
    if (!spokenText || lang === 'en' || lang === 'hi' || lang === 'mwr') {
        return spokenText;
    }
    try {
        const apiSrc = LANG_MAP[lang]?.apiCode || lang;
        const [translated] = await translateTexts([spokenText], apiSrc, 'en');
        return translated || spokenText;
    } catch {
        return spokenText;
    }
}

/**
 * Starts browser speech recognition supporting Marwari (via hi-IN Devanagari), Hindi, English, and Indian locales.
 */
export function startListening({ lang = 'mwr', onInterim, onResult, onError, onEnd }) {
    if (!isSTTSupported()) {
        onError?.(lang === 'en'
            ? 'Voice input is not supported in this browser. Please type instead.'
            : 'इस ब्राउज़र में बोलकर लिखने की सुविधा उपलब्ध नहीं है। कृपया लिखें।');
        onEnd?.();
        return () => {};
    }

    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = getBcp47(lang);
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finished = false;
    const finish = () => {
        if (finished) return;
        finished = true;
        onEnd?.();
    };

    recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) finalText += transcript;
            else interim += transcript;
        }
        if (interim) onInterim?.(interim.trim());
        if (finalText) onResult?.(finalText.trim());
    };

    recognition.onerror = (event) => {
        const code = event?.error || 'unknown';
        if (code === 'aborted') {
            finish();
            return;
        }
        const isEn = lang === 'en';
        const msgMap = {
            'not-allowed': isEn ? 'Please allow microphone permission.' : 'कृपया माइक की अनुमति दें।',
            'service-not-allowed': isEn ? 'Microphone speech service is blocked.' : 'माइक सेवा उपलब्ध नहीं है।',
            'no-speech': isEn ? 'No speech heard. Please try again.' : 'कोई आवाज़ सुनाई नहीं दी, फिर प्रयास करें।',
            'audio-capture': isEn ? 'No microphone found on device.' : 'माइक्रोफोन नहीं मिला।',
            network: isEn ? 'Internet connection required for speech recognition.' : 'आवाज़ पहचानने के लिए इंटरनेट आवश्यक है।',
        };
        onError?.(msgMap[code] || (isEn ? 'Could not recognize speech.' : 'आवाज़ समझने में समस्या आई।'));
        finish();
    };

    recognition.onend = finish;

    try {
        stopSpeaking();
        recognition.start();
    } catch {
        onError?.(lang === 'en' ? 'Could not start microphone.' : 'माइक शुरू नहीं हो सका।');
        finish();
    }

    return () => {
        try {
            recognition.stop();
        } catch {
            // ignore
        }
    };
}

// ═══════════════════════════════════════════════════════════════
// SPOKEN MARWARI + HINDI + ENGLISH PARSERS
// ═══════════════════════════════════════════════════════════════
export function cleanSpokenName(raw = '') {
    return raw
        .replace(/^(?:म्हारो\s+नाम|माहरो\s+नाम|मारो\s+नाम|मेरा\s+नाम|नाम|मैं|हूं|हूँ|my\s+name\s+is|i\s+am|name\s+is|name)\s*[:\-–]?\s*/i, '')
        .replace(/\s+(?:है|हूँ|हूं|सा|छै|से)$/i, '')
        .trim();
}

export function cleanSpokenAddress(raw = '') {
    return raw
        .replace(/^(?:म्हारो\s+पतो|म्हारो\s+गाँव|म्हारो\s+गांव|मेरा\s+पता|पता|गाँव|गांव|शहर|my\s+address\s+is|address\s+is|i\s+live\s+in|from)\s*[:\-–]?\s*/i, '')
        .replace(/\s+(?:है|हूँ|हूं|सूं|में\s+रेऊं|में\s+रहता\s+हूँ|में\s+रहती\s+हूँ)$/i, '')
        .trim();
}

export function parseSpokenStep2(raw = '') {
    const text = raw.toLowerCase();
    let ageGroup = '';
    let profession = '';

    if (/under\s*18|below\s*18|18\s*(?:से|सूं)\s*कम|अठारह\s*(?:से|सूं)\s*कम|टाबर|बच्चा|किशोर|पंद्रह|सोलह|सत्रह|minor/i.test(text)) {
        ageGroup = 'under18';
    } else if (/60\s*\+|above\s*60|60\s*(?:से|सूं)\s*(ज्यादा|अधिक|ऊपर|बढ़िया)|साठ\s*(?:से|सूं)\s*(ज्यादा|अधिक|ऊपर)|साठ|पैंसठ|सत्तर|अस्सी|बुड्ढो|बूढ़ो|बूढ़ा|वरिष्ठ|बुजुर्ग|senior/i.test(text)) {
        ageGroup = '60plus';
    } else if (/अठारह|उन्नीस|बीस|इक्कीस|बाईस|तेईस|चौबीस|पच्चीस|छब्बीस|सत्ताईस|अट्ठाईस|उनतीस|तीस|इकतीस|बत्तीस|तैंतीस|चौंतीस|पैंतीस|युवा|जवान/i.test(text)) {
        ageGroup = '18to35';
    } else if (/छत्तीस|चालीस|पैंतालीस|पचास|पचपन|उनसठ|अधेड़/i.test(text)) {
        ageGroup = '36to59';
    } else {
        const numMatch = text.match(/\b(\d{1,3})\b/);
        if (numMatch) {
            const n = parseInt(numMatch[1], 10);
            if (n > 0 && n < 18) ageGroup = 'under18';
            else if (n >= 18 && n <= 35) ageGroup = '18to35';
            else if (n >= 36 && n <= 59) ageGroup = '36to59';
            else if (n >= 60 && n <= 115) ageGroup = '60plus';
        }
    }

    if (/farmer|kisan|agri|किसान|खेती|खेतीबाड़ी|काश्तकार|करसा|कृषि/i.test(text)) profession = 'farmer';
    else if (/worker|labour|labor|mazdoor|मज़दूर|मजदूर|मजूरी|दिहाड़ी|श्रमिक|मेहनत/i.test(text)) profession = 'worker';
    else if (/student|study|college|school|छात्र|छात्रा|पढ़ाई|विद्यार्थी|स्कूल|कॉलेज/i.test(text)) profession = 'student';
    else if (/business|shop|udyam|vyapar|व्यापार|दुकान|दुकानदारी|धंधो|धंधा|उद्यम/i.test(text)) profession = 'business';
    else if (/homemaker|housewife|woman|गृहणी|गृहिणी|महिला|लुगाई|घर\s*रो\s*काम|घरेलू/i.test(text)) profession = 'homemaker';

    return { ageGroup, profession };
}

export function parseSpokenDocs(raw = '') {
    const text = raw.toLowerCase();
    const matched = [];

    if (/jan\s*aadhaar|जन\s*आधार|janaadhaar|भामाशाह/i.test(text)) matched.push('janaadhaar');
    if (/(?:^|\s|[^a-z])(aadhaar|aadhar|आधार)(?:\s|$|[^a-z])/i.test(text.replace(/jan\s*aadhaar|जन\s*आधार/gi, ' '))) matched.push('aadhaar');
    if (/ration|bpl|राशन|रासन|बीपीएल|अंत्योदय|गरीब/i.test(text)) matched.push('bpl');
    if (/land|khasra|khatauni|जमीन|ज़मीन|खसरा|खसरो|खतौनी|खेत|पट्टो|पट्टा/i.test(text)) matched.push('land');
    if (/\bsc\b|scheduled caste|एस\s*सी|अनुसूचित जाति/i.test(text)) matched.push('sc');
    if (/\bst\b|scheduled tribe|एस\s*टी|अनुसूचित जनजाति|आदिवासी/i.test(text)) matched.push('st');
    if (/\bobc\b|ओ\s*बी\s*सी|पिछड़ा/i.test(text)) matched.push('obc');
    if (/\bews\b|ई\s*डब्ल्यू\s*एस|आर्थिक पिछड़ा/i.test(text)) matched.push('ews');
    if (/widow|single woman|विधवा|एकल/i.test(text)) matched.push('widow');
    if (/divyang|disabled|handicap|दिव्यांग|विकलांग|अपंग/i.test(text)) matched.push('disabled');

    return Array.from(new Set(matched));
}
