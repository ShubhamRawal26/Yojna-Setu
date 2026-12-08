import { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext } from 'react';
import { createPortal } from 'react-dom';
import { runRealOCR, parseDocumentText, matchSchemesFromProfile, downscaleImageFile } from './src/ocr.js';
import { SCHEMES_DB } from './src/data/schemes.js';
import {
    isTTSSupported,
    isSTTSupported,
    speakText,
    stopSpeaking,
    startListening,
    cleanSpokenName,
    cleanSpokenAddress,
    parseSpokenStep2,
    parseSpokenDocs,
    normalizeSpokenForIntent,
} from './src/voice.js';
import {
    APP_LANGUAGES,
    LANG_MAP,
    translateTexts,
} from './src/translate.js';

// ═══════════════════════════════════════════════════════════════
// CLEAN VECTOR ICON SYSTEM (Zero Emojis)
// ═══════════════════════════════════════════════════════════════
const ICONS = {
    Camera: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||22} height={p.size||22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/>
            <circle cx="12" cy="13" r="3"/>
        </svg>
    ),
    Image: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||22} height={p.size||22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <rect width="18" height="18" x="3" y="3" rx="2" ry="2"/>
            <circle cx="9" cy="9" r="2"/>
            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>
        </svg>
    ),
    Mic: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||22} height={p.size||22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
            <line x1="12" x2="12" y1="19" y2="22"/>
        </svg>
    ),
    Volume2: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||18} height={p.size||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
        </svg>
    ),
    Lock: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||15} height={p.size||15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
        </svg>
    ),
    ArrowRight: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||18} height={p.size||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>
        </svg>
    ),
    ArrowLeft: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||18} height={p.size||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>
        </svg>
    ),
    Check: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||14} height={p.size||14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <polyline points="20 6 9 17 4 12"/>
        </svg>
    ),
    CheckCircle: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||20} height={p.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>
        </svg>
    ),
    User: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||18} height={p.size||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
        </svg>
    ),
    MapPin: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||18} height={p.size||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>
        </svg>
    ),
    Clipboard: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||18} height={p.size||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
        </svg>
    ),
    Wheat: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||20} height={p.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.4 1.7-4.6-2.7.1-4.2.9-4.9 2z"/>
        </svg>
    ),
    UserHeart: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||20} height={p.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <circle cx="10" cy="8" r="5"/><path d="M2 21a8 8 0 0 1 13.292-6"/><path d="M19 14c1.49-1.46 3-1.04 3 .55 0 1.25-1.55 2.45-3 3.45-1.45-1-3-2.2-3-3.45 0-1.59 1.51-2.01 3-.55z"/>
        </svg>
    ),
    GraduationCap: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||20} height={p.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>
        </svg>
    ),
    Fence: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||20} height={p.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M4 3 2 5v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5L4 3z"/><path d="M12 3l-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5l-2-2z"/><path d="M20 3l-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5l-2-2z"/><path d="M2 8h20"/><path d="M2 16h20"/>
        </svg>
    ),
    Building: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||20} height={p.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
        </svg>
    ),
    Family: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||20} height={p.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
        </svg>
    ),
    HandHeart: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||20} height={p.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M19 14c1.49-1.46 3-1.04 3 .55 0 1.25-1.55 2.45-3 3.45-1.45-1-3-2.2-3-3.45 0-1.59 1.51-2.01 3-.55z"/><path d="M12 5 9.04 7.96a2.17 2.17 0 0 0 0 3.08c.85.85 2.23.85 3.08 0l1.92-1.92"/><path d="M2 13.5V17a3 3 0 0 0 3 3h4.5a3 3 0 0 0 2.12-.88l5.88-5.88a2.17 2.17 0 0 0-3.07-3.08l-3.9 3.9"/>
        </svg>
    ),
    Hospital: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||20} height={p.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 12h8"/><path d="M12 8v8"/>
        </svg>
    ),
    Flame: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||20} height={p.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>
        </svg>
    ),
    ExternalLink: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||16} height={p.size||16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
        </svg>
    ),
    Share2: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||16} height={p.size||16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>
        </svg>
    ),
    X: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||16} height={p.size||16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
        </svg>
    ),
    Edit3: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||15} height={p.size||15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>
        </svg>
    ),
    Home: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||16} height={p.size||16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
        </svg>
    ),
    Globe: (p) => (
        <svg xmlns="http://www.w3.org/2000/svg" width={p.size||15} height={p.size||15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={p.className}>
            <circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>
        </svg>
    ),
};

const StringsContext = createContext(null);

function useT(lang) {
    const ctx = useContext(StringsContext);
    if (ctx) return ctx;
    return STRINGS[lang] || STRINGS.en;
}

// ═══════════════════════════════════════════════════════════════
// SIMPLE, LOW-LITERACY FRIENDLY COPY
// ═══════════════════════════════════════════════════════════════
const STRINGS = {
    hi: {
        appName: 'योजनासेतु',
        safeBadge: '100% सुरक्षित',
        back: 'पीछे',
        stepOf: 'कदम {n} / 3',
        heroTitleP1: 'अपनी',
        heroTitleAccent: 'योजनाएं जानें।',
        heroSubtitle: 'एक तरीका चुनें:',
        scanTitle: 'फोटो डालें',
        scanHint: 'राशन या आधार कार्ड',
        voiceTitle: 'जानकारी भरें',
        voiceHint: 'कुछ आसान सवाल',
        trySample: 'उदाहरण से देखें:',
        demoFarmer: 'किसान',
        demoWidow: 'महिला / विधवा',
        demoStudent: 'छात्र',
        scanHeader: 'कागज़ की फोटो चुनें',
        scanPrompt: 'नीचे से कैमरा या गैलरी चुनें',
        scanCta: 'फोटो चुनें',
        cameraBtn: 'कैमरा',
        galleryBtn: 'गैलरी',
        scanAnalyze: 'जांच शुरू करें',
        scanning: 'जांच हो रही है...',
        scanStep1: 'फोटो पढ़ी जा रही है',
        scanStep2: 'आपकी जानकारी तैयार हो रही है',
        scanStep3: 'सरकारी योजनाएं खोजी जा रही हैं',
        privacyNote: 'आपकी फोटो सिर्फ आपके फोन में रहती है।',
        profileHeader: 'अपनी जानकारी जांचें',
        profileSub: 'सब सही है तो आगे बढ़ें',
        edit: 'सुधारें',
        save: 'सहेजें',
        seeSchemes: 'मेरी योजनाएं देखें',
        name: 'नाम',
        age: 'उम्र (साल में)',
        location: 'गाँव / शहर',
        category: 'वर्ग',
        work: 'काम / ज़मीन',
        totalBenefit: 'आपको मिल सकते हैं',
        perYear: '/ साल',
        schemesFound: 'योजनाएं मिलीं',
        filterEducation: 'शिक्षा व युवा',
        filterCash: 'नकद व रोज़गार',
        filterHealth: 'स्वास्थ्य व बीमा',
        filterEssentials: 'आवास व अन्य',
        viewMore: 'और योजनाएं देखें',
        showingOf: 'दिखाई जा रही हैं:',
        applyBtn: 'आवेदन करें',
        docsNeeded: 'ये 3 कागज़ लगेंगे:',
        openPortal: 'सरकारी वेबसाइट खोलें',
        shareWhatsApp: 'किसी और को WhatsApp पर जानकारी भेजें',
        startNew: 'नई जांच शुरू करें',
        listenBtn: 'सुनें',
        tapMic: 'बोलने के लिए माइक दबाएं',
        orTapAnswer: 'या नीचे सही विकल्प चुनें:',
        voiceReady: 'आपकी जानकारी मिल गई!',
        step1Title: 'अपना नाम और पता लिखें',
        step2AgeTitle: '1. अपनी उम्र चुनें',
        step2WorkTitle: '2. अपना काम चुनें',
        step3DocsTitle: 'आपके पास कौन से कागज़ हैं?',
        step3DocsSub: 'जो कागज़ हैं उन्हें चुनें या बोलकर बताएं',
        nextBtn: 'आगे बढ़ें',
        speakAgeWorkBtn: 'बोलकर उम्र व काम चुनें',
        speakDocsBtn: 'कागज़ों के नाम बोलें',
    },
    en: {
        appName: 'YojanaSetu',
        safeBadge: '100% Private',
        back: 'Back',
        stepOf: 'Step {n} of 3',
        heroTitleP1: 'Find your',
        heroTitleAccent: 'schemes.',
        heroSubtitle: 'Choose one option:',
        scanTitle: 'Upload Photo',
        scanHint: 'Ration or Aadhaar card',
        voiceTitle: 'Enter Info',
        voiceHint: 'A few simple questions',
        trySample: 'Try a sample:',
        demoFarmer: 'Farmer',
        demoWidow: 'Widow / Woman',
        demoStudent: 'Student',
        scanHeader: 'Upload Card Photo',
        scanPrompt: 'Choose Camera or Gallery below',
        scanCta: 'Choose Photo',
        cameraBtn: 'Camera',
        galleryBtn: 'Gallery',
        scanAnalyze: 'Check My Schemes',
        scanning: 'Checking your document...',
        scanStep1: 'Reading photo on your phone',
        scanStep2: 'Preparing your profile',
        scanStep3: 'Finding matching schemes',
        privacyNote: 'Your photo never leaves your phone.',
        profileHeader: 'Check Your Details',
        profileSub: 'Confirm if everything looks right',
        edit: 'Edit',
        save: 'Save',
        seeSchemes: 'See My Schemes',
        name: 'Name',
        age: 'Age (Years)',
        location: 'Village / City',
        category: 'Category',
        work: 'Work / Land',
        totalBenefit: 'Total Annual Benefit',
        perYear: '/ year',
        schemesFound: 'Schemes Found',
        filterEducation: 'Education & Youth',
        filterCash: 'Cash & Jobs',
        filterHealth: 'Health & Care',
        filterEssentials: 'Housing & Other',
        viewMore: 'View More Schemes',
        showingOf: 'Showing:',
        applyBtn: 'How to Apply',
        docsNeeded: 'Documents you will need:',
        openPortal: 'Open Official Website',
        shareWhatsApp: 'Share Scheme Info on WhatsApp',
        startNew: 'Start New Check',
        listenBtn: 'Listen',
        tapMic: 'Tap mic to speak',
        orTapAnswer: 'Or tap an answer below:',
        voiceReady: 'All done! Your schemes are ready.',
        step1Title: 'Enter Your Name & Address',
        step2AgeTitle: '1. Choose Age Group',
        step2WorkTitle: '2. Choose Profession',
        step3DocsTitle: 'Which documents do you have?',
        step3DocsSub: 'Select or speak the cards you have',
        nextBtn: 'Next',
        speakAgeWorkBtn: 'Speak Your Age & Work',
        speakDocsBtn: 'Speak Your Documents',
    },
    mwr: {
        appName: 'योजनासेतु',
        safeBadge: '100% सुरक्षित',
        back: 'पाछो',
        stepOf: 'पग {n} / 3',
        heroTitleP1: 'आपणी',
        heroTitleAccent: 'योजनावां जाणो।',
        heroSubtitle: 'एक तरीक़ो चुणो:',
        scanTitle: 'फ़ोटो घालो',
        scanHint: 'राशन या आधार कार्ड',
        voiceTitle: 'जाणकारी भरो',
        voiceHint: 'कुछ सोरा सवाल',
        trySample: 'उदाहरण सूं देखो:',
        demoFarmer: 'किसान',
        demoWidow: 'महिला / विधवा',
        demoStudent: 'छात्र',
        scanHeader: 'कागज़ री फ़ोटो चुणो',
        scanPrompt: 'नीचै सूं कैमरा या गैलरी चुणो',
        scanCta: 'फ़ोटो चुणो',
        cameraBtn: 'कैमरा',
        galleryBtn: 'गैलरी',
        scanAnalyze: 'जांच सुरू करो',
        scanning: 'जांच होय री है...',
        scanStep1: 'फ़ोटो पढ़ी जा री है',
        scanStep2: 'आपरी जाणकारी बण री है',
        scanStep3: 'सरकारी योजनावां खोजी जा री है',
        privacyNote: 'आपरी फ़ोटो सिर्फ़ आपरे फ़ोन में ई रेवे है।',
        profileHeader: 'आपरी जाणकारी जांचो',
        profileSub: 'सब ठीक है तो आगे चालो',
        edit: 'बदलो',
        save: 'साचवो',
        seeSchemes: 'म्हारी योजनावां देखो',
        name: 'नाम',
        age: 'उमर (साल में)',
        location: 'गाँव / शहर',
        category: 'वरग',
        work: 'काम / ज़मीन',
        totalBenefit: 'थांने मिल सके है',
        perYear: '/ साल',
        schemesFound: 'योजनावां मिली',
        filterEducation: 'पढ़ाई अर युवा',
        filterCash: 'रोकड़ा अर काम',
        filterHealth: 'सेहत अर बीमा',
        filterEssentials: 'घर अर दूजी',
        viewMore: 'और योजनावां देखो',
        showingOf: 'दिखा री है:',
        applyBtn: 'अरजी करो',
        docsNeeded: 'ए 3 कागज़ लागसी:',
        openPortal: 'सरकारी वेबसाइट खोलो',
        shareWhatsApp: 'दूजां ने WhatsApp पर जाणकारी भेजो',
        startNew: 'नवी जांच सुरू करो',
        listenBtn: 'सुणो',
        tapMic: 'बोलण वास्तै माइक दबावो',
        orTapAnswer: 'या नीचै सही विकल्प चुणो:',
        voiceReady: 'आपरी जाणकारी मिल गी!',
        step1Title: 'आपरो नाम अर पतो लिखो',
        step2AgeTitle: '1. आपरी उमर चुणो',
        step2WorkTitle: '2. आपरो काम चुणो',
        step3DocsTitle: 'आपरे कनै कुण-सा कागज़ है?',
        step3DocsSub: 'जे कागज़ है वे चुणो या बोलर बतावो',
        nextBtn: 'आगे चालो',
        speakAgeWorkBtn: 'बोलर उमर अर काम चुणो',
        speakDocsBtn: 'कागज़ां रा नाम बोलो',
    }
};

