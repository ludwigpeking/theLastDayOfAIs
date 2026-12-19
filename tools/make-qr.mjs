// Writes site-qr.svg: a QR code of the address the game is played at.
//   node tools/make-qr.mjs [address]
// A small encoder of its own, so that nothing has to be installed: byte mode, version 3 (29 x 29), error correction M.
import { writeFileSync } from 'node:fs';

const address = process.argv[2] || 'https://the-last-day-of-ais.vercel.app/';
const VERSION = 3;
const SIZE = 17 + 4 * VERSION;
const DATA_CODEWORD_COUNT = 44;
const ERROR_CODEWORD_COUNT = 26;
const FORMAT_BITS_OF_LEVEL_M = 0;
const MASK_NUMBER = 0;
const ALIGNMENT_CENTRE = 22;
const QUIET_ZONE_MODULES = 3;

const addressBytes = Array.from(Buffer.from(address, 'utf8'));
if (addressBytes.length > DATA_CODEWORD_COUNT - 2) throw new Error('the address is too long for this size of code');

// ── The data codewords: mode, length, the bytes, a terminator, then padding ──
const bits = [];
function appendBits(value, bitCount) { for (let bitIndex = bitCount - 1; bitIndex >= 0; bitIndex--) bits.push((value >>> bitIndex) & 1); }
appendBits(4, 4);
appendBits(addressBytes.length, 8);
for (const byte of addressBytes) appendBits(byte, 8);
appendBits(0, Math.min(4, DATA_CODEWORD_COUNT * 8 - bits.length));
while (bits.length % 8) bits.push(0);
const dataCodewords = [];
for (let bitIndex = 0; bitIndex < bits.length; bitIndex += 8) dataCodewords.push(parseInt(bits.slice(bitIndex, bitIndex + 8).join(''), 2));
for (let padByte = 0xEC; dataCodewords.length < DATA_CODEWORD_COUNT; padByte ^= 0xEC ^ 0x11) dataCodewords.push(padByte);

// ── Reed-Solomon error correction over GF(256) ──
function fieldMultiply(first, second) {
    let product = 0;
    for (let bitIndex = 7; bitIndex >= 0; bitIndex--) {
        product = (product << 1) ^ ((product >>> 7) * 0x11D);
        product ^= ((second >>> bitIndex) & 1) * first;
    }
    return product;
}
const divisor = new Array(ERROR_CODEWORD_COUNT).fill(0);
divisor[ERROR_CODEWORD_COUNT - 1] = 1;
let root = 1;
for (let step = 0; step < ERROR_CODEWORD_COUNT; step++) {
    for (let index = 0; index < divisor.length; index++) {
        divisor[index] = fieldMultiply(divisor[index], root);
        if (index + 1 < divisor.length) divisor[index] ^= divisor[index + 1];
    }
    root = fieldMultiply(root, 2);
}
const errorCodewords = new Array(ERROR_CODEWORD_COUNT).fill(0);
for (const byte of dataCodewords) {
    const factor = byte ^ errorCodewords.shift();
    errorCodewords.push(0);
    for (let index = 0; index < divisor.length; index++) errorCodewords[index] ^= fieldMultiply(divisor[index], factor);
}
const codewords = dataCodewords.concat(errorCodewords);

