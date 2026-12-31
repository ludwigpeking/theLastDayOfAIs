// The game in eight languages. The code and the data are written in English; this module translates what reaches the
// screen. A text is looked up whole; failing that, it is matched against the templates of the catalog
// ("{0} declares war on {1}"), and the parts that fill the slots, often a country's name or a sentence of their own, are
// translated in turn. The page is translated as it is drawn: every text, and every title, placeholder and alt, that the
// code puts into it. Text drawn on a canvas asks translateText itself.
//
// The tables are lang/<code>.json: { "English text": "translation" }, made by tools/i18n-extract.mjs and translation.

export const LANGUAGES = [
    { code: 'en', name: 'English' },
    { code: 'zh', name: '中文' },
    { code: 'es', name: 'Español' },
    { code: 'ja', name: '日本語' },
    { code: 'ko', name: '한국어' },
    { code: 'fr', name: 'Français' },
    { code: 'de', name: 'Deutsch' },
    { code: 'ru', name: 'Русский' }
];
const LANGUAGE_STORAGE_KEY = 'lastDayLanguage';
const TRANSLATED_ATTRIBUTES = ['title', 'placeholder', 'alt', 'aria-label'];
// a template must have this much fixed text before it may stand for a text on screen
const SMALLEST_TEMPLATE_LETTER_COUNT = 3;
// the screen may end a template's sentence with a full stop the catalog does not have ("The exiles from {0} move on.")
const OPTIONAL_STOP_PATTERN = '(\\.)?';
// the most lower-case words a name can have and still stand untranslated in a slot ("Party of the People")
const LONGEST_NAME_WORD_COUNT = 3;
// what may stand before or after the words of a text without being part of them: figures, arrows, signs, brackets
const AFFIX_PATTERN = /^([^\p{L}]*)(\p{L}(?:.*\p{L})?)([^\p{L}]*)$/u;
// how deep the parts of a template's slots are themselves translated
const DEEPEST_SLOT_NESTING = 3;
// How many times one text may be split into parts (clauses, list items, label and value) before it is left as it is
const DEEPEST_SPLIT_DEPTH = 8;
const SKIPPED_ELEMENTS = { SCRIPT: true, STYLE: true, TEXTAREA: true, INPUT: true, NOSCRIPT: true };

let currentLanguage = 'en';
let wholeTexts = new Map();
// the same short texts by their lower-case form: the screen writes a word in capitals or in lower case as it likes
let wholeTextsByLowerCase = new Map();
let templates = [];
let templatesByWord = new Map();
let translatedTexts = new Map();
const languageChangeListeners = [];

// What each text node and each attribute held in English, and what this module wrote there: a node whose text is no
// longer what was written has been changed by the game, and its new text is English again.
const textNodeRecords = new WeakMap();
const attributeRecords = new WeakMap();
let documentObserver = null;

// A blank line between paragraphs is kept; every other run of white space is one space (as in tools/i18n-extract.mjs).
function collapseSpaces(text) {
    return text.replace(/\s*\n\s*\n\s*/g, '\uE000').replace(/\s+/g, ' ').replace(/\uE000/g, '\n\n').trim();
}