// ═══════════════════════════════════════════════════════════════
// PERSONA PROFILES & SCHEMES DATA
// ═══════════════════════════════════════════════════════════════
const PERSONAS = {
    farmer: {
        name: { hi: 'रामलाल मीणा', mwr: 'रामलाल मीणा', en: 'Ramlal Meena' },
        age: '46',
        location: { hi: 'आबूरोड, सिरोही, राजस्थान', mwr: 'आबूरोड, सिरोही, राजस्थान', en: 'Abu Road, Sirohi, Rajasthan' },
        category: { hi: 'BPL / जनजाति / ग्रामीण', mwr: 'BPL / जनजाति / गांव', en: 'BPL / Tribal / Rural' },
        work: { hi: '1.4 हेक्टेयर / सीमांत किसान', mwr: '1.4 हेक्टेयर / किसान', en: '1.4 Hectares / Small Farmer' },
        schemeIds: ['pmkisan', 'tarbandi', 'pmfby', 'kcc', 'pmkusum', 'pmawas', 'ayushman', 'pmsym'],
    },
    widow: {
        name: { hi: 'सुशीला देवी', mwr: 'सुशीला देवी', en: 'Sushila Devi' },
        age: '38',
        location: { hi: 'आबूरोड, सिरोही, राजस्थान', mwr: 'आबूरोड, सिरोही, राजस्थान', en: 'Abu Road, Sirohi, Rajasthan' },
        category: { hi: 'BPL / OBC / विधवा महिला', mwr: 'BPL / OBC / विधवा महिला', en: 'BPL / OBC / Rural Widow' },
        work: { hi: 'दैनिक मज़दूर / भूमिहीन', mwr: 'मजूरी / दिहाड़ी', en: 'Daily Wage Labour / Landless' },
        schemeIds: ['widow_pension', 'palanhar', 'ujjwala', 'pmawas', 'ayushman', 'pmmvy', 'pmsym', 'mudra'],
    },
    student: {
        name: { hi: 'प्रिया कुमारी', mwr: 'प्रिया कुमारी', en: 'Priya Kumari' },
        age: '19',
        location: { hi: 'जयपुर ग्रामीण, राजस्थान', mwr: 'जयपुर गांव, राजस्थान', en: 'Jaipur Rural, Rajasthan' },
        category: { hi: 'BPL / SC / छात्रा', mwr: 'BPL / SC / छात्रा', en: 'BPL / SC / Student' },
        work: { hi: '12वीं कक्षा / कॉलेज प्रवेश', mwr: '12वीं / कॉलेज पढ़ाई', en: '12th Pass / College Entry' },
        schemeIds: ['nsp', 'scholarship', 'pmkvy', 'palanhar', 'ayushman', 'sukanya'],
    },
};