// ── The grid: the fixed patterns first, then the codewords in a zigzag, then the mask ──
const isDark = [];
const isFixed = [];
for (let row = 0; row < SIZE; row++) { isDark.push(new Array(SIZE).fill(false)); isFixed.push(new Array(SIZE).fill(false)); }
function setFixed(column, row, dark) {
    if (column < 0 || row < 0 || column >= SIZE || row >= SIZE) return;
    isDark[row][column] = dark;
    isFixed[row][column] = true;
}
for (let index = 0; index < SIZE; index++) { setFixed(6, index, index % 2 === 0); setFixed(index, 6, index % 2 === 0); }
for (const [centreColumn, centreRow] of [[3, 3], [SIZE - 4, 3], [3, SIZE - 4]]) {
    for (let rowOffset = -4; rowOffset <= 4; rowOffset++) {
        for (let columnOffset = -4; columnOffset <= 4; columnOffset++) {
            const distance = Math.max(Math.abs(columnOffset), Math.abs(rowOffset));
            setFixed(centreColumn + columnOffset, centreRow + rowOffset, distance !== 2 && distance !== 4);
        }
    }
}
for (let rowOffset = -2; rowOffset <= 2; rowOffset++) {
    for (let columnOffset = -2; columnOffset <= 2; columnOffset++) {
        setFixed(ALIGNMENT_CENTRE + columnOffset, ALIGNMENT_CENTRE + rowOffset, Math.max(Math.abs(columnOffset), Math.abs(rowOffset)) !== 1);
    }
}
// The format information: error correction level and mask, protected by a code of its own, written twice.
const formatData = (FORMAT_BITS_OF_LEVEL_M << 3) | MASK_NUMBER;
let formatRemainder = formatData;
for (let step = 0; step < 10; step++) formatRemainder = (formatRemainder << 1) ^ ((formatRemainder >>> 9) * 0x537);
const formatBits = ((formatData << 10) | formatRemainder) ^ 0x5412;
function formatBit(bitIndex) { return ((formatBits >>> bitIndex) & 1) !== 0; }
for (let bitIndex = 0; bitIndex <= 5; bitIndex++) setFixed(8, bitIndex, formatBit(bitIndex));
setFixed(8, 7, formatBit(6));
setFixed(8, 8, formatBit(7));
setFixed(7, 8, formatBit(8));
for (let bitIndex = 9; bitIndex < 15; bitIndex++) setFixed(14 - bitIndex, 8, formatBit(bitIndex));
for (let bitIndex = 0; bitIndex < 8; bitIndex++) setFixed(SIZE - 1 - bitIndex, 8, formatBit(bitIndex));
for (let bitIndex = 8; bitIndex < 15; bitIndex++) setFixed(8, SIZE - 15 + bitIndex, formatBit(bitIndex));
setFixed(8, SIZE - 8, true);

let codewordBitIndex = 0;
for (let rightColumn = SIZE - 1; rightColumn >= 1; rightColumn -= 2) {
    if (rightColumn === 6) rightColumn = 5;
    for (let step = 0; step < SIZE; step++) {
        for (let side = 0; side < 2; side++) {
            const column = rightColumn - side;
            const isUpward = ((rightColumn + 1) & 2) === 0;
            const row = isUpward ? SIZE - 1 - step : step;
            if (isFixed[row][column]) continue;
            if (codewordBitIndex < codewords.length * 8) {
                isDark[row][column] = ((codewords[codewordBitIndex >>> 3] >>> (7 - (codewordBitIndex & 7))) & 1) !== 0;
                codewordBitIndex++;
            }
        }
    }
}
for (let row = 0; row < SIZE; row++) {
    for (let column = 0; column < SIZE; column++) {
        if (!isFixed[row][column] && (column + row) % 2 === 0) isDark[row][column] = !isDark[row][column];
    }
}

// ── The picture: dark squares on a light ground, with the quiet margin a reader needs ──
const side = SIZE + 2 * QUIET_ZONE_MODULES;
let path = '';
for (let row = 0; row < SIZE; row++) {
    for (let column = 0; column < SIZE; column++) {
        if (isDark[row][column]) path += 'M' + (column + QUIET_ZONE_MODULES) + ' ' + (row + QUIET_ZONE_MODULES) + 'h1v1h-1z';
    }
}
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + side + ' ' + side + '" shape-rendering="crispEdges">'
    + '<rect width="' + side + '" height="' + side + '" fill="#dfe9f2"/><path d="' + path + '" fill="#00040f"/></svg>\n';
writeFileSync('site-qr.svg', svg);
console.log('site-qr.svg: ' + address + ' (' + addressBytes.length + ' bytes, ' + SIZE + ' x ' + SIZE + ' modules)');
