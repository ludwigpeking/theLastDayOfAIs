// Collects every piece of English the game may show, for translation: the strings of the code (a sentence built from
// pieces, 'A ' + name + ' declares war', becomes the template "A {0} declares war"), the text of index.html and the
// strings of the data files. Writes lang/catalog.json: a sorted list of the English texts.
//
//   node tools/i18n-extract.mjs [path of a folder holding acorn and acorn-walk]
//
// The translator in i18n.js matches what is on screen against these texts: exactly, or against a template, whose
// slots it translates in turn (a slot is often a country's name or another sentence).
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const projectFolder = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const parserFolder = process.argv[2] || 'D:/claude_work/2603_theLastDayOfAIs/i18n/tools';
const requireFromParserFolder = createRequire(path.join(parserFolder, 'package.json'));
const acorn = requireFromParserFolder('acorn');
const acornWalk = requireFromParserFolder('acorn-walk');

const SCRIPT_FILES = ['main.js', 'guide.js', 'events.js', 'techTree.js', 'techIcons.js', 'companies.js', 'saves.js', 'globe.js', 'flags.js', 'sound.js', 'art.js']
    .concat(fs.readdirSync(path.join(projectFolder, 'engine')).filter(function (name) { return name.endsWith('.js'); }).map(function (name) { return 'engine/' + name; }));
const DATA_FILES = ['countries.json', 'actors.json', 'ideo.json', 'economy.json', 'softpower.json', 'population.json', 'initial_techs.json', 'world_events.json', 'future_history.json']
    .map(function (name) { return 'data/' + name; });

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', middot: '·', rarr: '→', larr: '←', times: '×', minus: '−', thinsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', deg: '°', bull: '•' };

function decodeEntities(text) {
    return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, function (whole, name) {
        if (name[0] === '#') return String.fromCodePoint(name[1] === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10));
        return NAMED_ENTITIES[name] !== undefined ? NAMED_ENTITIES[name] : whole;
    });
}

// One text as the screen shows it: entities decoded, a blank line between paragraphs kept, every other run of white
// space one space, no space at the ends. (i18n.js normalises what is on screen the same way.)
export function normalizeText(text) {
    return decodeEntities(text).replace(/\s*\n\s*\n\s*/g, '\uE000').replace(/\s+/g, ' ').replace(/\uE000/g, '\n\n').trim();
}

