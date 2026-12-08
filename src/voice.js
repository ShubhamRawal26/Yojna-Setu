/**
 * Client-side Speech-to-Text (Web Speech API) and Text-to-Speech (SpeechSynthesis)
 * supporting Hindi (hi-IN) and Indian English (en-IN) with zero backend dependencies.
 */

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

function pickBestVoice(lang) {
    const voices = loadVoices();
    if (!voices.length) return null;

    if (lang === 'hi') {
        return (
            voices.find(v => /^hi[-_]IN$/i.test(v.lang)) ||
            voices.find(v => /^hi\b/i.test(v.lang)) ||
            voices.find(v => /hindi|हिन्दी/i.test(v.name)) ||
            null
        );
    }

    return (
        voices.find(v => /^en[-_]IN$/i.test(v.lang)) ||
        voices.find(v => /^en[-_](GB|US)$/i.test(v.lang)) ||
        voices.find(v => /^en\b/i.test(v.lang)) ||
        null
    );
}

export function stopSpeaking() {
    if (!isTTSSupported()) return;
    window.speechSynthesis.cancel();
}

/**
 * Speaks text client-side using Web SpeechSynthesis with Hindi / Indian-English voice matching.
 */
export function speakText(text, lang = 'hi', callbacks = {}) {
    if (!isTTSSupported() || !text) {
        callbacks.onError?.('unsupported');
        return false;
    }

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    utter.rate = 0.95;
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

    // Keep reference on utterance to prevent Chrome GC bug interrupting mid-speech
    window.__ysActiveUtterance = utter;
    window.speechSynthesis.speak(utter);
    return true;
}

/**
 * Starts browser speech recognition for Hindi ('hi-IN') or English ('en-IN').
 * Returns a stop function.
 */
export function startListening({ lang = 'hi', onInterim, onResult, onError, onEnd }) {
    if (!isSTTSupported()) {
        onError?.(lang === 'hi'
            ? 'इस ब्राउज़र में बोलकर लिखने की सुविधा उपलब्ध नहीं है। कृपया टाइप करें।'
            : 'Voice input is not supported in this browser. Please type instead.');
        onEnd?.();
        return () => {};
    }

    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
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
        const msgMap = {
            'not-allowed': lang === 'hi' ? 'कृपया माइक की अनुमति दें।' : 'Please allow microphone permission.',
            'service-not-allowed': lang === 'hi' ? 'माइक सेवा उपलब्ध नहीं है।' : 'Microphone speech service is blocked.',
            'no-speech': lang === 'hi' ? 'कोई आवाज़ सुनाई नहीं दी, फिर प्रयास करें।' : 'No speech heard. Please try again.',
            'audio-capture': lang === 'hi' ? 'माइक्रोफोन नहीं मिला।' : 'No microphone found on device.',
            network: lang === 'hi' ? 'आवाज़ पहचानने के लिए इंटरनेट आवश्यक है।' : 'Internet connection required for speech recognition.',
        };
        onError?.(msgMap[code] || (lang === 'hi' ? 'आवाज़ समझने में समस्या आई।' : 'Could not recognize speech.'));
        finish();
    };

    recognition.onend = finish;

    try {
        stopSpeaking();
        recognition.start();
    } catch {
        onError?.(lang === 'hi' ? 'माइक शुरू नहीं हो सका।' : 'Could not start microphone.');
        finish();
    }

    return () => {
        try {
            recognition.stop();
        } catch {
            // ignore stop errors when already ended
        }
    };
}

// ═══════════════════════════════════════════════════════════════
// SPOKEN HINDI + ENGLISH PARSERS
// ═══════════════════════════════════════════════════════════════
export function cleanSpokenName(raw = '') {
    return raw
        .replace(/^(?:मेरा\s+नाम|नाम|मैं|my\s+name\s+is|i\s+am|name\s+is|name)\s*[:\-–]?\s*/i, '')
        .replace(/\s+(?:है|हूँ|हूं)$/i, '')
        .trim();
}