// ═══════════════════════════════════════════════════════════════
// ANIMATED COUNTER HOOK
// ═══════════════════════════════════════════════════════════════
function useCountUp(target, duration = 1200) {
    const [value, setValue] = useState(0);
    useEffect(() => {
        const startTime = Date.now();
        const step = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setValue(Math.floor(eased * target));
            if (progress < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    }, [target, duration]);
    return value;
}

// ═══════════════════════════════════════════════════════════════
// CLIENT-SIDE TTS SPEAKER BUTTON (HINDI + ENGLISH)
// ═══════════════════════════════════════════════════════════════
function SpeakButton({ text, lang, compact = false }) {
    const t = useT(lang);
    const [speaking, setSpeaking] = useState(false);

    useEffect(() => () => {
        stopSpeaking();
    }, []);

    if (!isTTSSupported() || !text) return null;

    const handleToggle = (e) => {
        e.stopPropagation();
        if (speaking) {
            stopSpeaking();
            setSpeaking(false);
            return;
        }
        speakText(text, lang, {
            onStart: () => setSpeaking(true),
            onEnd: () => setSpeaking(false),
            onError: () => setSpeaking(false),
        });
    };

    if (compact) {
        return (
            <button
                type="button"
                onClick={handleToggle}
                aria-label={t.listenBtn}
                title={t.listenBtn}
                className={`w-8 h-8 rounded-full border border-[#1A1A1A] flex items-center justify-center shrink-0 transition-colors ${
                    speaking
                        ? 'bg-[#FFA946] text-[#1A1A1A] shadow-[1.5px_1.5px_0_#1A1A1A]'
                        : 'bg-[#FFFFEB] hover:bg-[#F0D7FF] text-[#0041CA]'
                }`}
            >
                <ICONS.Volume2 size={15} />
            </button>
        );
    }

    return (
        <button
            type="button"
            onClick={handleToggle}
            className={`inline-flex items-center gap-1.5 text-xs font-bold border border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] px-3 py-1.5 rounded-full transition-colors shrink-0 ${
                speaking
                    ? 'bg-[#FFA946] text-[#1A1A1A]'
                    : 'bg-[#F0D7FF] hover:bg-[#e5bffc] text-[#1A1A1A]'
            }`}
        >
            <ICONS.Volume2 size={14} />
            <span>
                {speaking
                    ? (lang === 'mwr' ? 'रोको' : lang === 'hi' ? 'रोकें' : 'Stop')
                    : t.listenBtn}
            </span>
        </button>
    );
}

// ═══════════════════════════════════════════════════════════════
// ALL INDIAN LANGUAGES + MARWARI MODAL (FREE, ZERO-SETUP)
// ═══════════════════════════════════════════════════════════════
function LanguageModal({ open, onClose, lang, setLang }) {
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const isMwr = lang === 'mwr';
    const isHi = lang === 'hi';

    return createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
            <div className="absolute inset-0 bg-[#1A1A1A]/60 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-[#FFFFEB] border-2 border-[#1A1A1A] rounded-3xl max-w-lg w-full max-h-[88vh] overflow-y-auto p-5 sm:p-6 shadow-[7px_7px_0_#1A1A1A] modal-enter z-10" role="dialog" aria-modal="true">
                <button type="button" onClick={onClose} aria-label="Close"
                    className="sticky float-right top-0 w-8 h-8 rounded-full bg-white border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] hover:bg-[#FFA946] flex items-center justify-center text-[#1A1A1A]">
                    <ICONS.X size={15} />
                </button>

                <div className="flex items-center gap-2 mb-1">
                    <span className="w-7 h-7 rounded-lg bg-[#0041CA] text-white border border-[#1A1A1A] flex items-center justify-center">
                        <ICONS.Globe size={15} />
                    </span>
                    <h3 className="font-extrabold text-lg text-[#1A1A1A]">
                        {isMwr ? 'आपणी भाषा चुणो (मारवाड़ी + 23)' : isHi ? 'अपनी भाषा चुनें (मारवाड़ी + 23)' : 'Choose Your Language'}
                    </h3>
                </div>
                <p className="text-xs text-[#4A4A43] mb-4">
                    {isMwr
                        ? 'मारवाड़ी, हिंदी, अंग्रेज़ी अर सब भारतीय भाषावां बिना कोई सेटअप रे तुरंत चाले है।'
                        : isHi
                            ? 'मारवाड़ी, हिंदी, अंग्रेज़ी और सभी भारतीय भाषाएं बिना किसी सेटअप के तुरंत काम करती हैं।'
                            : 'Instant support for Marwari, Hindi, English, and 20+ Indian languages with zero setup.'}
                </p>

                {/* All Languages Grid (Marwari Highlighted First) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {APP_LANGUAGES.map((item) => {
                        const active = lang === item.code;
                        const isFeaturedMwr = item.code === 'mwr';
                        return (
                            <button
                                key={item.code}
                                type="button"
                                onClick={() => { setLang(item.code); onClose(); }}
                                className={`p-2.5 rounded-xl border-2 border-[#1A1A1A] text-left transition-all flex items-center justify-between gap-1.5 ${
                                    active
                                        ? 'bg-[#0041CA] text-white shadow-[2px_2px_0_#1A1A1A]'
                                        : isFeaturedMwr
                                            ? 'bg-[#FFA946]/35 hover:bg-[#FFA946]/60 text-[#1A1A1A]'
                                            : 'bg-white hover:bg-[#F0D7FF] text-[#1A1A1A]'
                                }`}
                            >
                                <div className="min-w-0">
                                    <div className="text-xs font-extrabold truncate">{item.native}</div>
                                    <div className={`text-[10px] truncate ${active ? 'text-white/80' : 'text-[#4A4A43]'}`}>
                                        {item.en}
                                    </div>
                                </div>
                                {active && <ICONS.Check size={14} className="shrink-0" />}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>,
        document.body
    );
}

// ═══════════════════════════════════════════════════════════════
// RETRO-EDITORIAL HEADER WITH STEP PROGRESS
// ═══════════════════════════════════════════════════════════════
function Header({ lang, setLang, stepNumber, onBack, onHome, onOpenLanguages }) {
    const t = useT(lang);
    const isHome = stepNumber === 0;
    const activeLangMeta = LANG_MAP[lang];
    const isExtraLang = lang !== 'mwr' && lang !== 'hi' && lang !== 'en';

    return (
        <header className="sticky top-0 z-40 bg-[#FFFFEB]/95 backdrop-blur-md border-b border-[#E4E4D0]">
            <div className="max-w-3xl mx-auto px-3 sm:px-4 h-16 flex items-center justify-between gap-2">
                {/* Left: Back or Brand */}
                {!isHome ? (
                    <button onClick={onBack} className="btn-retro btn-white py-1.5 sm:py-2 px-2.5 sm:px-3 text-xs shrink-0">
                        <ICONS.ArrowLeft size={14} />
                        <span className="hidden xs:inline sm:inline">{t.back}</span>
                    </button>
                ) : (
                    <button onClick={onHome} className="flex items-center gap-2 text-left group shrink-0">
                        <div className="w-8 h-8 rounded-lg bg-[#0041CA] border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] flex items-center justify-center text-white font-extrabold text-sm group-hover:scale-105 transition-transform">
                            य
                        </div>
                        <span className="font-sans font-extrabold text-base sm:text-lg text-[#1A1A1A] tracking-tight">{t.appName}</span>
                    </button>
                )}

                {/* Center: Step Indicator or Safe Pill */}
                {!isHome ? (
                    <div className="flex flex-col items-center gap-1 min-w-[74px]">
                        <span className="font-mono text-[10px] sm:text-[11px] font-bold text-[#4A4A43] whitespace-nowrap">
                            {t.stepOf.replace('{n}', String(stepNumber))}
                        </span>
                        <div className="flex items-center gap-1 w-16 sm:w-24">
                            {[1, 2, 3].map(n => (
                                <div key={n} className={`h-2 flex-1 rounded-full border border-[#1A1A1A] transition-colors ${n <= stepNumber ? 'bg-[#0041CA]' : 'bg-white'}`} />
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="hidden md:inline-flex items-center gap-1.5 text-xs font-bold text-[#1A1A1A] bg-[#34D399]/30 border border-[#1A1A1A] shadow-[1.5px_1.5px_0_#1A1A1A] px-3 py-1 rounded-full">
                        <ICONS.Lock size={13} />
                        <span>{t.safeBadge}</span>
                    </div>
                )}

                {/* Right: Instant Marwari / Hindi / EN + All Languages Pill */}
                <div className="flex items-center shrink-0">
                    <div className="inline-flex items-center bg-white border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] rounded-full overflow-hidden text-[11px] sm:text-xs font-extrabold">
                        <button type="button" onClick={() => setLang('mwr')}
                            className={`px-2 sm:px-2.5 py-1.5 transition-colors ${lang === 'mwr' ? 'bg-[#FFA946] text-[#1A1A1A]' : 'text-[#4A4A43] hover:bg-[#F6F6E0]'}`}>
                            मारवाड़ी
                        </button>
                        <button type="button" onClick={() => setLang('hi')}
                            className={`px-2 sm:px-2.5 py-1.5 border-l border-[#1A1A1A] transition-colors ${lang === 'hi' ? 'bg-[#0041CA] text-white' : 'text-[#4A4A43] hover:bg-[#F6F6E0]'}`}>
                            हिंदी
                        </button>
                        <button type="button" onClick={() => setLang('en')}
                            className={`px-2 sm:px-2.5 py-1.5 border-l border-[#1A1A1A] transition-colors ${lang === 'en' ? 'bg-[#0041CA] text-white' : 'text-[#4A4A43] hover:bg-[#F6F6E0]'}`}>
                            EN
                        </button>
                        <button type="button" onClick={onOpenLanguages}
                            title="More Languages"
                            className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 border-l border-[#1A1A1A] transition-colors ${
                                isExtraLang
                                    ? 'bg-[#34D399] text-[#1A1A1A]'
                                    : 'bg-[#F0D7FF] hover:bg-[#e5bffc] text-[#1A1A1A]'
                            }`}>
                            <ICONS.Globe size={12} />
                            {isExtraLang && <span className="max-w-[54px] truncate">{activeLangMeta?.native}</span>}
                        </button>
                    </div>
                </div>
            </div>
        </header>
    );
}

// ═══════════════════════════════════════════════════════════════
// STEP 0: HOME (2 CLEAR CHOICES, RETRO-EDITORIAL STYLE)
// ═══════════════════════════════════════════════════════════════
function LandingScreen({ lang, onScan, onVoice }) {
    const t = useT(lang);

    return (
        <div className="step-enter min-h-[calc(100vh-64px)] px-4 py-8 sm:py-12 max-w-2xl mx-auto flex flex-col items-center justify-center">
            {/* Clean Minimal Title */}
            <div className="text-center mb-8">
                <h1 className="text-3xl sm:text-5xl font-sans font-extrabold text-[#1A1A1A] tracking-tight leading-[1.15] mb-2">
                    <span>{t.heroTitleP1}</span>{' '}
                    <em className="font-serif italic font-normal text-[#0041CA] underline decoration-[#FFA946] decoration-4 underline-offset-4">
                        {t.heroTitleAccent}
                    </em>
                </h1>
                <p className="text-sm sm:text-base text-[#4A4A43] font-medium font-body">
                    {t.heroSubtitle}
                </p>
            </div>

            {/* 2 Clean Action Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 w-full">
                {/* Option 1: Upload Photo */}
                <button type="button" onClick={onScan}
                    className="group bg-[#0041CA] hover:bg-[#0033A3] text-white border-2 border-[#1A1A1A] shadow-[5px_5px_0_#1A1A1A] hover:shadow-[7px_7px_0_#1A1A1A] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_#1A1A1A] rounded-3xl p-6 sm:p-7 text-left transition-all flex flex-col justify-between min-h-[175px]">
                    <div className="w-14 h-14 rounded-2xl bg-[#FFA946] text-[#1A1A1A] border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                        <ICONS.Camera size={28} />
                    </div>
                    <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">{t.scanTitle}</h2>
                            <ICONS.ArrowRight size={22} className="shrink-0 group-hover:translate-x-1 transition-transform" />
                        </div>
                        <p className="text-xs sm:text-sm text-white/85 font-body">
                            {t.scanHint}
                        </p>
                    </div>
                </button>

                {/* Option 2: Enter Info Manually */}
                <button type="button" onClick={onVoice}
                    className="group bg-[#F0D7FF] hover:bg-[#e8c6fc] text-[#1A1A1A] border-2 border-[#1A1A1A] shadow-[5px_5px_0_#1A1A1A] hover:shadow-[7px_7px_0_#1A1A1A] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_#1A1A1A] rounded-3xl p-6 sm:p-7 text-left transition-all flex flex-col justify-between min-h-[175px]">
                    <div className="w-14 h-14 rounded-2xl bg-white text-[#1A1A1A] border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                        <ICONS.Edit3 size={26} className="text-[#0041CA]" />
                    </div>
                    <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">{t.voiceTitle}</h2>
                            <ICONS.ArrowRight size={22} className="shrink-0 group-hover:translate-x-1 transition-transform" />
                        </div>
                        <p className="text-xs sm:text-sm text-[#4A4A43] font-body">
                            {t.voiceHint}
                        </p>
                    </div>
                </button>
            </div>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════
// STEP 1A: DOCUMENT SCANNER
// ═══════════════════════════════════════════════════════════════
function ScanScreen({ lang, onDone }) {
    const t = useT(lang);
    const baseKey = lang === 'mwr' ? 'mwr' : lang === 'hi' ? 'hi' : 'en';
    const [step, setStep] = useState(0);
    const [progress, setProgress] = useState(0);
    const [selectedFile, setSelectedFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [fileError, setFileError] = useState('');
    const [cameraActive, setCameraActive] = useState(false);
    const [startingCamera, setStartingCamera] = useState(false);
    const galleryInputRef = useRef(null);
    const videoRef = useRef(null);
    const cameraStreamRef = useRef(null);
    const cancelledRef = useRef(false);

    const stopCameraStream = useCallback(() => {
        if (cameraStreamRef.current) {
            cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
            cameraStreamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setCameraActive(false);
        setStartingCamera(false);
    }, []);

    useEffect(() => () => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
    }, [previewUrl]);

    useEffect(() => {
        cancelledRef.current = false;
        return () => {
            cancelledRef.current = true;
            stopCameraStream();
        };
    }, [stopCameraStream]);

    useEffect(() => {
        if (cameraActive && videoRef.current && cameraStreamRef.current) {
            videoRef.current.srcObject = cameraStreamRef.current;
            videoRef.current.play?.().catch(() => {});
        }
    }, [cameraActive]);

    // Primary in-app camera avoids Chrome's external camera intent low-memory crash on Android
    const openInAppCamera = async () => {
        setFileError('');
        if (!navigator.mediaDevices?.getUserMedia) {
            galleryInputRef.current?.click();
            return;
        }
        stopCameraStream();
        setStartingCamera(true);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: { ideal: 'environment' },
                    width: { ideal: 1280 },
                    height: { ideal: 960 },
                },
                audio: false,
            });
            if (cancelledRef.current) {
                stream.getTracks().forEach((tr) => tr.stop());
                return;
            }
            cameraStreamRef.current = stream;
            setCameraActive(true);
        } catch {
            // Permission blocked or camera unavailable -> safe file chooser fallback (no capture attribute)
            stopCameraStream();
            galleryInputRef.current?.click();
        } finally {
            if (!cancelledRef.current) setStartingCamera(false);
        }
    };

    const captureFrameFromCamera = async () => {
        const video = videoRef.current;
        if (!video || !video.videoWidth || !video.videoHeight) return;

        const maxDim = 1280;
        let w = video.videoWidth;
        let h = video.videoHeight;
        if (Math.max(w, h) > maxDim) {
            const scale = maxDim / Math.max(w, h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, w, h);

        // Free camera hardware + stream memory immediately before processing OCR/preview
        stopCameraStream();

        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
        canvas.width = 0;
        canvas.height = 0;
        if (!blob) {
            setFileError(lang === 'mwr' ? 'फ़ोटो खेंचण में दिक्कत आई।' : lang === 'hi' ? 'फोटो खींचने में समस्या आई।' : 'Failed to capture photo.');
            return;
        }

        const capturedFile = new File([blob], 'card-camera.jpg', { type: 'image/jpeg' });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setFileError('');
        setSelectedFile(capturedFile);
        setPreviewUrl(URL.createObjectURL(capturedFile));
    };

    const selectGallery = () => {
        stopCameraStream();
        galleryInputRef.current?.click();
    };

    const handleFile = async (event) => {
        const rawFile = event.target.files?.[0];
        event.target.value = '';
        if (!rawFile) return;
        if (!rawFile.type.startsWith('image/')) {
            setFileError(lang === 'mwr' ? 'सही फ़ोटो चुणो।' : lang === 'hi' ? 'कृपया सही फोटो चुनें।' : 'Please choose a valid image.');
            return;
        }
        if (rawFile.size > 30 * 1024 * 1024) {
            setFileError(lang === 'mwr' ? 'फ़ोटो 30 MB सूं छोटी होणी चाहिजे।' : lang === 'hi' ? 'फोटो 30 MB से छोटी होनी चाहिए।' : 'Image must be smaller than 30 MB.');
            return;
        }
        setFileError('');
        // Downscale giant camera/gallery photos right away to protect mobile browser RAM
        const compactFile = await downscaleImageFile(rawFile, 1280);
        if (cancelledRef.current) return;
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setSelectedFile(compactFile);
        setPreviewUrl(URL.createObjectURL(compactFile));
    };

    const startScan = async () => {
        if (!selectedFile) return;
        stopCameraStream();
        setFileError('');
        setStep(1);
        setProgress(5);
        try {
            const rawText = await runRealOCR(selectedFile, ({ stage, progress: pct }) => {
                if (cancelledRef.current) return;
                setStep(stage);
                setProgress(Math.max(5, pct));
            });
            if (cancelledRef.current) return;
            const parsed = parseDocumentText(rawText, baseKey === 'mwr' ? 'hi' : baseKey);
            onDone(parsed);
        } catch {
            if (cancelledRef.current) return;
            setStep(0);
            setProgress(0);
            setFileError(lang === 'mwr' ? 'फ़ोटो पढ़ण में दिक्कत आई, साफ फ़ोटो घालो।' : lang === 'hi' ? 'फोटो पढ़ने में समस्या आई। कृपया साफ फोटो चुनें।' : 'Could not read image. Please try a clearer photo.');
        }
    };

    const scanSteps = [t.scanStep1, t.scanStep2, t.scanStep3];

    return (
        <div className="step-enter min-h-[calc(100vh-64px)] px-4 py-8 max-w-md mx-auto flex flex-col items-center justify-center">
            <div className="w-full bg-white rounded-3xl border-2 border-[#1A1A1A] shadow-[6px_6px_0_#1A1A1A] p-6 sm:p-8">
                <h2 className="text-xl font-extrabold text-[#1A1A1A] text-center mb-5">
                    {step === 0 ? t.scanHeader : t.scanning}
                </h2>

                {step === 0 ? (
                    <>
                        {/* Without `capture`, Android uses safe lightweight picker rather than killing Chrome tab */}
                        <input ref={galleryInputRef} onChange={handleFile} accept="image/*" type="file" className="sr-only" />

                        {cameraActive ? (
                            <div className="space-y-3">
                                <div className="w-full h-64 rounded-2xl border-2 border-[#1A1A1A] bg-black overflow-hidden relative flex items-center justify-center">
                                    <video
                                        ref={videoRef}
                                        autoPlay
                                        playsInline
                                        muted
                                        className="w-full h-full object-cover"
                                    />
                                    <div className="pointer-events-none absolute inset-4 border-2 border-dashed border-[#FFA946]/80 rounded-xl" />
                                </div>
                                <div className="grid grid-cols-3 gap-2.5">
                                    <button type="button" onClick={stopCameraStream}
                                        className="btn-retro btn-white py-3 text-xs col-span-1">
                                        <span>{lang === 'mwr' ? 'रद्द' : lang === 'hi' ? 'रद्द करें' : 'Cancel'}</span>
                                    </button>
                                    <button type="button" onClick={captureFrameFromCamera}
                                        className="btn-retro btn-blue py-3 text-sm col-span-2">
                                        <ICONS.Camera size={18} />
                                        <span>{lang === 'mwr' ? 'फ़ोटो खेंचो' : lang === 'hi' ? 'फोटो खींचें' : 'Capture Photo'}</span>
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <button type="button" onClick={selectGallery}
                                    className="w-full h-56 rounded-2xl border-2 border-dashed border-[#1A1A1A] hover:border-[#0041CA] bg-[#FFFFEB] flex flex-col items-center justify-center relative overflow-hidden transition-colors mb-5">
                                    {previewUrl ? (
                                        <img src={previewUrl} alt="Document preview" className="w-full h-full object-contain p-3" />
                                    ) : (
                                        <div className="flex flex-col items-center text-center px-6">
                                            <div className="w-14 h-14 rounded-2xl bg-[#F0D7FF] border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] text-[#1A1A1A] flex items-center justify-center mb-3">
                                                <ICONS.Image size={28} />
                                            </div>
                                            <span className="text-sm font-bold text-[#1A1A1A]">{t.scanPrompt}</span>
                                        </div>
                                    )}
                                </button>

                                {fileError && <p className="text-xs text-red-600 text-center font-bold mb-3">{fileError}</p>}

                                {previewUrl ? (
                                    <div className="space-y-3">
                                        <button type="button" onClick={startScan}
                                            className="btn-retro btn-blue w-full py-3.5 text-sm sm:text-base">
                                            <span>{t.scanAnalyze}</span>
                                            <ICONS.ArrowRight size={18} />
                                        </button>
                                        <div className="grid grid-cols-2 gap-3">
                                            <button type="button" onClick={openInAppCamera} disabled={startingCamera}
                                                className="btn-retro btn-white py-2.5 text-xs">
                                                <ICONS.Camera size={15} />
                                                <span>{t.cameraBtn}</span>
                                            </button>
                                            <button type="button" onClick={selectGallery}
                                                className="btn-retro btn-white py-2.5 text-xs">
                                                <ICONS.Image size={15} />
                                                <span>{t.galleryBtn}</span>
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 gap-3">
                                        <button type="button" onClick={openInAppCamera} disabled={startingCamera}
                                            className="btn-retro btn-blue py-3.5 text-sm">
                                            <ICONS.Camera size={18} />
                                            <span>{startingCamera ? '...' : t.cameraBtn}</span>
                                        </button>
                                        <button type="button" onClick={selectGallery}
                                            className="btn-retro btn-lav py-3.5 text-sm">
                                            <ICONS.Image size={18} />
                                            <span>{t.galleryBtn}</span>
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </>
                ) : (
                    <div className="space-y-5">
                        <div className="w-full h-44 rounded-2xl bg-[#FFFFEB] border-2 border-[#1A1A1A] relative overflow-hidden flex items-center justify-center">
                            {previewUrl && (
                                <img src={previewUrl} alt="Scanning document" className="w-full h-full object-contain p-2 opacity-60" />
                            )}
                            <div className="scan-beam absolute left-0 right-0 h-1 bg-[#0041CA] shadow-[0_0_12px_2px_#0041CA]" />
                            <span className="absolute bottom-2 right-3 font-mono text-xs font-extrabold bg-white border border-[#1A1A1A] px-2 py-0.5 rounded-full">
                                {progress}%
                            </span>
                        </div>

                        <div className="space-y-3">
                            {scanSteps.map((label, i) => {
                                const num = i + 1;
                                const done = step > num;
                                const active = step === num;
                                return (
                                    <div key={i} className={`flex items-center gap-3 text-sm transition-opacity ${step >= num ? 'opacity-100' : 'opacity-35'}`}>
                                        <div className={`w-6 h-6 rounded-full border border-[#1A1A1A] flex items-center justify-center shrink-0 text-xs font-bold ${
                                            done ? 'bg-[#34D399] text-[#1A1A1A]' : active ? 'bg-[#FFA946] text-[#1A1A1A] animate-pulse' : 'bg-[#FFFFEB] text-[#8C8C80]'
                                        }`}>
                                            {done ? <ICONS.Check size={13} /> : num}
                                        </div>
                                        <span className="font-bold text-[#1A1A1A]">{label}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                <div className="mt-5 pt-4 border-t border-[#E4E4D0] flex items-center justify-center gap-1.5 text-xs font-medium text-[#4A4A43]">
                    <ICONS.Lock size={13} className="text-[#034F46]" />
                    <span>{t.privacyNote}</span>
                </div>
            </div>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════
// STEP 1B: 3-STEP MANUAL INFO ENTRY (NAME/ADDRESS -> AGE/WORK -> DOCS)
// ═══════════════════════════════════════════════════════════════
const AGE_GROUPS = [
    { id: 'under18', age: '15', hi: '18 से कम', mwr: '18 सूं कम', en: 'Under 18' },
    { id: '18to35', age: '25', hi: '18 - 35 साल', mwr: '18 - 35 साल', en: '18 - 35 Years' },
    { id: '36to59', age: '45', hi: '36 - 59 साल', mwr: '36 - 59 साल', en: '36 - 59 Years' },
    { id: '60plus', age: '65', hi: '60+ साल (वरिष्ठ)', mwr: '60+ साल (बुजुर्ग)', en: '60+ Years (Senior)' },
];

const PROFESSIONS = [
    { id: 'farmer', hi: 'किसान / खेती', mwr: 'किसान / खेतीबाड़ी', en: 'Farmer / Agriculture' },
    { id: 'worker', hi: 'मज़दूर / श्रमिक', mwr: 'मजदूर / दिहाड़ी', en: 'Daily Wage Worker' },
    { id: 'student', hi: 'छात्र / पढ़ाई', mwr: 'छात्र / पढ़ाई', en: 'Student / Education' },
    { id: 'business', hi: 'दुकान / व्यापार', mwr: 'दुकान / धंधो', en: 'Small Business / Shop' },
    { id: 'homemaker', hi: 'गृहणी / महिला', mwr: 'गृहणी / घर रो काम', en: 'Homemaker / Woman' },
];

const DOCUMENT_OPTIONS = [
    { id: 'aadhaar', hi: 'आधार कार्ड', mwr: 'आधार कार्ड', en: 'Aadhaar Card', tagText: 'Aadhaar' },
    { id: 'janaadhaar', hi: 'जन आधार (राजस्थान)', mwr: 'जन आधार (राजस्थान)', en: 'Jan Aadhaar (Rajasthan)', tagText: 'Jan Aadhaar Rajasthan' },
    { id: 'bpl', hi: 'राशन कार्ड / BPL', mwr: 'राशन कार्ड / BPL', en: 'Ration Card / BPL', tagText: 'BPL Ration Card' },
    { id: 'land', hi: 'ज़मीन / खसरा कागज़', mwr: 'ज़मीन / खसरो कागज़', en: 'Land / Khasra Paper', tagText: 'Khasra Farmer Land' },
    { id: 'sc', hi: 'SC प्रमाण पत्र', mwr: 'SC कागज़', en: 'SC Certificate', tagText: 'SC' },
    { id: 'st', hi: 'ST प्रमाण पत्र', mwr: 'ST कागज़', en: 'ST Certificate', tagText: 'ST' },
    { id: 'obc', hi: 'OBC प्रमाण पत्र', mwr: 'OBC कागज़', en: 'OBC Certificate', tagText: 'OBC' },
    { id: 'ews', hi: 'EWS प्रमाण पत्र', mwr: 'EWS कागज़', en: 'EWS Certificate', tagText: 'EWS' },
    { id: 'widow', hi: 'विधवा / एकल नारी', mwr: 'विधवा / एकल लुगाई', en: 'Widow / Single Woman', tagText: 'Widow' },
    { id: 'disabled', hi: 'दिव्यांग कार्ड', mwr: 'दिव्यांग कार्ड', en: 'Divyang Card', tagText: 'Divyang Disabled' },
];

function ManualEntryScreen({ lang, onDone }) {
    const t = useT(lang);
    const baseKey = lang === 'mwr' ? 'mwr' : lang === 'hi' ? 'hi' : 'en';
    const [subStep, setSubStep] = useState(1); // 1 | 2 | 3
    const [name, setName] = useState('');
    const [address, setAddress] = useState('');
    const [ageGroup, setAgeGroup] = useState('');
    const [profession, setProfession] = useState('');
    const [selectedDocs, setSelectedDocs] = useState([]);
    const [error, setError] = useState('');

    // Voice input (STT) state
    const sttSupported = isSTTSupported();
    const [voiceLang, setVoiceLang] = useState(lang);
    const [listeningTarget, setListeningTarget] = useState(''); // '' | 'name' | 'address' | 'step2' | 'step3'
    const [interimTranscript, setInterimTranscript] = useState('');
    const stopRecRef = useRef(null);

    useEffect(() => {
        setVoiceLang(lang);
    }, [lang]);

    useEffect(() => () => {
        stopRecRef.current?.();
        stopSpeaking();
    }, []);

    const stopVoiceCapture = () => {
        stopRecRef.current?.();
        stopRecRef.current = null;
        setListeningTarget('');
        setInterimTranscript('');
    };

    const startVoiceFor = (target) => {
        if (listeningTarget === target) {
            stopVoiceCapture();
            return;
        }
        stopRecRef.current?.();
        setError('');
        setInterimTranscript('');
        setListeningTarget(target);

        stopRecRef.current = startListening({
            lang: voiceLang,
            onInterim: (txt) => setInterimTranscript(txt),
            onResult: async (spoken) => {
                setInterimTranscript('');
                if (target === 'name') {
                    const normalized = await normalizeSpokenForIntent(spoken, voiceLang);
                    const cleaned = cleanSpokenName(voiceLang === 'mwr' || voiceLang === 'hi' || voiceLang === 'en' ? spoken : normalized);
                    if (cleaned) setName(cleaned);
                } else if (target === 'address') {
                    const normalized = await normalizeSpokenForIntent(spoken, voiceLang);
                    const cleaned = cleanSpokenAddress(voiceLang === 'mwr' || voiceLang === 'hi' || voiceLang === 'en' ? spoken : normalized);
                    if (cleaned) setAddress(cleaned);
                } else if (target === 'step2') {
                    const normalized = await normalizeSpokenForIntent(spoken, voiceLang);
                    const parsed = parseSpokenStep2(normalized);
                    if (parsed.ageGroup) setAgeGroup(parsed.ageGroup);
                    if (parsed.profession) setProfession(parsed.profession);
                    if (!parsed.ageGroup && !parsed.profession) {
                        setError(lang === 'hi'
                            ? `"${spoken}" समझ नहीं आया — कृपया उम्र और काम साफ बोलें या चुनें।`
                            : `Could not match "${spoken}" — please speak age & profession or tap options.`);
                    }
                } else if (target === 'step3') {
                    const normalized = await normalizeSpokenForIntent(spoken, voiceLang);
                    const docIds = parseSpokenDocs(normalized);
                    if (docIds.length > 0) {
                        setSelectedDocs(prev => Array.from(new Set([...prev, ...docIds])));
                    } else {
                        setError(lang === 'hi'
                            ? `"${spoken}" में दस्तावेज़ नहीं मिले — कृपया कार्ड का नाम बोलें या चुनें।`
                            : `No document matched "${spoken}" — please speak card names or tap below.`);
                    }
                }
            },
            onError: (msg) => setError(msg),
            onEnd: () => {
                stopRecRef.current = null;
                setListeningTarget('');
                setInterimTranscript('');
            },
        });
    };

    const stepPromptAudio = useMemo(() => {
        if (lang === 'mwr') {
            if (subStep === 1) return 'पग एक। आपरो पूरो नाम अर पतो लिखो या माइक दबाने बोलो।';
            if (subStep === 2) return 'पग दो। आपरी उमर अर काम चुणो या बोलर बतावो।';
            return 'पग तीन। आपरे कनै कुण-सा कागज़ है, वे चुणो या बोलर बतावो।';
        }
        if (lang === 'hi') {
            if (subStep === 1) return 'कदम एक। कृपया अपना पूरा नाम और पता लिखें या माइक दबाकर बोलें।';
            if (subStep === 2) return 'कदम दो। कृपया अपनी उम्र और काम चुनें या बोलकर बताएं।';
            return 'कदम तीन। आपके पास कौन-कौन से कागज़ हैं, उन्हें चुनें या बोलकर बताएं।';
        }
        if (subStep === 1) return 'Step 1. Please enter or speak your full name and address.';
        if (subStep === 2) return 'Step 2. Please choose or speak your age group and profession.';
        return 'Step 3. Select or speak the documents you have.';
    }, [lang, subStep]);

    const toggleDoc = (id) => {
        setError('');
        setSelectedDocs(prev =>
            prev.includes(id) ? prev.filter(d => d !== id) : [...prev, id]
        );
    };

    const handleNext = () => {
        stopVoiceCapture();
        stopSpeaking();
        if (subStep === 1) {
            if (!name.trim() || !address.trim()) {
                setError(lang === 'hi' ? 'कृपया अपना नाम और पता दोनों भरें।' : 'Please enter both your name and address.');
                return;
            }
            setError('');
            setSubStep(2);
            return;
        }
        if (subStep === 2) {
            if (!ageGroup || !profession) {
                setError(lang === 'hi' ? 'कृपया उम्र वर्ग और काम दोनों चुनें।' : 'Please choose both your age group and profession.');
                return;
            }
            setError('');
            setSubStep(3);
            return;
        }
        if (subStep === 3) {
            if (selectedDocs.length === 0) {
                setError(lang === 'hi' ? 'कृपया कम से कम एक दस्तावेज़ चुनें।' : 'Please choose at least one document you have.');
                return;
            }
            const ageObj = AGE_GROUPS.find(a => a.id === ageGroup);
            const profObj = PROFESSIONS.find(p => p.id === profession);
            const docObjs = DOCUMENT_OPTIONS.filter(d => selectedDocs.includes(d.id));

            const profile = {
                name: name.trim(),
                age: ageObj?.age || '25',
                location: address.trim(),
                category: docObjs.map(d => d[baseKey]).join(' / '),
                work: profObj ? profObj[baseKey] : '',
            };
            const docKeywords = docObjs.map(d => d.tagText).join(' ');
            onDone(profile, docKeywords);
        }
    };

    const voiceLangOptions = useMemo(() => {
        const base = [
            { code: 'mwr', label: 'मारवाड़ी' },
            { code: 'hi', label: 'हिंदी' },
            { code: 'en', label: 'EN' },
        ];
        if (lang !== 'mwr' && lang !== 'hi' && lang !== 'en') {
            base.unshift({ code: lang, label: LANG_MAP[lang]?.native || lang });
        }
        return base;
    }, [lang]);

    return (
        <div className="step-enter min-h-[calc(100vh-64px)] px-4 py-8 max-w-md mx-auto flex flex-col items-center justify-center">
            <div className="w-full bg-white rounded-3xl border-2 border-[#1A1A1A] shadow-[6px_6px_0_#1A1A1A] p-6 sm:p-8">
                {/* Sub-step Indicator + Listen TTS + Voice Language Toggle */}
                <div className="flex items-center justify-between gap-2 mb-5">
                    <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold bg-[#F0D7FF] border border-[#1A1A1A] px-3 py-1 rounded-full text-[#1A1A1A]">
                            {lang === 'hi' ? `कदम ${subStep} / 3` : `Step ${subStep} of 3`}
                        </span>
                        <SpeakButton text={stepPromptAudio} lang={lang} />
                    </div>
                    {subStep > 1 && (
                        <button
                            type="button"
                            onClick={() => { stopVoiceCapture(); stopSpeaking(); setError(''); setSubStep(s => s - 1); }}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#0041CA] hover:underline"
                        >
                            <ICONS.ArrowLeft size={14} />
                            <span>{t.back}</span>
                        </button>
                    )}
                </div>

                {/* Compact Voice Language Switcher (when browser STT or BHASHINI ASR is supported) */}
                {sttSupported && (
                    <div className="flex items-center justify-between bg-[#FFFFEB] border border-[#1A1A1A] rounded-xl px-3 py-1.5 mb-4 text-[11px] font-bold">
                        <span className="text-[#4A4A43]">
                            {lang === 'hi' ? 'बोलकर लिखने की भाषा:' : 'Voice Language:'}
                        </span>
                        <div className="flex items-center gap-1 flex-wrap justify-end">
                            {voiceLangOptions.map(v => (
                                <button
                                    key={v.code}
                                    type="button"
                                    onClick={() => setVoiceLang(v.code)}
                                    className={`px-2 py-0.5 rounded-full border border-[#1A1A1A] transition-colors ${
                                        voiceLang === v.code ? 'bg-[#0041CA] text-white' : 'bg-white text-[#1A1A1A]'
                                    }`}
                                >
                                    {v.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {interimTranscript && (
                    <div className="mb-3 px-3 py-2 rounded-xl bg-[#F0D7FF] border border-[#1A1A1A] text-xs font-bold text-[#1A1A1A]">
                        {lang === 'hi' ? 'सुन रहे हैं: ' : 'Listening: '}“{interimTranscript}”
                    </div>
                )}

                {/* STEP 1: Name & Address */}
                {subStep === 1 && (
                    <div className="space-y-4">
                        <h2 className="text-xl font-extrabold text-[#1A1A1A]">
                            {t.step1Title}
                        </h2>
                        <div>
                            <label className="block font-mono text-[11px] font-bold text-[#4A4A43] uppercase mb-1.5">
                                {t.name}
                            </label>
                            <div className="flex items-center gap-2">
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => { setError(''); setName(e.target.value); }}
                                    placeholder={lang === 'hi' ? 'जैसे: रामलाल मीणा' : 'e.g. Ramlal Meena'}
                                    className="w-full text-sm font-bold text-[#1A1A1A] placeholder:text-[#8C8C80] placeholder:font-normal bg-[#FFFFEB] border-2 border-[#1A1A1A] focus:border-[#0041CA] rounded-xl px-3.5 py-2.5 outline-none"
                                />
                                {sttSupported && (
                                    <button
                                        type="button"
                                        onClick={() => startVoiceFor('name')}
                                        title={lang === 'hi' ? 'बोलकर नाम लिखें' : 'Speak Name'}
                                        className={`w-11 h-11 rounded-xl border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] flex items-center justify-center shrink-0 transition-colors ${
                                            listeningTarget === 'name'
                                                ? 'bg-red-500 text-white animate-pulse'
                                                : 'bg-[#FFA946] hover:bg-[#f89d34] text-[#1A1A1A]'
                                        }`}
                                    >
                                        <ICONS.Mic size={19} />
                                    </button>
                                )}
                            </div>
                        </div>
                        <div>
                            <label className="block font-mono text-[11px] font-bold text-[#4A4A43] uppercase mb-1.5">
                                {t.location}
                            </label>
                            <div className="flex items-center gap-2">
                                <input
                                    type="text"
                                    value={address}
                                    onChange={(e) => { setError(''); setAddress(e.target.value); }}
                                    placeholder={lang === 'hi' ? 'जैसे: सिरोही, राजस्थान' : 'e.g. Sirohi, Rajasthan'}
                                    className="w-full text-sm font-bold text-[#1A1A1A] placeholder:text-[#8C8C80] placeholder:font-normal bg-[#FFFFEB] border-2 border-[#1A1A1A] focus:border-[#0041CA] rounded-xl px-3.5 py-2.5 outline-none"
                                />
                                {sttSupported && (
                                    <button
                                        type="button"
                                        onClick={() => startVoiceFor('address')}
                                        title={lang === 'hi' ? 'बोलकर पता लिखें' : 'Speak Address'}
                                        className={`w-11 h-11 rounded-xl border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] flex items-center justify-center shrink-0 transition-colors ${
                                            listeningTarget === 'address'
                                                ? 'bg-red-500 text-white animate-pulse'
                                                : 'bg-[#FFA946] hover:bg-[#f89d34] text-[#1A1A1A]'
                                        }`}
                                    >
                                        <ICONS.Mic size={19} />
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* STEP 2: Age Group & Profession */}
                {subStep === 2 && (
                    <div className="space-y-5">
                        {sttSupported && (
                            <button
                                type="button"
                                onClick={() => startVoiceFor('step2')}
                                className={`w-full py-2.5 px-4 rounded-xl border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] text-xs font-extrabold flex items-center justify-center gap-2 transition-colors ${
                                    listeningTarget === 'step2'
                                        ? 'bg-red-500 text-white animate-pulse'
                                        : 'bg-[#FFA946] hover:bg-[#f89d34] text-[#1A1A1A]'
                                }`}
                            >
                                <ICONS.Mic size={16} />
                                <span>
                                    {listeningTarget === 'step2'
                                        ? (lang === 'hi' ? 'सुन रहे हैं... बोलें (जैसे: 25 साल किसान)' : 'Listening... (e.g. 25 years farmer)')
                                        : t.speakAgeWorkBtn}
                                </span>
                            </button>
                        )}
                        <div>
                            <h2 className="text-lg font-extrabold text-[#1A1A1A] mb-2.5">
                                {t.step2AgeTitle}
                            </h2>
                            <div className="grid grid-cols-2 gap-2.5">
                                {AGE_GROUPS.map((ag) => (
                                    <button
                                        key={ag.id}
                                        type="button"
                                        onClick={() => { setError(''); setAgeGroup(ag.id); }}
                                        className={`py-2.5 px-3 rounded-xl border-2 border-[#1A1A1A] text-xs font-extrabold transition-all text-center ${
                                            ageGroup === ag.id
                                                ? 'bg-[#0041CA] text-white shadow-[2px_2px_0_#1A1A1A]'
                                                : 'bg-[#FFFFEB] hover:bg-[#F0D7FF] text-[#1A1A1A]'
                                        }`}
                                    >
                                        {ag[baseKey]}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <h2 className="text-lg font-extrabold text-[#1A1A1A] mb-2.5">
                                {t.step2WorkTitle}
                            </h2>
                            <div className="grid grid-cols-1 gap-2">
                                {PROFESSIONS.map((prof) => (
                                    <button
                                        key={prof.id}
                                        type="button"
                                        onClick={() => { setError(''); setProfession(prof.id); }}
                                        className={`py-2.5 px-4 rounded-xl border-2 border-[#1A1A1A] text-sm font-bold transition-all flex items-center justify-between ${
                                            profession === prof.id
                                                ? 'bg-[#0041CA] text-white shadow-[2px_2px_0_#1A1A1A]'
                                                : 'bg-[#FFFFEB] hover:bg-[#F0D7FF] text-[#1A1A1A]'
                                        }`}
                                    >
                                        <span>{prof[baseKey]}</span>
                                        {profession === prof.id && <ICONS.Check size={16} />}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* STEP 3: Choose Documents You Have */}
                {subStep === 3 && (
                    <div>
                        <h2 className="text-xl font-extrabold text-[#1A1A1A] mb-1">
                            {t.step3DocsTitle}
                        </h2>
                        <p className="text-xs text-[#4A4A43] mb-3">
                            {t.step3DocsSub}
                        </p>
                        {sttSupported && (
                            <button
                                type="button"
                                onClick={() => startVoiceFor('step3')}
                                className={`w-full py-2.5 px-4 rounded-xl border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] text-xs font-extrabold flex items-center justify-center gap-2 mb-3.5 transition-colors ${
                                    listeningTarget === 'step3'
                                        ? 'bg-red-500 text-white animate-pulse'
                                        : 'bg-[#FFA946] hover:bg-[#f89d34] text-[#1A1A1A]'
                                }`}
                            >
                                <ICONS.Mic size={16} />
                                <span>
                                    {listeningTarget === 'step3'
                                        ? (lang === 'hi' ? 'सुन रहे हैं... (जैसे: आधार और राशन कार्ड)' : 'Listening... (e.g. Aadhaar and Ration card)')
                                        : t.speakDocsBtn}
                                </span>
                            </button>
                        )}
                        <div className="grid grid-cols-2 gap-2.5">
                            {DOCUMENT_OPTIONS.map((doc) => {
                                const active = selectedDocs.includes(doc.id);
                                return (
                                    <button
                                        key={doc.id}
                                        type="button"
                                        onClick={() => toggleDoc(doc.id)}
                                        className={`p-2.5 rounded-xl border-2 border-[#1A1A1A] text-xs font-bold transition-all flex items-center justify-between gap-1.5 text-left ${
                                            active
                                                ? 'bg-[#34D399] text-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A]'
                                                : 'bg-[#FFFFEB] hover:bg-[#F0D7FF] text-[#1A1A1A]'
                                        }`}
                                    >
                                        <span>{doc[baseKey]}</span>
                                        {active && <ICONS.Check size={14} className="shrink-0" />}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {error && (
                    <p role="alert" className="text-xs font-bold text-red-600 text-center mt-4">{error}</p>
                )}

                <button
                    type="button"
                    onClick={handleNext}
                    className="btn-retro btn-blue w-full py-3.5 text-sm sm:text-base mt-6"
                >
                    <span>
                        {subStep < 3
                            ? t.nextBtn
                            : t.seeSchemes}
                    </span>
                    <ICONS.ArrowRight size={18} />
                </button>
            </div>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════
// STEP 2: SIMPLE PROFILE CONFIRMATION
// ═══════════════════════════════════════════════════════════════
function ProfileScreen({ lang, persona, ocrResult, profileEdits, onSaveProfile, onUnlock }) {
    const t = useT(lang);
    const baseKey = lang === 'mwr' ? 'mwr' : lang === 'hi' ? 'hi' : 'en';
    const p = PERSONAS[persona];
    const [editing, setEditing] = useState(false);
    const [showRawText, setShowRawText] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const sttSupported = isSTTSupported();
    const [voiceLang, setVoiceLang] = useState(lang);
    const [listeningField, setListeningField] = useState('');
    const stopRecRef = useRef(null);

    useEffect(() => {
        setVoiceLang(lang);
    }, [lang]);

    useEffect(() => () => {
        stopRecRef.current?.();
        stopSpeaking();
    }, []);

    const baseProfile = ocrResult ? ocrResult.profile : {
        name: p.name[baseKey],
        age: p.age,
        location: p.location[baseKey],
        category: p.category[baseKey],
        work: p.work[baseKey],
    };

    const currentValues = useMemo(() => ({
        name: (profileEdits?.name ?? baseProfile.name) || '',
        age: (profileEdits?.age ?? baseProfile.age) || '',
        location: (profileEdits?.location ?? baseProfile.location) || '',
        category: (profileEdits?.category ?? baseProfile.category) || '',
        work: (profileEdits?.work ?? baseProfile.work) || '',
    }), [profileEdits, baseProfile.name, baseProfile.age, baseProfile.location, baseProfile.category, baseProfile.work]);

    const [draft, setDraft] = useState(currentValues);

    useEffect(() => {
        setDraft(currentValues);
    }, [currentValues]);

    const getTrimmedDraft = () => ({
        name: draft.name.trim(),
        age: draft.age.trim(),
        location: draft.location.trim(),
        category: draft.category.trim(),
        work: draft.work.trim(),
    });

    const hasMissingFields = !draft.name.trim() || !draft.age.trim() || !draft.location.trim() || !draft.category.trim() || !draft.work.trim();

    const handleToggleEdit = () => {
        if (editing) {
            const trimmed = getTrimmedDraft();
            if (!trimmed.name || !trimmed.age || !trimmed.location || !trimmed.category || !trimmed.work) {
                setErrorMsg(lang === 'hi' ? 'कृपया सभी खाली जानकारी भरें।' : 'Please fill in all missing details.');
                return;
            }
            setErrorMsg('');
            onSaveProfile(trimmed);
            setEditing(false);
        } else {
            setDraft(currentValues);
            setErrorMsg('');
            setEditing(true);
        }
    };

    const handleContinue = () => {
        stopRecRef.current?.();
        stopSpeaking();
        const trimmed = getTrimmedDraft();
        if (!trimmed.name || !trimmed.age || !trimmed.location || !trimmed.category || !trimmed.work) {
            setErrorMsg(lang === 'hi' ? 'आगे बढ़ने से पहले कृपया सभी खाली जानकारी भरें।' : 'Please fill in all missing details before continuing.');
            return;
        }
        setErrorMsg('');
        onSaveProfile(trimmed);
        setEditing(false);
        onUnlock();
    };

    const startFieldMic = (key) => {
        if (listeningField === key) {
            stopRecRef.current?.();
            stopRecRef.current = null;
            setListeningField('');
            return;
        }
        stopRecRef.current?.();
        setErrorMsg('');
        setListeningField(key);
        stopRecRef.current = startListening({
            lang: voiceLang,
            onResult: (spoken) => {
                let value = spoken;
                if (key === 'name') value = cleanSpokenName(spoken);
                else if (key === 'location') value = cleanSpokenAddress(spoken);
                else if (key === 'age') {
                    const num = spoken.match(/\b(\d{1,3})\b/);
                    value = num ? num[1] : spoken.replace(/[^\d]/g, '');
                }
                if (value) {
                    setDraft(prev => ({ ...prev, [key]: value }));
                }
            },
            onError: (msg) => setErrorMsg(msg),
            onEnd: () => {
                stopRecRef.current = null;
                setListeningField('');
            },
        });
    };

    const profileSummaryAudio = useMemo(() => {
        if (hasMissingFields) {
            if (lang === 'mwr') return 'पीळा डिब्बा में खाली जाणकारी लिखो या माइक दबाने बोलो।';
            return lang === 'hi'
                ? 'कृपया पीले डिब्बे में दी गई खाली जानकारी लिखें या माइक दबाकर बोलें।'
                : 'Please fill in or speak the highlighted missing details.';
        }
        if (lang === 'mwr') {
            return `आपरी जाणकारी। नाम: ${draft.name}। उमर: ${draft.age} साल। गाँव: ${draft.location}। वरग: ${draft.category}। काम: ${draft.work}। सब ठीक है तो म्हारी योजनावां देखो दबावो।`;
        }
        return lang === 'hi'
            ? `आपकी जानकारी। नाम: ${draft.name}। उम्र: ${draft.age} साल। पता: ${draft.location}। वर्ग: ${draft.category}। काम: ${draft.work}। सब सही हो तो मेरी योजनाएं देखें दबाएं।`
            : `Your details. Name: ${draft.name}. Age: ${draft.age}. Address: ${draft.location}. Category: ${draft.category}. Work: ${draft.work}. Tap See My Schemes to continue.`;
    }, [hasMissingFields, lang, draft.name, draft.age, draft.location, draft.category, draft.work]);

    const quickChoices = {
        category: lang === 'mwr'
            ? ['BPL / गरीब परिवार', 'SC / ST', 'OBC', 'सामान्य / EWS', 'विधवा / एकल लुगाई']
            : lang === 'hi'
                ? ['BPL / गरीब परिवार', 'SC / ST', 'OBC', 'सामान्य / EWS', 'विधवा / एकल महिला']
                : ['BPL', 'SC / ST', 'OBC', 'General / EWS', 'Widow / Single Woman'],
        work: lang === 'mwr'
            ? ['किसान / खेतीबाड़ी', 'मजदूर / दिहाड़ी', 'छात्र / पढ़ाई', 'दुकान / धंधो', 'गृहणी']
            : lang === 'hi'
                ? ['किसान / खेती', 'मज़दूर / श्रमिक', 'छात्र / पढ़ाई', 'दुकान / व्यापार', 'गृहणी']
                : ['Farmer', 'Daily Wage Worker', 'Student', 'Small Business', 'Homemaker'],
    };

    const placeholders = {
        name: lang === 'mwr' ? 'आपरो पूरो नाम लिखो' : lang === 'hi' ? 'अपना पूरा नाम लिखें' : 'Enter your full name',
        age: lang === 'mwr' ? 'आपरी उमर लिखो (ज्यूं: 22)' : lang === 'hi' ? 'अपनी उम्र लिखें (जैसे: 22)' : 'Enter your age (e.g. 22)',
        location: lang === 'mwr' ? 'गाँव / शहर लिखो (ज्यूं: सिरोही, राजस्थान)' : lang === 'hi' ? 'गाँव / शहर व राज्य लिखें (जैसे: जयपुर, राजस्थान)' : 'Village / City & State (e.g. Jaipur, Rajasthan)',
        category: lang === 'mwr' ? 'आपरो वरग चुणो या लिखो' : lang === 'hi' ? 'अपना वर्ग चुनें या लिखें' : 'Select or type category',
        work: lang === 'mwr' ? 'आपरो काम चुणो या लिखो' : lang === 'hi' ? 'अपना काम चुनें या लिखें' : 'Select or type work',
    };

    const rows = [
        { key: 'name', label: t.name, value: currentValues.name, icon: <ICONS.User size={18} /> },
        { key: 'age', label: t.age, value: currentValues.age, icon: <ICONS.UserHeart size={18} /> },
        { key: 'location', label: t.location, value: currentValues.location, icon: <ICONS.MapPin size={18} /> },
        { key: 'category', label: t.category, value: currentValues.category, icon: <ICONS.Clipboard size={18} /> },
        { key: 'work', label: t.work, value: currentValues.work, icon: <ICONS.Wheat size={18} /> },
    ];

    return (
        <div className="step-enter min-h-[calc(100vh-64px)] px-4 py-8 max-w-md mx-auto flex flex-col items-center justify-center">
            <div className="w-full bg-white rounded-3xl border-2 border-[#1A1A1A] shadow-[6px_6px_0_#1A1A1A] p-6 sm:p-8 relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1.5 flex">
                    <div className="flex-1 bg-[#FFA946]" />
                    <div className="flex-1 bg-white" />
                    <div className="flex-1 bg-[#34D399]" />
                </div>

                <div className="flex items-start justify-between gap-2 mb-4 mt-1">
                    <div>
                        <h2 className="text-xl font-extrabold text-[#1A1A1A]">{t.profileHeader}</h2>
                        <p className="text-xs text-[#4A4A43] mt-0.5">
                            {hasMissingFields
                                ? (lang === 'hi' ? 'जो जानकारी नहीं मिली, कृपया उसे भरें' : 'Please fill in the missing details below')
                                : t.profileSub}
                        </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <SpeakButton compact text={profileSummaryAudio} lang={lang} />
                        <button type="button" onClick={handleToggleEdit}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#1A1A1A] bg-[#F6F6E0] hover:bg-[#FFA946] border border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] px-3 py-1.5 rounded-full transition-colors shrink-0">
                            <ICONS.Edit3 size={13} />
                            <span>{editing ? t.save : t.edit}</span>
                        </button>
                    </div>
                </div>

                {sttSupported && (editing || hasMissingFields) && (
                    <div className="flex items-center justify-between bg-[#FFFFEB] border border-[#1A1A1A] rounded-xl px-3 py-1.5 mb-4 text-[11px] font-bold">
                        <span className="text-[#4A4A43]">
                            {lang === 'hi' ? 'बोलकर लिखने की भाषा:' : 'Voice Language:'}
                        </span>
                        <div className="flex items-center gap-1 flex-wrap justify-end">
                            {[
                                ...(lang !== 'mwr' && lang !== 'hi' && lang !== 'en' ? [{ code: lang, label: LANG_MAP[lang]?.native || lang }] : []),
                                { code: 'mwr', label: 'मारवाड़ी' },
                                { code: 'hi', label: 'हिंदी' },
                                { code: 'en', label: 'EN' },
                            ].map(v => (
                                <button key={v.code} type="button" onClick={() => setVoiceLang(v.code)}
                                    className={`px-2 py-0.5 rounded-full border border-[#1A1A1A] transition-colors ${
                                        voiceLang === v.code ? 'bg-[#0041CA] text-white' : 'bg-white text-[#1A1A1A]'
                                    }`}>
                                    {v.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <div className="space-y-3 mb-5">
                    {rows.map((r) => {
                        const isOriginallyMissing = !baseProfile[r.key]?.trim() && !profileEdits?.[r.key]?.trim();
                        const showInput = editing || isOriginallyMissing || !r.value.trim();
                        const isEmptyNow = !draft[r.key].trim();

                        return (
                            <div key={r.key} className={`p-3.5 rounded-2xl border ${isEmptyNow ? 'bg-[#FFF7E6] border-2 border-[#FFA946]' : 'bg-[#FFFFEB] border-[#1A1A1A]'}`}>
                                <div className="flex items-center gap-3.5">
                                    <div className="w-10 h-10 rounded-xl bg-white border border-[#1A1A1A] shadow-[1.5px_1.5px_0_#1A1A1A] flex items-center justify-center text-[#1A1A1A] shrink-0">
                                        {r.icon}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[10px] font-bold text-[#8C8C80] uppercase">{r.label}</span>
                                            {ocrResult && !isOriginallyMissing && !showInput && (
                                                <span className="text-[10px] font-bold text-[#034F46] bg-[#34D399]/30 border border-[#1A1A1A] rounded-full px-2 py-0.5">
                                                    {lang === 'hi' ? 'फोटो से मिला' : 'From Photo'}
                                                </span>
                                            )}
                                            {isEmptyNow && (
                                                <span className="text-[10px] font-bold text-[#B45309]">
                                                    {lang === 'hi' ? 'भरना ज़रूरी है' : 'Required'}
                                                </span>
                                            )}
                                        </div>
                                        {showInput ? (
                                            <div className="flex items-center gap-1.5 mt-1">
                                                <input
                                                    type={r.key === 'age' ? 'number' : 'text'}
                                                    inputMode={r.key === 'age' ? 'numeric' : undefined}
                                                    min={r.key === 'age' ? 1 : undefined}
                                                    max={r.key === 'age' ? 115 : undefined}
                                                    value={draft[r.key]}
                                                    placeholder={placeholders[r.key]}
                                                    onChange={(e) => {
                                                        setErrorMsg('');
                                                        setDraft(prev => ({ ...prev, [r.key]: e.target.value }));
                                                    }}
                                                    className="w-full text-sm font-bold text-[#1A1A1A] placeholder:text-[#8C8C80] placeholder:font-normal bg-white border-2 border-[#0041CA] rounded-lg px-2.5 py-1.5 outline-none"
                                                />
                                                {sttSupported && (
                                                    <button
                                                        type="button"
                                                        onClick={() => startFieldMic(r.key)}
                                                        title={lang === 'hi' ? 'बोलकर लिखें' : 'Speak'}
                                                        className={`w-9 h-9 rounded-lg border-2 border-[#1A1A1A] flex items-center justify-center shrink-0 transition-colors ${
                                                            listeningField === r.key
                                                                ? 'bg-red-500 text-white animate-pulse'
                                                                : 'bg-[#FFA946] hover:bg-[#f89d34] text-[#1A1A1A]'
                                                        }`}
                                                    >
                                                        <ICONS.Mic size={16} />
                                                    </button>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="text-sm font-bold text-[#1A1A1A] break-words mt-0.5">{r.value}</div>
                                        )}
                                    </div>
                                </div>

                                {showInput && quickChoices[r.key] && (
                                    <div className="flex flex-wrap gap-1.5 mt-2.5 pl-13">
                                        {quickChoices[r.key].map((opt) => (
                                            <button
                                                key={opt}
                                                type="button"
                                                onClick={() => {
                                                    setErrorMsg('');
                                                    setDraft(prev => ({ ...prev, [r.key]: opt }));
                                                }}
                                                className={`text-[11px] font-bold px-2.5 py-1 rounded-full border border-[#1A1A1A] transition-colors ${
                                                    draft[r.key] === opt
                                                        ? 'bg-[#0041CA] text-white'
                                                        : 'bg-white hover:bg-[#F0D7FF] text-[#1A1A1A]'
                                                }`}
                                            >
                                                {opt}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                {ocrResult && (
                    <div className="mb-4">
                        {!ocrResult.hasReadableText && (
                            <p className="text-xs font-bold text-amber-700 bg-[#FFF3D6] border border-[#1A1A1A] rounded-xl px-3 py-2 mb-2 text-center">
                                {lang === 'hi' ? 'फोटो में साफ अक्षर नहीं मिले — कृपया नीचे अपनी जानकारी भरें।' : 'No clear text found in photo — please enter your details above.'}
                            </p>
                        )}
                        {ocrResult.rawText && (
                            <div className="text-center">
                                <button type="button" onClick={() => setShowRawText(s => !s)}
                                    className="text-[11px] font-mono font-bold text-[#0041CA] underline">
                                    {showRawText
                                        ? (lang === 'hi' ? 'पढ़ा गया टेक्स्ट छुपाएं' : 'Hide extracted OCR text')
                                        : (lang === 'hi' ? 'फोटो से पढ़ा गया टेक्स्ट देखें' : 'View extracted OCR text')}
                                </button>
                                {showRawText && (
                                    <pre className="mt-2 p-3 rounded-xl bg-[#FFFFEB] border border-[#1A1A1A] text-[11px] text-left text-[#4A4A43] whitespace-pre-wrap max-h-32 overflow-y-auto font-mono">
                                        {ocrResult.rawText}
                                    </pre>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {errorMsg && (
                    <p role="alert" className="text-xs font-bold text-red-600 text-center mb-4">{errorMsg}</p>
                )}

                <button type="button" onClick={handleContinue} className="btn-retro btn-blue w-full py-4 text-sm sm:text-base">
                    <span>{t.seeSchemes}</span>
                    <ICONS.ArrowRight size={18} />
                </button>
            </div>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════
// STEP 3: CLEAN ENTITLEMENT RESULTS & ACTION MODAL
// ═══════════════════════════════════════════════════════════════
function getSchemeSubcategory(scheme) {
    const tags = scheme.tags || [];
    if (scheme.type === 'health' || tags.includes('health')) return 'health';
    if (tags.some(t => ['student', 'school', 'youth', 'child', 'skill', 'sports', 'science', 'education'].includes(t))) return 'education';
    if (tags.some(t => ['farmer', 'agriculture', 'dairy', 'worker', 'artisan', 'business', 'startup', 'senior', 'widow', 'bpl', 'shg'].includes(t))) return 'cash';
    return 'essentials';
}

function DashboardScreen({ lang, persona, ocrResult, profileEdits, onStartOver }) {
    const t = useT(lang);
    const schemeBaseKey = lang === 'hi' || lang === 'mwr' ? 'hi' : 'en';
    const p = PERSONAS[persona];
    const [activeCategory, setActiveCategory] = useState('education');
    const [visibleCount, setVisibleCount] = useState(10);
    const [modalScheme, setModalScheme] = useState(null);
    const [translatedSchemes, setTranslatedSchemes] = useState({});
    const closeBtnRef = useRef(null);

    useEffect(() => {
        if (!modalScheme) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setModalScheme(null);
        };
        document.addEventListener('keydown', onKeyDown);
        closeBtnRef.current?.focus();
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [modalScheme]);

    const matchedSchemes = useMemo(() => {
        const ids = (ocrResult || profileEdits)
            ? matchSchemesFromProfile(profileEdits || ocrResult?.profile || {}, ocrResult?.rawText || '')
            : p.schemeIds;
        return ids.map(id => SCHEMES_DB[id]).filter(Boolean);
    }, [ocrResult, profileEdits, p.schemeIds]);

    const categorized = useMemo(() => {
        const groups = { education: [], cash: [], health: [], essentials: [] };
        for (const s of matchedSchemes) {
            groups[getSchemeSubcategory(s)].push(s);
        }
        return groups;
    }, [matchedSchemes]);

    const tabs = useMemo(() => [
        { key: 'education', label: t.filterEducation, count: categorized.education.length },
        { key: 'cash', label: t.filterCash, count: categorized.cash.length },
        { key: 'health', label: t.filterHealth, count: categorized.health.length },
        { key: 'essentials', label: t.filterEssentials, count: categorized.essentials.length },
    ].filter(tab => tab.count > 0), [categorized, t.filterEducation, t.filterCash, t.filterHealth, t.filterEssentials]);

    useEffect(() => {
        if (tabs.length > 0 && !tabs.some(tab => tab.key === activeCategory)) {
            setActiveCategory(tabs[0].key);
            setVisibleCount(10);
        }
    }, [tabs, activeCategory]);

    const currentCategorySchemes = useMemo(
        () => categorized[activeCategory] || [],
        [categorized, activeCategory]
    );
    const visibleSchemes = useMemo(
        () => currentCategorySchemes.slice(0, visibleCount),
        [currentCategorySchemes, visibleCount]
    );
    const remainingCount = Math.max(0, currentCategorySchemes.length - visibleSchemes.length);

    const totalAnnual = useMemo(() =>
        matchedSchemes.reduce((sum, s) => sum + s.benefitAmountAnnual, 0),
    [matchedSchemes]);

    const animatedTotal = useCountUp(totalAnnual, 1000);

    // Live zero-key translation for scheme cards + modal docs (mwr uses high-accuracy hi->mwr; others use sourcePref)
    useEffect(() => {
        if (lang === 'hi' || lang === 'en') return undefined;
        let cancelled = false;
        const missing = visibleSchemes.filter((s) => !translatedSchemes[`${lang}:${s.id}`]);
        const targetModal = modalScheme && !translatedSchemes[`${lang}:${modalScheme.id}`]?.docs ? modalScheme : null;
        if (missing.length === 0 && !targetModal) return undefined;

        const srcLang = LANG_MAP[lang]?.sourcePref || 'hi';
        const useHiSource = srcLang === 'hi';
        const textsToTranslate = [];
        for (const s of missing) {
            textsToTranslate.push(
                useHiSource ? s.nameHi : s.nameEn,
                useHiSource ? s.benefitDisplay.hi : s.benefitDisplay.en,
                useHiSource ? s.reason.hi : s.reason.en
            );
        }
        const modalDocsStart = textsToTranslate.length;
        if (targetModal) {
            const modalSrcDocs = useHiSource ? targetModal.docs.hi : targetModal.docs.en;
            for (const doc of modalSrcDocs) textsToTranslate.push(doc);
        }

        translateTexts(textsToTranslate, srcLang, lang)
            .then((out) => {
                if (cancelled) return;
                setTranslatedSchemes((prev) => {
                    const next = { ...prev };
                    missing.forEach((s, idx) => {
                        const key = `${lang}:${s.id}`;
                        const existing = next[key] || {};
                        next[key] = {
                            ...existing,
                            name: out[idx * 3] || (useHiSource ? s.nameHi : s.nameEn),
                            benefit: out[idx * 3 + 1] || (useHiSource ? s.benefitDisplay.hi : s.benefitDisplay.en),
                            reason: out[idx * 3 + 2] || (useHiSource ? s.reason.hi : s.reason.en),
                        };
                    });
                    if (targetModal) {
                        const key = `${lang}:${targetModal.id}`;
                        const existing = next[key] || {};
                        const modalSrcDocs = useHiSource ? targetModal.docs.hi : targetModal.docs.en;
                        next[key] = {
                            ...existing,
                            docs: modalSrcDocs.map((d, i) => out[modalDocsStart + i] || d),
                        };
                    }
                    return next;
                });
            })
            .catch(() => {
                // Keep readable fallback on transient translation errors
            });

        return () => { cancelled = true; };
    }, [lang, visibleSchemes, modalScheme, translatedSchemes]);

    return (
        <div className="step-enter min-h-[calc(100vh-64px)] px-4 py-8 pb-16 max-w-3xl mx-auto">
            {/* Hero Summary Banner */}
            <div className="bg-white border-2 border-[#1A1A1A] shadow-[6px_6px_0_#1A1A1A] rounded-3xl p-6 sm:p-8 mb-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="font-mono text-xs font-bold text-[#4A4A43] uppercase">{t.totalBenefit}</span>
                    <span className="text-xs font-extrabold bg-[#34D399] text-[#1A1A1A] border border-[#1A1A1A] shadow-[1.5px_1.5px_0_#1A1A1A] px-3 py-1 rounded-full">
                        {matchedSchemes.length} {t.schemesFound}
                    </span>
                </div>
                <div className="flex items-baseline gap-2">
                    <span className="font-serif italic text-5xl sm:text-6xl text-[#1A1A1A] tracking-tight tabular-nums">
                        ₹{animatedTotal.toLocaleString()}
                    </span>
                    <span className="text-sm font-bold text-[#8C8C80]">{t.perYear}</span>
                </div>
            </div>

            {/* 4 Subcategory Tabs (No "All" Tab, No Horizontal Scroll) */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 mb-4">
                {tabs.map(tab => (
                    <button key={tab.key} onClick={() => { setActiveCategory(tab.key); setVisibleCount(10); }}
                        className={`px-3.5 py-2 rounded-full text-xs font-bold border-2 border-[#1A1A1A] transition-all flex items-center justify-between sm:justify-start gap-1.5 ${
                            activeCategory === tab.key
                                ? 'bg-[#0041CA] text-white shadow-[2px_2px_0_#1A1A1A]'
                                : 'bg-white text-[#1A1A1A] hover:bg-[#F6F6E0]'
                        }`}>
                        <span className="truncate">{tab.label}</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                            activeCategory === tab.key ? 'bg-white/20 text-white' : 'bg-[#F0D7FF] text-[#1A1A1A]'
                        }`}>
                            {tab.count}
                        </span>
                    </button>
                ))}
            </div>

            <div className="text-xs font-mono font-bold text-[#4A4A43] mb-4">
                {t.showingOf} {visibleSchemes.length} / {currentCategorySchemes.length}
            </div>

            {/* Clean Scheme Cards Grid (10 per page) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                {visibleSchemes.map((scheme) => {
                    const SchemeIcon = ICONS[scheme.iconKey] || ICONS.Clipboard;
                    const trItem = translatedSchemes[`${lang}:${scheme.id}`];
                    const schemeName = trItem?.name || (schemeBaseKey === 'hi' ? scheme.nameHi : scheme.nameEn);
                    const schemeBenefit = trItem?.benefit || scheme.benefitDisplay[schemeBaseKey];
                    const schemeReason = trItem?.reason || scheme.reason[schemeBaseKey];
                    return (
                        <div key={scheme.id} className="pr-card justify-between">
                            <div>
                                <div className="flex items-start justify-between gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-xl bg-[#F0D7FF] border border-[#1A1A1A] shadow-[1.5px_1.5px_0_#1A1A1A] text-[#1A1A1A] flex items-center justify-center shrink-0">
                                        <SchemeIcon size={20} />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <h3 className="font-extrabold text-[#1A1A1A] text-base leading-snug">
                                            {schemeName}
                                        </h3>
                                        <div className="font-serif italic text-lg text-[#0041CA] mt-0.5">
                                            {schemeBenefit}
                                        </div>
                                    </div>
                                    <SpeakButton
                                        compact
                                        lang={lang}
                                        text={`${schemeName}. ${schemeBenefit}. ${schemeReason}`}
                                    />
                                </div>

                                <p className="text-xs text-[#4A4A43] leading-relaxed mb-4 font-body">
                                    {schemeReason}
                                </p>
                            </div>

                            <button onClick={() => setModalScheme(scheme)}
                                className="btn-retro btn-white w-full py-2.5 text-xs">
                                <span>{t.applyBtn}</span>
                                <ICONS.ArrowRight size={14} />
                            </button>
                        </div>
                    );
                })}
            </div>

            {/* View More Button (+10 per click) */}
            {remainingCount > 0 && (
                <div className="text-center mb-8">
                    <button type="button" onClick={() => setVisibleCount(c => c + 10)}
                        className="btn-retro btn-white text-sm py-3 px-7">
                        <span>{t.viewMore} (+{Math.min(10, remainingCount)})</span>
                    </button>
                </div>
            )}

            {/* Start New Search */}
            <div className="text-center">
                <button onClick={onStartOver} className="btn-retro btn-lav text-sm py-3 px-7">
                    <ICONS.Home size={16} />
                    <span>{t.startNew}</span>
                </button>
            </div>

            {/* Focused Application Modal (portaled to body so page transform never shifts fixed centering) */}
            {modalScheme && (() => {
                const trModal = translatedSchemes[`${lang}:${modalScheme.id}`];
                const modalName = trModal?.name || (schemeBaseKey === 'hi' ? modalScheme.nameHi : modalScheme.nameEn);
                const modalBenefit = trModal?.benefit || modalScheme.benefitDisplay[schemeBaseKey];
                const modalReason = trModal?.reason || modalScheme.reason[schemeBaseKey];
                const modalDocs = trModal?.docs || modalScheme.docs[schemeBaseKey];
                return createPortal(
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
                        <div className="absolute inset-0 bg-[#1A1A1A]/60 backdrop-blur-sm" onClick={() => setModalScheme(null)} />
                        <div className="relative bg-[#FFFFEB] border-2 border-[#1A1A1A] rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 shadow-[7px_7px_0_#1A1A1A] modal-enter z-10" role="dialog" aria-modal="true">
                            <button ref={closeBtnRef} onClick={() => setModalScheme(null)} aria-label="Close"
                                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white border-2 border-[#1A1A1A] shadow-[2px_2px_0_#1A1A1A] hover:bg-[#FFA946] flex items-center justify-center text-[#1A1A1A]">
                                <ICONS.X size={15} />
                            </button>

                            <h3 className="font-extrabold text-lg text-[#1A1A1A] pr-8 mb-1">
                                {modalName}
                            </h3>
                            <div className="flex items-center justify-between gap-2 mb-5">
                                <div className="font-serif italic text-xl text-[#0041CA]">
                                    {modalBenefit}
                                </div>
                                <SpeakButton
                                    lang={lang}
                                    text={
                                        schemeBaseKey === 'hi'
                                            ? `${modalName}। लाभ: ${modalBenefit}। ${modalReason}। जरूरी कागज़: ${modalDocs.join(', ')}`
                                            : `${modalName}. ${modalBenefit}. ${modalReason}. Documents needed: ${modalDocs.join(', ')}`
                                    }
                                />
                            </div>

                            <div className="bg-white border-2 border-[#1A1A1A] shadow-[3px_3px_0_#1A1A1A] rounded-2xl p-4 mb-5">
                                <p className="font-mono text-[11px] font-bold text-[#8C8C80] uppercase mb-2.5">{t.docsNeeded}</p>
                                <div className="space-y-2">
                                    {modalDocs.map((doc, i) => (
                                        <div key={i} className="flex items-center gap-2 text-sm font-bold text-[#1A1A1A]">
                                            <span className="w-5 h-5 rounded-full bg-[#34D399] border border-[#1A1A1A] text-[#1A1A1A] flex items-center justify-center shrink-0">
                                                <ICONS.Check size={12} />
                                            </span>
                                            <span>{doc}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-2.5">
                                <a href={modalScheme.url} target="_blank" rel="noopener noreferrer"
                                    className="btn-retro btn-blue w-full py-3.5 text-sm">
                                    <span>{t.openPortal}</span>
                                    <ICONS.ExternalLink size={15} />
                                </a>

                                <button
                                    type="button"
                                    onClick={() => {
                                        const intro = schemeBaseKey === 'hi'
                                            ? `योजना की जानकारी — ${modalName}: ${modalBenefit}\nआवेदन पोर्टल: ${modalScheme.url}`
                                            : `Scheme Info — ${modalName}: ${modalBenefit}\nOfficial Portal: ${modalScheme.url}`;
                                        window.open(`https://wa.me/?text=${encodeURIComponent(intro)}`, '_blank');
                                    }}
                                    className="btn-retro btn-white w-full py-3 text-sm text-[#034F46]">
                                    <ICONS.Share2 size={15} />
                                    <span>{t.shareWhatsApp}</span>
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                );
            })()}
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════
// APP ROUTER (STEP-BY-STEP FLOW)
// ═══════════════════════════════════════════════════════════════
function App() {
    const [screen, setScreen] = useState('landing'); // landing | scan | voice | profile | dashboard
    const [lang, setLang] = useState(() => {
        try {
            const saved = localStorage.getItem('yojanasetu_lang');
            return saved && LANG_MAP[saved] ? saved : 'hi';
        } catch {
            return 'hi';
        }
    });
    const [persona] = useState('farmer');
    const [entryMode, setEntryMode] = useState('scan'); // scan | manual
    const [ocrResult, setOcrResult] = useState(null);
    const [profileEdits, setProfileEdits] = useState(null);
    const [langModalOpen, setLangModalOpen] = useState(false);
    const [translatedUiMap, setTranslatedUiMap] = useState({});
    const [translatingUi, setTranslatingUi] = useState(false);

    useEffect(() => {
        document.documentElement.lang = lang === 'mwr' ? 'hi' : lang;
        try {
            localStorage.setItem('yojanasetu_lang', lang);
        } catch (e) {
            void e;
        }
    }, [lang]);

    // Zero-key automatic UI translation for regional languages (Marwari, Hindi, and English are already 100% native!)
    useEffect(() => {
        if (lang === 'mwr' || lang === 'hi' || lang === 'en' || translatedUiMap[lang]) {
            return undefined;
        }
        let cancelled = false;
        setTranslatingUi(true);
        const srcLang = LANG_MAP[lang]?.sourcePref || 'en';
        const srcDict = STRINGS[srcLang] || STRINGS.en;
        const keys = Object.keys(srcDict);
        const values = keys.map(k => srcDict[k]);

        translateTexts(values, srcLang, lang)
            .then((translatedArr) => {
                if (cancelled) return;
                const mapped = {};
                keys.forEach((k, i) => {
                    mapped[k] = translatedArr[i] || srcDict[k];
                });
                setTranslatedUiMap(prev => ({ ...prev, [lang]: mapped }));
            })
            .catch(() => {
                // Keep clean baseline if offline
            })
            .finally(() => {
                if (!cancelled) setTranslatingUi(false);
            });

        return () => { cancelled = true; };
    }, [lang, translatedUiMap]);

    const activeStrings = useMemo(() => {
        if (lang === 'mwr') return STRINGS.mwr;
        if (lang === 'hi') return STRINGS.hi;
        if (lang === 'en') return STRINGS.en;
        return translatedUiMap[lang] || STRINGS.en;
    }, [lang, translatedUiMap]);

    const stepMap = {
        landing: 0,
        scan: 1,
        voice: 1,
        profile: 2,
        dashboard: 3,
    };

    const handleBack = useCallback(() => {
        const backMap = {
            scan: 'landing',
            voice: 'landing',
            profile: 'landing',
            dashboard: entryMode === 'manual' ? 'voice' : 'profile',
        };
        setScreen(backMap[screen] || 'landing');
    }, [screen, entryMode]);

    return (
        <StringsContext.Provider value={activeStrings}>
            <div className="min-h-screen bg-[#FFFFEB] text-[#1A1A1A]">
                <Header
                    lang={lang}
                    setLang={setLang}
                    stepNumber={stepMap[screen]}
                    onBack={handleBack}
                    onHome={() => setScreen('landing')}
                    onOpenLanguages={() => setLangModalOpen(true)}
                />

                {translatingUi && (
                    <div className="bg-[#F0D7FF] border-b border-[#1A1A1A] px-4 py-1 text-center text-[11px] font-bold">
                        Translating to {LANG_MAP[lang]?.native}...
                    </div>
                )}

                <main>
                    {screen === 'landing' && (
                        <LandingScreen
                            lang={lang}
                            onScan={() => { setEntryMode('scan'); setOcrResult(null); setProfileEdits(null); setScreen('scan'); }}
                            onVoice={() => { setEntryMode('manual'); setOcrResult(null); setProfileEdits(null); setScreen('voice'); }}
                        />
                    )}
                    {screen === 'scan' && (
                        <ScanScreen
                            lang={lang}
                            onDone={(parsed) => {
                                setOcrResult(parsed || null);
                                setProfileEdits(null);
                                setScreen('profile');
                            }}
                        />
                    )}
                    {screen === 'voice' && (
                        <ManualEntryScreen
                            lang={lang}
                            onDone={(manualProfile, docKeywords) => {
                                setOcrResult({ rawText: docKeywords || '', hasReadableText: true, profile: manualProfile, schemeIds: [] });
                                setProfileEdits(manualProfile);
                                setScreen('dashboard');
                            }}
                        />
                    )}
                    {screen === 'profile' && (
                        <ProfileScreen
                            lang={lang}
                            persona={persona}
                            ocrResult={ocrResult}
                            profileEdits={profileEdits}
                            onSaveProfile={setProfileEdits}
                            onUnlock={() => setScreen('dashboard')}
                        />
                    )}
                    {screen === 'dashboard' && (
                        <DashboardScreen
                            lang={lang}
                            persona={persona}
                            ocrResult={ocrResult}
                            profileEdits={profileEdits}
                            onStartOver={() => { setOcrResult(null); setProfileEdits(null); setScreen('landing'); }}
                        />
                    )}
                </main>

                <LanguageModal
                    open={langModalOpen}
                    onClose={() => setLangModalOpen(false)}
                    lang={lang}
                    setLang={setLang}
                />
            </div>
        </StringsContext.Provider>
    );
}

export default App;