function escapeForPattern(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function wordsOf(text) {
    return (text.toLowerCase().match(/[a-z]{3,}/g) || []);
}

// A log line with a label in capitals ("WAR: {0} attacks {1}") is also shown without its label, in a banner under its
// title: the body alone is translated by the body of the translation, when the translation keeps a short label too.
const LABELLED_LINE_PATTERN = /^[A-Z][A-Z'’ ,&-]+: ([\s\S]+)$/;
const TRANSLATED_LABEL_PATTERN = /^[^:：{]{1,24}?\s?[:：]\s?([\s\S]+)$/;
function withUnlabelledLines(table) {
    const expandedTable = Object.assign({}, table);
    for (const english of Object.keys(table)) {
        const englishMatch = english.match(LABELLED_LINE_PATTERN);
        const translationMatch = typeof table[english] === 'string' ? table[english].match(TRANSLATED_LABEL_PATTERN) : null;
        if (!englishMatch || !translationMatch || expandedTable[englishMatch[1]] !== undefined) continue;
        expandedTable[englishMatch[1]] = translationMatch[1];
    }
    return expandedTable;
}

// Turns a table into the lookups: the whole texts, and the templates indexed by their rarest word.
function buildLookups(sourceTable) {
    const table = withUnlabelledLines(sourceTable);
    wholeTexts = new Map();
    wholeTextsByLowerCase = new Map();
    templates = [];
    templatesByWord = new Map();
    translatedTexts = new Map();
    const wordFrequency = new Map();
    for (const english of Object.keys(table)) {
        const translation = table[english];
        if (typeof translation !== 'string' || !translation) continue;
        const key = collapseSpaces(english);
        if (!/\{\d+\}/.test(key)) {
            wholeTexts.set(key, translation);
            if (key.length <= 40 && !wholeTextsByLowerCase.has(key.toLowerCase())) wholeTextsByLowerCase.set(key.toLowerCase(), translation);
            continue;
        }
        const fixedText = key.replace(/\{\d+\}/g, '');
        if ((fixedText.match(/[A-Za-z]/g) || []).length < SMALLEST_TEMPLATE_LETTER_COUNT) continue;
        const slotNumbers = [];
        const pattern = '^' + key.split(/(\{\d+\})/).map(function (part) {
            const slotMatch = part.match(/^\{(\d+)\}$/);
            if (slotMatch) { slotNumbers.push(Number(slotMatch[1])); return '(.+?)'; }
            return escapeForPattern(part);
        }).join('') + OPTIONAL_STOP_PATTERN + '$';
        const words = wordsOf(fixedText);
        templates.push({ pattern: new RegExp(pattern), slotNumbers: slotNumbers, translation: translation, fixedLength: fixedText.length, words: words });
        for (const word of new Set(words)) wordFrequency.set(word, (wordFrequency.get(word) || 0) + 1);
    }
    for (const template of templates) {
        let rarestWord = null;
        for (const word of template.words) {
            if (rarestWord === null || wordFrequency.get(word) < wordFrequency.get(rarestWord)) rarestWord = word;
        }
        const indexWord = rarestWord || '';
        if (!templatesByWord.has(indexWord)) templatesByWord.set(indexWord, []);
        templatesByWord.get(indexWord).push(template);
    }
    // the most specific template first
    for (const list of templatesByWord.values()) list.sort(function (first, second) { return second.fixedLength - first.fixedLength; });
}

function translateByTemplate(text, nesting) {
    const candidates = [];
    const seenLists = new Set();
    for (const word of new Set(wordsOf(text))) {
        const list = templatesByWord.get(word);
        if (list && !seenLists.has(list)) { seenLists.add(list); for (const template of list) candidates.push(template); }
    }
    candidates.sort(function (first, second) { return second.fixedLength - first.fixedLength; });
    for (const template of candidates) {
        const match = template.pattern.exec(text);
        if (!match) continue;
        const slotTexts = {};
        let isWholeMatch = true;
        for (let captureIndex = 0; captureIndex < template.slotNumbers.length; captureIndex += 1) {
            const captured = match[captureIndex + 1];
            // a clause after a dash is not a name: the sentence is split at the dash instead (translateCore)
            if (captured.indexOf(' — ') >= 0 || captured.indexOf(' · ') >= 0) { isWholeMatch = false; break; }
            const slotTranslation = nesting < DEEPEST_SLOT_NESTING ? translateCore(captured, nesting + 1) : translateWhole(captured);
            // a slot holds a name, a figure or a text of its own; a long run of English left as it is means the template
            // only happened to fit inside a sentence it does not belong to ("{0} for {1}" in an untranslated sentence)
            if (slotTranslation === captured && captured.split(/\s+/).filter(function (word) { return /[a-z]{2}/.test(word); }).length > LONGEST_NAME_WORD_COUNT) { isWholeMatch = false; break; }
            slotTexts[template.slotNumbers[captureIndex]] = slotTranslation;
        }
        if (!isWholeMatch) continue;
        const addedStop = match[template.slotNumbers.length + 1] && !/[.!?。！？]$/.test(template.translation) ? (/[\u3040-\u9fff]$/.test(template.translation) ? '。' : '.') : '';
        return template.translation.replace(/\{(\d+)\}/g, function (whole, slotNumber) {
            return slotTexts[slotNumber] !== undefined ? slotTexts[slotNumber] : whole;
        }) + addedStop;
    }
    return null;
}

// A text found whole in the table: as it is, without its English article, or in other capitals; else the text itself.
function translateWhole(text) {
    const key = collapseSpaces(text);
    if (wholeTexts.has(key)) return wholeTexts.get(key);
    const articleMatch = key.match(/^the (.+)$/i);
    if (articleMatch && wholeTexts.has(articleMatch[1])) return wholeTexts.get(articleMatch[1]);
    const byLowerCase = wholeTextsByLowerCase.get(key.toLowerCase());
    return byLowerCase !== undefined ? byLowerCase : text;
}

// What follows translated words: a full stop after Chinese or Japanese is theirs ("。").
function suffixAfter(translation, suffix) {
    return /^\.(?!\.)/.test(suffix) && /[\u3040-\u9fff]$/.test(translation) ? '。' + suffix.slice(1) : suffix;
}

function translateCore(text, nesting, splitDepth) {
    const depthOfSplits = splitDepth || 0;
    const maySplit = depthOfSplits < DEEPEST_SPLIT_DEPTH;
    const key = collapseSpaces(text);
    if (!key || !/[A-Za-z]/.test(key)) return text;
    const whole = wholeTexts.get(key);
    if (whole !== undefined) return whole;
    const wholeWithoutStop = /[^.]\.$/.test(key) ? wholeTexts.get(key.slice(0, -1)) : undefined;
    if (wholeWithoutStop !== undefined) return wholeWithoutStop + suffixAfter(wholeWithoutStop, /[.!?。！？]$/.test(wholeWithoutStop) ? '' : '.');
    // words the table holds whole, with a figure or a sign beside them ("bombed from the air -2.0"), before any template
    const figureMatch = key.match(AFFIX_PATTERN);
    if (figureMatch && (figureMatch[1] || figureMatch[3])) {
        const coreWhole = translateWhole(figureMatch[2]);
        if (coreWhole !== figureMatch[2]) return figureMatch[1] + coreWhole + suffixAfter(coreWhole, figureMatch[3]);
    }
    const byLowerCase = wholeTextsByLowerCase.get(key.toLowerCase());
    if (byLowerCase !== undefined) return byLowerCase;
    const byTemplate = translateByTemplate(key, nesting);
    if (byTemplate !== null) return byTemplate;
    // a name in a sentence comes with its article ("the United States"): none of the seven languages keeps the English
    // article, so the name alone is translated
    const articleMatch = key.match(/^the (.+)$/i);
    if (articleMatch && wholeTexts.has(articleMatch[1])) return wholeTexts.get(articleMatch[1]);
    // clauses the game joins with a semicolon ("… signs the treaty; by its law its laboratories are members too: …"):
    // each clause is translated, the later ones with their semicolon, as the catalog holds them
    const clauseIndex = key.indexOf('; ');
    if (clauseIndex > 0 && nesting < DEEPEST_SLOT_NESTING && maySplit) {
        const firstClause = key.slice(0, clauseIndex);
        const laterClauses = key.slice(clauseIndex);
        const firstTranslation = translateCore(firstClause, nesting, depthOfSplits + 1);
        let laterTranslation = translateCore(laterClauses, nesting, depthOfSplits + 1);
        if (laterTranslation === laterClauses) {
            const withoutSemicolon = laterClauses.slice(2);
            const bareTranslation = translateCore(withoutSemicolon, nesting, depthOfSplits + 1);
            if (bareTranslation !== withoutSemicolon) laterTranslation = '; ' + bareTranslation;
        }
        if (firstTranslation !== firstClause || laterTranslation !== laterClauses) return firstTranslation + laterTranslation;
    }
    // a text with a remark in brackets at its end ("the AI Safety Treaty (the first to sign)"): each is translated
    // ("63 (coup risk below 30)"): a main part that is only a figure needs no translation, and a remark the catalog holds
    // with its brackets is translated with them
    const remarkMatch = key.match(/^(.+?) \(([^()]+)\)$/);
    if (remarkMatch && nesting < DEEPEST_SLOT_NESTING && maySplit) {
        const mainTranslation = translateCore(remarkMatch[1], nesting, depthOfSplits + 1);
        const isMainTranslated = mainTranslation !== remarkMatch[1] || !/[A-Za-z]/.test(remarkMatch[1]);
        const bracketedRemark = '(' + remarkMatch[2] + ')';
        const bracketedTranslation = translateCore(bracketedRemark, nesting, depthOfSplits + 1);
        if (isMainTranslated && bracketedTranslation !== bracketedRemark) {
            return mainTranslation + (/^[（(]/.test(bracketedTranslation) && !/^（/.test(bracketedTranslation) ? ' ' : '') + bracketedTranslation;
        }
        const remarkTranslation = translateCore(remarkMatch[2], nesting, depthOfSplits + 1);
        if (isMainTranslated && remarkTranslation !== remarkMatch[2]) {
            return mainTranslation + (/[\u3040-\u9fff]$/.test(mainTranslation) ? '（' + remarkTranslation + '）' : ' (' + remarkTranslation + ')');
        }
    }
    // parts joined by the game's separator ("United States · Democracy"): each part is translated
    if (key.indexOf(' · ') > 0 && nesting < DEEPEST_SLOT_NESTING && maySplit) {
        const parts = key.split(' · ');
        const translatedParts = parts.map(function (part) { return translateCore(part, nesting, depthOfSplits + 1); });
        if (translatedParts.some(function (part, partIndex) { return part !== parts[partIndex]; })) return translatedParts.join(' · ');
    }
    // a change from one state to another ("Authoritarian → Totalitarian"): each side is translated
    if (key.indexOf(' → ') > 0 && nesting < DEEPEST_SLOT_NESTING && maySplit) {
        const sides = key.split(' → ');
        const translatedSides = sides.map(function (side) { return translateCore(side, nesting, depthOfSplits + 1); });
        if (translatedSides.some(function (side, sideIndex) { return side !== sides[sideIndex]; })) return translatedSides.join(' → ');
    }
    // a sentence and what the game adds after a dash ("WAR: China attacks Taiwan — over the Taiwan Strait"): only when every
    // part translates, for a dash inside prose belongs to its sentence
    if (key.indexOf(' — ') > 0 && nesting < DEEPEST_SLOT_NESTING && maySplit) {
        const finalStop = /[^.]\.$/.test(key) ? '.' : '';
        const dashParts = (finalStop ? key.slice(0, -1) : key).split(' — ');
        // a later part as the catalog holds it, with its dash ("— a regime in trouble at home looks abroad"), else alone
        const translatedDashParts = dashParts.map(function (part, partIndex) {
            if (partIndex > 0) {
                const withDash = '— ' + part;
                const withDashTranslation = translateCore(withDash, nesting, depthOfSplits + 1);
                if (withDashTranslation !== withDash) return withDashTranslation.replace(/^\s*[—–-]+\s*/, '');
            }
            return translateCore(part, nesting, depthOfSplits + 1);
        });
        if (translatedDashParts.every(function (part, partIndex) { return part !== dashParts[partIndex] || !/[A-Za-z]/.test(dashParts[partIndex]); })) {
            const joined = translatedDashParts.join(' — ');
            return joined + (finalStop && !/[.!?。！？]$/.test(joined) ? suffixAfter(joined, finalStop) : '');
        }
    }
    // words with a figure or a sign beside them ("Winter 2027", "Next →"): the words alone are translated
    const affixMatch = key.match(AFFIX_PATTERN);
    if (affixMatch && (affixMatch[1] || affixMatch[3]) && nesting < DEEPEST_SLOT_NESTING && maySplit) {
        // the words with their closing stop first ("Cannot sign: {0}."), then the words alone
        const withClosing = affixMatch[2] + affixMatch[3].trimEnd();
        const closingTranslation = affixMatch[1] ? translateCore(withClosing, nesting, depthOfSplits + 1) : withClosing;
        if (closingTranslation !== withClosing) return affixMatch[1] + closingTranslation + affixMatch[3].slice(affixMatch[3].trimEnd().length);
        const coreTranslation = translateCore(affixMatch[2], nesting, depthOfSplits + 1);
        if (coreTranslation !== affixMatch[2]) return affixMatch[1] + coreTranslation + suffixAfter(coreTranslation, affixMatch[3]);
        // words that end in a bracket before the figure ("Economy (GDP) +2.0%")
        if (affixMatch[3].charAt(0) === ')' && affixMatch[2].indexOf('(') > 0 && affixMatch[2].length + 1 < key.length) {
            const bracketedCore = affixMatch[2] + ')';
            const bracketedTranslation = translateCore(bracketedCore, nesting, depthOfSplits + 1);
            if (bracketedTranslation !== bracketedCore) return affixMatch[1] + bracketedTranslation + affixMatch[3].slice(1);
        }
    }
    // a label and its value ("Russia: no fighting yet"): each side is translated
    const labelMatch = key.match(/^([^:]{2,40}): (.+)$/);
    if (labelMatch && nesting < DEEPEST_SLOT_NESTING && maySplit) {
        const labelTranslation = translateCore(labelMatch[1], nesting, depthOfSplits + 1);
        const valueTranslation = translateCore(labelMatch[2], nesting, depthOfSplits + 1);
        if (labelTranslation !== labelMatch[1] || valueTranslation !== labelMatch[2]) return labelTranslation + (/[\u3040-\u9fff]$/.test(labelTranslation) ? '：' : ': ') + valueTranslation;
    }
    return text;
}

// The text in the current language; the English text itself when there is no translation.
export function translateText(text) {
    if (currentLanguage === 'en' || typeof text !== 'string' || !text) return text;
    const remembered = translatedTexts.get(text);
    if (remembered !== undefined) return remembered;
    // keep the spaces around the text: the page lays out words next to it
    const leadingSpace = text.match(/^\s*/)[0];
    const trailingSpace = text.slice(leadingSpace.length).match(/\s*$/)[0];
    const core = text.slice(leadingSpace.length, text.length - trailingSpace.length);
    const translated = core ? leadingSpace + translateCore(core, 0) + trailingSpace : text;
    translatedTexts.set(text, translated);
    return translated;
}

export function currentLanguageCode() {
    return currentLanguage;
}

function translateTextNode(node) {
    const record = textNodeRecords.get(node);
    const shownText = node.nodeValue;
    const english = record && record.written === shownText ? record.english : shownText;
    const translated = translateText(english);
    if (translated !== shownText) node.nodeValue = translated;
    textNodeRecords.set(node, { english: english, written: translated });
}

function translateAttributes(element) {
    let records = attributeRecords.get(element);
    for (const attributeName of TRANSLATED_ATTRIBUTES) {
        if (!element.hasAttribute(attributeName)) continue;
        const shownText = element.getAttribute(attributeName);
        const record = records && records[attributeName];
        const english = record && record.written === shownText ? record.english : shownText;
        const translated = translateText(english);
        if (translated !== shownText) element.setAttribute(attributeName, translated);
        if (!records) { records = {}; attributeRecords.set(element, records); }
        records[attributeName] = { english: english, written: translated };
    }
}

function isSkipped(element) {
    for (let ancestor = element; ancestor && ancestor.nodeType === 1; ancestor = ancestor.parentNode) {
        if (SKIPPED_ELEMENTS[ancestor.nodeName] || ancestor.getAttribute('translate') === 'no') return true;
    }
    return false;
}

function translateTree(root) {
    if (root.nodeType === 3) {
        if (!isSkipped(root.parentNode)) translateTextNode(root);
        return;
    }
    if (root.nodeType !== 1 || isSkipped(root)) return;
    translateAttributes(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode: function (node) {
            if (node.nodeType === 1) return SKIPPED_ELEMENTS[node.nodeName] || node.getAttribute('translate') === 'no' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
            return NodeFilter.FILTER_ACCEPT;
        }
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeType === 3) translateTextNode(node); else translateAttributes(node);
    }
}

function handleMutations(mutations) {
    for (const mutation of mutations) {
        if (mutation.type === 'childList') {
            mutation.addedNodes.forEach(translateTree);
        } else if (mutation.type === 'characterData') {
            if (!isSkipped(mutation.target.parentNode)) translateTextNode(mutation.target);
        } else if (mutation.type === 'attributes') {
            if (!isSkipped(mutation.target)) translateAttributes(mutation.target);
        }
    }
}

function watchDocument() {
    if (documentObserver) return;
    documentObserver = new MutationObserver(handleMutations);
    documentObserver.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: TRANSLATED_ATTRIBUTES });
}

async function loadTable(code) {
    const response = await fetch('lang/' + code + '.json');
    if (!response.ok) throw new Error('no table for ' + code);
    return response.json();
}

// Switches the whole page to a language, and remembers the choice. The game's own drawing on canvases follows on the
// listeners' call.
export async function setLanguage(code) {
    const known = LANGUAGES.some(function (language) { return language.code === code; });
    const wantedCode = known ? code : 'en';
    let table = {};
    if (wantedCode !== 'en') {
        try { table = await loadTable(wantedCode); } catch (error) { console.warn('Language not available:', wantedCode, error); return currentLanguage; }
    }
    currentLanguage = wantedCode;
    buildLookups(table);
    try { localStorage.setItem(LANGUAGE_STORAGE_KEY, wantedCode); } catch (error) { /* private window: not remembered */ }
    document.documentElement.lang = wantedCode;
    watchDocument();
    translateTree(document.body);
    if (document.title) {
        if (!document.documentElement.dataset.englishTitle) document.documentElement.dataset.englishTitle = document.title;
        document.title = translateText(document.documentElement.dataset.englishTitle);
    }
    for (const listener of languageChangeListeners) listener(currentLanguage);
    return currentLanguage;
}

export function onLanguageChange(listener) {
    languageChangeListeners.push(listener);
}

// The language chosen before, or else the browser's, if the game has it.
export function preferredLanguage() {
    try {
        const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (stored) return stored;
    } catch (error) { /* no storage */ }
    const browserCode = String(navigator.language || 'en').slice(0, 2).toLowerCase();
    return LANGUAGES.some(function (language) { return language.code === browserCode; }) ? browserCode : 'en';
}