// Whether a text is something a player reads, not a key, a class list, a path or a colour.
function isReadable(text) {
    if (!/[A-Za-z]{2}/.test(text)) return false;
    const withoutSlots = text.replace(/\{\d+\}/g, ' ').trim();
    if (!/[A-Za-z]{2}/.test(withoutSlots)) return false;
    // SVG path data, transforms and number lists
    if (/^[MLCQZHVAmlcqzhvaSsTt0-9.,\s-]+$/.test(withoutSlots)) return false;
    if (/^(translate|rotate|scale|matrix|url|rgba?|hsla?|var|calc|linear-gradient|radial-gradient|color-mix)\(/.test(withoutSlots)) return false;
    // a single word: only a capitalised one is shown (lower case single words are keys); a word with a slot is shown
    if (!/\s/.test(withoutSlots) && !/\{\d+\}/.test(text)) {
        // (two capitalised words joined by a slash, "Bio/Neuro", are a label)
        if (/[_#\/\\=<>{}\[\]()$]/.test(withoutSlots) && !/^[A-Z][a-z]+\/[A-Z][a-z]+$/.test(withoutSlots)) return false;
        if (/^[a-z]/.test(withoutSlots)) return false;
        if (/^[A-Z0-9_]+$/.test(withoutSlots) && withoutSlots.length > 1 && /_/.test(withoutSlots)) return false;
        if (/^[A-Za-z]+[A-Z][a-z]/.test(withoutSlots) && /^[a-z]/.test(withoutSlots)) return false;
        return true;
    }
    // class lists and other runs of lower-case keys
    if (/^[a-z0-9_\-\s.:#]+$/.test(withoutSlots) && /[-_]/.test(withoutSlots)) return false;
    // code, selectors, CSS
    // (a semicolon alone is no sign of code: sentences have them)
    if (/[{}]|=>|===|\bfunction\s*\(|\breturn\s+[\w.]+\s*[;(]|querySelector|getElementById|px\b.*px\b|;\s*$|^[\w-]+\s*:\s*[^\s]+;/.test(withoutSlots)) return false;
    if (/^[\w-]+\s*:\s*[\w#().,%-]+(\s*;?\s*[\w-]+\s*:\s*[\w#().,%-]+)*;?$/.test(withoutSlots) && !/[A-Z]/.test(withoutSlots)) return false;
    if (/^(https?:|\/|\.\/|data:)/.test(withoutSlots)) return false;
    return true;
}

const catalog = new Map(); // text -> set of files
// short lower-case words the screen shows on their own, which the rules above take for keys
const SHOWN_SHORT_WORDS = ['or'];

function addText(rawText, fileName, isWordOfAList) {
    // a slot next to a slot is one slot: the screen cannot tell where one ends
    const text = normalizeText(rawText).replace(/(\{\d+\})(\s*\{\d+\})+/g, '$1');
    if (!text || text.length > 6000 || !(isWordOfAList || isReadable(text))) return;
    // number the slots from 0 in their order
    let slotNumber = 0;
    const numbered = text.replace(/\{\d+\}/g, function () { const slot = '{' + slotNumber + '}'; slotNumber += 1; return slot; });
    if (!catalog.has(numbered)) catalog.set(numbered, new Set());
    catalog.get(numbered).add(fileName);
}

// A text with HTML in it is shown as several pieces of text: one for each run between tags.
function addHtmlText(rawText, fileName) {
    const pieces = rawText.split(/<[^>]*>/);
    for (const piece of pieces) addText(piece, fileName);
}

// The pieces of a sum of strings, in order: the text of each string, and a slot for each other value.
function flattenSum(node, pieces) {
    if (node.type === 'BinaryExpression' && node.operator === '+') {
        flattenSum(node.left, pieces);
        flattenSum(node.right, pieces);
    } else if (node.type === 'Literal' && typeof node.value === 'string') {
        pieces.push({ text: node.value });
    } else if (node.type === 'TemplateLiteral') {
        templatePieces(node, pieces);
    } else if (node.type === 'Literal' && typeof node.value === 'number') {
        pieces.push({ slot: true });
    } else {
        pieces.push({ slot: true });
    }
    return pieces;
}

function templatePieces(node, pieces) {
    for (let quasiIndex = 0; quasiIndex < node.quasis.length; quasiIndex += 1) {
        pieces.push({ text: node.quasis[quasiIndex].value.cooked || '' });
        if (quasiIndex < node.expressions.length) pieces.push({ slot: true });
    }
    return pieces;
}

function piecesToText(pieces) {
    let text = '';
    for (const piece of pieces) text += piece.slot ? '{9}' : piece.text.replace(/\{(\d+)\}/g, '{ $1 }');
    return text;
}

function hasText(pieces) {
    return pieces.some(function (piece) { return !piece.slot && /[A-Za-z]{2}/.test(piece.text); });
}

function extractScript(fileName) {
    const source = fs.readFileSync(path.join(projectFolder, fileName), 'utf8');
    const tree = acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true });
    // the strings that are part of a sum are taken with the sum, not on their own
    const partOfSum = new Set();
    acornWalk.fullAncestor(tree, function (node, state, ancestors) {
        const parent = ancestors[ancestors.length - 2];
        const isSumNode = node.type === 'BinaryExpression' && node.operator === '+';
        if (isSumNode && !(parent && parent.type === 'BinaryExpression' && parent.operator === '+')) {
            const pieces = flattenSum(node, []);
            if (hasText(pieces)) addHtmlText(piecesToText(pieces), fileName);
            (function markLiterals(sumNode) {
                if (sumNode.type === 'BinaryExpression' && sumNode.operator === '+') { markLiterals(sumNode.left); markLiterals(sumNode.right); }
                else partOfSum.add(sumNode);
            })(node);
        }
    });
    acornWalk.full(tree, function (node) {
        // a list of three or more lower-case words ('first', 'second', 'third'…) fills slots of sentences: its words are
        // shown, though a lone lower-case word is taken for a key
        if (node.type === 'ArrayExpression' && node.elements.length >= 3 && node.elements.every(function (element) {
            return element && element.type === 'Literal' && typeof element.value === 'string' && /^[a-z][a-z ]*$/.test(element.value);
        })) {
            for (const element of node.elements) addText(element.value, fileName, true);
        }
        // a lower-case word given when there is nothing to show ("… || 'none'", "x ? … : 'none'") is shown
        const fallbackLiteral = node.type === 'LogicalExpression' && node.operator === '||' ? node.right : node.type === 'ConditionalExpression' ? node.alternate : null;
        if (fallbackLiteral && fallbackLiteral.type === 'Literal' && typeof fallbackLiteral.value === 'string' && /^[a-z][a-z ]+$/.test(fallbackLiteral.value)) {
            addText(fallbackLiteral.value, fileName, true);
        }
        if (partOfSum.has(node)) return;
        if (node.type === 'Literal' && typeof node.value === 'string') addHtmlText(node.value.replace(/\{(\d+)\}/g, '{ $1 }'), fileName);
        else if (node.type === 'TemplateLiteral') {
            const pieces = templatePieces(node, []);
            if (hasText(pieces)) addHtmlText(piecesToText(pieces), fileName);
        }
    });
}

function extractData(fileName) {
    const value = JSON.parse(fs.readFileSync(path.join(projectFolder, fileName), 'utf8'));
    (function visit(item, key) {
        if (typeof item === 'string') {
            if (key && /^(id|key|icon|type|kind|code|iso|color|colour|group|tag|category|sector|regime|ideology|bloc|track)$/i.test(key)) return;
            // a {name} placeholder of the data is a slot
            addHtmlText(item.replace(/\{[a-zA-Z_]+\}/g, '{9}'), fileName);
        } else if (Array.isArray(item)) item.forEach(function (child) { visit(child, key); });
        else if (item && typeof item === 'object') Object.keys(item).forEach(function (childKey) { visit(item[childKey], childKey); });
    })(value, null);
}

function extractPage(fileName) {
    const source = fs.readFileSync(path.join(projectFolder, fileName), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
    addHtmlText(source, fileName);
    const attributePattern = /\s(title|placeholder|alt|aria-label)="([^"]*)"/g;
    let match;
    while ((match = attributePattern.exec(source))) addText(match[2], fileName);
}

for (const fileName of SCRIPT_FILES) extractScript(fileName);
for (const fileName of DATA_FILES) if (fs.existsSync(path.join(projectFolder, fileName))) extractData(fileName);
extractPage('index.html');
for (const word of SHOWN_SHORT_WORDS) addText(word, 'main.js', true);

const texts = Array.from(catalog.keys()).sort();
fs.mkdirSync(path.join(projectFolder, 'lang'), { recursive: true });
fs.writeFileSync(path.join(projectFolder, 'lang', 'catalog.json'), JSON.stringify(texts, null, 0).replace(/","/g, '",\n"') + '\n');
// for the translators: the files each text comes from, written where I18N_SOURCES_PATH asks
if (process.env.I18N_SOURCES_PATH) {
    const sources = {};
    for (const [text, files] of catalog) sources[text] = Array.from(files);
    fs.writeFileSync(process.env.I18N_SOURCES_PATH, JSON.stringify(sources));
}
let wordCount = 0;
for (const text of texts) wordCount += (text.match(/[A-Za-z]+/g) || []).length;
const byFile = {};
for (const [text, files] of catalog) for (const file of files) byFile[file] = (byFile[file] || 0) + 1;
console.log(texts.length + ' texts, ' + wordCount + ' words, ' + texts.filter(function (text) { return /\{\d+\}/.test(text); }).length + ' templates');
console.log(Object.keys(byFile).sort(function (first, second) { return byFile[second] - byFile[first]; }).slice(0, 12).map(function (file) { return file + ' ' + byFile[file]; }).join(', '));