export function cleanSpokenAddress(raw = '') {
    return raw
        .replace(/^(?:मेरा\s+पता|पता|गाँव|गांव|शहर|my\s+address\s+is|address\s+is|i\s+live\s+in|from)\s*[:\-–]?\s*/i, '')
        .replace(/\s+(?:है|हूँ|हूं|में\s+रहता\s+हूँ|में\s+रहती\s+हूँ)$/i, '')
        .trim();
}

export function parseSpokenStep2(raw = '') {
    const text = raw.toLowerCase();
    let ageGroup = '';
    let profession = '';

    // Check explicit age-group phrases or Hindi number words first
    if (/under\s*18|below\s*18|18\s*से\s*कम|अठारह\s*से\s*कम|बच्चा|किशोर|पंद्रह|सोलह|सत्रह|minor/i.test(text)) {
        ageGroup = 'under18';
    } else if (/60\s*\+|above\s*60|60\s*से\s*(ज्यादा|अधिक|ऊपर)|साठ\s*से\s*(ज्यादा|अधिक|ऊपर)|साठ|पैंसठ|सत्तर|अस्सी|वरिष्ठ|बुजुर्ग|senior/i.test(text)) {
        ageGroup = '60plus';
    } else if (/अठारह|उन्नीस|बीस|इक्कीस|बाईस|तेईस|चौबीस|पच्चीस|छब्बीस|सत्ताईस|अट्ठाईस|उनतीस|तीस|इकतीस|बत्तीस|तैंतीस|चौंतीस|पैंतीस|युवा|जवान/i.test(text)) {
        ageGroup = '18to35';
    } else if (/छत्तीस|चालीस|पैंतालीस|पचास|पचपन|उनसठ/i.test(text)) {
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

    if (/farmer|kisan|agri|किसान|खेती|कृषि/i.test(text)) profession = 'farmer';
    else if (/worker|labour|labor|mazdoor|मज़दूर|मजदूर|श्रमिक|मेहनत/i.test(text)) profession = 'worker';
    else if (/student|study|college|school|छात्र|छात्रा|पढ़ाई|विद्यार्थी|स्कूल|कॉलेज/i.test(text)) profession = 'student';
    else if (/business|shop|udyam|vyapar|व्यापार|दुकान|उद्यम/i.test(text)) profession = 'business';
    else if (/homemaker|housewife|woman|गृहणी|गृहिणी|महिला|घरेलू/i.test(text)) profession = 'homemaker';

    return { ageGroup, profession };
}

export function parseSpokenDocs(raw = '') {
    const text = raw.toLowerCase();
    const matched = [];

    if (/jan\s*aadhaar|जन\s*आधार|janaadhaar|भामाशाह/i.test(text)) matched.push('janaadhaar');
    if (/(?:^|\s|[^a-z])(aadhaar|aadhar|आधार)(?:\s|$|[^a-z])/i.test(text.replace(/jan\s*aadhaar|जन\s*आधार/gi, ' '))) matched.push('aadhaar');
    if (/ration|bpl|राशन|बीपीएल|अंत्योदय|गरीब/i.test(text)) matched.push('bpl');
    if (/land|khasra|khatauni|जमीन|ज़मीन|खसरा|खतौनी|खेत/i.test(text)) matched.push('land');
    if (/\bsc\b|scheduled caste|एस\s*सी|अनुसूचित जाति/i.test(text)) matched.push('sc');
    if (/\bst\b|scheduled tribe|एस\s*टी|अनुसूचित जनजाति|आदिवासी/i.test(text)) matched.push('st');
    if (/\bobc\b|ओ\s*बी\s*सी|पिछड़ा/i.test(text)) matched.push('obc');
    if (/\bews\b|ई\s*डब्ल्यू\s*एस|आर्थिक पिछड़ा/i.test(text)) matched.push('ews');
    if (/widow|single woman|विधवा|एकल/i.test(text)) matched.push('widow');
    if (/divyang|disabled|handicap|दिव्यांग|विकलांग/i.test(text)) matched.push('disabled');

    return Array.from(new Set(matched));
}
