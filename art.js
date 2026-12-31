// art.js — procedural SVG art for "The Last Day of AIs".
// Pure functions returning SVG markup strings. No DOM access, no imports: runs in the browser and in Node.

const PALETTE = {
    night: '#000510',
    navy: '#020a1c',
    ink: '#00030a',
    blue: '#4a9eff',
    teal: '#00d4aa',
    orange: '#ff6b35',
    red: '#e05050',
    pale: '#c8d8e8',
    slate: '#3a5a7a',
    gold: '#d8b24a',
    violet: '#9a7aff',
    rose: '#ff7a9a',
    white: '#f4f8ff'
};

// ---------------------------------------------------------------------------
// Deterministic randomness
// ---------------------------------------------------------------------------

function hashString(text) {
    const source = String(text);
    let hash = 2166136261;
    for (let characterIndex = 0; characterIndex < source.length; characterIndex += 1) {
        hash ^= source.charCodeAt(characterIndex);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

// mulberry32
function createRandomGenerator(seed) {
    let state = seed >>> 0;
    return function nextRandom() {
        state = (state + 0x6D2B79F5) >>> 0;
        let mixed = state;
        mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
}

function randomBetween(randomGenerator, minimum, maximum) {
    return minimum + (maximum - minimum) * randomGenerator();
}

function randomInteger(randomGenerator, minimum, maximumInclusive) {
    return minimum + Math.floor(randomGenerator() * (maximumInclusive - minimum + 1));
}

function pickFrom(randomGenerator, list) {
    return list[Math.floor(randomGenerator() * list.length) % list.length];
}

function chance(randomGenerator, probability) {
    return randomGenerator() < probability;
}

function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
}

// ---------------------------------------------------------------------------
// Colour and markup helpers
// ---------------------------------------------------------------------------

function mixColors(firstColor, secondColor, shareOfSecond) {
    let mixedColor = '#';
    for (let channelIndex = 0; channelIndex < 3; channelIndex += 1) {
        const firstChannel = parseInt(firstColor.substr(1 + channelIndex * 2, 2), 16);
        const secondChannel = parseInt(secondColor.substr(1 + channelIndex * 2, 2), 16);
        const mixedChannel = Math.round(firstChannel + (secondChannel - firstChannel) * shareOfSecond);
        mixedColor += (mixedChannel < 16 ? '0' : '') + mixedChannel.toString(16);
    }
    return mixedColor;
}

function formatNumber(value) {
    const rounded = Math.round(value * 10) / 10;
    return rounded === 0 ? '0' : String(rounded);
}

function numbers() {
    let joined = '';
    for (let argumentIndex = 0; argumentIndex < arguments.length; argumentIndex += 1) {
        joined += (argumentIndex === 0 ? '' : ' ') + formatNumber(arguments[argumentIndex]);
    }
    return joined;
}

function withOpacity(value) {
    return ' opacity="' + (Math.round(value * 100) / 100) + '"';
}

function pointsToPath(pointList, isClosed) {
    let pathData = '';
    for (let offset = 0; offset < pointList.length; offset += 2) {
        pathData += (offset === 0 ? 'M' : 'L') + numbers(pointList[offset], pointList[offset + 1]);
    }
    return pathData + (isClosed ? 'Z' : '');
}

// Smooth curve through points using midpoints as anchors and the points as quadratic controls.
function smoothPath(pointList, isClosed) {
    const pointCount = pointList.length / 2;
    let pathData = '';
    if (isClosed) {
        const startX = (pointList[0] + pointList[pointCount * 2 - 2]) / 2;
        const startY = (pointList[1] + pointList[pointCount * 2 - 1]) / 2;
        pathData = 'M' + numbers(startX, startY);
        for (let pointIndex = 0; pointIndex < pointCount; pointIndex += 1) {
            const nextIndex = (pointIndex + 1) % pointCount;
            pathData += 'Q' + numbers(
                pointList[pointIndex * 2], pointList[pointIndex * 2 + 1],
                (pointList[pointIndex * 2] + pointList[nextIndex * 2]) / 2,
                (pointList[pointIndex * 2 + 1] + pointList[nextIndex * 2 + 1]) / 2
            );
        }
        return pathData + 'Z';
    }
    pathData = 'M' + numbers(pointList[0], pointList[1]);
    for (let pointIndex = 1; pointIndex < pointCount - 1; pointIndex += 1) {
        pathData += 'Q' + numbers(
            pointList[pointIndex * 2], pointList[pointIndex * 2 + 1],
            (pointList[pointIndex * 2] + pointList[pointIndex * 2 + 2]) / 2,
            (pointList[pointIndex * 2 + 1] + pointList[pointIndex * 2 + 3]) / 2
        );
    }
    return pathData + 'L' + numbers(pointList[pointCount * 2 - 2], pointList[pointCount * 2 - 1]);
}

function rect(left, top, width, height, fill, extraAttributes) {
    return '<rect x="' + formatNumber(left) + '" y="' + formatNumber(top) + '" width="' + formatNumber(width) +
        '" height="' + formatNumber(height) + '" fill="' + fill + '"' + (extraAttributes || '') + '/>';
}

function circle(centerX, centerY, radius, fill, extraAttributes) {
    return '<circle cx="' + formatNumber(centerX) + '" cy="' + formatNumber(centerY) + '" r="' + formatNumber(radius) +
        '" fill="' + fill + '"' + (extraAttributes || '') + '/>';
}

function ellipse(centerX, centerY, radiusX, radiusY, fill, extraAttributes) {
    return '<ellipse cx="' + formatNumber(centerX) + '" cy="' + formatNumber(centerY) + '" rx="' + formatNumber(radiusX) +
        '" ry="' + formatNumber(radiusY) + '" fill="' + fill + '"' + (extraAttributes || '') + '/>';
}

function line(startX, startY, endX, endY, stroke, strokeWidth, extraAttributes) {
    return '<line x1="' + formatNumber(startX) + '" y1="' + formatNumber(startY) + '" x2="' + formatNumber(endX) +
        '" y2="' + formatNumber(endY) + '" stroke="' + stroke + '" stroke-width="' + strokeWidth + '"' +
        (extraAttributes || '') + '/>';
}

function polygon(pointList, fill, extraAttributes) {
    return '<path d="' + pointsToPath(pointList, true) + '" fill="' + fill + '"' + (extraAttributes || '') + '/>';
}

function filledPath(pathData, fill, extraAttributes) {
    return '<path d="' + pathData + '" fill="' + fill + '"' + (extraAttributes || '') + '/>';
}

function strokedPath(pathData, stroke, strokeWidth, extraAttributes) {
    return '<path d="' + pathData + '" fill="none" stroke="' + stroke + '" stroke-width="' + strokeWidth +
        '" stroke-linecap="round" stroke-linejoin="round"' + (extraAttributes || '') + '/>';
}

function flatStrokedPath(pathData, stroke, strokeWidth, extraAttributes) {
    return '<path d="' + pathData + '" fill="none" stroke="' + stroke + '" stroke-width="' + strokeWidth + '"' + (extraAttributes || '') + '/>';
}

function strokeAttributes(stroke, strokeWidth) {
    return ' stroke="' + stroke + '" stroke-width="' + strokeWidth + '"';
}

function group(transform, content, extraAttributes) {
    return '<g' + (transform ? ' transform="' + transform + '"' : '') + (extraAttributes || '') + '>' + content + '</g>';
}

function gradientStops(stopList) {
    let markup = '';
    for (let stopIndex = 0; stopIndex < stopList.length; stopIndex += 1) {
        const stop = stopList[stopIndex];
        markup += '<stop offset="' + stop[0] + '" stop-color="' + stop[1] + '"' +
            (stop.length > 2 ? ' stop-opacity="' + stop[2] + '"' : '') + '/>';
    }
    return markup;
}

function verticalGradient(gradientId, topY, bottomY, stopList) {
    return '<linearGradient id="' + gradientId + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + formatNumber(topY) +
        '" x2="0" y2="' + formatNumber(bottomY) + '">' + gradientStops(stopList) + '</linearGradient>';
}

function radialGradient(gradientId, centerX, centerY, radius, stopList) {
    return '<radialGradient id="' + gradientId + '" gradientUnits="userSpaceOnUse" cx="' + formatNumber(centerX) +
        '" cy="' + formatNumber(centerY) + '" r="' + formatNumber(radius) + '">' + gradientStops(stopList) + '</radialGradient>';
}

function svgOpen(viewBoxWidth, viewBoxHeight) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + viewBoxWidth + ' ' + viewBoxHeight +
        '" preserveAspectRatio="xMidYMid slice" role="img" aria-hidden="true">';
}

// One path made of zero-length round-capped segments: many dots, one element.
function dotField(positionList, stroke, dotDiameter, extraAttributes) {
    let pathData = '';
    for (let offset = 0; offset < positionList.length; offset += 2) {
        pathData += 'M' + numbers(positionList[offset], positionList[offset + 1]) + 'h0.01';
    }
    return strokedPath(pathData, stroke, dotDiameter, extraAttributes);
}

function standingFigure(centerX, baseY, figureHeight, fill) {
    const headRadius = figureHeight * 0.11;
    const shoulderY = baseY - figureHeight * 0.74;
    return circle(centerX, baseY - figureHeight + headRadius, headRadius, fill) +
        filledPath('M' + numbers(centerX - figureHeight * 0.15, baseY) + 'L' + numbers(centerX - figureHeight * 0.19, shoulderY) +
            'Q' + numbers(centerX, shoulderY - figureHeight * 0.1, centerX + figureHeight * 0.19, shoulderY) +
            'L' + numbers(centerX + figureHeight * 0.15, baseY) + 'Z', fill);
}

function wheatStalks(randomGenerator, leftEdge, rightEdge, stalkCount, stalkHeight, stroke, earColor) {
    let stalkPath = '';
    let earPath = '';
    for (let stalkIndex = 0; stalkIndex < stalkCount; stalkIndex += 1) {
        const rootX = leftEdge + (rightEdge - leftEdge) * (stalkIndex + randomGenerator()) / stalkCount;
        const lean = randomBetween(randomGenerator, -7, 9);
        const tipY = -stalkHeight * randomBetween(randomGenerator, 0.6, 1);
        stalkPath += 'M' + numbers(rootX, 0) + 'Q' + numbers(rootX, tipY * 0.6, rootX + lean, tipY);
        earPath += 'M' + numbers(rootX + lean, tipY) + 'l' + numbers(lean * 0.25, -stalkHeight * 0.22);
    }
    return strokedPath(stalkPath, stroke, 0.9) + strokedPath(earPath, earColor, 1.9);
}

// ---------------------------------------------------------------------------
// Motif library. Each drawer works in a local frame: ground at y = 0, up is negative,
// roughly 200 units wide and 110 units tall. style = { body, shade, line, light }.
// ---------------------------------------------------------------------------

function drawFactory(style, randomGenerator) {
    let markup = '';
    const chimneyCount = randomInteger(randomGenerator, 2, 3);
    for (let chimneyIndex = 0; chimneyIndex < chimneyCount; chimneyIndex += 1) {
        const chimneyX = -72 + chimneyIndex * 24 + randomBetween(randomGenerator, -4, 4);
        const chimneyHeight = randomBetween(randomGenerator, 72, 104);
        markup += polygon([chimneyX - 5.5, 0, chimneyX - 3, -chimneyHeight, chimneyX + 3, -chimneyHeight, chimneyX + 5.5, 0], style.body);
        markup += line(chimneyX - 3.2, -chimneyHeight + 7, chimneyX + 3.2, -chimneyHeight + 7, style.line, 1.6, withOpacity(0.7));
        markup += line(chimneyX - 3.4, -chimneyHeight + 12, chimneyX + 3.4, -chimneyHeight + 12, style.line, 0.8, withOpacity(0.5));
    }
    const hallPoints = [-92, 0, -92, -30];
    let glazingPath = '';
    for (let toothIndex = 0; toothIndex < 4; toothIndex += 1) {
        const toothLeft = -92 + toothIndex * 30;
        hallPoints.push(toothLeft, -48, toothLeft + 30, -30);
        glazingPath += 'M' + numbers(toothLeft + 1.6, -45) + 'V-32';
    }
    hallPoints.push(28, 0);
    markup += polygon(hallPoints, style.body);
    markup += strokedPath(glazingPath, style.light, 2, withOpacity(0.55));
    markup += line(-86, -15, 22, -15, style.shade, 6, ' stroke-dasharray="8 5"');
    markup += rect(28, -24, 34, 24, style.body) + rect(38, -12, 9, 12, style.shade);
    // idle tower crane
    markup += line(80, 0, 80, -100, style.body, 3.4);
    markup += strokedPath('M80 -4L77 -12L83 -20L77 -28L83 -36L77 -44L83 -52L77 -60L83 -68L77 -76L83 -84', style.line, 0.6, withOpacity(0.6));
    markup += line(40, -92, 102, -92, style.body, 2.6);
    markup += strokedPath('M42 -92L80 -106L100 -92M80 -106V-92', style.body, 1);
    markup += rect(93, -92, 9, 8, style.body);
    markup += line(52, -92, 52, -60, style.body, 0.8) + rect(49.5, -60, 5, 4, style.body);
    return markup;
}

function drawCrowd(style, randomGenerator) {
    let markup = '';
    for (let rowIndex = 0; rowIndex < 2; rowIndex += 1) {
        const rowFill = rowIndex === 0 ? style.shade : style.body;
        const figureCount = rowIndex === 0 ? 13 : 10;
        for (let figureIndex = 0; figureIndex < figureCount; figureIndex += 1) {
            const centerX = -98 + 196 * (figureIndex + randomBetween(randomGenerator, 0.2, 0.8)) / figureCount;
            const figureHeight = (rowIndex === 0 ? 30 : 38) + randomBetween(randomGenerator, -4, 5);
            markup += standingFigure(centerX, 0, figureHeight, rowFill);
            const gesture = randomGenerator();
            if (gesture < 0.4) {
                const armSide = chance(randomGenerator, 0.5) ? 1 : -1;
                const fistX = centerX + armSide * figureHeight * 0.3;
                const fistY = -figureHeight * 1.32;
                markup += line(centerX + armSide * figureHeight * 0.15, -figureHeight * 0.68, fistX, fistY, rowFill, 3, ' stroke-linecap="round"');
                markup += circle(fistX, fistY, 2.3, rowFill);
            } else if (gesture < 0.55) {
                const placardY = -figureHeight * 1.75;
                markup += line(centerX + 5, -figureHeight * 0.5, centerX + 5, placardY, rowFill, 1.4);
                markup += rect(centerX - 4, placardY - 2, 18, 12, rowFill) +
                    rect(centerX - 2.5, placardY - 0.5, 15, 9, 'none', strokeAttributes(style.line, 0.7) + withOpacity(0.6));
            }
        }
    }
    return markup;
}

function archPath(halfWidth, wallHeight) {
    return 'M' + numbers(-halfWidth, 0) + 'V' + formatNumber(-wallHeight) +
        'Q' + numbers(-halfWidth, -wallHeight - halfWidth * 0.9, 0, -wallHeight - halfWidth * 1.25) +
        'Q' + numbers(halfWidth, -wallHeight - halfWidth * 0.9, halfWidth, -wallHeight) + 'V0Z';
}

function drawNave(style, randomGenerator) {
    let markup = rect(-70, -112, 140, 112, style.body);
    const outerArch = archPath(52, 45);
    for (let depthIndex = 0; depthIndex < 6; depthIndex += 1) {
        const depthScale = Math.pow(0.7, depthIndex);
        const isFarthest = depthIndex === 5;
        const archFill = isFarthest ? style.light : mixColors(style.body, style.light, 0.05 + depthIndex * 0.045);
        markup += group('translate(0 ' + formatNumber(-24 * (1 - depthScale)) + ') scale(' + (Math.round(depthScale * 1000) / 1000) + ')',
            filledPath(outerArch, archFill, strokeAttributes(style.line, 1.4) + withOpacity(isFarthest ? 0.85 : 1)));
    }
    // empty pews
    let pewPath = '';
    for (let pewIndex = 0; pewIndex < 5; pewIndex += 1) {
        const pewScale = 1 - pewIndex * 0.17;
        const pewY = -24 * (1 - pewScale) - 2 * pewScale;
        pewPath += 'M' + numbers(-46 * pewScale, pewY) + 'H' + formatNumber(-12 * pewScale) +
            'M' + numbers(12 * pewScale, pewY) + 'H' + formatNumber(46 * pewScale);
    }
    markup += strokedPath(pewPath, style.body, 3.2);
    markup += strokedPath('M-6 0L-1 -22M6 0L1 -22', style.line, 0.6, withOpacity(0.5));
    if (chance(randomGenerator, 0.6)) {
        markup += strokedPath('M0 -42V-30M-4 -38H4', style.body, 1.6);
    }
    return markup;
}

function drawBallotBox(style, randomGenerator) {
    const paperTilt = randomBetween(randomGenerator, -16, 16);
    let markup = rect(-95, -4, 190, 4, style.body);
    markup += group('rotate(' + formatNumber(paperTilt) + ' 4 -62)',
        rect(-9, -98, 26, 40, style.light, withOpacity(0.92)) +
        strokedPath('M-4 -90H12M-4 -84H12M-4 -78H6', style.body, 1.2, withOpacity(0.5)));
    markup += polygon([-36, -4, -36, -50, 36, -50, 36, -4], style.body, strokeAttributes(style.line, 1.2));
    markup += polygon([-36, -50, -24, -62, 48, -62, 36, -50], style.shade, strokeAttributes(style.line, 1.2));
    markup += polygon([36, -50, 48, -62, 48, -16, 36, -4], mixColors(style.body, style.shade, 0.5), strokeAttributes(style.line, 1.2));
    markup += line(-12, -56, 24, -56, style.line, 2.4);
    markup += circle(0, -27, 6, 'none', strokeAttributes(style.line, 1.2)) + line(0, -27, 0, -20, style.line, 1.6);
    markup += strokedPath('M-36 -38H36', style.line, 0.6, withOpacity(0.5));
    return markup;
}

function eyeShape(centerX, centerY, eyeWidth, style, isOpen) {
    const halfWidth = eyeWidth / 2;
    const lidHeight = eyeWidth * 0.3;
    if (!isOpen) {
        return strokedPath('M' + numbers(centerX - halfWidth, centerY) + 'Q' + numbers(centerX, centerY + lidHeight, centerX + halfWidth, centerY), style.line, 1.1, withOpacity(0.7));
    }
    return filledPath('M' + numbers(centerX - halfWidth, centerY) + 'Q' + numbers(centerX, centerY - lidHeight * 2, centerX + halfWidth, centerY) +
        'Q' + numbers(centerX, centerY + lidHeight * 2, centerX - halfWidth, centerY) + 'Z', style.body, strokeAttributes(style.line, 1.2)) +
        circle(centerX, centerY, lidHeight * 0.78, style.line) +
        circle(centerX, centerY, lidHeight * 0.36, style.body) +
        circle(centerX - lidHeight * 0.3, centerY - lidHeight * 0.3, lidHeight * 0.14, style.light);
}

function drawLensArray(style, randomGenerator) {
    let markup = '';
    markup += circle(0, -55, 50, 'none', strokeAttributes(style.line, 0.6) + ' stroke-dasharray="2 4"' + withOpacity(0.6));
    markup += circle(0, -55, 41, 'none', strokeAttributes(style.line, 0.5) + withOpacity(0.4));
    const smallEyeCount = 10;
    const phase = randomBetween(randomGenerator, 0, 1);
    for (let eyeIndex = 0; eyeIndex < smallEyeCount; eyeIndex += 1) {
        const angle = (eyeIndex + phase) / smallEyeCount * Math.PI * 2;
        markup += eyeShape(Math.cos(angle) * 76, -55 + Math.sin(angle) * 40, randomBetween(randomGenerator, 15, 22), style, chance(randomGenerator, 0.75));
    }
    markup += eyeShape(0, -55, 74, style, true);
    return markup;
}

function drawDroneSwarm(style, randomGenerator) {
    const droneCount = 44;
    const phase = randomBetween(randomGenerator, 0, Math.PI);
    let smallPath = '';
    let largePath = '';
    for (let droneIndex = 0; droneIndex < droneCount; droneIndex += 1) {
        const progress = droneIndex / (droneCount - 1);
        const spread = 6 + 16 * Math.sin(progress * Math.PI);
        const droneX = -96 + 180 * progress + randomBetween(randomGenerator, -8, 8);
        const droneY = -58 - 26 * Math.sin(progress * Math.PI * 1.4 + phase) + randomBetween(randomGenerator, -spread, spread);
        const droneSize = 1.4 + 3.2 * progress;
        const chevron = 'M' + numbers(droneX - droneSize, droneY - droneSize * 0.45) + 'L' + numbers(droneX, droneY + droneSize * 0.3) +
            'L' + numbers(droneX + droneSize, droneY - droneSize * 0.45);
        if (droneSize > 3) {
            largePath += chevron;
        } else {
            smallPath += chevron;
        }
    }
    let markup = strokedPath(smallPath, style.line, 0.8, withOpacity(0.75)) + strokedPath(largePath, style.line, 1.4);
    // lead drone
    markup += group('translate(84 -34)',
        strokedPath('M-11 -3L11 3M-11 3L11 -3', style.line, 1.4) +
        rect(-4, -2.5, 8, 5, style.body, strokeAttributes(style.line, 1)) +
        ellipse(-11, -4, 6, 1.4, style.light, withOpacity(0.7)) + ellipse(11, -4, 6, 1.4, style.light, withOpacity(0.7)) +
        circle(0, 2.6, 1.3, style.light));
    return markup;
}

function drawProteinRibbon(style, randomGenerator) {
    const sampleCount = 44;
    const phaseOffset = randomBetween(randomGenerator, 0, Math.PI * 2);
    const firstStrand = [];
    const secondStrand = [];
    const beadPositions = [];
    let rungPath = '';
    for (let sampleIndex = 0; sampleIndex <= sampleCount; sampleIndex += 1) {
        const sampleX = -92 + 184 * sampleIndex / sampleCount;
        const swing = 21 * Math.sin(sampleIndex / sampleCount * Math.PI * 3.2 + phaseOffset);
        firstStrand.push(sampleX, -55 + swing);
        secondStrand.push(sampleX, -55 - swing);
        if (sampleIndex % 2 === 1 && Math.abs(swing) > 5) {
            rungPath += 'M' + numbers(sampleX, -55 + swing) + 'V' + formatNumber(-55 - swing);
        }
        if (sampleIndex % 4 === 0) {
            beadPositions.push(sampleX, -55 + swing);
        }
    }
    return group('rotate(' + formatNumber(randomBetween(randomGenerator, -20, -8)) + ' 0 -55)',
        strokedPath(rungPath, style.line, 1, withOpacity(0.55)) +
        strokedPath(pointsToPath(secondStrand, false), style.line, 3.4) +
        strokedPath(pointsToPath(firstStrand, false), style.light, 3.4) +
        dotField(beadPositions, style.body, 7) + dotField(beadPositions, style.light, 3.6));
}

function drawServerRacks(style, randomGenerator) {
    let markup = '';
    let shimmerPath = '';
    for (let rackIndex = 0; rackIndex < 5; rackIndex += 1) {
        const rackLeft = -74 + rackIndex * 30;
        const rackHeight = randomBetween(randomGenerator, 76, 98);
        markup += rect(rackLeft, -rackHeight, 26, rackHeight, style.body, strokeAttributes(style.line, 0.7));
        markup += line(rackLeft + 7, -rackHeight + 6, rackLeft + 7, -3, style.shade, 7, ' stroke-dasharray="1.6 3"');
        markup += line(rackLeft + 19, -rackHeight + 6, rackLeft + 19, -3, style.shade, 7, ' stroke-dasharray="1.6 3"');
        const lampCount = randomInteger(randomGenerator, 2, 5);
        for (let lampIndex = 0; lampIndex < lampCount; lampIndex += 1) {
            const lampRow = randomInteger(randomGenerator, 0, Math.floor((rackHeight - 12) / 4.6));
            markup += rect(rackLeft + (chance(randomGenerator, 0.5) ? 4 : 16), -rackHeight + 6 + lampRow * 4.6, randomBetween(randomGenerator, 2, 6), 1.6,
                chance(randomGenerator, 0.7) ? style.light : style.line);
        }
        const shimmerX = rackLeft + 13 + randomBetween(randomGenerator, -6, 6);
        shimmerPath += 'M' + numbers(shimmerX, -rackHeight - 3) + 'q4 -4 0 -8q-4 -4 0 -8q4 -4 0 -8';
    }
    markup += strokedPath(shimmerPath, style.light, 0.9, withOpacity(0.4));
    markup += rect(-84, -3, 168, 3, style.shade);
    return markup;
}

function latticePylon(centerX, pylonScale, stroke) {
    return group('translate(' + formatNumber(centerX) + ' 0) scale(' + pylonScale + ')',
        strokedPath('M-13 0L-4 -72L0 -100L4 -72L13 0M-24 -72H24M-18 -54H18M-24 -72L0 -80L24 -72M-18 -54L0 -60L18 -54' +
            'M-13 0L7 -36L-6 -54M13 0L-7 -36L6 -54M-11 -18H11M-8 -36H8', stroke, 1.3));
}

function drawWheatPylons(style, randomGenerator) {
    const nearX = randomBetween(randomGenerator, -45, -25);
    let markup = strokedPath('M-140 -52Q' + numbers((nearX - 140) / 2, -38, nearX - 24, -72) +
        'M' + numbers(nearX + 24, -72) + 'Q' + numbers((nearX + 62) / 2 + 24, -46, 62 - 14, -42) +
        'M' + numbers(62 + 14, -42) + 'Q110 -30 150 -36', style.line, 0.6, withOpacity(0.6));
    markup += latticePylon(62, 0.58, style.body);
    markup += latticePylon(nearX, 1, style.body);
    markup += circle(nearX - 24, -72, 1.5, style.light) + circle(nearX + 24, -72, 1.5, style.light);
    markup += wheatStalks(randomGenerator, -100, 100, 34, 20, style.body, style.line);
    return markup;
}

function drawHourglass(style, randomGenerator) {
    const sandShare = randomBetween(randomGenerator, 0.15, 0.5);
    let markup = rect(-31, -104, 62, 6, style.body, strokeAttributes(style.line, 1)) + rect(-31, -6, 62, 6, style.body, strokeAttributes(style.line, 1));
    markup += line(-27, -98, -27, -6, style.body, 2.4) + line(27, -98, 27, -6, style.body, 2.4);
    markup += filledPath('M-23 -98C-23 -68 -3 -60 -3 -52C-3 -44 -23 -36 -23 -6H23C23 -36 3 -44 3 -52C3 -60 23 -68 23 -98Z',
        style.shade, strokeAttributes(style.line, 1.3) + ' fill-opacity="0.7"');
    const sandTop = -62 - sandShare * 26;
    const sandHalfWidth = 4 + sandShare * 30;
    markup += filledPath('M' + numbers(-sandHalfWidth, sandTop) + 'H' + formatNumber(sandHalfWidth) + 'L2 -53H-2Z', style.light, withOpacity(0.9));
    markup += line(0, -53, 0, -10, style.light, 1);
    markup += filledPath('M-21 -7Q' + numbers(0, -18 - (1 - sandShare) * 36) + ' 21 -7Z', style.light, withOpacity(0.9));
    return markup;
}

function drawBrokenColumn(style, randomGenerator) {
    const shaftHeight = randomBetween(randomGenerator, 48, 72);
    let markup = rect(-30, -6, 44, 6, style.body) + rect(-26, -12, 36, 6, style.body);
    markup += polygon([-21, -12, -21, -shaftHeight, -14, -shaftHeight - 9, -8, -shaftHeight + 2, -2, -shaftHeight - 6, 5, -shaftHeight + 3, 5, -12],
        style.body, strokeAttributes(style.line, 0.9));
    markup += strokedPath('M-15 -14V' + formatNumber(-shaftHeight + 2) + 'M-8 -14V' + formatNumber(-shaftHeight + 6) + 'M-1 -14V' + formatNumber(-shaftHeight + 2),
        style.line, 0.7, withOpacity(0.55));
    // toppled drums and capital
    markup += group('translate(30 -1) rotate(-6)',
        rect(0, -24, 36, 24, style.body, strokeAttributes(style.line, 0.9)) +
        strokedPath('M2 -19.5H34M2 -14.5H34M2 -9.5H34M2 -4.5H34', style.line, 0.6, withOpacity(0.5)) +
        ellipse(36, -12, 4.5, 12, style.shade, strokeAttributes(style.line, 0.9)));
    markup += group('translate(80 -1) rotate(11)',
        rect(0, -22, 16, 22, style.body, strokeAttributes(style.line, 0.9)) +
        strokedPath('M2 -17H15M2 -11H15M2 -5H15', style.line, 0.6, withOpacity(0.5)) +
        rect(16, -27, 4, 32, style.shade, strokeAttributes(style.line, 0.9)) + rect(20, -29, 3, 36, style.body, strokeAttributes(style.line, 0.9)));
    markup += polygon([-52, 0, -46, -7, -40, -3, -36, 0], style.body) + polygon([66, 0, 70, -5, 76, 0], style.body);
    return markup;
}

function drawSatelliteArcs(style, randomGenerator) {
    let markup = '';
    for (let arcIndex = 0; arcIndex < 3; arcIndex += 1) {
        const arcRadiusX = 46 + arcIndex * 22;
        const arcRadiusY = 13 + arcIndex * 9;
        const tilt = randomBetween(randomGenerator, -28, 28);
        const satelliteAngle = randomBetween(randomGenerator, 0, Math.PI * 2);
        markup += group('rotate(' + formatNumber(tilt) + ' 0 -55)',
            ellipse(0, -55, arcRadiusX, arcRadiusY, 'none', strokeAttributes(style.line, 0.8) + ' stroke-dasharray="5 3"' + withOpacity(0.7)) +
            group('translate(' + numbers(Math.cos(satelliteAngle) * arcRadiusX, -55 + Math.sin(satelliteAngle) * arcRadiusY) + ') rotate(' + formatNumber(randomBetween(randomGenerator, -30, 30)) + ')',
                rect(-11, -2.4, 8, 4.8, style.line) + rect(3, -2.4, 8, 4.8, style.line) + rect(-3, -3, 6, 6, style.light) +
                line(0, 3, 0, 8, style.light, 0.7)));
    }
    markup += circle(0, -55, 21, style.body, strokeAttributes(style.line, 1.3));
    markup += filledPath('M0 -76A21 21 0 0 1 0 -34A10 21 0 0 0 0 -76Z', style.light, withOpacity(0.3));
    markup += strokedPath('M-21 -55Q0 -47 21 -55M-18 -66Q0 -60 18 -66M-18 -44Q0 -37 18 -44M0 -76Q-13 -55 0 -34M0 -76Q13 -55 0 -34', style.line, 0.5, withOpacity(0.6));
    return markup;
}

function singleHand(centerX, handScale, rotationDegrees, style) {
    return group('translate(' + formatNumber(centerX) + ' 0) rotate(' + formatNumber(rotationDegrees) + ') scale(' + handScale + ')',
        polygon([-10, 6, -11, -36, 11, -36, 10, 6], style.body) +
        rect(-13.5, -60, 27, 28, style.body, ' rx="5"') +
        rect(-13.5, -86, 6, 32, style.body, ' rx="3"') + rect(-6.6, -93, 6, 38, style.body, ' rx="3"') +
        rect(0.3, -90, 6, 36, style.body, ' rx="3"') + rect(7.2, -82, 6, 28, style.body, ' rx="3"') +
        polygon([-12, -42, -25, -60, -21, -65, -10, -54], style.body) +
        strokedPath('M-11 -30H11M-11 -26H11', style.line, 0.9, withOpacity(0.7)));
}

function drawHands(style, randomGenerator) {
    let markup = '';
    const handCount = randomInteger(randomGenerator, 3, 5);
    for (let handIndex = 0; handIndex < handCount; handIndex += 1) {
        const centerX = -80 + 160 * (handIndex + randomBetween(randomGenerator, 0.25, 0.75)) / handCount;
        const handScale = Math.round(randomBetween(randomGenerator, 0.75, 1.15) * 100) / 100;
        markup += singleHand(centerX, handScale, randomBetween(randomGenerator, -14, 14), style);
    }
    return markup;
}

function drawTowerBlocks(style, randomGenerator) {
    let markup = '';
    let towerLeft = -98;
    while (towerLeft < 78) {
        const towerWidth = 4 + 6 * randomInteger(randomGenerator, 2, 4);
        const towerHeight = randomBetween(randomGenerator, 42, 112);
        markup += rect(towerLeft, -towerHeight, towerWidth, towerHeight, style.body);
        markup += line(towerLeft, -towerHeight, towerLeft, 0, style.line, 0.6, withOpacity(0.6));
        const columnCount = Math.floor((towerWidth - 4) / 6);
        const rowCount = Math.floor((towerHeight - 8) / 6.5);
        for (let columnIndex = 0; columnIndex < columnCount; columnIndex += 1) {
            const columnX = towerLeft + 5 + columnIndex * 6;
            markup += line(columnX, -towerHeight + 5, columnX, -3, style.shade, 3, ' stroke-dasharray="3 3.5"');
        }
        const litCount = randomInteger(randomGenerator, 1, 4);
        for (let litIndex = 0; litIndex < litCount; litIndex += 1) {
            markup += rect(towerLeft + 3.5 + randomInteger(randomGenerator, 0, columnCount - 1) * 6,
                -towerHeight + 5 + randomInteger(randomGenerator, 0, rowCount - 1) * 6.5, 3, 3, style.light);
        }
        if (chance(randomGenerator, 0.4)) {
            markup += line(towerLeft + towerWidth / 2, -towerHeight, towerLeft + towerWidth / 2, -towerHeight - 12, style.body, 1);
        }
        towerLeft += towerWidth + randomBetween(randomGenerator, 2, 8);
    }
    return markup;
}

function drawCoolingTowers(style, randomGenerator) {
    let markup = '';
    const towerCount = randomInteger(randomGenerator, 2, 3);
    for (let towerIndex = 0; towerIndex < towerCount; towerIndex += 1) {
        const towerScale = Math.round((1 - towerIndex * 0.2) * 100) / 100;
        const centerX = -52 + towerIndex * 58;
        let plume = '';
        for (let puffIndex = 0; puffIndex < 5; puffIndex += 1) {
            plume += circle(puffIndex * randomBetween(randomGenerator, 4, 8), -76 - puffIndex * 10, 9 + puffIndex * 3.2, style.light, withOpacity(0.1 + 0.02 * (5 - puffIndex)));
        }
        markup += group('translate(' + formatNumber(centerX) + ' 0) scale(' + towerScale + ')',
            plume +
            filledPath('M-25 0C-18 -28 -13 -44 -17 -70H17C13 -44 18 -28 25 0Z', style.body, strokeAttributes(style.line, 0.9)) +
            ellipse(0, -70, 17, 3.2, style.shade, strokeAttributes(style.line, 0.8)) +
            strokedPath('M-13 -2C-8 -28 -6 -46 -8 -67M0 -2V-67M13 -2C8 -28 6 -46 8 -67', style.line, 0.5, withOpacity(0.45)));
    }
    markup += rect(-96, -9, 192, 9, style.body) + line(-96, -9, 96, -9, style.line, 0.6, withOpacity(0.6));
    return markup;
}

function drawTickerCliffs(style, randomGenerator) {
    const stepCount = 16;
    const stepWidth = 200 / stepCount;
    const crashStep = randomInteger(randomGenerator, 7, 10);
    let level = -randomBetween(randomGenerator, 48, 62);
    let positionX = -100;
    let peakX = 0;
    let peakY = 0;
    const edgePoints = [];
    let hatchPath = '';
    for (let stepIndex = 0; stepIndex < stepCount; stepIndex += 1) {
        if (stepIndex < crashStep) {
            level -= randomBetween(randomGenerator, -3, 9);
        } else if (stepIndex === crashStep) {
            peakX = positionX;
            peakY = level;
            level += randomBetween(randomGenerator, 42, 58);
        } else {
            level += randomBetween(randomGenerator, -5, 8);
        }
        level = clamp(level, -106, -7);
        edgePoints.push(positionX, level, positionX + stepWidth, level);
        hatchPath += 'M' + numbers(positionX + stepWidth * 0.5, level + 4) + 'V-2';
        positionX += stepWidth;
    }
    let markup = polygon([-100, 0].concat(edgePoints, [100, 0]), style.body);
    markup += strokedPath(hatchPath, style.shade, 1.2, ' stroke-dasharray="6 3"');
    markup += strokedPath(pointsToPath(edgePoints, false), style.line, 1.6);
    markup += line(peakX, peakY, peakX, 0, style.light, 0.6, ' stroke-dasharray="1.5 2.5"' + withOpacity(0.8));
    markup += standingFigure(peakX - 5, peakY, 11, style.light);
    return markup;
}

function drawNeuralLattice(style, randomGenerator) {
    const pointCount = 34;
    const sphereRadius = 50;
    const spin = randomBetween(randomGenerator, 0, Math.PI * 2);
    const tilt = randomBetween(randomGenerator, -0.5, 0.5);
    const points = [];
    for (let pointIndex = 0; pointIndex < pointCount; pointIndex += 1) {
        const heightShare = 1 - 2 * (pointIndex + 0.5) / pointCount;
        const ringRadius = Math.sqrt(1 - heightShare * heightShare);
        const angle = pointIndex * 2.39996 + spin;
        const flatX = Math.cos(angle) * ringRadius;
        const depth = Math.sin(angle) * ringRadius;
        points.push({
            horizontal: flatX * Math.cos(tilt) - heightShare * Math.sin(tilt),
            vertical: flatX * Math.sin(tilt) + heightShare * Math.cos(tilt),
            depth: depth
        });
    }
    let backPath = '';
    let frontPath = '';
    const frontNodes = [];
    for (let firstIndex = 0; firstIndex < pointCount; firstIndex += 1) {
        const firstPoint = points[firstIndex];
        if (firstPoint.depth > 0) {
            frontNodes.push(firstPoint.horizontal * sphereRadius, -55 + firstPoint.vertical * sphereRadius);
        }
        for (let secondIndex = firstIndex + 1; secondIndex < pointCount; secondIndex += 1) {
            const secondPoint = points[secondIndex];
            const distance = Math.hypot(firstPoint.horizontal - secondPoint.horizontal, firstPoint.vertical - secondPoint.vertical, firstPoint.depth - secondPoint.depth);
            if (distance < 0.72) {
                const segment = 'M' + numbers(firstPoint.horizontal * sphereRadius, -55 + firstPoint.vertical * sphereRadius) +
                    'L' + numbers(secondPoint.horizontal * sphereRadius, -55 + secondPoint.vertical * sphereRadius);
                if (firstPoint.depth + secondPoint.depth > 0) {
                    frontPath += segment;
                } else {
                    backPath += segment;
                }
            }
        }
    }
    return circle(0, -55, sphereRadius + 1, style.body, withOpacity(0.55)) +
        strokedPath(backPath, style.line, 0.6, withOpacity(0.35)) +
        strokedPath(frontPath, style.line, 1.1) +
        dotField(frontNodes, style.light, 3.4) +
        circle(0, -55, 7, style.light, withOpacity(0.9)) + circle(0, -55, 12, 'none', strokeAttributes(style.light, 0.6) + withOpacity(0.6));
}

function drawWindowFigure(style, randomGenerator) {
    const figureX = randomBetween(randomGenerator, -14, 14);
    let markup = rect(-58, -112, 116, 112, style.body);
    markup += rect(-30, -104, 60, 90, style.light, withOpacity(0.8));
    markup += filledPath('M-30 -104H30V-74Q0 -62 -30 -80Z', style.line, withOpacity(0.35));
    markup += strokedPath('M0 -104V-14M-30 -60H30M-30 -104H30V-14H-30Z', style.body, 2.2);
    markup += polygon([-30, -6, 30, -6, 62, 8, -62, 8], style.light, withOpacity(0.16));
    markup += standingFigure(figureX, 2, 58, style.body);
    markup += rect(-36, -14, 72, 4, style.body);
    return markup;
}

function drawPodium(style, randomGenerator) {
    let markup = polygon([-9, -150, 9, -150, 46, -6, -46, -6], style.light, withOpacity(0.1));
    markup += rect(-96, -6, 192, 6, style.body) + line(-96, -6, 96, -6, style.line, 0.7, withOpacity(0.7));
    markup += rect(-23, -11, 46, 5, style.body, strokeAttributes(style.line, 0.8));
    markup += polygon([-17, -11, -13, -45, 13, -45, 17, -11], style.body, strokeAttributes(style.line, 1));
    markup += polygon([-20, -45, 20, -45, 17, -53, -17, -53], style.shade, strokeAttributes(style.line, 1));
    markup += strokedPath('M-9 -20H9M-8 -28H8M-7 -36H7', style.line, 0.6, withOpacity(0.5));
    markup += strokedPath('M-6 -53L-9 -67M0 -53V-70M6 -53L9 -67', style.body, 1.2);
    markup += dotField([-9, -68, 0, -71, 9, -68], style.light, 2.6);
    const poleCount = randomInteger(randomGenerator, 1, 2);
    for (let poleIndex = 0; poleIndex < poleCount; poleIndex += 1) {
        const poleX = (poleIndex === 0 ? -1 : 1) * randomBetween(randomGenerator, 58, 74);
        markup += line(poleX, -6, poleX, -104, style.body, 1.8) + circle(poleX, -106, 2.4, style.body) +
            polygon([poleX - 7, -6, poleX - 3, -11, poleX + 3, -11, poleX + 7, -6], style.body);
    }
    return markup;
}

function drawBridge(style, randomGenerator) {
    const towerOffset = randomBetween(randomGenerator, 40, 52);
    const towerHeight = randomBetween(randomGenerator, 78, 96);
    const deckY = -24;
    let hangerPath = '';
    for (let hangerX = -110; hangerX <= 110; hangerX += 7) {
        const distanceToTower = Math.abs(Math.abs(hangerX) - towerOffset);
        const span = Math.abs(hangerX) < towerOffset ? towerOffset : 110 - towerOffset;
        const sag = Math.pow(clamp(distanceToTower / span, 0, 1), 1.8);
        const cableY = -towerHeight + 4 + (towerHeight - 4 + deckY + 6) * (1 - sag);
        if (distanceToTower > 3) {
            hangerPath += 'M' + numbers(hangerX, cableY) + 'V' + formatNumber(deckY);
        }
    }
    let markup = strokedPath(hangerPath, style.line, 0.5, withOpacity(0.7));
    markup += strokedPath('M-110 ' + formatNumber(deckY - 4) + 'Q' + numbers(-towerOffset - 20, deckY - 8, -towerOffset, -towerHeight + 4) +
        'Q' + numbers(0, deckY + 12, towerOffset, -towerHeight + 4) + 'Q' + numbers(towerOffset + 20, deckY - 8, 110, deckY - 4), style.line, 1.3);
    markup += rect(-112, deckY, 224, 4, style.body) + line(-112, deckY, 112, deckY, style.light, 0.6, withOpacity(0.6));
    for (let towerSide = -1; towerSide <= 1; towerSide += 2) {
        const towerX = towerSide * towerOffset;
        markup += rect(towerX - 4.5, -towerHeight, 3, towerHeight, style.body) + rect(towerX + 1.5, -towerHeight, 3, towerHeight, style.body) +
            rect(towerX - 4.5, -towerHeight, 9, 3, style.body) + rect(towerX - 4.5, -towerHeight * 0.62, 9, 2.4, style.body) +
            polygon([towerX - 8, 0, towerX - 5, -14, towerX + 5, -14, towerX + 8, 0], style.body);
    }
    return markup;
}

function drawCathedralRose(style, randomGenerator) {
    const petalCount = pickFrom(randomGenerator, [8, 12, 12, 16]);
    let markup = circle(0, -55, 52, style.body, strokeAttributes(style.line, 1.6));
    markup += circle(0, -55, 47, 'none', strokeAttributes(style.line, 0.6) + withOpacity(0.6));
    for (let petalIndex = 0; petalIndex < petalCount; petalIndex += 1) {
        const petalWidth = 78 / petalCount;
        markup += group('rotate(' + formatNumber(petalIndex * 360 / petalCount) + ' 0 -55)',
            filledPath('M0 -69C' + numbers(petalWidth, -80, petalWidth, -93, 0, -100) + 'C' + numbers(-petalWidth, -93, -petalWidth, -80, 0, -69) + 'Z',
                petalIndex % 2 === 0 ? style.light : style.line, withOpacity(petalIndex % 2 === 0 ? 0.75 : 0.5)) +
            circle(0, -64.5, 2.2, style.light, withOpacity(0.8)));
    }
    markup += circle(0, -55, 7, style.light) + circle(0, -55, 11.5, 'none', strokeAttributes(style.line, 1));
    return markup;
}

function drawMarketStalls(style, randomGenerator) {
    let markup = '';
    const goods = [];
    for (let stallIndex = 0; stallIndex < 4; stallIndex += 1) {
        const stallX = -78 + stallIndex * 52;
        const stallHeight = randomBetween(randomGenerator, 36, 48);
        markup += strokedPath('M' + numbers(stallX - 20, 0) + 'V' + formatNumber(-stallHeight + 8) + 'M' + numbers(stallX + 20, 0) + 'V' + formatNumber(-stallHeight + 8), style.body, 1.6);
        markup += polygon([stallX - 21, -stallHeight, stallX + 21, -stallHeight, stallX + 26, -stallHeight + 10, stallX - 26, -stallHeight + 10], style.body);
        markup += line(stallX - 23, -stallHeight + 5, stallX + 23, -stallHeight + 5, stallIndex % 2 === 0 ? style.light : style.line, 9, ' stroke-dasharray="5 5.2"' + withOpacity(0.4));
        markup += rect(stallX - 22, -15, 44, 15, style.body, strokeAttributes(style.line, 0.6));
        for (let goodIndex = 0; goodIndex < 4; goodIndex += 1) {
            if (chance(randomGenerator, 0.6)) {
                goods.push(stallX - 15 + goodIndex * 10, -18);
            }
        }
    }
    markup += dotField(goods, style.light, 5, withOpacity(0.7));
    markup += strokedPath('M-104 -58Q-52 -48 0 -60Q52 -48 104 -58', style.light, 2.4, ' stroke-dasharray="0 9"' + withOpacity(0.8));
    return markup;
}

function drawMissileSilo(style, randomGenerator) {
    const liftHeight = randomBetween(randomGenerator, 0, 26);
    let markup = '';
    for (let puffIndex = 0; puffIndex < 6; puffIndex += 1) {
        markup += circle(randomBetween(randomGenerator, -30, 30), -4 - randomBetween(randomGenerator, 0, 12), randomBetween(randomGenerator, 8, 15), style.light, withOpacity(0.12));
    }
    markup += group('translate(0 ' + formatNumber(-liftHeight) + ')',
        polygon([-5, -6, 0, 8 + liftHeight * 0.6, 5, -6], style.light, withOpacity(0.85)) +
        filledPath('M0 -104C6 -94 7 -84 7 -74V-10H-7V-74C-7 -84 -6 -94 0 -104Z', style.body, strokeAttributes(style.line, 1)) +
        polygon([-7, -30, -16, -8, -7, -12], style.body, strokeAttributes(style.line, 0.8)) +
        polygon([7, -30, 16, -8, 7, -12], style.body, strokeAttributes(style.line, 0.8)) +
        strokedPath('M-7 -74H7M-7 -68H7', style.line, 1.4));
    markup += group('rotate(-38 -16 0)', rect(-50, -5, 34, 5, style.body, strokeAttributes(style.line, 0.8)));
    markup += group('rotate(38 16 0)', rect(16, -5, 34, 5, style.body, strokeAttributes(style.line, 0.8)));
    markup += polygon([-70, 0, -60, -7, -17, -7, -17, 0], style.body) + polygon([70, 0, 60, -7, 17, -7, 17, 0], style.body);
    markup += rect(-96, -3, 26, 3, style.body) + rect(70, -3, 26, 3, style.body);
    return markup;
}

function drawClassroomRows(style, randomGenerator) {
    let markup = rect(-64, -114, 128, 64, style.body) + polygon([-64, -50, 64, -50, 102, 0, -102, 0], style.shade);
    markup += strokedPath('M-64 -50H64M-64 -50L-102 0M64 -50L102 0', style.line, 0.6, withOpacity(0.6));
    markup += rect(-36, -106, 72, 30, mixColors(style.body, style.shade, 0.5), strokeAttributes(style.line, 1.1));
    markup += strokedPath('M-28 -98H' + formatNumber(randomBetween(randomGenerator, -6, 16)) + 'M-28 -91H' + formatNumber(randomBetween(randomGenerator, -16, 0)), style.light, 0.7, withOpacity(0.5));
    markup += rect(46, -100, 12, 26, style.light, withOpacity(0.5));
    let legPath = '';
    for (let rowIndex = 0; rowIndex < 4; rowIndex += 1) {
        const rowScale = 0.5 + 0.19 * rowIndex;
        const rowY = -40 + rowIndex * 13.5;
        for (let deskIndex = 0; deskIndex < 5; deskIndex += 1) {
            const deskX = (deskIndex - 2) * 35 * rowScale;
            markup += rect(deskX - 5 * rowScale, rowY - 21 * rowScale, 10 * rowScale, 8 * rowScale, style.body, ' rx="1"');
            markup += rect(deskX - 12 * rowScale, rowY - 12 * rowScale, 24 * rowScale, 3.4 * rowScale, style.body, strokeAttributes(style.line, 0.5));
            legPath += 'M' + numbers(deskX - 10 * rowScale, rowY - 9 * rowScale) + 'V' + formatNumber(rowY) +
                'M' + numbers(deskX + 10 * rowScale, rowY - 9 * rowScale) + 'V' + formatNumber(rowY);
        }
    }
    return markup + strokedPath(legPath, style.body, 1.3);
}

function drawColonnade(style, randomGenerator) {
    const hasDome = chance(randomGenerator, 0.4);
    let markup = '';
    if (hasDome) {
        markup += filledPath('M-30 -80A30 30 0 0 1 30 -80Z', style.body, strokeAttributes(style.line, 1)) +
            rect(-4, -122, 8, 12, style.body) + line(0, -122, 0, -130, style.body, 1.2) +
            strokedPath('M-15 -82Q-14 -100 0 -110M15 -82Q14 -100 0 -110', style.line, 0.6, withOpacity(0.5));
    } else {
        markup += polygon([-72, -78, 0, -106, 72, -78], style.body, strokeAttributes(style.line, 1)) +
            polygon([-48, -81, 0, -99, 48, -81], style.shade);
    }
    markup += rect(-72, -80, 144, 9, style.body, strokeAttributes(style.line, 1));
    let flutePath = '';
    for (let columnIndex = 0; columnIndex < 6; columnIndex += 1) {
        const columnX = -62.5 + columnIndex * 25;
        markup += rect(columnX - 5, -69, 10, 57, style.body) + rect(columnX - 6.5, -71, 13, 3.4, style.body) + rect(columnX - 6.5, -14, 13, 3, style.body);
        flutePath += 'M' + numbers(columnX - 2, -66) + 'V-16M' + numbers(columnX + 2, -66) + 'V-16';
    }
    markup += strokedPath(flutePath, style.line, 0.6, withOpacity(0.55));
    markup += rect(-78, -12, 156, 4, style.body) + rect(-84, -8, 168, 4, style.body) + rect(-90, -4, 180, 4, style.body);
    markup += strokedPath('M-78 -12H78M-84 -8H84M-90 -4H90', style.line, 0.5, withOpacity(0.5));
    return markup;
}

function drawPlagueCells(style, randomGenerator) {
    let markup = '';
    const cellCount = randomInteger(randomGenerator, 5, 7);
    for (let cellIndex = 0; cellIndex < cellCount; cellIndex += 1) {
        const isLargest = cellIndex === cellCount - 1;
        const cellRadius = isLargest ? 24 : randomBetween(randomGenerator, 6, 14);
        const centerX = isLargest ? randomBetween(randomGenerator, -15, 15) : randomBetween(randomGenerator, -88, 88);
        const centerY = isLargest ? -55 : randomBetween(randomGenerator, -100, -12);
        let spikePath = '';
        const spikeCount = Math.round(cellRadius * 0.7) + 5;
        for (let spikeIndex = 0; spikeIndex < spikeCount; spikeIndex += 1) {
            const angle = spikeIndex / spikeCount * Math.PI * 2;
            spikePath += 'M' + numbers(centerX + Math.cos(angle) * cellRadius, centerY + Math.sin(angle) * cellRadius) +
                'L' + numbers(centerX + Math.cos(angle) * cellRadius * 1.32, centerY + Math.sin(angle) * cellRadius * 1.32);
        }
        markup += strokedPath(spikePath, style.line, isLargest ? 1.6 : 1, withOpacity(isLargest ? 1 : 0.7));
        markup += circle(centerX, centerY, cellRadius, style.body, strokeAttributes(style.line, isLargest ? 1.6 : 1) + ' fill-opacity="0.85"');
        markup += circle(centerX, centerY, cellRadius * 0.68, 'none', strokeAttributes(style.line, 0.5) + ' stroke-dasharray="1.5 2.5"');
        markup += circle(centerX + cellRadius * 0.15, centerY - cellRadius * 0.1, cellRadius * 0.3, style.light, withOpacity(isLargest ? 0.9 : 0.55));
    }
    return markup;
}

function drawBroadcastMast(style, randomGenerator) {
    let markup = strokedPath('M0 -84L-48 0M0 -84L48 0M0 -50L-26 0M0 -50L26 0', style.line, 0.5, withOpacity(0.5));
    markup += polygon([-7, 0, -1, -112, 1, -112, 7, 0], style.body, strokeAttributes(style.line, 0.8));
    markup += strokedPath('M-6 -8L5 -22L-4.5 -36L4 -50L-3.5 -64L3 -78L-2 -92L1.5 -104', style.line, 0.7, withOpacity(0.7));
    const waveCount = randomInteger(randomGenerator, 3, 5);
    let wavePath = '';
    for (let waveIndex = 0; waveIndex < waveCount; waveIndex += 1) {
        const waveRadius = 13 + waveIndex * 13;
        const reach = waveRadius * 0.82;
        const rise = waveRadius * 0.57;
        wavePath += 'M' + numbers(reach, -112 - rise) + 'A' + numbers(waveRadius, waveRadius) + ' 0 0 1 ' + numbers(reach, -112 + rise) +
            'M' + numbers(-reach, -112 - rise) + 'A' + numbers(waveRadius, waveRadius) + ' 0 0 0 ' + numbers(-reach, -112 + rise);
    }
    markup += strokedPath(wavePath, style.light, 1.2, withOpacity(0.6));
    markup += circle(0, -112, 2.6, style.light);
    markup += rect(-16, -5, 32, 5, style.body);
    return markup;
}

function drawWafer(style, randomGenerator) {
    const waferRadius = 48;
    const pitch = 8;
    let gridPath = '';
    for (let offset = -40; offset <= 40; offset += pitch) {
        const halfChord = Math.sqrt(waferRadius * waferRadius - offset * offset) - 1.5;
        gridPath += 'M' + numbers(offset, -55 - halfChord) + 'V' + formatNumber(-55 + halfChord) +
            'M' + numbers(-halfChord, -55 + offset) + 'H' + formatNumber(halfChord);
    }
    let markup = circle(0, -55, waferRadius, style.shade, strokeAttributes(style.line, 1.6));
    markup += filledPath('M-34 -89A48 48 0 0 1 34 -89L-41 -30A48 48 0 0 1 -34 -89Z', style.light, withOpacity(0.1));
    markup += strokedPath(gridPath, style.line, 0.5, withOpacity(0.65));
    const dieCount = randomInteger(randomGenerator, 6, 11);
    for (let dieIndex = 0; dieIndex < dieCount; dieIndex += 1) {
        const dieColumn = randomInteger(randomGenerator, -4, 3);
        const dieRow = randomInteger(randomGenerator, -4, 3);
        if (Math.hypot((dieColumn + 0.5) * pitch, (dieRow + 0.5) * pitch) < 36) {
            markup += rect(dieColumn * pitch + 1, -55 + dieRow * pitch + 1, pitch - 2, pitch - 2, chance(randomGenerator, 0.7) ? style.light : style.line, withOpacity(0.85));
        }
    }
    markup += strokedPath('M-10 -8.5H10', style.body, 3);
    return markup;
}

function drawScales(style, randomGenerator) {
    const tiltRadians = randomBetween(randomGenerator, 0.1, 0.24) * (chance(randomGenerator, 0.5) ? 1 : -1);
    const beamReach = 52 * Math.cos(tiltRadians);
    const beamDrop = 52 * Math.sin(tiltRadians);
    let markup = polygon([-24, 0, -15, -8, 15, -8, 24, 0], style.body, strokeAttributes(style.line, 0.8));
    markup += rect(-2.2, -96, 4.4, 90, style.body) + circle(0, -98, 4.5, style.body, strokeAttributes(style.line, 1));
    markup += line(-beamReach, -92 - beamDrop, beamReach, -92 + beamDrop, style.body, 3.4) +
        line(-beamReach, -92 - beamDrop, beamReach, -92 + beamDrop, style.line, 0.7);
    for (let panSide = -1; panSide <= 1; panSide += 2) {
        const hangX = panSide * beamReach;
        const hangY = -92 + panSide * beamDrop;
        const isHeavy = panSide * tiltRadians > 0;
        markup += strokedPath('M' + numbers(hangX, hangY) + 'L' + numbers(hangX - 16, hangY + 36) + 'M' + numbers(hangX, hangY) + 'L' + numbers(hangX + 16, hangY + 36), style.line, 0.7);
        markup += filledPath('M' + numbers(hangX - 18, hangY + 36) + 'Q' + numbers(hangX, hangY + 50, hangX + 18, hangY + 36) + 'Z', style.body, strokeAttributes(style.line, 0.9));
        if (isHeavy) {
            markup += line(hangX - 5, hangY + 36, hangX - 5, hangY + 18, style.light, 9, ' stroke-dasharray="2.4 1"') +
                line(hangX + 6, hangY + 36, hangX + 6, hangY + 25, style.light, 9, ' stroke-dasharray="2.4 1"');
        } else {
            markup += standingFigure(hangX, hangY + 36, 15, style.line);
        }
    }
    return markup;
}

function drawWatchtower(style, randomGenerator) {
    const towerX = randomBetween(randomGenerator, -30, 10);
    let markup = '';
    let postPath = '';
    for (let postX = -100; postX <= 100; postX += 25) {
        postPath += 'M' + numbers(postX, 0) + 'V-27l-4 -5';
    }
    markup += strokedPath(postPath, style.body, 2);
    markup += strokedPath('M-104 -8H104M-104 -15H104M-104 -22H104', style.body, 0.7);
    markup += line(-104, -28, 104, -28, style.line, 2.6, ' stroke-dasharray="0.8 4.2"');
    markup += group('translate(' + formatNumber(towerX) + ' 0)',
        polygon([9, -78, 124, -52, 124, -6], style.light, withOpacity(0.13)) +
        strokedPath('M-15 0L-9 -66M15 0L9 -66M-14 -10L11 -44M14 -10L-11 -44M-11 -44H11', style.body, 2) +
        rect(-14, -88, 28, 22, style.body, strokeAttributes(style.line, 0.9)) +
        rect(-11, -82, 22, 5, style.light, withOpacity(0.85)) +
        polygon([-19, -88, 0, -100, 19, -88], style.body, strokeAttributes(style.line, 0.9)) +
        circle(9, -78, 2.4, style.light));
    return markup;
}

function shipShape(centerX, shipScale, isCarrier, style) {
    let content = polygon([-52, 0, -60, -9, -22, -9, -20, -14, 22, -14, 24, -9, 54, -9, 45, 0], style.body, strokeAttributes(style.line, 0.7));
    if (isCarrier) {
        content += rect(-48, -17, 9, 8, style.body) + rect(-37, -19, 9, 10, style.shade) + rect(28, -18, 10, 9, style.body) + rect(40, -15, 9, 6, style.shade) +
            rect(-12, -30, 16, 16, style.body) + rect(-10, -27, 12, 2.4, style.light, withOpacity(0.7));
    } else {
        content += rect(-13, -25, 22, 11, style.body) + rect(-7, -33, 11, 8, style.body) + rect(-6, -31, 9, 1.8, style.light, withOpacity(0.7)) +
            strokedPath('M-1 -33V-50M-7 -44H5M-42 -12L-56 -17M36 -12L50 -17', style.body, 1.3) + rect(-45, -13, 8, 4, style.body) + rect(33, -13, 8, 4, style.body);
    }
    content += line(-66, 2, 62, 2, style.line, 0.7, ' stroke-dasharray="9 4 3 4"' + withOpacity(0.6));
    return group('translate(' + formatNumber(centerX) + ' 0) scale(' + shipScale + ')', content);
}

function drawWarships(style, randomGenerator) {
    const hasCarrier = chance(randomGenerator, 0.4);
    return shipShape(58, 0.45, false, style) + shipShape(-64, 0.62, hasCarrier, style) + shipShape(14, 1, false, style);
}

function drawRocketGantry(style, randomGenerator) {
    const gantrySide = chance(randomGenerator, 0.5) ? 1 : -1;
    let markup = '';
    for (let puffIndex = 0; puffIndex < 5; puffIndex += 1) {
        markup += circle(randomBetween(randomGenerator, -34, 34), -6, randomBetween(randomGenerator, 7, 13), style.light, withOpacity(0.12));
    }
    markup += group('scale(' + gantrySide + ' 1)',
        strokedPath('M22 0V-96M33 0V-96M22 -96H33M22 -4L33 -16L22 -28L33 -40L22 -52L33 -64L22 -76L33 -88M22 -80H9M22 -46H9', style.body, 1.4) +
        line(27.5, -96, 27.5, -108, style.body, 1) + circle(27.5, -109, 1.6, style.light));
    markup += filledPath('M0 -106C7 -95 8.5 -82 8.5 -68V-12H-8.5V-68C-8.5 -82 -7 -95 0 -106Z', style.body, strokeAttributes(style.line, 1));
    markup += polygon([-8.5, -34, -18, -8, -8.5, -12], style.body, strokeAttributes(style.line, 0.8)) + polygon([8.5, -34, 18, -8, 8.5, -12], style.body, strokeAttributes(style.line, 0.8));
    markup += strokedPath('M-8.5 -68H8.5M-8.5 -40H8.5', style.line, 1.2) + circle(0, -80, 3, style.light);
    markup += polygon([-6, -12, -9, -5, 9, -5, 6, -12], style.shade);
    markup += rect(-44, -5, 88, 5, style.body) + line(-44, -5, 44, -5, style.line, 0.6, withOpacity(0.6));
    return markup;
}

function drawMonolith(style, randomGenerator) {
    const halfWidth = randomBetween(randomGenerator, 18, 26);
    let markup = polygon([-halfWidth, 0, -halfWidth, -114, halfWidth - 8, -114, halfWidth - 8, 0], style.body, strokeAttributes(style.line, 0.8));
    markup += polygon([halfWidth - 8, 0, halfWidth - 8, -114, halfWidth + 5, -106, halfWidth + 5, 0], style.shade);
    markup += line(halfWidth - 8, -114, halfWidth - 8, 0, style.light, 1.1);
    let latticePath = '';
    for (let latticeIndex = 0; latticeIndex < 7; latticeIndex += 1) {
        const latticeY = -108 + latticeIndex * 16;
        latticePath += 'M' + numbers(-halfWidth + 2, latticeY) + 'L' + numbers(halfWidth - 10, latticeY + 14) +
            'M' + numbers(halfWidth - 10, latticeY) + 'L' + numbers(-halfWidth + 2, latticeY + 14);
    }
    markup += strokedPath(latticePath, style.line, 0.5, withOpacity(0.4));
    const figureCount = randomInteger(randomGenerator, 3, 6);
    for (let figureIndex = 0; figureIndex < figureCount; figureIndex += 1) {
        const side = figureIndex % 2 === 0 ? -1 : 1;
        markup += standingFigure(side * randomBetween(randomGenerator, halfWidth + 12, 92), 0, randomBetween(randomGenerator, 8, 11), style.body);
    }
    return markup;
}

function walkingFigure(centerX, figureHeight, hasPack, fill) {
    const unit = figureHeight / 10;
    let content = circle(1.2 * unit, -9 * unit, 1.1 * unit, fill) +
        polygon([-1.4 * unit, -4 * unit, 0, -7.8 * unit, 2.2 * unit, -7.6 * unit, 1.6 * unit, -3.8 * unit], fill) +
        strokedPath('M' + numbers(0, -4.2 * unit) + 'L' + numbers(-2.2 * unit, 0) + 'M' + numbers(0.6 * unit, -4.2 * unit) + 'L' + numbers(2.4 * unit, 0), fill, 1.3 * unit);
    if (hasPack) {
        content += ellipse(-1.8 * unit, -6 * unit, 1.5 * unit, 2 * unit, fill);
    }
    return group('translate(' + formatNumber(centerX) + ' 0)', content);
}

function drawWalkers(style, randomGenerator) {
    let markup = '';
    const walkerCount = randomInteger(randomGenerator, 8, 11);
    for (let walkerIndex = 0; walkerIndex < walkerCount; walkerIndex += 1) {
        const progress = walkerIndex / (walkerCount - 1);
        const centerX = -94 + 186 * Math.pow(progress, 0.8) + randomBetween(randomGenerator, -3, 3);
        const isChild = chance(randomGenerator, 0.2);
        const figureHeight = (40 - 26 * progress) * (isChild ? 0.6 : 1);
        markup += walkingFigure(centerX, figureHeight, !isChild && chance(randomGenerator, 0.6), walkerIndex % 2 === 0 ? style.body : style.shade);
    }
    markup += line(-104, 0, 104, 0, style.line, 0.6, ' stroke-dasharray="14 5 2 5"' + withOpacity(0.6));
    return markup;
}

const HEAD_PROFILE_PATH = 'M-30 0L-28 -22C-43 -34 -47 -58 -39 -78C-28 -103 8 -109 26 -91C36 -81 38 -69 36 -59L44 -43L37 -40L38 -32L34 -29L35 -22C35 -15 28 -12 18 -13L12 0Z';

function drawProfileHead(style, randomGenerator) {
    const echoShift = randomBetween(randomGenerator, 9, 16);
    let markup = strokedPath(HEAD_PROFILE_PATH, style.light, 1, ' transform="translate(' + formatNumber(echoShift) + ' 0)"' + withOpacity(0.55));
    markup += strokedPath(HEAD_PROFILE_PATH, style.line, 0.7, ' transform="translate(' + formatNumber(echoShift * 2) + ' 0)"' + withOpacity(0.3));
    markup += filledPath(HEAD_PROFILE_PATH, style.body, strokeAttributes(style.line, 1.4));
    const ringCount = randomInteger(randomGenerator, 3, 4);
    for (let ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
        const ringRadius = 7 + ringIndex * 7;
        markup += circle(-6, -66, ringRadius, 'none', strokeAttributes(style.line, 0.8) +
            ' stroke-dasharray="' + numbers(ringRadius * 1.3, ringRadius * 0.5) + '" transform="rotate(' + formatNumber(randomBetween(randomGenerator, 0, 360)) + ' -6 -66)"' + withOpacity(0.8));
    }
    markup += circle(-6, -66, 3.4, style.light);
    markup += polygon([22, -64, 30, -60, 22, -57], style.light, withOpacity(0.85));
    return markup;
}

function drawCoinStacks(style, randomGenerator) {
    let markup = '';
    for (let stackIndex = 0; stackIndex < 6; stackIndex += 1) {
        const stackX = -75 + stackIndex * 30;
        const stackHeight = 3.8 * randomInteger(randomGenerator, 4, 26);
        markup += line(stackX, 0, stackX, -stackHeight, style.body, 22, ' stroke-dasharray="3 0.8"');
        markup += line(stackX - 8, 0, stackX - 8, -stackHeight, style.line, 1.2, ' stroke-dasharray="3 0.8"' + withOpacity(0.7));
        markup += ellipse(stackX, -stackHeight, 11, 3, style.light, withOpacity(0.85));
    }
    markup += line(-98, 0, 98, 0, style.line, 0.6, withOpacity(0.6));
    return markup;
}

function drawDishArray(style, randomGenerator) {
    let markup = '';
    const aim = randomBetween(randomGenerator, -50, -20);
    const dishScales = [0.6, 1.25, 0.8];
    const dishPositions = [-70, -8, 62];
    for (let dishIndex = 0; dishIndex < 3; dishIndex += 1) {
        markup += group('translate(' + dishPositions[dishIndex] + ' 0) scale(' + dishScales[dishIndex] + ')',
            polygon([-6, 0, -2.5, -30, 2.5, -30, 6, 0], style.body, strokeAttributes(style.line, 0.7)) +
            rect(-11, -3, 22, 3, style.body) +
            group('rotate(' + formatNumber(aim) + ' 0 -32)',
                strokedPath('M-24 -34L0 -58L24 -34', style.line, 0.7) +
                filledPath('M-26 -34Q0 -8 26 -34Z', style.body, strokeAttributes(style.line, 1)) +
                line(-26, -34, 26, -34, style.light, 1, withOpacity(0.7)) +
                circle(0, -58, 2.2, style.light)));
    }
    return markup;
}

function drawWheatField(style, randomGenerator) {
    return wheatStalks(randomGenerator, -110, 110, 46, 46, style.body, style.line) +
        wheatStalks(randomGenerator, -110, 110, 30, 30, style.body, style.light);
}

// floats: drawn in the sky rather than standing on the horizon. front: usable as a dark foreground silhouette.
const MOTIF_LIBRARY = {
    factory: { draw: drawFactory, floats: false, front: false },
    crowd: { draw: drawCrowd, floats: false, front: true },
    nave: { draw: drawNave, floats: false, front: false },
    ballotBox: { draw: drawBallotBox, floats: false, front: true },
    lensArray: { draw: drawLensArray, floats: true, front: false },
    droneSwarm: { draw: drawDroneSwarm, floats: true, front: false },
    proteinRibbon: { draw: drawProteinRibbon, floats: true, front: false },
    serverRacks: { draw: drawServerRacks, floats: false, front: false },
    wheatPylons: { draw: drawWheatPylons, floats: false, front: false },
    hourglass: { draw: drawHourglass, floats: false, front: true },
    brokenColumn: { draw: drawBrokenColumn, floats: false, front: true },
    satelliteArcs: { draw: drawSatelliteArcs, floats: true, front: false },
    hands: { draw: drawHands, floats: false, front: true },
    towerBlocks: { draw: drawTowerBlocks, floats: false, front: false },
    coolingTowers: { draw: drawCoolingTowers, floats: false, front: false },
    tickerCliffs: { draw: drawTickerCliffs, floats: false, front: false },
    neuralLattice: { draw: drawNeuralLattice, floats: true, front: false },
    windowFigure: { draw: drawWindowFigure, floats: false, front: false },
    podium: { draw: drawPodium, floats: false, front: true },
    bridge: { draw: drawBridge, floats: false, front: false },
    cathedralRose: { draw: drawCathedralRose, floats: true, front: false },
    marketStalls: { draw: drawMarketStalls, floats: false, front: true },
    missileSilo: { draw: drawMissileSilo, floats: false, front: false },
    classroomRows: { draw: drawClassroomRows, floats: false, front: false },
    colonnade: { draw: drawColonnade, floats: false, front: false },
    plagueCells: { draw: drawPlagueCells, floats: true, front: false },
    broadcastMast: { draw: drawBroadcastMast, floats: false, front: false },
    wafer: { draw: drawWafer, floats: true, front: false },
    scales: { draw: drawScales, floats: false, front: true },
    watchtower: { draw: drawWatchtower, floats: false, front: true },
    warships: { draw: drawWarships, floats: false, front: false },
    rocketGantry: { draw: drawRocketGantry, floats: false, front: false },
    monolith: { draw: drawMonolith, floats: false, front: false },
    walkers: { draw: drawWalkers, floats: false, front: true },
    profileHead: { draw: drawProfileHead, floats: false, front: false },
    coinStacks: { draw: drawCoinStacks, floats: false, front: true },
    dishArray: { draw: drawDishArray, floats: false, front: false },
    wheatField: { draw: drawWheatField, floats: false, front: true }
};

function placeMotif(motifName, style, randomGenerator, centerX, baseY, motifScale, isMirrored, extraAttributes) {
    const roundedScale = Math.round(motifScale * 1000) / 1000;
    return group('translate(' + numbers(centerX, baseY) + ') scale(' + (isMirrored ? -roundedScale : roundedScale) + ' ' + roundedScale + ')',
        MOTIF_LIBRARY[motifName].draw(style, randomGenerator), extraAttributes);
}

// ---------------------------------------------------------------------------
// Event art: seeded composition of one sky, one ground and two or three motifs.
// ---------------------------------------------------------------------------

const CATEGORY_LOOKS = {
    breakthrough: { accent: PALETTE.teal, counter: PALETTE.blue, hot: '#dffff6', glowShare: 0.6 },
    tribulation: { accent: PALETTE.orange, counter: PALETTE.red, hot: '#ffd9a8', glowShare: 0.62 },
    politics: { accent: PALETTE.blue, counter: PALETTE.red, hot: PALETTE.pale, glowShare: 0.55 },
    security: { accent: PALETTE.red, counter: PALETTE.slate, hot: '#ffc0b0', glowShare: 0.4 },
    economy: { accent: PALETTE.teal, counter: PALETTE.gold, hot: '#f6e6a8', glowShare: 0.5 },
    culture: { accent: PALETTE.violet, counter: PALETTE.rose, hot: '#f0d8ff', glowShare: 0.58 },
    terminal: { accent: PALETTE.white, counter: PALETTE.blue, hot: '#ffffff', glowShare: 0.5 }
};

const CATEGORY_MOTIFS = {
    breakthrough: ['neuralLattice', 'proteinRibbon', 'satelliteArcs', 'wafer', 'rocketGantry', 'serverRacks', 'bridge', 'wheatPylons'],
    tribulation: ['factory', 'crowd', 'towerBlocks', 'brokenColumn', 'walkers', 'windowFigure', 'hourglass', 'coolingTowers'],
    politics: ['podium', 'ballotBox', 'colonnade', 'crowd', 'hands', 'scales', 'broadcastMast'],
    security: ['droneSwarm', 'missileSilo', 'watchtower', 'lensArray', 'warships', 'dishArray', 'monolith'],
    economy: ['tickerCliffs', 'coinStacks', 'marketStalls', 'factory', 'towerBlocks', 'scales', 'bridge'],
    culture: ['cathedralRose', 'nave', 'windowFigure', 'profileHead', 'marketStalls', 'classroomRows', 'hands'],
    terminal: ['monolith', 'neuralLattice', 'hourglass', 'brokenColumn', 'lensArray']
};

const KEYWORD_MOTIFS = [
    [/layoff|strike|union|job|work|clerk|teamster|call.center|automation|production|supply|obsolescence/, ['factory', 'crowd', 'walkers']],
    [/church|pulpit|faith|encyclical|confessor|ascetic|awakening|halal|prophet|martyr/, ['nave', 'cathedralRose', 'windowFigure']],
    [/election|parliament|coup|state|party|landslide|mandate|coalition|succession|powers|summit|republic/, ['podium', 'ballotBox', 'colonnade']],
    [/plague|bio|cure|longevity|enzyme|undying|folded|epidemic/, ['plagueCells', 'proteinRibbon']],
    [/drone|war|army|soldier|strait|missile|militia|arms|warning|armory|wagner|jihad/, ['droneSwarm', 'missileSilo', 'warships', 'watchtower']],
    [/market|crash|bank|debt|tax|dividend|buyout|cartel|economy|windfall|donor/, ['tickerCliffs', 'coinStacks', 'scales']],
    [/datacenter|grid|compute|chip|silicon|server|weights|zero.day|crypto/, ['serverRacks', 'coolingTowers', 'wafer', 'wheatPylons']],
    [/cult|art|language|grief|companion|touch|withdrawn|anomie|silent|elders/, ['windowFigure', 'profileHead', 'cathedralRose']],
    [/riot|uprising|luddite|backlash|stop.the|butlerian|revolution|movement/, ['crowd', 'hands', 'factory']],
    [/deepfake|meme|epistemic|kompromat|listening|scandal|mind|hack|patriotism|viral/, ['profileHead', 'lensArray', 'broadcastMast', 'dishArray']],
    [/purge|detention|filter|total|panopticon|redlining|surveillance|dissident/, ['watchtower', 'lensArray', 'towerBlocks']],
    [/diploma|teacher|cohort|ladder|caste|brain|science|school/, ['classroomRows', 'neuralLattice']],
    [/town|exodus|defector|road|drain|flight|abandoned|unpaved|neglect/, ['walkers', 'towerBlocks', 'bridge']],
    [/mars|frontier|leap|release|accelerat|materials/, ['rocketGantry', 'satelliteArcs', 'neuralLattice']],
    [/embargo|charter|city|autonomy|nationalization/, ['warships', 'bridge', 'towerBlocks']],
    [/antitrust|regulatory|capture|client/, ['scales', 'colonnade']],
    [/hive|convergence|alignment|tournament|agi|turn|ascendancy|warlord|ai.on.ai/, ['neuralLattice', 'monolith']],
    [/carbon|green|starvation|harvest|abundance/, ['wheatPylons', 'coolingTowers', 'wheatField']],
    [/collapse|fall|fire|winter|spiral/, ['brokenColumn', 'hourglass']],
    [/archive|guild|prize/, ['colonnade', 'cathedralRose', 'marketStalls']]
];

const GENERIC_FRONT_MOTIFS = ['crowd', 'walkers', 'wheatField', 'brokenColumn', 'hands', 'watchtower'];

function weightedMotifPick(randomGenerator, weightByMotif, isAllowed) {
    const motifNames = Object.keys(weightByMotif);
    let totalWeight = 0;
    for (let motifIndex = 0; motifIndex < motifNames.length; motifIndex += 1) {
        if (isAllowed(motifNames[motifIndex])) {
            totalWeight += weightByMotif[motifNames[motifIndex]];
        }
    }
    if (totalWeight <= 0) {
        return null;
    }
    let remainingWeight = randomGenerator() * totalWeight;
    let lastAllowed = null;
    for (let motifIndex = 0; motifIndex < motifNames.length; motifIndex += 1) {
        const motifName = motifNames[motifIndex];
        if (isAllowed(motifName)) {
            lastAllowed = motifName;
            remainingWeight -= weightByMotif[motifName];
            if (remainingWeight <= 0) {
                return motifName;
            }
        }
    }
    return lastAllowed;
}

function chooseEventMotifs(randomGenerator, category, searchText) {
    const weightByMotif = {};
    const categoryMotifs = CATEGORY_MOTIFS[category];
    for (let motifIndex = 0; motifIndex < categoryMotifs.length; motifIndex += 1) {
        weightByMotif[categoryMotifs[motifIndex]] = 1;
    }
    for (let ruleIndex = 0; ruleIndex < KEYWORD_MOTIFS.length; ruleIndex += 1) {
        if (KEYWORD_MOTIFS[ruleIndex][0].test(searchText)) {
            const ruleMotifs = KEYWORD_MOTIFS[ruleIndex][1];
            for (let motifIndex = 0; motifIndex < ruleMotifs.length; motifIndex += 1) {
                weightByMotif[ruleMotifs[motifIndex]] = (weightByMotif[ruleMotifs[motifIndex]] || 0) + 6 - motifIndex;
            }
        }
    }
    const focal = weightedMotifPick(randomGenerator, weightByMotif, function allowAny() {
        return true;
    });
    const focalFloats = MOTIF_LIBRARY[focal].floats;
    const far = weightedMotifPick(randomGenerator, weightByMotif, function allowFar(motifName) {
        return motifName !== focal && !(focalFloats && MOTIF_LIBRARY[motifName].floats) && motifName !== 'wheatField';
    });
    let front = null;
    if (chance(randomGenerator, 0.82)) {
        front = weightedMotifPick(randomGenerator, weightByMotif, function allowFront(motifName) {
            return motifName !== focal && motifName !== far && MOTIF_LIBRARY[motifName].front;
        });
        if (!front || chance(randomGenerator, 0.3)) {
            const genericCandidates = GENERIC_FRONT_MOTIFS.filter(function isUnused(motifName) {
                return motifName !== focal && motifName !== far;
            });
            front = pickFrom(randomGenerator, genericCandidates);
        }
    }
    return { focal: focal, far: far, front: front };
}

// --- sky textures ----------------------------------------------------------

function skySunRays(scene) {
    let markup = '';
    const rayCount = randomInteger(scene.randomGenerator, 7, 11);
    const rayStep = Math.PI / rayCount;
    const rayStart = Math.PI + randomBetween(scene.randomGenerator, 0, rayStep);
    let rayPath = '';
    for (let rayIndex = 0; rayIndex < rayCount; rayIndex += 1) {
        const firstAngle = rayStart + rayIndex * rayStep;
        const secondAngle = firstAngle + rayStep * 0.5;
        rayPath += 'M' + numbers(scene.sunX, scene.sunY) + 'L' + numbers(scene.sunX + Math.cos(firstAngle) * 720, scene.sunY + Math.sin(firstAngle) * 720) +
            'L' + numbers(scene.sunX + Math.cos(secondAngle) * 720, scene.sunY + Math.sin(secondAngle) * 720) + 'Z';
    }
    markup += filledPath(rayPath, scene.look.accent, withOpacity(0.075));
    return markup;
}

function skyScanLines(scene) {
    let linePath = '';
    for (let lineY = 5; lineY < scene.horizonY; lineY += 5) {
        linePath += 'M0 ' + formatNumber(lineY) + 'H640';
    }
    return strokedPath(linePath, scene.look.accent, 0.5, withOpacity(0.16)) +
        rect(0, randomBetween(scene.randomGenerator, 20, scene.horizonY - 40), 640, randomBetween(scene.randomGenerator, 6, 16), scene.look.hot, withOpacity(0.05));
}

function skyContours(scene) {
    const centerX = scene.sunX + randomBetween(scene.randomGenerator, -60, 60);
    const centerY = scene.sunY + randomBetween(scene.randomGenerator, -20, 20);
    const wobbles = [];
    for (let wobbleIndex = 0; wobbleIndex < 14; wobbleIndex += 1) {
        wobbles.push(randomBetween(scene.randomGenerator, 0.78, 1.25));
    }
    let markup = '';
    for (let ringIndex = 1; ringIndex <= 8; ringIndex += 1) {
        const ringPoints = [];
        for (let wobbleIndex = 0; wobbleIndex < 14; wobbleIndex += 1) {
            const angle = wobbleIndex / 14 * Math.PI * 2;
            const radius = ringIndex * 34 * (1 + (wobbles[wobbleIndex] - 1) * (0.5 + ringIndex * 0.08));
            ringPoints.push(centerX + Math.cos(angle) * radius * 1.5, centerY + Math.sin(angle) * radius * 0.8);
        }
        markup += strokedPath(smoothPath(ringPoints, true), scene.look.accent, ringIndex % 4 === 0 ? 0.9 : 0.5, withOpacity(0.22));
    }
    return markup;
}

function skyHalftone(scene) {
    let markup = '';
    for (let rowIndex = 0; rowIndex < 11; rowIndex += 1) {
        const rowY = scene.horizonY - 7 - rowIndex * 10;
        const dotDiameter = Math.round(6.4 * (1 - rowIndex / 11.5) * 10) / 10;
        if (rowY > 4) {
            markup += line((rowIndex % 2) * 5 - 4, rowY, 648, rowY, scene.look.accent, dotDiameter, ' stroke-dasharray="0 10" stroke-linecap="round"' + withOpacity(0.3));
        }
    }
    return markup;
}

function skyStars(scene) {
    const smallStars = [];
    const largeStars = [];
    for (let starIndex = 0; starIndex < 70; starIndex += 1) {
        const starX = randomBetween(scene.randomGenerator, 0, 640);
        const starY = Math.pow(scene.randomGenerator(), 1.6) * (scene.horizonY - 20);
        if (starIndex % 6 === 0) {
            largeStars.push(starX, starY);
        } else {
            smallStars.push(starX, starY);
        }
    }
    let markup = dotField(smallStars, PALETTE.pale, 0.9, withOpacity(0.6)) + dotField(largeStars, scene.look.hot, 1.7, withOpacity(0.9));
    const orbitCenterX = randomBetween(scene.randomGenerator, 120, 520);
    for (let orbitIndex = 0; orbitIndex < 3; orbitIndex += 1) {
        markup += circle(orbitCenterX, scene.horizonY + 60, 150 + orbitIndex * 46, 'none', strokeAttributes(scene.look.accent, 0.5) + ' stroke-dasharray="1 6"' + withOpacity(0.4));
    }
    return markup;
}

function skyRain(scene) {
    let rainPath = '';
    const slant = randomBetween(scene.randomGenerator, 40, 110);
    for (let streakIndex = 0; streakIndex < 30; streakIndex += 1) {
        const streakX = -40 + streakIndex * 26 + randomBetween(scene.randomGenerator, -8, 8);
        const streakTop = randomBetween(scene.randomGenerator, -40, 0);
        rainPath += 'M' + numbers(streakX + slant, streakTop) + 'L' + numbers(streakX, streakTop + 300);
    }
    return strokedPath(rainPath, PALETTE.pale, 0.7, ' stroke-dasharray="16 22 6 30"' + withOpacity(0.2));
}

function skyDiagonals(scene) {
    let markup = '';
    const lean = randomBetween(scene.randomGenerator, 110, 190) * (chance(scene.randomGenerator, 0.5) ? 1 : -1);
    let bandLeft = randomBetween(scene.randomGenerator, -60, 40);
    while (bandLeft < 700) {
        const bandWidth = randomBetween(scene.randomGenerator, 18, 80);
        markup += polygon([bandLeft, 0, bandLeft + bandWidth, 0, bandLeft + bandWidth - lean, 240, bandLeft - lean, 240], scene.look.accent, withOpacity(randomBetween(scene.randomGenerator, 0.04, 0.11)));
        markup += line(bandLeft, 0, bandLeft - lean, 240, scene.look.accent, 0.6, withOpacity(0.35));
        bandLeft += bandWidth + randomBetween(scene.randomGenerator, 50, 150);
    }
    return markup;
}

function skyBlueprintGrid(scene) {
    let gridPath = '';
    const gridPitch = pickFrom(scene.randomGenerator, [32, 40, 48]);
    for (let gridX = gridPitch / 2; gridX < 640; gridX += gridPitch) {
        gridPath += 'M' + formatNumber(gridX) + ' 0V' + formatNumber(scene.horizonY);
    }
    for (let gridY = scene.horizonY - gridPitch; gridY > 0; gridY -= gridPitch) {
        gridPath += 'M0 ' + formatNumber(gridY) + 'H640';
    }
    return strokedPath(gridPath, scene.look.accent, 0.4, withOpacity(0.2)) +
        circle(scene.sunX, scene.sunY, scene.sunRadius * 1.9, 'none', strokeAttributes(scene.look.accent, 0.5) + ' stroke-dasharray="3 3"' + withOpacity(0.5)) +
        circle(scene.sunX, scene.sunY, scene.sunRadius * 2.9, 'none', strokeAttributes(scene.look.accent, 0.4) + withOpacity(0.3));
}

const SKY_TEXTURES = {
    sunRays: skySunRays,
    scanLines: skyScanLines,
    contours: skyContours,
    halftone: skyHalftone,
    stars: skyStars,
    rain: skyRain,
    diagonals: skyDiagonals,
    blueprintGrid: skyBlueprintGrid
};

const CATEGORY_SKIES = {
    breakthrough: ['sunRays', 'stars', 'blueprintGrid', 'halftone', 'contours'],
    tribulation: ['rain', 'halftone', 'sunRays', 'scanLines', 'contours'],
    politics: ['sunRays', 'halftone', 'diagonals', 'blueprintGrid', 'rain'],
    security: ['diagonals', 'scanLines', 'diagonals', 'blueprintGrid', 'stars'],
    economy: ['halftone', 'blueprintGrid', 'contours', 'sunRays', 'scanLines'],
    culture: ['stars', 'contours', 'halftone', 'sunRays', 'rain'],
    terminal: ['sunRays', 'stars', 'scanLines']
};

function sunDisc(scene) {
    const discStyle = pickFrom(scene.randomGenerator, ['solid', 'solid', 'ring', 'banded', 'crescent']);
    const discColor = mixColors(scene.glowColor, scene.look.hot, 0.6);
    let markup = circle(scene.sunX, scene.sunY, scene.sunRadius * 3.4, 'url(#' + scene.prefix + 'halo)');
    if (discStyle === 'ring') {
        markup += circle(scene.sunX, scene.sunY, scene.sunRadius, PALETTE.ink, strokeAttributes(scene.look.hot, 2.2)) +
            circle(scene.sunX, scene.sunY, scene.sunRadius + 4.5, 'none', strokeAttributes(scene.look.hot, 0.6) + withOpacity(0.6));
    } else if (discStyle === 'crescent') {
        markup += circle(scene.sunX, scene.sunY, scene.sunRadius, discColor) +
            circle(scene.sunX + scene.sunRadius * 0.38, scene.sunY - scene.sunRadius * 0.22, scene.sunRadius * 0.88, scene.skyMidColor);
    } else {
        markup += circle(scene.sunX, scene.sunY, scene.sunRadius, discColor);
        if (discStyle === 'banded') {
            let bandY = scene.sunY - scene.sunRadius * 0.1;
            let bandThickness = 1.2;
            while (bandY < scene.sunY + scene.sunRadius) {
                markup += rect(scene.sunX - scene.sunRadius - 1, bandY, scene.sunRadius * 2 + 2, bandThickness, scene.skyLowColor);
                bandY += bandThickness + scene.sunRadius * 0.16;
                bandThickness += 1.1;
            }
        }
    }
    return markup;
}

// --- ground ----------------------------------------------------------------

function groundShape(scene, fill) {
    const outline = [0, 240];
    for (let sampleX = 0; sampleX <= 640; sampleX += 40) {
        outline.push(sampleX, scene.horizonAt(sampleX));
    }
    outline.push(640, 240);
    return polygon(outline, fill);
}

function ridgeLine(scene) {
    const ridgePoints = [-20, 250, -20, scene.horizonAt(0) - 4];
    const ridgeStyle = pickFrom(scene.randomGenerator, ['hills', 'hills', 'mesa', 'city']);
    let ridgeX = -20;
    let ridgeHeight = randomBetween(scene.randomGenerator, 4, 16);
    while (ridgeX < 660) {
        const stride = ridgeStyle === 'hills' ? randomBetween(scene.randomGenerator, 40, 90) : randomBetween(scene.randomGenerator, 8, 26);
        if (ridgeStyle === 'hills') {
            ridgeHeight = randomBetween(scene.randomGenerator, 3, 26);
            ridgePoints.push(ridgeX + stride, scene.horizonAt(ridgeX + stride) - ridgeHeight);
        } else {
            ridgeHeight = ridgeStyle === 'mesa' ? clamp(ridgeHeight + randomBetween(scene.randomGenerator, -7, 7), 3, 22) : randomBetween(scene.randomGenerator, 3, 24);
            ridgePoints.push(ridgeX, scene.horizonAt(ridgeX) - ridgeHeight, ridgeX + stride, scene.horizonAt(ridgeX + stride) - ridgeHeight);
        }
        ridgeX += stride;
    }
    ridgePoints.push(680, 250);
    const ridgeColor = mixColors(scene.skyLowColor, PALETTE.night, 0.38);
    return filledPath(ridgeStyle === 'hills' ? smoothPath(ridgePoints, true) : pointsToPath(ridgePoints, true), ridgeColor);
}

function groundTexture(scene) {
    const textureStyle = pickFrom(scene.randomGenerator, ['perspective', 'water', 'water', 'furrows', 'strata']);
    const lineColor = mixColors(PALETTE.night, scene.glowColor, 0.42);
    const depth = 240 - scene.horizonY;
    let markup = '';
    if (textureStyle === 'perspective' || textureStyle === 'furrows') {
        let rayPath = '';
        for (let rayIndex = 0; rayIndex < 17; rayIndex += 1) {
            rayPath += 'M' + numbers(scene.sunX, scene.horizonAt(scene.sunX) + 1) + 'L' + numbers(-480 + rayIndex * 100 + (scene.sunX - 320), 244);
        }
        if (textureStyle === 'perspective') {
            for (let bandIndex = 1; bandIndex < 6; bandIndex += 1) {
                rayPath += 'M0 ' + formatNumber(scene.horizonY + depth * Math.pow(bandIndex / 6, 1.9)) + 'H640';
            }
        }
        markup += strokedPath(rayPath, lineColor, 0.6, withOpacity(0.65));
    } else if (textureStyle === 'water') {
        let reflectionPath = '';
        for (let rowIndex = 0; rowIndex < 9; rowIndex += 1) {
            const rowY = scene.horizonY + 4 + depth * Math.pow(rowIndex / 9, 1.5);
            markup += line(-randomBetween(scene.randomGenerator, 0, 60), rowY, 640, rowY, lineColor, 0.5 + rowIndex * 0.12,
                ' stroke-dasharray="' + numbers(randomBetween(scene.randomGenerator, 20, 60), randomBetween(scene.randomGenerator, 8, 26), randomBetween(scene.randomGenerator, 4, 18), randomBetween(scene.randomGenerator, 10, 30)) + '"' + withOpacity(0.7));
            const reflectionHalfWidth = scene.sunRadius * (0.95 - rowIndex * 0.07) + randomBetween(scene.randomGenerator, -4, 4);
            reflectionPath += 'M' + numbers(scene.sunX - reflectionHalfWidth, rowY + 2) + 'H' + formatNumber(scene.sunX + reflectionHalfWidth);
        }
        markup += strokedPath(reflectionPath, scene.look.hot, 1.5, withOpacity(0.4));
    } else {
        for (let layerIndex = 0; layerIndex < 5; layerIndex += 1) {
            const layerPoints = [];
            const layerY = scene.horizonY + 6 + depth * Math.pow(layerIndex / 5, 1.4);
            for (let sampleX = -40; sampleX <= 680; sampleX += 60) {
                layerPoints.push(sampleX, layerY + randomBetween(scene.randomGenerator, -3, 3) * (1 + layerIndex));
            }
            markup += strokedPath(smoothPath(layerPoints, false), lineColor, 0.6, withOpacity(0.6));
        }
    }
    return markup;
}

function blueprintOverlay(scene, focusY, focusRadius) {
    let tickPath = '';
    for (let tickIndex = 0; tickIndex < 4; tickIndex += 1) {
        const angle = tickIndex * Math.PI / 2 + Math.PI / 4;
        tickPath += 'M' + numbers(scene.focusX + Math.cos(angle) * (focusRadius - 5), focusY + Math.sin(angle) * (focusRadius - 5)) +
            'L' + numbers(scene.focusX + Math.cos(angle) * (focusRadius + 7), focusY + Math.sin(angle) * (focusRadius + 7));
    }
    tickPath += 'M12 20V12H20M620 12H628V20M628 220V228H620M20 228H12V220';
    const rulerY = Math.min(232, scene.horizonY + 30);
    tickPath += 'M' + numbers(scene.focusX - focusRadius, rulerY) + 'H' + formatNumber(scene.focusX + focusRadius) +
        'M' + numbers(scene.focusX - focusRadius, rulerY - 3) + 'v6M' + numbers(scene.focusX + focusRadius, rulerY - 3) + 'v6M' + numbers(scene.focusX, rulerY - 2) + 'v4';
    return circle(scene.focusX, focusY, focusRadius, 'none', strokeAttributes(PALETTE.pale, 0.5) + ' stroke-dasharray="2 5"' + withOpacity(0.35)) +
        strokedPath(tickPath, PALETTE.pale, 0.6, withOpacity(0.4));
}

export function eventArtSvg(gameEvent) {
    const safeEvent = gameEvent || {};
    const eventId = String(safeEvent.id || 'unknown');
    const category = CATEGORY_LOOKS[safeEvent.category] ? safeEvent.category : 'politics';
    const scope = String(safeEvent.scope || 'country');
    const seed = hashString(eventId + '|' + category);
    const randomGenerator = createRandomGenerator(seed);
    const prefix = 'ev' + seed.toString(36);
    const look = CATEGORY_LOOKS[category];
    const searchText = (eventId + ' ' + String(safeEvent.name || '')).toLowerCase();

    const motifs = chooseEventMotifs(randomGenerator, category, searchText);
    const focalFloats = MOTIF_LIBRARY[motifs.focal].floats;
    const usesCounterGlow = chance(randomGenerator, 0.3);
    const glowColor = usesCounterGlow && category !== 'security' && category !== 'terminal' ? look.counter : look.accent;
    const glowShare = look.glowShare * randomBetween(randomGenerator, 0.8, 1.15);
    const horizonY = focalFloats ? randomBetween(randomGenerator, 174, 196) : randomBetween(randomGenerator, 160, 196);
    const curvatureRadius = scope === 'world' ? randomBetween(randomGenerator, 1100, 1700) : 0;
    const focusX = pickFrom(randomGenerator, [205, 250, 320, 390, 435]) + randomBetween(randomGenerator, -14, 14);
    const sunBehindFocus = chance(randomGenerator, 0.55);
    const sunRadius = randomBetween(randomGenerator, 20, 44);
    const skyTopColor = category === 'security' || category === 'terminal' ? PALETTE.ink : mixColors(PALETTE.night, glowColor, 0.04);
    const skyMidColor = mixColors(mixColors(PALETTE.night, glowColor, glowShare * 0.34), look.counter, chance(randomGenerator, 0.45) ? 0.14 : 0);
    const skyLowColor = mixColors(PALETTE.night, glowColor, glowShare);

    const scene = {
        randomGenerator: randomGenerator,
        prefix: prefix,
        look: look,
        glowColor: glowColor,
        skyMidColor: skyMidColor,
        skyLowColor: skyLowColor,
        horizonY: horizonY,
        focusX: focusX,
        sunRadius: sunRadius,
        sunX: sunBehindFocus ? focusX + randomBetween(randomGenerator, -26, 26) : clamp(640 - focusX + randomBetween(randomGenerator, -50, 50), 70, 570),
        sunY: horizonY - randomBetween(randomGenerator, focalFloats ? 70 : 18, focalFloats ? 120 : 112),
        horizonAt: function horizonAt(positionX) {
            return curvatureRadius ? horizonY + (positionX - 320) * (positionX - 320) / (2 * curvatureRadius) : horizonY;
        }
    };

    const focalStyle = {
        body: mixColors(PALETTE.ink, look.accent, 0.1),
        shade: mixColors(PALETTE.ink, look.accent, 0.24),
        line: look.accent,
        light: look.hot
    };
    const farStyle = {
        body: mixColors(skyLowColor, PALETTE.night, 0.62),
        shade: mixColors(skyLowColor, PALETTE.night, 0.4),
        line: mixColors(skyLowColor, look.hot, 0.35),
        light: mixColors(skyLowColor, look.hot, 0.75)
    };
    const skyFarStyle = {
        body: mixColors(skyMidColor, PALETTE.night, 0.5),
        shade: mixColors(skyMidColor, PALETTE.night, 0.2),
        line: mixColors(skyLowColor, look.counter, 0.5),
        light: mixColors(look.counter, look.hot, 0.4)
    };
    const frontStyle = {
        body: PALETTE.ink,
        shade: mixColors(PALETTE.ink, glowColor, 0.1),
        line: mixColors(PALETTE.night, look.counter, 0.72),
        light: mixColors(PALETTE.night, look.hot, 0.7)
    };

    let defs = verticalGradient(prefix + 'sky', 0, horizonY + 6, [[0, skyTopColor], [0.55, skyMidColor], [1, skyLowColor]]) +
        verticalGradient(prefix + 'ground', horizonY, 240, [[0, mixColors(PALETTE.night, glowColor, 0.36)], [0.45, mixColors(PALETTE.night, glowColor, 0.17)], [1, mixColors(PALETTE.night, glowColor, 0.07)]]) +
        radialGradient(prefix + 'halo', scene.sunX, scene.sunY, sunRadius * 3.4, [[0, look.hot, 0.55], [0.3, glowColor, 0.3], [1, glowColor, 0]]) +
        radialGradient(prefix + 'vignette', 320, 120, 380, [[0.55, PALETTE.night, 0], [1, PALETTE.night, 0.8]]);

    let markup = rect(0, 0, 640, 240, 'url(#' + prefix + 'sky)');
    markup += SKY_TEXTURES[pickFrom(randomGenerator, CATEGORY_SKIES[category])](scene);
    markup += sunDisc(scene);
    if (!curvatureRadius && chance(randomGenerator, 0.75)) {
        markup += ridgeLine(scene);
    }

    // far layer
    const farFloats = MOTIF_LIBRARY[motifs.far].floats;
    const farX = clamp(640 - focusX + randomBetween(randomGenerator, -40, 40) + (Math.abs(focusX - 320) < 40 ? pickFrom(randomGenerator, [-190, 190]) : 0), 80, 560);
    const farScale = farFloats ? randomBetween(randomGenerator, 0.5, 0.72) : randomBetween(randomGenerator, 0.6, 0.95);
    const farMarkup = farFloats ?
        placeMotif(motifs.far, skyFarStyle, randomGenerator, farX, horizonY * 0.42 + 55 * farScale, farScale, chance(randomGenerator, 0.5), withOpacity(0.85)) :
        placeMotif(motifs.far, farStyle, randomGenerator, farX, scene.horizonAt(farX) + 1.5, farScale, chance(randomGenerator, 0.5));
    if (!farFloats) {
        markup += groundShape(scene, 'url(#' + prefix + 'ground)');
        markup += strokedPath('M0 ' + formatNumber(scene.horizonAt(0)) + 'Q' + numbers(320, 2 * horizonY - scene.horizonAt(0), 640, scene.horizonAt(640)), look.hot, 0.8, withOpacity(0.45));
        markup += groundTexture(scene) + farMarkup;
    } else {
        markup += farMarkup + groundShape(scene, 'url(#' + prefix + 'ground)');
        markup += strokedPath('M0 ' + formatNumber(scene.horizonAt(0)) + 'Q' + numbers(320, 2 * horizonY - scene.horizonAt(0), 640, scene.horizonAt(640)), look.hot, 0.8, withOpacity(0.45));
        markup += groundTexture(scene);
    }

    // focal layer
    let focalScale = 0;
    let focalBaseY = 0;
    if (focalFloats) {
        const skyCenterY = horizonY * 0.47;
        focalScale = Math.min(randomBetween(randomGenerator, 1.2, 1.5), (skyCenterY - 5) / 56);
        focalBaseY = skyCenterY + 55 * focalScale;
    } else {
        focalBaseY = horizonY + randomBetween(randomGenerator, 8, 18);
        focalScale = Math.min(randomBetween(randomGenerator, 1.3, 1.75) * (scope === 'actor' ? 1.1 : 1), (focalBaseY - 6) / 118);
    }
    const focalCenterY = focalBaseY - 55 * focalScale;
    defs += radialGradient(prefix + 'focus', focusX, focalCenterY, 120 * focalScale, [[0, glowColor, 0.34], [1, glowColor, 0]]);
    markup += circle(focusX, focalCenterY, 120 * focalScale, 'url(#' + prefix + 'focus)');
    if (!focalFloats) {
        markup += ellipse(focusX, focalBaseY + 1, 96 * focalScale, 5 * focalScale, PALETTE.ink, withOpacity(0.55));
    }
    markup += placeMotif(motifs.focal, focalStyle, randomGenerator, focusX, focalBaseY, focalScale, chance(randomGenerator, 0.5));
    if (category === 'breakthrough' || category === 'security' || chance(randomGenerator, 0.45)) {
        markup += blueprintOverlay(scene, focalCenterY, 66 * focalScale);
    }

    // foreground silhouette
    if (motifs.front) {
        const frontSide = focusX < 320 ? 1 : -1;
        const frontX = clamp(focusX + frontSide * randomBetween(randomGenerator, 215, 290), 60, 580);
        const frontScale = randomBetween(randomGenerator, 0.95, 1.3);
        markup += placeMotif(motifs.front, frontStyle, randomGenerator, frontX, 246, frontScale, chance(randomGenerator, 0.5));
    }
    markup += filledPath('M0 240V' + formatNumber(randomBetween(randomGenerator, 222, 232)) + 'Q' + numbers(randomBetween(randomGenerator, 200, 440), randomBetween(randomGenerator, 226, 238), 640, randomBetween(randomGenerator, 220, 232)) + 'V240Z', PALETTE.ink);
    markup += rect(0, 0, 640, 240, 'url(#' + prefix + 'vignette)');

    return svgOpen(640, 240) + '<defs>' + defs + '</defs>' + markup + '</svg>';
}

// ---------------------------------------------------------------------------
// Role emblems (viewBox 0 0 120 120)
// ---------------------------------------------------------------------------

const EMBLEM_FRAMES = {
    shield: 'M60 5L108 17V60C108 88 86 106 60 116C34 106 12 88 12 60V17Z',
    roundel: 'M60 5A55 55 0 1 1 60 115A55 55 0 1 1 60 5Z',
    hexagon: 'M60 4L108.5 32V88L60 116L11.5 88V32Z',
    arch: 'M14 116V52A46 46 0 0 1 106 52V116Z',
    octagon: 'M36 6H84L114 36V84L84 114H36L6 84V36Z'
};

function starPolygon(centerX, centerY, outerRadius, innerRadius, pointCount, rotationRadians) {
    const pointList = [];
    for (let vertexIndex = 0; vertexIndex < pointCount * 2; vertexIndex += 1) {
        const radius = vertexIndex % 2 === 0 ? outerRadius : innerRadius;
        const angle = rotationRadians + vertexIndex * Math.PI / pointCount;
        pointList.push(centerX + Math.sin(angle) * radius, centerY - Math.cos(angle) * radius);
    }
    return pointList;
}

function gearPath(centerX, centerY, outerRadius, innerRadius, toothCount) {
    const pointList = [];
    for (let toothIndex = 0; toothIndex < toothCount; toothIndex += 1) {
        const toothAngle = toothIndex / toothCount * Math.PI * 2;
        const toothHalfAngle = Math.PI / toothCount / 2;
        const angles = [toothAngle - toothHalfAngle * 1.5, toothAngle - toothHalfAngle * 0.8, toothAngle + toothHalfAngle * 0.8, toothAngle + toothHalfAngle * 1.5];
        const radii = [innerRadius, outerRadius, outerRadius, innerRadius];
        for (let cornerIndex = 0; cornerIndex < 4; cornerIndex += 1) {
            pointList.push(centerX + Math.cos(angles[cornerIndex]) * radii[cornerIndex], centerY + Math.sin(angles[cornerIndex]) * radii[cornerIndex]);
        }
    }
    return pointsToPath(pointList, true);
}

function ringOfDots(centerX, centerY, radius, dotCount, startRadians, sweepRadians) {
    const positions = [];
    for (let dotIndex = 0; dotIndex < dotCount; dotIndex += 1) {
        const angle = startRadians + sweepRadians * dotIndex / dotCount;
        positions.push(centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius);
    }
    return positions;
}

function emblemDemocracy(colors) {
    let markup = dotField(ringOfDots(60, 62, 41, 7, Math.PI * 7 / 6, Math.PI * 4 / 6 * 7 / 6), PALETTE.teal, 4.6);
    markup += polygon([29, 50, 60, 31, 91, 50], colors.pale) + circle(60, 43, 3.2, colors.field);
    markup += rect(29, 50, 62, 5, colors.pale);
    for (let columnIndex = 0; columnIndex < 4; columnIndex += 1) {
        markup += rect(34 + columnIndex * 15, 58, 7, 25, colors.pale) + line(37.5 + columnIndex * 15, 60, 37.5 + columnIndex * 15, 81, colors.field, 0.9);
    }
    markup += rect(29, 84, 62, 4, colors.pale) + rect(24, 89.5, 72, 4, colors.accent);
    return markup;
}

function emblemAuthoritarian(colors) {
    let markup = filledPath(gearPath(60, 58, 39, 32, 12), mixColors(colors.field, PALETTE.slate, 0.35), strokeAttributes(PALETTE.slate, 1.4));
    markup += circle(60, 58, 27, colors.field);
    markup += polygon([46, 82, 46, 44, 50, 44, 50, 38, 55, 38, 55, 44, 58, 44, 58, 38, 62, 38, 62, 44, 65, 44, 65, 38, 70, 38, 70, 44, 74, 44, 74, 82], colors.pale);
    markup += filledPath('M55.5 82V70A4.5 4.5 0 0 1 64.5 70V82Z', colors.field) + rect(58.8, 50, 2.4, 9, colors.field);
    markup += rect(40, 82, 40, 4, colors.accent);
    markup += strokedPath('M46 93L60 100L74 93', colors.accent, 2.6);
    return markup;
}

function emblemTotalitarian(colors) {
    let markup = strokedPath('M24 28H96M24 36H96M30 92H90M38 100H82', PALETTE.slate, 1, withOpacity(0.6));
    markup += strokedPath('M60 20V10M52 21L46 12M68 21L74 12', colors.accent, 1.8);
    markup += polygon([60, 24, 96, 84, 24, 84], PALETTE.ink, strokeAttributes(colors.accent, 3) + ' stroke-linejoin="round"');
    markup += filledPath('M40 64Q60 44 80 64Q60 84 40 64Z', colors.pale);
    markup += circle(60, 64, 8.5, colors.accent) + circle(60, 64, 3.6, PALETTE.ink);
    return markup;
}

function emblemHaven(colors) {
    let markup = polygon([56, 40, 17, 27, 17, 47], colors.accent, withOpacity(0.35)) + polygon([64, 40, 103, 27, 103, 47], colors.accent, withOpacity(0.35));
    markup += filledPath('M34 91Q46 78 60 82Q76 78 86 91Z', PALETTE.slate);
    markup += polygon([53, 83, 56, 44, 64, 44, 67, 83], colors.pale);
    markup += polygon([54.8, 58, 65.2, 58, 65.7, 65, 54.3, 65], colors.accent) + polygon([54.2, 72, 65.8, 72, 66.3, 78, 53.7, 78], colors.accent);
    markup += rect(55, 36, 10, 8, '#f6e6a8') + polygon([52.5, 36, 60, 27, 67.5, 36], colors.pale);
    markup += strokedPath('M34 96q5 -4 10 0t10 0t10 0t10 0t10 0M42 103q5 -4 10 0t10 0t10 0', colors.accent, 1.5);
    return markup;
}

function isometricCube(centerX, centerY, cubeSize, topColor) {
    const halfWidth = cubeSize * 0.87;
    return polygon([centerX, centerY - cubeSize, centerX + halfWidth, centerY - cubeSize / 2, centerX, centerY, centerX - halfWidth, centerY - cubeSize / 2], topColor) +
        polygon([centerX - halfWidth, centerY - cubeSize / 2, centerX, centerY, centerX, centerY + cubeSize, centerX - halfWidth, centerY + cubeSize / 2], mixColors(topColor, PALETTE.night, 0.45)) +
        polygon([centerX + halfWidth, centerY - cubeSize / 2, centerX, centerY, centerX, centerY + cubeSize, centerX + halfWidth, centerY + cubeSize / 2], mixColors(topColor, PALETTE.night, 0.72));
}

function emblemCorporation(colors) {
    const cubeSize = 17;
    let markup = strokedPath('M60 16L98 38V82L60 104L22 82V38Z', colors.accent, 0.7, withOpacity(0.45));
    markup += isometricCube(60 - cubeSize * 0.87, 76, cubeSize, colors.accent) + isometricCube(60 + cubeSize * 0.87, 76, cubeSize, colors.accent);
    markup += isometricCube(60, 76 + cubeSize * 0.5, cubeSize, colors.accent);
    markup += isometricCube(60, 76 - cubeSize, cubeSize, PALETTE.teal);
    return markup;
}

function emblemCatholic(colors) {
    let markup = circle(60, 60, 46, 'none', strokeAttributes(colors.pale, 1));
    for (let petalIndex = 0; petalIndex < 12; petalIndex += 1) {
        markup += filledPath('M60 45C65.5 37 65.5 26 60 17C54.5 26 54.5 37 60 45Z', petalIndex % 2 === 0 ? colors.accent : PALETTE.rose,
            ' transform="rotate(' + (petalIndex * 30) + ' 60 60)"' + strokeAttributes(colors.field, 0.8));
    }
    markup += dotField(ringOfDots(60, 60, 39.5, 12, Math.PI / 12, Math.PI * 2), PALETTE.gold, 3.2);
    markup += circle(60, 60, 13.5, 'none', strokeAttributes(colors.pale, 1.2)) + circle(60, 60, 9, PALETTE.gold) + circle(60, 60, 3.4, colors.field);
    return markup;
}

function emblemIslamic(colors) {
    let markup = filledPath(pointsToPath(starPolygon(60, 60, 45, 34.5, 8, 0), true), colors.accent, ' fill-opacity="0.22"' + strokeAttributes(colors.accent, 1));
    markup += rect(28, 28, 64, 64, 'none', strokeAttributes(PALETTE.gold, 2.2)) + rect(28, 28, 64, 64, 'none', strokeAttributes(PALETTE.gold, 2.2) + ' transform="rotate(45 60 60)"');
    markup += circle(60, 60, 24.5, 'none', strokeAttributes(colors.pale, 1));
    markup += filledPath(pointsToPath(starPolygon(60, 60, 19, 10.5, 8, Math.PI / 8), true), colors.accent, strokeAttributes(colors.pale, 0.9));
    markup += filledPath(pointsToPath(starPolygon(60, 60, 8, 4.4, 8, 0), true), PALETTE.gold);
    return markup;
}

function emblemBuddhist(colors) {
    let markup = '';
    const petalAngles = [-64, 64, -32, 32, 0];
    for (let petalIndex = 0; petalIndex < petalAngles.length; petalIndex += 1) {
        markup += filledPath('M60 102C51 94 51 82 60 73C69 82 69 94 60 102Z', colors.accent,
            ' transform="rotate(' + petalAngles[petalIndex] + ' 60 102)"' + strokeAttributes('#ffd9a8', 1) + ' fill-opacity="0.9"');
    }
    let spokePath = '';
    for (let spokeIndex = 0; spokeIndex < 8; spokeIndex += 1) {
        const angle = spokeIndex * Math.PI / 4;
        spokePath += 'M' + numbers(60 + Math.cos(angle) * 5, 46 + Math.sin(angle) * 5) + 'L' + numbers(60 + Math.cos(angle) * 20, 46 + Math.sin(angle) * 20);
    }
    markup += circle(60, 46, 21, colors.field, strokeAttributes(PALETTE.gold, 3.2)) + circle(60, 46, 15.5, 'none', strokeAttributes(PALETTE.gold, 0.8));
    markup += strokedPath(spokePath, PALETTE.gold, 1.8) + circle(60, 46, 5, PALETTE.gold) + circle(60, 46, 2, colors.field);
    markup += dotField(ringOfDots(60, 46, 24.5, 8, 0, Math.PI * 2), PALETTE.gold, 4.4);
    return markup;
}

function emblemOpenSociety(colors) {
    let markup = strokedPath('M26 52A34 34 0 0 1 94 52', PALETTE.teal, 0.9, withOpacity(0.7));
    markup += dotField(ringOfDots(60, 52, 34, 6, Math.PI, Math.PI * 6 / 5), PALETTE.teal, 4.6);
    markup += polygon([46, 96, 70, 96, 60, 114, 20, 114], colors.pale, withOpacity(0.25));
    markup += rect(46, 42, 24, 54, '#eef6ff');
    markup += polygon([70, 42, 89, 50, 89, 104, 70, 96], colors.accent) + circle(85, 76, 1.8, colors.pale);
    markup += strokedPath('M41 50L27 43M41 64L23 62M41 78L27 84', colors.pale, 1.4, withOpacity(0.7));
    markup += rect(43, 39, 30, 3, colors.accent);
    return markup;
}

function emblemMars(colors) {
    let markup = dotField([30, 44, 42, 26, 24, 70, 94, 62, 70, 20, 98, 84], colors.pale, 1.6, withOpacity(0.8));
    markup += circle(84, 34, 11, colors.accent) + circle(80, 31, 2.6, mixColors(colors.accent, PALETTE.night, 0.35)) + circle(88, 38, 1.8, mixColors(colors.accent, PALETTE.night, 0.35));
    markup += filledPath('M14 116V100Q60 84 106 100V116Z', mixColors(PALETTE.blue, PALETTE.night, 0.55), strokeAttributes(PALETTE.blue, 1.2));
    markup += strokedPath('M66 50Q72 42 77 39', colors.pale, 1.2, ' stroke-dasharray="2 3"');
    markup += group('rotate(28 56 72)',
        polygon([51.5, 88, 56, 104, 60.5, 88], '#ffd9a8') +
        polygon([50, 76, 42, 92, 50, 88], colors.accent) + polygon([62, 76, 70, 92, 62, 88], colors.accent) +
        filledPath('M56 42C62.5 51 63 61 62 72V88H50V72C49 61 49.5 51 56 42Z', colors.pale) +
        circle(56, 62, 3.2, colors.field) + line(50, 80, 62, 80, colors.accent, 1.6));
    return markup;
}

function growBranches(startX, startY, angle, branchLength, depth, pathByDepth, tipPositions) {
    const endX = startX + Math.sin(angle) * branchLength;
    const endY = startY - Math.cos(angle) * branchLength;
    pathByDepth[depth] = (pathByDepth[depth] || '') + 'M' + numbers(startX, startY) + 'L' + numbers(endX, endY);
    if (depth === 0) {
        tipPositions.push(endX, endY);
        return;
    }
    growBranches(endX, endY, angle - 0.52, branchLength * 0.74, depth - 1, pathByDepth, tipPositions);
    growBranches(endX, endY, angle + 0.44, branchLength * 0.7, depth - 1, pathByDepth, tipPositions);
}

function emblemGreen(colors) {
    const branchPaths = [];
    const leafPositions = [];
    growBranches(60, 84, 0, 19, 4, branchPaths, leafPositions);
    const rootPaths = [];
    const rootTips = [];
    growBranches(60, 84, Math.PI, 8, 2, rootPaths, rootTips);
    let markup = strokedPath(rootPaths.join(''), PALETTE.gold, 1, withOpacity(0.8));
    markup += strokedPath('M26 84H94', colors.pale, 1.2) + strokedPath('M34 89H50M70 89H86', colors.pale, 0.7, withOpacity(0.6));
    for (let depth = 0; depth < branchPaths.length; depth += 1) {
        markup += strokedPath(branchPaths[depth], colors.pale, 0.9 + depth * 0.75);
    }
    markup += dotField(leafPositions, colors.accent, 6.4, withOpacity(0.9));
    return markup;
}

function emblemMercenary(colors) {
    let markup = circle(60, 64, 21, mixColors(PALETTE.gold, PALETTE.night, 0.55), strokeAttributes(PALETTE.gold, 2.2));
    markup += circle(60, 64, 15.5, 'none', strokeAttributes(PALETTE.gold, 0.9) + ' stroke-dasharray="2 2"');
    markup += polygon([60, 56, 66, 64, 60, 72, 54, 64], PALETTE.gold);
    for (let bladeSide = -1; bladeSide <= 1; bladeSide += 2) {
        markup += group('rotate(' + (bladeSide * 38) + ' 60 64)',
            polygon([60, 12, 63.6, 23, 63, 79, 57, 79, 56.4, 23], colors.pale, strokeAttributes(colors.field, 0.8)) +
            line(60, 24, 60, 76, PALETTE.slate, 0.8) +
            rect(50.5, 79, 19, 3.8, colors.accent) + rect(57.6, 82.8, 4.8, 12, PALETTE.slate) + circle(60, 97, 3.3, colors.accent));
    }
    return markup;
}

function emblemMilitant(colors) {
    let markup = polygon([49, 92, 49, 58, 54, 63, 58, 55, 63, 62, 68, 54, 71, 60, 71, 92], colors.pale);
    markup += line(55, 70, 55, 90, colors.field, 3, ' stroke-dasharray="3 3.4"') + line(65, 68, 65, 90, colors.field, 3, ' stroke-dasharray="3 3.4"');
    markup += group('rotate(26 74 46)', polygon([63, 49, 63, 30, 79, 30, 79, 45, 75.5, 50, 71.5, 44, 67.5, 51], colors.pale, withOpacity(0.92)) +
        line(68, 34, 68, 44, colors.field, 3, ' stroke-dasharray="3 3.4"'));
    markup += polygon([40, 92, 43, 88, 47, 92], colors.pale) + polygon([74, 92, 79, 86, 83, 92], colors.pale) + rect(38, 92, 46, 3, PALETTE.slate);
    markup += circle(60, 60, 38, 'none', strokeAttributes(colors.accent, 2.2)) + circle(60, 60, 27, 'none', strokeAttributes(colors.accent, 0.8) + ' stroke-dasharray="3 4"');
    markup += strokedPath('M60 12V33M60 87V108M12 60H33M87 60H108', colors.accent, 2.2);
    return markup;
}

function emblemDefault(colors) {
    return polygon([60, 22, 98, 60, 60, 98, 22, 60], 'none', strokeAttributes(colors.accent, 2.4)) +
        polygon([60, 36, 84, 60, 60, 84, 36, 60], colors.accent, ' fill-opacity="0.2"' + strokeAttributes(colors.pale, 1)) +
        circle(60, 60, 6, colors.pale) + strokedPath('M60 10V22M60 98V110M10 60H22M98 60H110', colors.accent, 1.2);
}

const EMBLEM_SPECIFICATIONS = {
    democracy: { frame: 'shield', accent: PALETTE.blue, draw: emblemDemocracy },
    authoritarian: { frame: 'shield', accent: PALETTE.red, draw: emblemAuthoritarian },
    totalitarian: { frame: 'shield', accent: PALETTE.red, draw: emblemTotalitarian, darkField: true },
    alib: { frame: 'shield', accent: PALETTE.teal, draw: emblemHaven },
    corporation: { frame: 'hexagon', accent: PALETTE.gold, draw: emblemCorporation },
    catholic: { frame: 'roundel', accent: PALETTE.violet, draw: emblemCatholic },
    islamic: { frame: 'roundel', accent: PALETTE.teal, draw: emblemIslamic },
    buddhist: { frame: 'roundel', accent: PALETTE.orange, draw: emblemBuddhist },
    opensoc: { frame: 'arch', accent: PALETTE.blue, draw: emblemOpenSociety },
    mars: { frame: 'arch', accent: PALETTE.orange, draw: emblemMars },
    green: { frame: 'roundel', accent: PALETTE.teal, draw: emblemGreen },
    wagner: { frame: 'octagon', accent: PALETTE.red, draw: emblemMercenary },
    alqaeda: { frame: 'octagon', accent: PALETTE.red, draw: emblemMilitant, darkField: true },
    neutral: { frame: 'roundel', accent: PALETTE.blue, draw: emblemDefault }
};

export function emblemSvg(emblemKey) {
    const knownKey = Object.prototype.hasOwnProperty.call(EMBLEM_SPECIFICATIONS, emblemKey) ? emblemKey : 'neutral';
    const specification = EMBLEM_SPECIFICATIONS[knownKey];
    const prefix = 'em' + hashString(knownKey).toString(36);
    const colors = {
        accent: specification.accent,
        pale: PALETTE.pale,
        field: specification.darkField ? PALETTE.ink : mixColors(PALETTE.night, specification.accent, 0.1)
    };
    const framePath = EMBLEM_FRAMES[specification.frame];
    const defs = radialGradient(prefix + 'field', 60, 50, 74, [[0, mixColors(PALETTE.navy, specification.accent, specification.darkField ? 0.1 : 0.26)], [1, PALETTE.ink]]);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-hidden="true"><defs>' + defs + '</defs>' +
        filledPath(framePath, 'url(#' + prefix + 'field)', strokeAttributes(specification.accent, 2.6) + ' stroke-linejoin="round"') +
        strokedPath(framePath, specification.accent, 0.8, ' transform="translate(60 60) scale(0.9) translate(-60 -60)"' + withOpacity(0.5)) +
        specification.draw(colors) + '</svg>';
}

// ---------------------------------------------------------------------------
// Doctrine icons (viewBox 0 0 64 64)
// ---------------------------------------------------------------------------

function softFill(color) {
    return ' fill-opacity="0.18"' + strokeAttributes(color, 2.2) + ' stroke-linejoin="round"';
}

const DOCTRINE_ICON_DRAWERS = {
    shield: function drawShieldIcon(accent, pale) {
        return filledPath('M32 10L50 16V31C50 43 42 50 32 55C22 50 14 43 14 31V16Z', accent, softFill(accent)) +
            strokedPath('M22 25L32 31L42 25M22 34L32 40L42 34', pale, 2.4);
    },
    blade: function drawBladeIcon(accent, pale) {
        return group('rotate(45 32 32)', polygon([32, 4, 36, 13, 35.4, 42, 28.6, 42, 28, 13], pale) + line(32, 14, 32, 40, PALETTE.slate, 0.9) +
            rect(22, 42, 20, 3.6, accent) + rect(30, 45.6, 4, 9, accent) + circle(32, 57, 2.8, accent));
    },
    lighthouse: function drawLighthouseIcon(accent, pale) {
        return polygon([36, 20, 58, 11, 58, 27], accent, withOpacity(0.4)) + polygon([28, 20, 6, 11, 6, 27], accent, withOpacity(0.4)) +
            polygon([26.5, 53, 29, 24, 35, 24, 37.5, 53], pale) + polygon([27.9, 36, 36.1, 36, 36.6, 42, 27.4, 42], accent) +
            rect(28, 16.5, 8, 7.5, accent) + polygon([26, 16.5, 32, 9.5, 38, 16.5], pale) + strokedPath('M16 55H48', pale, 2.2);
    },
    wheat: function drawWheatIcon(accent, pale) {
        return strokedPath('M32 57V14', pale, 1.8) +
            strokedPath('M32 23L25 16M32 23L39 16M32 31L24 24M32 31L40 24M32 39L24 32M32 39L40 32M32 47L25 40M32 47L39 40M32 15V9', accent, 3.6);
    },
    gear: function drawGearIcon(accent, pale) {
        return filledPath(gearPath(32, 32, 23, 17, 8), accent, softFill(accent)) + circle(32, 32, 7, 'none', strokeAttributes(pale, 2.2));
    },
    strings: function drawStringsIcon(accent, pale) {
        return strokedPath('M12 11H52', accent, 3.4) + strokedPath('M17 11V32M32 11V23M47 11V32', pale, 1) +
            circle(32, 28, 4.8, accent) + strokedPath('M32 33V46M32 37L17 32M32 37L47 32M32 46L25 57M32 46L39 57', accent, 2.6);
    },
    orbits: function drawOrbitsIcon(accent, pale) {
        return ellipse(32, 32, 25, 10, 'none', strokeAttributes(pale, 1.3) + ' transform="rotate(-28 32 32)"') +
            ellipse(32, 32, 25, 10, 'none', strokeAttributes(pale, 1.3) + ' transform="rotate(38 32 32)"') +
            circle(32, 32, 7.5, accent) + circle(53, 20.5, 3, accent) + circle(13, 17.5, 3, pale) + circle(46, 47, 2.4, accent);
    },
    walls: function drawWallsIcon(accent, pale) {
        return polygon([9, 53, 9, 27, 15, 27, 15, 21, 21, 21, 21, 27, 27, 27, 27, 13, 37, 13, 37, 27, 43, 27, 43, 21, 49, 21, 49, 27, 55, 27, 55, 53], accent, softFill(accent)) +
            strokedPath('M27 53V43A5 5 0 0 1 37 43V53', pale, 2.2) + strokedPath('M30 20H34', pale, 2);
    },
    lens: function drawLensIcon(accent, pale) {
        return circle(32, 32, 21, accent, softFill(accent)) + circle(32, 32, 13, 'none', strokeAttributes(pale, 1.2)) + circle(32, 32, 5.5, accent) +
            strokedPath('M19 25A15 15 0 0 1 29 17.5', pale, 2.2) + strokedPath('M32 5V10M32 54V59M5 32H10M54 32H59', accent, 2);
    },
    blocks: function drawBlocksIcon(accent, pale) {
        return rect(10, 41, 44, 13, accent, softFill(accent)) + rect(17, 28, 30, 13, accent, softFill(accent)) +
            rect(24, 15, 16, 13, accent, strokeAttributes(accent, 2.2) + ' fill-opacity="0.6"') + strokedPath('M32 9V4M27 6L32 3L37 6', pale, 1.8);
    },
    handDome: function drawHandDomeIcon(accent, pale) {
        return filledPath('M13 54A19 19 0 0 1 51 54Z', pale, softFill(pale)) + strokedPath('M24 54V44M32 54V40M40 54V44M9 55H55', pale, 1.6) +
            rect(26, 5, 12, 11, accent, withOpacity(0.55)) + filledPath('M17 16H47V23C47 26.5 44 29 40.5 29H23.5C20 29 17 26.5 17 23Z', accent) +
            strokedPath('M21.5 28V34M28.5 29V37M35.5 29V37M42.5 28V34', accent, 3.8);
    },
    flask: function drawFlaskIcon(accent, pale) {
        return polygon([21.5, 42, 42.5, 42, 47, 52, 17, 52], accent, withOpacity(0.55)) +
            strokedPath('M26 9H38M28.5 9V26L16 49C14.5 52.5 16.5 55 20 55H44C47.5 55 49.5 52.5 48 49L35.5 26V9', accent, 2.3) +
            circle(30, 36, 2, pale) + circle(35, 31, 1.4, pale) + circle(33, 20, 1.2, pale);
    },
    star: function drawStarIcon(accent, pale) {
        return filledPath(pointsToPath(starPolygon(30, 34, 24, 5.5, 4, 0), true), accent, ' fill-opacity="0.3"' + strokeAttributes(accent, 2) + ' stroke-linejoin="round"') +
            filledPath(pointsToPath(starPolygon(50, 14, 9, 2.2, 4, 0), true), pale) + circle(30, 34, 3, pale);
    },
    crowd: function drawCrowdIcon(accent, pale) {
        return dotField([22, 19, 32, 17, 42, 19], accent, 7, withOpacity(0.45)) + dotField([17, 31, 27, 29, 37, 29, 47, 31], accent, 9, withOpacity(0.7)) +
            dotField([12, 46, 22, 44, 42, 44, 52, 46], accent, 11) + circle(32, 44, 6, pale) + strokedPath('M8 57H56', pale, 1.6);
    },
    columns: function drawColumnsIcon(accent, pale) {
        return polygon([9, 23, 32, 9, 55, 23], accent, softFill(accent)) + flatStrokedPath('M15 28V48M26.3 28V48M37.7 28V48M49 28V48', pale, 4.2) +
            rect(9, 50, 46, 4.5, accent);
    },
    fist: function drawFistIcon(accent, pale) {
        return polygon([25, 59, 26, 38, 40, 38, 41, 59], accent, withOpacity(0.6)) + rect(21, 15, 23, 22, accent, ' rx="4.5"') +
            strokedPath('M27 15V26M32.5 15V26M38 15V26', PALETTE.night, 1.5) + rect(18, 27, 20, 7, pale, ' rx="3.5"') +
            strokedPath('M12 14L8 10M52 14L56 10M32 8V3', pale, 1.8);
    },
    flame: function drawFlameIcon(accent, pale) {
        return filledPath('M32 6C40 19 48 25 46.5 40C45.5 50 39 57 32 57C25 57 18.5 50 17.5 40C16.8 32 23.5 28 25.5 19C28 23 30 25.5 31 28C31.5 20 30 13 32 6Z', accent, ' fill-opacity="0.3"' + strokeAttributes(accent, 2.2) + ' stroke-linejoin="round"') +
            filledPath('M32 34C36.5 40 38.5 44.5 36.5 49.5C35 53 29 53 27.5 49.5C25.5 44.5 29.5 40 32 34Z', pale);
    },
    harbour: function drawHarbourIcon(accent, pale) {
        return circle(32, 13, 4.5, 'none', strokeAttributes(pale, 2.2)) +
            strokedPath('M32 17.5V54M22 26H42M13 39C15 50 23.5 54.5 32 54.5C40.5 54.5 49 50 51 39M13 39L9.5 46M13 39L20 42.5M51 39L54.5 46M51 39L44 42.5', accent, 2.6);
    }
};

const DOCTRINE_KEYWORDS = [
    [/arsenal|war|machine|rearm|blood|conquer|contain/, ['shield', 'blade']],
    [/beacon|soft|hearts|spark|tide/, ['lighthouse']],
    [/abundance|dividend|develop|landing|boom|takeoff|catch/, ['wheat', 'gear']],
    [/sphere|puppet|client|network|domino/, ['strings', 'orbits']],
    [/fortress|glass|watchtower|guardrail|unshake|eternal/, ['walls', 'lens']],
    [/platform|monopoly|market|largest|percent/, ['blocks']],
    [/shadow|capture|capital|great_power/, ['handDome']],
    [/frontier|lab|advanced|accelerando|library/, ['flask', 'star']],
    [/mass|movement|stronghold|voices/, ['crowd']],
    [/corridor|power|shift|broker/, ['columns']],
    [/direct|action|pressure|fall/, ['fist', 'flame']],
    [/charter|haven|entrepot|tenant|neutral/, ['harbour']],
    [/indispensable|node/, ['network']],
    [/frontline/, ['front']],
    [/sanctuary/, ['island']],
    [/patron/, ['scales']],
    [/hermit|bomb/, ['radiation']],
    [/soldier|hire/, ['blade']]
];

function generatedSigil(randomGenerator, accent, pale) {
    const outerCount = randomInteger(randomGenerator, 3, 7);
    const innerCount = pickFrom(randomGenerator, [3, 4, outerCount]);
    const outerRotation = randomBetween(randomGenerator, 0, Math.PI);
    const outerPoints = starPolygon(32, 32, 23, chance(randomGenerator, 0.5) ? 23 * Math.cos(Math.PI / outerCount) : randomBetween(randomGenerator, 9, 14), outerCount, outerRotation);
    let spokePath = '';
    for (let spokeIndex = 0; spokeIndex < outerCount; spokeIndex += 1) {
        spokePath += 'M32 32L' + numbers(outerPoints[spokeIndex * 4], outerPoints[spokeIndex * 4 + 1]);
    }
    return filledPath(pointsToPath(outerPoints, true), accent, softFill(accent)) +
        strokedPath(spokePath, accent, 1, withOpacity(0.7)) +
        filledPath(pointsToPath(starPolygon(32, 32, 11, 11 * Math.cos(Math.PI / innerCount), innerCount, outerRotation + Math.PI / innerCount), true), PALETTE.night, strokeAttributes(pale, 1.6) + ' stroke-linejoin="round"') +
        circle(32, 32, 3, pale) + circle(32, 32, 27.5, 'none', strokeAttributes(accent, 0.8) + ' stroke-dasharray="' + numbers(randomBetween(randomGenerator, 2, 12), randomBetween(randomGenerator, 2, 6)) + '"' + withOpacity(0.7));
}

// The colour of a doctrine and a drawer of its picture (accent, pale) => markup, the same every time for one doctrine.
function doctrinePicture(doctrineId) {
    const identifier = String(doctrineId === undefined || doctrineId === null ? '' : doctrineId).toLowerCase();
    const seed = hashString('doctrine|' + identifier);
    const randomGenerator = createRandomGenerator(seed);
    const accent = pickFrom(randomGenerator, [PALETTE.blue, PALETTE.teal, PALETTE.orange, PALETTE.gold, PALETTE.violet, PALETTE.blue, PALETTE.teal]);
    let motifName = null;
    for (let ruleIndex = 0; ruleIndex < DOCTRINE_KEYWORDS.length && !motifName; ruleIndex += 1) {
        if (DOCTRINE_KEYWORDS[ruleIndex][0].test(identifier)) {
            motifName = pickFrom(randomGenerator, DOCTRINE_KEYWORDS[ruleIndex][1]);
        }
    }
    const drawer = motifName ? (DOCTRINE_ICON_DRAWERS[motifName] || FOCUS_ICON_DRAWERS[motifName]) : function (pictureAccent, pale) { return generatedSigil(randomGenerator, pictureAccent, pale); };
    return { seed: seed, accent: accent, drawer: drawer };
}

export function doctrineIconSvg(doctrineId) {
    const picture = doctrinePicture(doctrineId);
    const accent = picture.accent;
    const prefix = 'dc' + picture.seed.toString(36);
    const iconMarkup = picture.drawer(accent, PALETTE.pale);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-hidden="true"><defs>' +
        radialGradient(prefix + 'back', 32, 26, 44, [[0, mixColors(PALETTE.navy, accent, 0.2)], [1, PALETTE.ink]]) + '</defs>' +
        rect(1, 1, 62, 62, 'url(#' + prefix + 'back)', strokeAttributes(accent, 1) + ' stroke-opacity="0.45"') +
        iconMarkup + '</svg>';
}

// ---------------------------------------------------------------------------
// Focus icons (viewBox 0 0 64 64): one for each focus of a focus tree
// ---------------------------------------------------------------------------

function coinStack(centerX, bottomY, coinCount, color) {
    let markup = '';
    for (let coinIndex = 0; coinIndex < coinCount; coinIndex += 1) {
        markup += ellipse(centerX, bottomY - coinIndex * 6, 9, 3.6, PALETTE.night, strokeAttributes(color, 2));
    }
    return markup;
}

const WAVE_LINE = 'M6 57C12 53 16 61 22 57C28 53 32 61 38 57C44 53 48 61 58 57';

const FOCUS_ICON_DRAWERS = {
    chip: function drawChipIcon(accent, pale) {
        return strokedPath('M26 20V11M32 20V11M38 20V11M26 44V53M32 44V53M38 44V53M20 26H11M20 32H11M20 38H11M44 26H53M44 32H53M44 38H53', pale, 2) +
            rect(20, 20, 24, 24, accent, softFill(accent) + ' rx="3"') + rect(27, 27, 10, 10, pale, ' rx="1.5"' + withOpacity(0.85));
    },
    robot: function drawRobotIcon(accent, pale) {
        return strokedPath('M32 22V13M17 32H10M47 32H54M24 46V55M40 46V55', accent, 2.4) + circle(32, 11, 2.8, pale) +
            rect(17, 22, 30, 24, accent, softFill(accent) + ' rx="5"') + circle(26, 32, 3.2, pale) + circle(38, 32, 3.2, pale) + strokedPath('M26 40H38', pale, 2);
    },
    ship: function drawShipIcon(accent, pale) {
        return rect(23, 29, 18, 11, accent, withOpacity(0.55)) + strokedPath('M32 29V12M32 14L45 20L32 25', pale, 2) +
            polygon([8, 40, 56, 40, 49, 52, 15, 52], accent, softFill(accent)) + strokedPath(WAVE_LINE, pale, 1.6);
    },
    barrel: function drawBarrelIcon(accent, pale) {
        return strokedPath('M18 16V48M46 16V48M18 48A14 5 0 0 0 46 48', accent, 2.2) + ellipse(32, 16, 14, 5, accent, softFill(accent)) +
            filledPath('M32 26C36 32 38.5 35 38.5 39A6.5 6.5 0 0 1 25.5 39C25.5 35 28 32 32 26Z', pale);
    },
    tower: function drawTowerIcon(accent, pale) {
        return strokedPath('M27 13C25 10.5 29 8.5 27 6M37 13C35 10.5 39 8.5 37 6', pale, 2) +
            filledPath('M20 54C24.5 40 24.5 30 21 18H43C39.5 30 39.5 40 44 54Z', accent, softFill(accent)) + strokedPath('M9 55H55', pale, 1.6);
    },
    cross: function drawCrossIcon(accent, pale) {
        return circle(32, 23, 14, 'none', strokeAttributes(pale, 1.3) + withOpacity(0.75)) + flatStrokedPath('M32 7V57M18 23H46', accent, 5.5);
    },
    bridge: function drawBridgeIcon(accent, pale) {
        return strokedPath('M10 40C18 17 46 17 54 40', pale, 2.2) + strokedPath('M18 40V29M25 40V24.5M32 40V23M39 40V24.5M46 40V29', pale, 1.4) +
            strokedPath('M6 40H58M12 40V53M52 40V53', accent, 3) + strokedPath(WAVE_LINE, pale, 1.4, withOpacity(0.7));
    },
    coins: function drawCoinsIcon(accent, pale) {
        return coinStack(17, 50, 2, accent) + coinStack(32, 50, 5, pale) + coinStack(47, 50, 3, accent);
    },
    hourglass: function drawHourglassIcon(accent, pale) {
        return filledPath('M21 9C21 22 30 26 30 32C30 38 21 42 21 55H43C43 42 34 38 34 32C34 26 43 22 43 9Z', accent, softFill(accent)) +
            strokedPath('M17 9H47M17 55H47', accent, 3.2) + polygon([25.5, 51, 32, 42, 38.5, 51], pale) + strokedPath('M32 29V39', pale, 1.5);
    },
    globe: function drawGlobeIcon(accent, pale) {
        return circle(32, 32, 22, accent, softFill(accent)) + ellipse(32, 32, 9.5, 22, 'none', strokeAttributes(pale, 1.3)) +
            strokedPath('M10 32H54M14 20.5H50M14 43.5H50', pale, 1.3);
    },
    scales: function drawScalesIcon(accent, pale) {
        return strokedPath('M32 9V52M22 54H42M12 17H52', accent, 2.6) + strokedPath('M12 17L6 33M12 17L18 33M52 17L46 37M52 17L58 37', pale, 1.5) +
            filledPath('M5 33A7 5.5 0 0 0 19 33Z', pale) + filledPath('M45 37A7 5.5 0 0 0 59 37Z', pale);
    },
    book: function drawBookIcon(accent, pale) {
        return filledPath('M32 18C26 13 16 12 9 14V48C16 46 26 47 32 52C38 47 48 46 55 48V14C48 12 38 13 32 18Z', accent, softFill(accent)) +
            strokedPath('M32 18V52', accent, 2) + strokedPath('M15 23C20 22 24 23 27 25M15 31C20 30 24 31 27 33M37 25C40 23 44 22 49 23M37 33C40 31 44 30 49 31', pale, 1.5);
    },
    factory: function drawFactoryIcon(accent, pale) {
        return rect(46, 13, 7, 41, accent, withOpacity(0.6)) + strokedPath('M49.5 9C47.5 7 51.5 5.5 49.5 3.5', pale, 1.8) +
            polygon([8, 54, 8, 33, 20, 25, 20, 33, 32, 25, 32, 33, 44, 25, 44, 54], accent, softFill(accent)) + rect(14, 41, 6, 6, pale) + rect(26, 41, 6, 6, pale);
    },
    bolt: function drawBoltIcon(accent, pale) {
        return circle(32, 32, 25, 'none', strokeAttributes(pale, 1.1) + ' stroke-dasharray="3 5"' + withOpacity(0.7)) +
            polygon([37, 6, 15, 36, 29, 36, 25, 58, 49, 27, 35, 27], accent, ' fill-opacity="0.35"' + strokeAttributes(accent, 2.2) + ' stroke-linejoin="round"');
    },
    drone: function drawDroneIcon(accent, pale) {
        return strokedPath('M16 19L48 45M48 19L16 45', accent, 2.6) + circle(16, 19, 7.5, 'none', strokeAttributes(pale, 1.6)) + circle(48, 19, 7.5, 'none', strokeAttributes(pale, 1.6)) +
            circle(16, 45, 7.5, 'none', strokeAttributes(pale, 1.6)) + circle(48, 45, 7.5, 'none', strokeAttributes(pale, 1.6)) + rect(24, 25, 16, 14, accent, ' rx="4"') + circle(32, 32, 2.6, pale);
    },
    front: function drawFrontIcon(accent, pale) {
        return strokedPath('M12 24L20 14M20 24L12 14M28 24L36 14M36 24L28 14M44 24L52 14M52 24L44 14', pale, 1.9) +
            strokedPath('M6 44L16 34L26 44L36 34L46 44L58 32', accent, 3.2) + strokedPath('M6 55H58', pale, 1.5, ' stroke-dasharray="5 5"');
    },
    splitHouse: function drawSplitHouseIcon(accent, pale) {
        return polygon([9, 31, 32, 11, 55, 31], accent, softFill(accent)) + strokedPath('M14 31V54H50V31', accent, 2.2) + strokedPath('M32 11L28.5 24L35.5 33L28.5 43L33 54', pale, 2.4);
    },
    crane: function drawCraneIcon(accent, pale) {
        return strokedPath('M15 56V14M23 56V14M15 50L23 42L15 34L23 26L15 18', accent, 1.7) + strokedPath('M6 14H56M19 5L6 14M19 5L50 14M19 5V14M9 56H29', accent, 2.4) +
            rect(6, 14, 7, 7, accent) + strokedPath('M43 14L37 31M43 14L49 31', pale, 1.4) + rect(33, 31, 20, 4.5, pale) + rect(33, 46, 20, 10, accent, softFill(accent));
    },
    gate: function drawGateIcon(accent, pale) {
        return strokedPath('M19 19V56M45 19V56', pale, 3.4) + strokedPath('M8 15C20 20 44 20 56 15', accent, 3.6) + strokedPath('M13 27H51M32 19V27', accent, 2.6);
    },
    door: function drawDoorIcon(accent, pale) {
        return polygon([36, 20, 55, 26, 55, 52, 36, 56], pale, withOpacity(0.16)) + strokedPath('M16 57V9H48V57M9 57H55', accent, 2.4) +
            polygon([19, 12, 36, 18, 36, 58, 19, 55], pale, withOpacity(0.9)) + circle(32, 37, 1.9, PALETTE.night);
    },
    skyline: function drawSkylineIcon(accent, pale) {
        return rect(9, 31, 10, 23, accent, softFill(accent)) + rect(21, 14, 12, 40, accent, softFill(accent)) + rect(35, 24, 9, 30, accent, softFill(accent)) + rect(46, 36, 10, 18, accent, softFill(accent)) +
            dotField([25, 21, 29, 21, 25, 28, 29, 28, 25, 35, 29, 35, 39.5, 31, 39.5, 38, 14, 38, 51, 43], pale, 2.4) + strokedPath('M6 55H58', pale, 1.6);
    },
    network: function drawNetworkIcon(accent, pale) {
        return strokedPath('M32 14L14 29M32 14L50 29M14 29L22 50M50 29L42 50M22 50H42M32 33L32 14M32 33L14 29M32 33L50 29M32 33L22 50M32 33L42 50', accent, 1.7) +
            circle(32, 14, 4.2, pale) + circle(14, 29, 4.2, pale) + circle(50, 29, 4.2, pale) + circle(22, 50, 4.2, pale) + circle(42, 50, 4.2, pale) + circle(32, 33, 5.5, accent);
    },
    island: function drawIslandIcon(accent, pale) {
        return circle(46, 16, 5.5, pale, withOpacity(0.8)) + filledPath('M10 45C16 31 25 23 34 26C44 28.5 50 37 55 45Z', accent, softFill(accent)) +
            strokedPath('M6 50C12 46 16 54 22 50C28 46 32 54 38 50C44 46 48 54 58 50', pale, 1.6) + strokedPath(WAVE_LINE, pale, 1.3, withOpacity(0.6));
    },
    porcupine: function drawPorcupineIcon(accent, pale) {
        return strokedPath('M17 33L8 23M23 27L18 13M31 25L30 9M39 26L43 11M46 30L54 18M51 37L60 30', pale, 2.2) +
            filledPath('M11 47A21 19 0 0 1 53 47Z', accent, softFill(accent)) + circle(18, 41.5, 1.7, pale) + strokedPath('M7 48H57', pale, 1.6);
    },
    chair: function drawChairIcon(accent, pale) {
        return strokedPath('M20 8V56M44 34V56', accent, 3.2) + rect(20, 30, 24, 6, accent) + strokedPath('M20 12H31V30M25.5 12V30', pale, 1.8) + strokedPath('M12 57H52', pale, 1.5);
    },
    laurel: function drawLaurelIcon(accent, pale) {
        return strokedPath('M32 55C18 51 10 39 13 21M32 55C46 51 54 39 51 21', accent, 2.2) +
            strokedPath('M13 23L8 15M12 32L5 27M15 41L7 39M21 48.5L14 49.5M51 23L56 15M52 32L59 27M49 41L57 39M43 48.5L50 49.5', accent, 3.2) +
            filledPath(pointsToPath(starPolygon(32, 28, 12, 5, 5, 0), true), pale);
    },
    chain: function drawChainIcon(accent, pale) {
        return rect(9, 23, 27, 18, 'none', strokeAttributes(accent, 3.4) + ' rx="9"') + rect(28, 23, 27, 18, 'none', strokeAttributes(pale, 3.4) + ' rx="9"');
    },
    strait: function drawStraitIcon(accent, pale) {
        return filledPath('M6 9C17 16 14 30 21 38C24 46 15 52 6 56Z', accent, softFill(accent)) + filledPath('M58 11C49 20 52 30 45 36C41 44 50 52 58 54Z', pale, softFill(pale)) +
            strokedPath('M27 22C30 20 33 24 36 22M27 32C30 30 33 34 36 32M28 42C31 40 34 44 37 42', accent, 1.7);
    },
    church: function drawChurchIcon(accent, pale) {
        return strokedPath('M32 19V6M27.5 10.5H36.5', pale, 2.2) + filledPath('M18 55V31L32 19L46 31V55Z', accent, softFill(accent)) +
            strokedPath('M28 55V44A4 4 0 0 1 36 44V55', pale, 2) + strokedPath('M10 56H54', pale, 1.5);
    },
    compass: function drawCompassIcon(accent, pale) {
        return circle(32, 32, 23, accent, softFill(accent)) + strokedPath('M32 9V14M32 50V55M9 32H14M50 32H55', pale, 1.8) +
            group('rotate(38 32 32)', polygon([32, 13, 37.5, 32, 26.5, 32], pale) + polygon([32, 51, 37.5, 32, 26.5, 32], accent, withOpacity(0.75))) + circle(32, 32, 2.2, PALETTE.night);
    },
    snowflake: function drawSnowflakeIcon(accent, pale) {
        return strokedPath('M32 7V57M10.5 19.5L53.5 44.5M53.5 19.5L10.5 44.5', accent, 2.6) +
            strokedPath('M32 15L26.5 9.5M32 15L37.5 9.5M32 49L26.5 54.5M32 49L37.5 54.5M17.5 23.5L10 25.5M17.5 23.5L15.5 16M46.5 40.5L54 38.5M46.5 40.5L48.5 48M46.5 23.5L54 25.5M46.5 23.5L48.5 16M17.5 40.5L10 38.5M17.5 40.5L15.5 48', pale, 1.8);
    },
    bill: function drawBillIcon(accent, pale) {
        return filledPath('M18 8H46V56L41.3 52L36.7 56L32 52L27.3 56L22.7 52L18 56Z', accent, softFill(accent)) + strokedPath('M24 18H40M24 26H40M24 34H33', pale, 2) + strokedPath('M35 43H41', pale, 3);
    },
    heart: function drawHeartIcon(accent, pale) {
        return filledPath('M32 53C14 41 9 28 16 20C21 14 29 16 32 23C35 16 43 14 48 20C55 28 50 41 32 53Z', accent, softFill(accent)) + strokedPath('M19.5 27C19.5 23.5 22 21.5 25 21.5', pale, 2.2);
    },
    key: function drawKeyIcon(accent, pale) {
        return strokedPath('M29 31L53 55M45 47L51.5 40.5M38.5 40.5L44 35', accent, 3.2) + circle(21, 23, 11, PALETTE.night, strokeAttributes(accent, 3.2)) + circle(21, 23, 3.4, pale);
    },
    radiation: function drawRadiationIcon(accent, pale) {
        let bladesMarkup = '';
        for (let bladeIndex = 0; bladeIndex < 3; bladeIndex += 1) {
            bladesMarkup += group('rotate(' + (bladeIndex * 120) + ' 32 32)', filledPath('M27 23.3L20.5 12.1A23 23 0 0 1 43.5 12.1L37 23.3A10 10 0 0 0 27 23.3Z', accent));
        }
        return circle(32, 32, 26, 'none', strokeAttributes(pale, 1.2) + withOpacity(0.7)) + bladesMarkup + circle(32, 32, 4.6, pale);
    },
    fork: function drawForkIcon(accent, pale) {
        return strokedPath('M32 57V35L13 13M32 35L51 13', accent, 3.2) + strokedPath('M13 24V13H24M51 24V13H40', pale, 2.8) + circle(32, 35, 3.2, pale);
    }
};

const FOCUS_ICON_TONES = { problem: PALETTE.orange, answer: PALETTE.blue, goal: PALETTE.gold };

// ---------------------------------------------------------------------------
// Focus badges: the picture of a focus set in an enamelled metal badge, as on a medal or an order. The kind of focus
// gives the badge: a problem is a bronze shield on crossed swords; an answer a steel seal in silver laurels on a blue
// ribbon; a goal a gold medal on a sunburst, in a laurel wreath, on a red ribbon, under a star.
// The badge is drawn on the 64 x 64 square of the old icon (its medallion fills it) and reaches out of it on all sides:
// the viewBox runs from -16 to 80 across and from -12 to 72 down.
// ---------------------------------------------------------------------------

const BADGE_VIEW_BOX = '-16 -12 96 84';
const BADGE_CENTER_X = 32;
const BADGE_CENTER_Y = 30;
// the metals, from the lit top edge to the shaded foot
const BADGE_METALS = {
    gold: [[0, '#fff3c4'], [0.35, '#eac463'], [0.7, '#a8781e'], [1, '#553807']],
    steel: [[0, '#f4f8fc'], [0.35, '#bccbdb'], [0.7, '#6c8198'], [1, '#26364a']],
    bronze: [[0, '#ffdcbc'], [0.35, '#d98c52'], [0.7, '#8c4a1f'], [1, '#3a1a06']]
};
const BADGE_KINDS = {
    problem: { metal: 'bronze', ribbon: null },
    answer: { metal: 'steel', ribbon: PALETTE.blue },
    goal: { metal: 'gold', ribbon: PALETTE.red },
    direction: { metal: 'steel', ribbon: null }
};
const BADGE_OUTLINE = strokeAttributes(PALETTE.night, 1.1) + ' stroke-linejoin="round"';

// A laurel branch up one side of the medallion: a stem along an arc, from near the foot (180 degrees, measured clockwise
// from the top) to `endDegrees`, with pairs of leaves pointing on towards its tip, and one leaf at the tip.
function laurelBranch(startDegrees, endDegrees, arcRadius, leafFill) {
    const leafOutline = strokeAttributes(PALETTE.night, 0.6);
    const pointAt = function (angleDegrees) {
        const angleRadians = angleDegrees * Math.PI / 180;
        return [BADGE_CENTER_X + Math.sin(angleRadians) * arcRadius, BADGE_CENTER_Y - Math.cos(angleRadians) * arcRadius];
    };
    const startPoint = pointAt(startDegrees);
    const endPoint = pointAt(endDegrees);
    const sweepFlag = endDegrees > startDegrees ? 1 : 0;
    let markup = strokedPath('M' + numbers(startPoint[0], startPoint[1]) + 'A' + numbers(arcRadius, arcRadius) + ' 0 0 ' + sweepFlag + ' ' + numbers(endPoint[0], endPoint[1]), leafFill, 1.4);
    const pairCount = 6;
    for (let pairIndex = 0; pairIndex <= pairCount; pairIndex += 1) {
        const angleDegrees = startDegrees + (endDegrees - startDegrees) * pairIndex / pairCount;
        const point = pointAt(angleDegrees);
        // the direction of the stem here, towards the tip
        const stemDegrees = endDegrees > startDegrees ? angleDegrees : angleDegrees + 180;
        const leafLength = 4.4 - pairIndex * 0.22;
        const leaf = function (spreadDegrees) {
            return group('rotate(' + spreadDegrees + ')', ellipse(leafLength, 0, leafLength, 1.8, leafFill, leafOutline));
        };
        const leaves = pairIndex === pairCount ? leaf(0) : leaf(-40) + leaf(40);
        markup += group('translate(' + numbers(point[0], point[1]) + ') rotate(' + formatNumber(stemDegrees) + ')', leaves);
    }
    return markup;
}

// A ribbon across the foot of the badge, its two ends folded behind and cut in a swallowtail.
function badgeRibbon(ribbonColor) {
    const bandColor = mixColors(ribbonColor, PALETTE.night, 0.25);
    const tailColor = mixColors(ribbonColor, PALETTE.night, 0.55);
    return polygon([-8, 55, 10, 53, 10, 64, -8, 67, -3, 61], tailColor, BADGE_OUTLINE) +
        polygon([72, 55, 54, 53, 54, 64, 72, 67, 67, 61], tailColor, BADGE_OUTLINE) +
        filledPath('M6 52Q32 60 58 52L58 61Q32 69 6 61Z', bandColor, BADGE_OUTLINE) +
        strokedPath('M8 54.4Q32 62 56 54.4', mixColors(ribbonColor, PALETTE.white, 0.45), 0.9, withOpacity(0.7));
}

// The round field of enamel inside a rim, with a gloss across its top.
function enamelDisc(fieldRadius, fieldFill) {
    return circle(BADGE_CENTER_X, BADGE_CENTER_Y, fieldRadius, fieldFill, BADGE_OUTLINE) +
        circle(BADGE_CENTER_X, BADGE_CENTER_Y, fieldRadius - 1.4, 'none', strokeAttributes(PALETTE.white, 0.6) + withOpacity(0.25)) +
        ellipse(BADGE_CENTER_X, BADGE_CENTER_Y - fieldRadius * 0.5, fieldRadius * 0.7, fieldRadius * 0.32, PALETTE.white, withOpacity(0.1));
}

function crossedSwords(steelFill) {
    let markup = '';
    for (const side of [-1, 1]) {
        // a sword from its point, high on one side, down across the badge to its hilt low on the other
        const transform = 'rotate(' + (side * 42) + ' ' + numbers(BADGE_CENTER_X, BADGE_CENTER_Y) + ')';
        markup += group(transform,
            filledPath('M32 -10L35 -5V52H29V-5Z', steelFill, BADGE_OUTLINE) +
            rect(23, 52, 18, 3.6, steelFill, BADGE_OUTLINE + ' rx="1.2"') +
            rect(30.4, 55.6, 3.2, 8, PALETTE.slate, BADGE_OUTLINE) + circle(32, 65.4, 2.6, steelFill, BADGE_OUTLINE));
    }
    return markup;
}

// A pair of spread wings behind the medallion, four feathers a side.
function spreadWings(featherFill) {
    let featherMarkup = '';
    for (let featherIndex = 0; featherIndex < 4; featherIndex += 1) {
        const featherLength = 26 - featherIndex * 3.5;
        const featherDegrees = -32 + featherIndex * 20;
        featherMarkup += group('translate(' + numbers(BADGE_CENTER_X + 14, BADGE_CENTER_Y - 2) + ') rotate(' + featherDegrees + ')',
            filledPath('M0 -3.2C' + numbers(featherLength * 0.5, -5.4, featherLength * 0.85, -3.6, featherLength, 0) + 'C' + numbers(featherLength * 0.8, 2.6, featherLength * 0.4, 3.6, 0, 3.2) + 'Z', featherFill, BADGE_OUTLINE.replace('1.1', '0.7')));
    }
    return featherMarkup + group('translate(' + (2 * BADGE_CENTER_X) + ' 0) scale(-1 1)', featherMarkup);
}

// The badge of one focus. `tone` says what kind of box it is: 'problem', 'answer' or 'goal'.
export function focusIconSvg(iconName, tone) {
    const kindName = BADGE_KINDS[tone] ? tone : 'answer';
    const drawer = FOCUS_ICON_DRAWERS[iconName] || DOCTRINE_ICON_DRAWERS[iconName];
    const seed = hashString('focus|' + iconName + '|' + kindName);
    return focusBadgeSvg(kindName, FOCUS_ICON_TONES[kindName], drawer || function (pictureAccent, pale) { return generatedSigil(createRandomGenerator(seed), pictureAccent, pale); });
}

// The badge of a direction, the focus that adopts a doctrine: the doctrine's picture on a winged medallion, enamelled in
// the doctrine's colour.
export function directionBadgeSvg(doctrineId) {
    const picture = doctrinePicture(doctrineId);
    return focusBadgeSvg('direction', picture.accent, picture.drawer);
}

// Each badge drawn gets ids of its own: a fill that points at the gradient of a badge in a hidden panel is drawn as nothing.
let badgesDrawnCount = 0;

function focusBadgeSvg(kindName, accent, drawer) {
    const kind = BADGE_KINDS[kindName];
    badgesDrawnCount += 1;
    const prefix = 'fb' + badgesDrawnCount.toString(36) + '_';
    const metalFill = 'url(#' + prefix + 'metal)';
    const fieldFill = 'url(#' + prefix + 'field)';
    // the picture, bright on the dark enamel
    const pictureAccent = mixColors(accent, PALETTE.white, 0.35);
    const pictureMarkup = drawer(pictureAccent, PALETTE.white);
    const definitions = verticalGradient(prefix + 'metal', -10, 70, BADGE_METALS[kind.metal]) +
        radialGradient(prefix + 'field', BADGE_CENTER_X, BADGE_CENTER_Y - 7, 26, [[0, mixColors(PALETTE.navy, accent, 0.42)], [1, mixColors(PALETTE.ink, accent, 0.1)]]);
    let markup = '';
    let pictureScale = 0.6;
    if (kindName === 'problem') {
        markup += crossedSwords('url(#' + prefix + 'blade)');
        markup += filledPath('M32 2L57 10V30C57 46 46 54 32 60C18 54 7 46 7 30V10Z', metalFill, BADGE_OUTLINE) +
            filledPath('M32 7.5L52 14V30C52 42.5 43.5 49.5 32 54.5C20.5 49.5 12 42.5 12 30V14Z', fieldFill, BADGE_OUTLINE) +
            ellipse(32, 18, 14, 5.5, PALETTE.white, withOpacity(0.1));
        for (const rivet of [[32, 4.8], [54.4, 12.2], [9.6, 12.2], [32, 57.2]]) markup += circle(rivet[0], rivet[1], 1.1, PALETTE.white, withOpacity(0.55));
        pictureScale = 0.56;
    } else if (kindName === 'answer') {
        markup += laurelBranch(200, 305, 29, metalFill) + laurelBranch(160, 55, 29, metalFill);
        markup += polygon(starPolygon(BADGE_CENTER_X, BADGE_CENTER_Y, 26.5, 24, 30, 0), metalFill, BADGE_OUTLINE) +
            circle(BADGE_CENTER_X, BADGE_CENTER_Y, 22.6, 'none', strokeAttributes(PALETTE.night, 0.8) + withOpacity(0.6)) +
            enamelDisc(21, fieldFill);
        markup += badgeRibbon(kind.ribbon);
    } else if (kindName === 'direction') {
        markup += spreadWings(metalFill);
        markup += circle(BADGE_CENTER_X, BADGE_CENTER_Y, 24, metalFill, BADGE_OUTLINE) +
            circle(BADGE_CENTER_X, BADGE_CENTER_Y, 22.2, 'none', strokeAttributes(PALETTE.white, 0.7) + withOpacity(0.45)) +
            enamelDisc(20, fieldFill) + polygon([BADGE_CENTER_X - 5, 56, BADGE_CENTER_X + 5, 56, BADGE_CENTER_X, 63], metalFill, BADGE_OUTLINE);
        pictureScale = 0.56;
    } else {
        markup += polygon(starPolygon(BADGE_CENTER_X, BADGE_CENTER_Y, 41, 27, 12, 0), metalFill, BADGE_OUTLINE);
        markup += laurelBranch(200, 300, 29, metalFill) + laurelBranch(160, 60, 29, metalFill);
        markup += circle(BADGE_CENTER_X, BADGE_CENTER_Y, 25, metalFill, BADGE_OUTLINE) +
            circle(BADGE_CENTER_X, BADGE_CENTER_Y, 23.2, 'none', strokeAttributes(PALETTE.white, 0.7) + withOpacity(0.45)) +
            enamelDisc(20.5, fieldFill);
        markup += badgeRibbon(kind.ribbon) + polygon(starPolygon(BADGE_CENTER_X, -3, 6.5, 2.8, 5, 0), metalFill, BADGE_OUTLINE);
    }
    markup += group('translate(' + numbers(BADGE_CENTER_X, BADGE_CENTER_Y) + ') scale(' + pictureScale + ') translate(-32 -32)', pictureMarkup);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + BADGE_VIEW_BOX + '" role="img" aria-hidden="true"><defs>' + definitions +
        verticalGradient(prefix + 'blade', -10, 70, BADGE_METALS.steel) + '</defs>' + markup + '</svg>';
}

export function hasFocusIcon(iconName) {
    return Boolean(FOCUS_ICON_DRAWERS[iconName] || DOCTRINE_ICON_DRAWERS[iconName]);
}

// ---------------------------------------------------------------------------
// Wide scenes: endings and title (viewBox 0 0 960 360)
// ---------------------------------------------------------------------------

function horizontalGradient(gradientId, leftX, rightX, stopList) {
    return '<linearGradient id="' + gradientId + '" gradientUnits="userSpaceOnUse" x1="' + formatNumber(leftX) + '" y1="0" x2="' + formatNumber(rightX) +
        '" y2="0">' + gradientStops(stopList) + '</linearGradient>';
}

function motifStyle(body, shade, lineColor, light) {
    return { body: body, shade: shade, line: lineColor, light: light };
}

function starDots(randomGenerator, starCount, leftEdge, rightEdge, lowestY) {
    const smallStars = [];
    const largeStars = [];
    for (let starIndex = 0; starIndex < starCount; starIndex += 1) {
        const starX = randomBetween(randomGenerator, leftEdge, rightEdge);
        const starY = Math.pow(randomGenerator(), 1.5) * lowestY;
        if (starIndex % 7 === 0) {
            largeStars.push(starX, starY);
        } else {
            smallStars.push(starX, starY);
        }
    }
    return dotField(smallStars, PALETTE.pale, 1, withOpacity(0.55)) + dotField(largeStars, PALETTE.white, 1.9, withOpacity(0.9));
}

function wideRays(sunX, sunY, rayCount, color, rayOpacity) {
    let rayPath = '';
    const rayStep = Math.PI / rayCount;
    for (let rayIndex = 0; rayIndex < rayCount; rayIndex += 1) {
        const firstAngle = Math.PI + rayIndex * rayStep + rayStep * 0.25;
        const secondAngle = firstAngle + rayStep * 0.5;
        rayPath += 'M' + numbers(sunX, sunY) + 'L' + numbers(sunX + Math.cos(firstAngle) * 1100, sunY + Math.sin(firstAngle) * 1100) +
            'L' + numbers(sunX + Math.cos(secondAngle) * 1100, sunY + Math.sin(secondAngle) * 1100) + 'Z';
    }
    return filledPath(rayPath, color, withOpacity(rayOpacity));
}

function waterLines(randomGenerator, horizonY, sunX, sunHalfWidth, lineColor, reflectionColor) {
    let markup = '';
    let reflectionPath = '';
    const depth = 360 - horizonY;
    for (let rowIndex = 0; rowIndex < 11; rowIndex += 1) {
        const rowY = horizonY + 4 + depth * Math.pow(rowIndex / 11, 1.5);
        markup += line(-randomBetween(randomGenerator, 0, 80), rowY, 960, rowY, lineColor, 0.6 + rowIndex * 0.14,
            ' stroke-dasharray="' + numbers(randomBetween(randomGenerator, 30, 90), randomBetween(randomGenerator, 10, 34), randomBetween(randomGenerator, 6, 24), randomBetween(randomGenerator, 14, 40)) + '"' + withOpacity(0.6));
        const reflectionHalfWidth = sunHalfWidth * (1 - rowIndex * 0.06) + randomBetween(randomGenerator, -8, 8);
        reflectionPath += 'M' + numbers(sunX - reflectionHalfWidth, rowY + 2.5) + 'H' + formatNumber(sunX + reflectionHalfWidth);
    }
    return markup + strokedPath(reflectionPath, reflectionColor, 2, withOpacity(0.45));
}

function perspectiveFloor(vanishX, horizonY, lineColor, lineOpacity) {
    let floorPath = '';
    for (let rayIndex = 0; rayIndex < 23; rayIndex += 1) {
        floorPath += 'M' + numbers(vanishX, horizonY) + 'L' + numbers(vanishX - 1540 + rayIndex * 140, 366);
    }
    for (let bandIndex = 1; bandIndex < 7; bandIndex += 1) {
        floorPath += 'M0 ' + formatNumber(horizonY + (360 - horizonY) * Math.pow(bandIndex / 7, 1.9)) + 'H960';
    }
    return strokedPath(floorPath, lineColor, 0.7, withOpacity(lineOpacity));
}

function wideVignette(prefix) {
    return rect(0, 0, 960, 360, 'url(#' + prefix + 'vignette)');
}

function wideVignetteDefinition(prefix) {
    return radialGradient(prefix + 'vignette', 480, 180, 580, [[0.5, PALETTE.night, 0], [1, PALETTE.night, 0.92]]);
}

function wrapWideScene(defs, markup) {
    return svgOpen(960, 360) + '<defs>' + defs + '</defs>' + markup + '</svg>';
}

function sceneVictory(prefix, randomGenerator) {
    const horizonY = 248;
    const sunX = 590;
    const lowColor = mixColors(PALETTE.night, '#f6c98a', 0.78);
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.night], [0.5, mixColors(PALETTE.night, PALETTE.teal, 0.3)], [0.85, mixColors(PALETTE.teal, '#f6c98a', 0.6), 0.75], [1, lowColor]]) +
        verticalGradient(prefix + 'ground', horizonY, 360, [[0, mixColors(PALETTE.night, PALETTE.teal, 0.32)], [0.6, PALETTE.navy], [1, PALETTE.ink]]) +
        radialGradient(prefix + 'halo', sunX, horizonY, 300, [[0, '#fff4d6', 0.85], [0.3, PALETTE.gold, 0.35], [1, PALETTE.gold, 0]]) +
        wideVignetteDefinition(prefix);
    const farStyle = motifStyle(mixColors(lowColor, PALETTE.night, 0.66), mixColors(lowColor, PALETTE.night, 0.48), mixColors(lowColor, PALETTE.white, 0.3), '#fff4d6');
    const nearStyle = motifStyle(mixColors(PALETTE.ink, PALETTE.teal, 0.12), mixColors(PALETTE.ink, PALETTE.teal, 0.26), PALETTE.teal, '#fff4d6');
    const frontStyle = motifStyle(PALETTE.ink, '#02101a', mixColors(PALETTE.night, PALETTE.gold, 0.4), mixColors(PALETTE.night, PALETTE.gold, 0.6));
    let markup = rect(0, 0, 960, 360, PALETTE.night) + rect(0, 0, 960, horizonY + 2, 'url(#' + prefix + 'sky)');
    markup += starDots(randomGenerator, 70, 0, 960, 130);
    markup += wideRays(sunX, horizonY, 11, '#f6e6a8', 0.07);
    markup += circle(sunX, horizonY, 300, 'url(#' + prefix + 'halo)') + circle(sunX, horizonY, 62, '#fff1cf');
    markup += rect(0, horizonY, 960, 112, 'url(#' + prefix + 'ground)');
    markup += waterLines(randomGenerator, horizonY, sunX, 62, mixColors(PALETTE.night, PALETTE.teal, 0.5), '#fff1cf');
    markup += placeMotif('rocketGantry', farStyle, randomGenerator, 110, horizonY + 1, 0.8, false);
    markup += placeMotif('towerBlocks', farStyle, randomGenerator, 290, horizonY + 1, 1.05, false);
    markup += placeMotif('bridge', farStyle, randomGenerator, 600, horizonY + 1, 1.6, false);
    markup += placeMotif('wheatPylons', farStyle, randomGenerator, 850, horizonY + 1, 0.95, true);
    markup += placeMotif('neuralLattice', nearStyle, randomGenerator, 300, 120, 0.62, false, withOpacity(0.8));
    markup += strokedPath('M300 121V' + formatNumber(horizonY - 100), PALETTE.teal, 0.6, ' stroke-dasharray="2 4"' + withOpacity(0.6));
    // the hill the player stands on
    markup += filledPath('M0 360V318Q120 286 250 292Q330 296 420 322Q520 350 640 352L960 360Z', PALETTE.ink);
    markup += strokedPath('M0 318Q120 286 250 292Q330 296 420 322', mixColors(PALETTE.night, PALETTE.gold, 0.7), 1);
    markup += strokedPath('M10 334Q130 304 250 310Q320 314 380 332M40 350Q150 326 250 330Q300 332 340 346', mixColors(PALETTE.night, PALETTE.teal, 0.5), 0.7, withOpacity(0.7));
    markup += standingFigure(236, 292, 34, PALETTE.ink) + standingFigure(258, 293, 30, PALETTE.ink) + standingFigure(214, 293, 24, PALETTE.ink) + standingFigure(282, 295, 31, PALETTE.ink);
    markup += strokedPath('M241 268L252 244', PALETTE.ink, 3.4) + circle(252, 243, 2.6, PALETTE.ink);
    markup += placeMotif('wheatField', frontStyle, randomGenerator, 800, 364, 1.5, false);
    markup += strokedPath('M430 96l7 5l7 -5M462 80l6 4l6 -4M408 70l5 4l5 -4M486 104l5 3l5 -3', mixColors(PALETTE.night, PALETTE.pale, 0.7), 1.2);
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

function sceneDefeat(prefix, randomGenerator) {
    const horizonY = 262;
    const lowColor = mixColors(PALETTE.night, PALETTE.red, 0.3);
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.ink], [0.6, mixColors(PALETTE.night, PALETTE.slate, 0.25)], [1, lowColor]]) +
        verticalGradient(prefix + 'ground', horizonY, 360, [[0, mixColors(PALETTE.night, PALETTE.red, 0.16)], [1, PALETTE.ink]]) +
        horizontalGradient(prefix + 'beam', 300, 520, [[0, PALETTE.pale, 0], [0.5, PALETTE.pale, 0.2], [1, PALETTE.pale, 0]]) +
        wideVignetteDefinition(prefix);
    const farStyle = motifStyle(mixColors(lowColor, PALETTE.night, 0.6), mixColors(lowColor, PALETTE.night, 0.35), mixColors(lowColor, PALETTE.pale, 0.25), mixColors(lowColor, PALETTE.pale, 0.4));
    const nearStyle = motifStyle('#040d1c', '#0b1a30', PALETTE.slate, PALETTE.pale);
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    markup += circle(760, 74, 26, 'none', strokeAttributes(mixColors(PALETTE.night, PALETTE.pale, 0.5), 1.4)) + circle(760, 74, 33, 'none', strokeAttributes(PALETTE.slate, 0.5) + ' stroke-dasharray="2 5"');
    let rainPath = '';
    for (let streakIndex = 0; streakIndex < 44; streakIndex += 1) {
        const streakX = -30 + streakIndex * 24 + randomBetween(randomGenerator, -8, 8);
        rainPath += 'M' + numbers(streakX + 56, randomBetween(randomGenerator, -50, 0)) + 'L' + numbers(streakX - 30, 400);
    }
    markup += strokedPath(rainPath, PALETTE.pale, 0.7, ' stroke-dasharray="18 26 7 34"' + withOpacity(0.16));
    markup += placeMotif('colonnade', farStyle, randomGenerator, 170, horizonY + 1, 1.25, false);
    markup += placeMotif('towerBlocks', farStyle, randomGenerator, 800, horizonY + 1, 0.9, false, withOpacity(0.8));
    markup += rect(0, horizonY, 960, 100, 'url(#' + prefix + 'ground)');
    markup += perspectiveFloor(410, horizonY, mixColors(PALETTE.night, PALETTE.red, 0.3), 0.6);
    markup += polygon([392, 0, 428, 0, 520, 312, 300, 312], 'url(#' + prefix + 'beam)');
    markup += ellipse(410, 312, 118, 13, PALETTE.pale, withOpacity(0.1));
    markup += placeMotif('podium', nearStyle, randomGenerator, 410, 314, 2.05, false);
    markup += placeMotif('brokenColumn', nearStyle, randomGenerator, 700, 330, 1.9, false);
    for (let paperIndex = 0; paperIndex < 9; paperIndex += 1) {
        const paperX = randomBetween(randomGenerator, 180, 640);
        const paperY = randomBetween(randomGenerator, 322, 352);
        markup += rect(paperX, paperY, 15, 5, PALETTE.pale, ' transform="rotate(' + formatNumber(randomBetween(randomGenerator, -30, 30)) + ' ' + numbers(paperX, paperY) + ')"' + withOpacity(randomBetween(randomGenerator, 0.25, 0.6)));
    }
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

function sceneTime(prefix, randomGenerator) {
    const globeY = 432;
    const globeRadius = 262;
    const defs = radialGradient(prefix + 'lit', 300, 250, 330, [[0, mixColors(PALETTE.blue, PALETTE.teal, 0.4)], [0.6, mixColors(PALETTE.night, PALETTE.blue, 0.55)], [1, mixColors(PALETTE.night, PALETTE.blue, 0.2)]]) +
        radialGradient(prefix + 'halo', 480, 150, 210, [[0, PALETTE.gold, 0.32], [1, PALETTE.gold, 0]]) +
        horizontalGradient(prefix + 'shadow', 390, 560, [[0, PALETTE.ink, 0], [1, PALETTE.ink, 1]]) +
        wideVignetteDefinition(prefix);
    let markup = rect(0, 0, 960, 360, PALETTE.night);
    markup += starDots(randomGenerator, 130, 0, 960, 330);
    markup += ellipse(480, 150, 330, 74, 'none', strokeAttributes(PALETTE.slate, 0.7) + ' stroke-dasharray="2 7" transform="rotate(-8 480 150)"');
    markup += circle(480, globeY, globeRadius + 7, 'none', strokeAttributes(PALETTE.blue, 1) + withOpacity(0.35));
    markup += circle(480, globeY, globeRadius, 'url(#' + prefix + 'lit)');
    let graticulePath = '';
    for (let parallelIndex = 1; parallelIndex < 6; parallelIndex += 1) {
        const parallelOffset = globeRadius * (1 - parallelIndex * 0.16);
        const halfChord = Math.sqrt(globeRadius * globeRadius - parallelOffset * parallelOffset);
        graticulePath += 'M' + numbers(480 - halfChord, globeY - parallelOffset) + 'Q' + numbers(480, globeY - parallelOffset + parallelIndex * 5, 480 + halfChord, globeY - parallelOffset);
    }
    markup += strokedPath(graticulePath, PALETTE.pale, 0.6, withOpacity(0.35));
    for (let meridianIndex = 1; meridianIndex < 4; meridianIndex += 1) {
        markup += ellipse(480, globeY, globeRadius * meridianIndex / 4, globeRadius, 'none', strokeAttributes(PALETTE.pale, 0.6) + withOpacity(0.3));
    }
    markup += filledPath('M480 ' + formatNumber(globeY - globeRadius) + 'A' + numbers(globeRadius, globeRadius) + ' 0 0 1 480 ' + formatNumber(globeY + globeRadius) +
        'A' + numbers(90, globeRadius) + ' 0 0 0 480 ' + formatNumber(globeY - globeRadius) + 'Z', PALETTE.ink, withOpacity(0.93));
    markup += rect(390, 170, 170, 190, 'url(#' + prefix + 'shadow)', withOpacity(0.55));
    const cityLights = [];
    for (let lightIndex = 0; lightIndex < 46; lightIndex += 1) {
        const lightX = randomBetween(randomGenerator, 420, 720);
        const lightY = randomBetween(randomGenerator, 196, 356);
        if (Math.hypot(lightX - 480, lightY - globeY) < globeRadius - 8) {
            cityLights.push(lightX, lightY);
        }
    }
    markup += dotField(cityLights, PALETTE.gold, 1.8, withOpacity(0.75));
    markup += circle(480, 150, 210, 'url(#' + prefix + 'halo)');
    markup += placeMotif('hourglass', motifStyle('#06142b', mixColors(PALETTE.navy, PALETTE.blue, 0.22), PALETTE.pale, PALETTE.gold), randomGenerator, 480, 252, 2.05, false);
    markup += strokedPath('M356 252H604M372 258H588', PALETTE.pale, 0.7, withOpacity(0.4));
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

function sceneSiliconAscendancy(prefix, randomGenerator) {
    const horizonY = 292;
    const sunX = 480;
    const sunY = 150;
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.ink], [0.7, mixColors(PALETTE.night, PALETTE.blue, 0.16)], [1, mixColors(PALETTE.night, PALETTE.white, 0.34)]]) +
        verticalGradient(prefix + 'ground', horizonY, 360, [[0, mixColors(PALETTE.night, PALETTE.white, 0.3)], [0.4, mixColors(PALETTE.night, PALETTE.blue, 0.14)], [1, PALETTE.ink]]) +
        radialGradient(prefix + 'halo', sunX, sunY, 360, [[0, PALETTE.white, 0.95], [0.34, PALETTE.white, 0.5], [0.5, PALETTE.blue, 0.22], [1, PALETTE.blue, 0]]) +
        wideVignetteDefinition(prefix);
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    markup += starDots(randomGenerator, 90, 0, 960, 200);
    markup += wideRays(sunX, sunY, 14, PALETTE.white, 0.05) + group('rotate(180 ' + sunX + ' ' + sunY + ')', wideRays(sunX, sunY, 14, PALETTE.white, 0.04));
    markup += circle(sunX, sunY, 360, 'url(#' + prefix + 'halo)');
    markup += circle(sunX, sunY, 118, '#ffffff');
    markup += rect(0, horizonY, 960, 70, 'url(#' + prefix + 'ground)');
    markup += line(0, horizonY, 960, horizonY, PALETTE.white, 0.8, withOpacity(0.5));
    // the lattice mind: an octahedral monolith hanging in front of the sun
    const topY = 6;
    const bottomY = 284;
    const halfWidth = 126;
    const waistY = 150;
    markup += polygon([sunX, topY, sunX + halfWidth, waistY, sunX, bottomY, sunX - halfWidth, waistY], PALETTE.ink);
    markup += polygon([sunX, topY, sunX, bottomY, sunX - halfWidth, waistY], '#020a1c') + polygon([sunX, topY, sunX + 44, waistY + 14, sunX, bottomY], '#04112a');
    let latticePath = '';
    const latticeNodes = [];
    const divisions = 6;
    for (let divisionIndex = 1; divisionIndex < divisions; divisionIndex += 1) {
        const share = divisionIndex / divisions;
        const upperY = topY + (waistY - topY) * share;
        const lowerY = bottomY + (waistY - bottomY) * share;
        const reach = halfWidth * share;
        latticePath += 'M' + numbers(sunX - reach, upperY) + 'L' + numbers(sunX + 44 * share, upperY + 14 * share) + 'L' + numbers(sunX + reach, upperY) +
            'M' + numbers(sunX - reach, lowerY) + 'L' + numbers(sunX + 44 * share, lowerY + 14 * share) + 'L' + numbers(sunX + reach, lowerY);
        latticeNodes.push(sunX - reach, upperY, sunX + reach, upperY, sunX - reach, lowerY, sunX + reach, lowerY, sunX + 44 * share, upperY + 14 * share, sunX + 44 * share, lowerY + 14 * share);
    }
    latticePath += 'M' + numbers(sunX, topY) + 'L' + numbers(sunX + 44, waistY + 14) + 'L' + numbers(sunX, bottomY) + 'M' + numbers(sunX - halfWidth, waistY) + 'L' + numbers(sunX + 44, waistY + 14) + 'L' + numbers(sunX + halfWidth, waistY);
    markup += strokedPath(latticePath, PALETTE.blue, 0.7, withOpacity(0.55));
    markup += dotField(latticeNodes, PALETTE.white, 2.2, withOpacity(0.85));
    markup += strokedPath(pointsToPath([sunX, topY, sunX + halfWidth, waistY, sunX, bottomY, sunX - halfWidth, waistY], true), PALETTE.white, 1.1, withOpacity(0.8));
    markup += circle(sunX + 44, waistY + 14, 5, PALETTE.white) + circle(sunX + 44, waistY + 14, 11, 'none', strokeAttributes(PALETTE.blue, 0.8));
    // tiny human figures and their long shadows
    let shadowPath = '';
    let figures = '';
    for (let figureIndex = 0; figureIndex < 17; figureIndex += 1) {
        const figureX = 90 + figureIndex * 49 + randomBetween(randomGenerator, -14, 14);
        const figureBaseY = randomBetween(randomGenerator, 303, 322);
        const figureHeight = 7 + (figureBaseY - 300) * 0.32;
        const shadowLength = 3.2 * figureHeight;
        const awayX = (figureX - sunX) * 0.3;
        const awayY = figureBaseY - (horizonY - 60);
        const awayLength = Math.hypot(awayX, awayY);
        shadowPath += 'M' + numbers(figureX, figureBaseY) + 'L' + numbers(figureX + awayX / awayLength * shadowLength, figureBaseY + awayY / awayLength * shadowLength * 0.5);
        figures += standingFigure(figureX, figureBaseY, figureHeight, PALETTE.ink);
    }
    markup += strokedPath(shadowPath, PALETTE.ink, 2.4, withOpacity(0.7)) + figures;
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

function sceneButlerianAccord(prefix, randomGenerator) {
    const vanishX = 430;
    const vanishY = 150;
    const candleX = 214;
    const candleY = 250;
    const defs = radialGradient(prefix + 'candle', candleX, candleY, 430, [[0, '#ffd9a8', 0.55], [0.25, PALETTE.orange, 0.2], [1, PALETTE.orange, 0]]) +
        radialGradient(prefix + 'flame', candleX, candleY, 30, [[0, '#ffffff', 0.9], [1, '#ffd9a8', 0]]) +
        wideVignetteDefinition(prefix);
    let markup = rect(0, 0, 960, 360, PALETTE.ink);
    // dark server halls receding on both sides
    let seamPath = '';
    for (let rackIndex = 0; rackIndex < 7; rackIndex += 1) {
        const nearShare = Math.pow(0.66, rackIndex);
        const farShare = nearShare * 0.72;
        const rackColor = mixColors('#02060f', PALETTE.slate, 0.1 + rackIndex * 0.035);
        for (let hallSide = -1; hallSide <= 1; hallSide += 2) {
            const nearX = vanishX + hallSide * 560 * nearShare;
            const farX = vanishX + hallSide * 560 * farShare;
            markup += polygon([nearX, vanishY - 210 * nearShare, farX, vanishY - 210 * farShare, farX, vanishY + 230 * farShare, nearX, vanishY + 230 * nearShare], rackColor);
            for (let slotIndex = 1; slotIndex < 7; slotIndex += 1) {
                const slotShare = -0.9 + slotIndex * 0.27;
                seamPath += 'M' + numbers(nearX, vanishY + 215 * nearShare * slotShare) + 'L' + numbers(farX, vanishY + 215 * farShare * slotShare);
            }
            seamPath += 'M' + numbers(nearX, vanishY - 210 * nearShare) + 'V' + formatNumber(vanishY + 230 * nearShare);
        }
    }
    markup += strokedPath(seamPath, PALETTE.slate, 0.6, withOpacity(0.4));
    markup += circle(vanishX - 196, vanishY + 30, 1.6, PALETTE.red, withOpacity(0.8));
    markup += rect(0, 0, 960, 360, 'url(#' + prefix + 'candle)');
    // the great switch
    const plateLeft = 392;
    markup += rect(plateLeft, 44, 150, 236, '#07101f', strokeAttributes(PALETTE.slate, 1.4)) + rect(plateLeft + 8, 52, 134, 220, 'none', strokeAttributes(PALETTE.slate, 0.6));
    markup += dotField([plateLeft + 15, 59, plateLeft + 135, 59, plateLeft + 15, 265, plateLeft + 135, 265], PALETTE.slate, 5);
    markup += rect(plateLeft + 40, 74, 16, 44, PALETTE.slate) + rect(plateLeft + 94, 74, 16, 44, PALETTE.slate) +
        rect(plateLeft + 44, 78, 8, 36, PALETTE.ink) + rect(plateLeft + 98, 78, 8, 36, PALETTE.ink);
    markup += strokedPath('M' + numbers(plateLeft + 48, 74) + 'V52M' + numbers(plateLeft + 102, 74) + 'V52', mixColors(PALETTE.slate, PALETTE.gold, 0.4), 3);
    markup += circle(plateLeft + 75, 226, 15, PALETTE.slate, strokeAttributes(PALETTE.pale, 1));
    markup += line(plateLeft + 75, 226, 632, 168, mixColors(PALETTE.slate, PALETTE.pale, 0.35), 11, ' stroke-linecap="round"') +
        line(plateLeft + 75, 223, 632, 165, '#ffd9a8', 1.2, withOpacity(0.6));
    markup += circle(plateLeft + 75, 226, 5, PALETTE.ink);
    markup += strokedPath('M560 96A150 150 0 0 1 640 160', PALETTE.pale, 0.8, ' stroke-dasharray="3 5"' + withOpacity(0.5)) + polygon([640, 160, 631, 150, 643, 148], PALETTE.pale, withOpacity(0.5));
    // hands on the grip
    const skinColor = mixColors(PALETTE.navy, PALETTE.pale, 0.42);
    const skinLitColor = mixColors(skinColor, '#ffd9a8', 0.5);
    markup += line(612, 166, 716, 166, PALETTE.slate, 13, ' stroke-linecap="round"');
    markup += polygon([626, 182, 652, 182, 742, 364, 672, 364], '#0d1d33', strokeAttributes(PALETTE.slate, 0.8)) + polygon([676, 182, 702, 182, 842, 364, 768, 364], '#0d1d33', strokeAttributes(PALETTE.slate, 0.8));
    markup += strokedPath('M633 196H659M684 196H711', PALETTE.slate, 1.4);
    for (let handIndex = 0; handIndex < 2; handIndex += 1) {
        const handLeft = 622 + handIndex * 50;
        markup += rect(handLeft, 148, 34, 38, skinColor, ' rx="10"') +
            strokedPath('M' + numbers(handLeft + 1.5, 158) + 'V178', skinLitColor, 2.2) +
            strokedPath('M' + numbers(handLeft + 9, 150) + 'V172M' + numbers(handLeft + 17, 149) + 'V173M' + numbers(handLeft + 25, 150) + 'V172', PALETTE.ink, 1.4, withOpacity(0.7)) +
            rect(handLeft + 3, 176, 26, 9, skinColor, ' rx="4.5"' + strokeAttributes(PALETTE.ink, 0.8));
    }
    // the candle
    markup += rect(0, 300, 960, 60, '#02050c') + line(0, 300, 960, 300, mixColors(PALETTE.night, PALETTE.orange, 0.4), 1);
    markup += ellipse(candleX, 303, 130, 9, PALETTE.orange, withOpacity(0.14));
    markup += rect(candleX - 11, 262, 22, 38, mixColors(PALETTE.pale, '#ffd9a8', 0.5)) + ellipse(candleX, 262, 11, 3, '#fff4d6') +
        filledPath('M' + numbers(candleX - 8, 266) + 'q3 9 0 16', mixColors(PALETTE.pale, PALETTE.orange, 0.3), withOpacity(0.7)) +
        polygon([candleX - 26, 300, candleX - 20, 306, candleX + 20, 306, candleX + 26, 300], mixColors(PALETTE.slate, PALETTE.gold, 0.4));
    markup += line(candleX, 262, candleX, 255, PALETTE.ink, 1.2);
    markup += circle(candleX, candleY - 6, 30, 'url(#' + prefix + 'flame)');
    markup += filledPath('M' + numbers(candleX, 232) + 'C' + numbers(candleX + 8, 243, candleX + 7, 252, candleX, 257) + 'C' + numbers(candleX - 7, 252, candleX - 6, 243, candleX, 232) + 'Z', '#ffd27a') +
        filledPath('M' + numbers(candleX, 242) + 'C' + numbers(candleX + 4, 248, candleX + 3, 253, candleX, 256) + 'C' + numbers(candleX - 3, 253, candleX - 3, 248, candleX, 242) + 'Z', '#ffffff');
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

function ruinedTower(randomGenerator, towerLeft, baseY, towerWidth, towerHeight, style) {
    const outline = [towerLeft, baseY, towerLeft, baseY - towerHeight * randomBetween(randomGenerator, 0.7, 1)];
    const jagCount = randomInteger(randomGenerator, 3, 5);
    for (let jagIndex = 1; jagIndex <= jagCount; jagIndex += 1) {
        outline.push(towerLeft + towerWidth * jagIndex / jagCount - towerWidth / jagCount * randomBetween(randomGenerator, 0.2, 0.8),
            baseY - towerHeight * randomBetween(randomGenerator, 0.62, 1.04));
    }
    outline.push(towerLeft + towerWidth, baseY - towerHeight * randomBetween(randomGenerator, 0.55, 0.9), towerLeft + towerWidth, baseY);
    let content = polygon(outline, style.body);
    let windowPath = '';
    for (let columnX = towerLeft + 6; columnX < towerLeft + towerWidth - 3; columnX += 9) {
        windowPath += 'M' + numbers(columnX, baseY - towerHeight * 0.58) + 'V' + formatNumber(baseY - 4);
    }
    content += flatStrokedPath(windowPath, style.shade, 4, ' stroke-dasharray="4 5"');
    const fireCount = randomInteger(randomGenerator, 0, 3);
    for (let fireIndex = 0; fireIndex < fireCount; fireIndex += 1) {
        content += rect(towerLeft + 4 + 9 * randomInteger(randomGenerator, 0, Math.max(0, Math.floor((towerWidth - 12) / 9))), baseY - towerHeight * 0.58 + 9 * randomInteger(randomGenerator, 0, 5), 4, 4, style.light);
    }
    content += line(towerLeft, baseY, towerLeft, baseY - towerHeight * 0.7, style.line, 0.8, withOpacity(0.7));
    return group('rotate(' + formatNumber(randomBetween(randomGenerator, -7, 7)) + ' ' + numbers(towerLeft + towerWidth / 2, baseY) + ')', content);
}

function sceneGreatCollapse(prefix, randomGenerator) {
    const horizonY = 286;
    const lowColor = mixColors(PALETTE.night, PALETTE.orange, 0.72);
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.ink], [0.45, mixColors(PALETTE.night, PALETTE.red, 0.3)], [1, lowColor]]) +
        '<radialGradient id="' + prefix + 'fire">' + gradientStops([[0, '#ffd9a8', 0.8], [0.4, PALETTE.orange, 0.4], [1, PALETTE.orange, 0]]) + '</radialGradient>' +
        wideVignetteDefinition(prefix);
    const farStyle = motifStyle(mixColors(lowColor, PALETTE.night, 0.5), mixColors(lowColor, PALETTE.night, 0.72), mixColors(lowColor, '#ffd9a8', 0.3), '#ffd9a8');
    const nearStyle = motifStyle('#070308', '#1a0806', PALETTE.orange, '#ffb060');
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    markup += circle(330, 176, 62, mixColors(lowColor, PALETTE.red, 0.5));
    let bandY = 170;
    let bandThickness = 2;
    while (bandY < 240) {
        markup += rect(266, bandY, 128, bandThickness, mixColors(PALETTE.night, PALETTE.red, 0.4));
        bandY += bandThickness + 9;
        bandThickness += 1.6;
    }
    let towerLeft = -20;
    while (towerLeft < 960) {
        const towerWidth = randomBetween(randomGenerator, 34, 62);
        markup += ruinedTower(randomGenerator, towerLeft, horizonY, towerWidth, randomBetween(randomGenerator, 60, 150), farStyle);
        towerLeft += towerWidth + randomBetween(randomGenerator, 4, 30);
    }
    for (let smokeIndex = 0; smokeIndex < 4; smokeIndex += 1) {
        const smokeX = 110 + smokeIndex * 250 + randomBetween(randomGenerator, -50, 50);
        const drift = randomBetween(randomGenerator, 10, 26);
        for (let puffIndex = 0; puffIndex < 6; puffIndex += 1) {
            markup += circle(smokeX + puffIndex * drift, 190 - puffIndex * 26, 16 + puffIndex * 7, '#070308', withOpacity(0.34 - puffIndex * 0.035));
        }
    }
    markup += placeMotif('droneSwarm', motifStyle(PALETTE.ink, PALETTE.ink, '#12060a', PALETTE.red), randomGenerator, 660, 150, 1.5, false);
    markup += placeMotif('droneSwarm', motifStyle(PALETTE.ink, PALETTE.ink, '#1c0a0c', PALETTE.red), randomGenerator, 250, 110, 1, true);
    towerLeft = -30;
    while (towerLeft < 960) {
        const towerWidth = randomBetween(randomGenerator, 50, 92);
        markup += ellipse(towerLeft + towerWidth / 2, 322, towerWidth * 1.1, 46, 'url(#' + prefix + 'fire)', withOpacity(0.7));
        markup += ruinedTower(randomGenerator, towerLeft, 336, towerWidth, randomBetween(randomGenerator, 90, 250), nearStyle);
        towerLeft += towerWidth + randomBetween(randomGenerator, 30, 110);
    }
    const rubble = [0, 360, 0, 338];
    for (let rubbleX = 0; rubbleX <= 960; rubbleX += 24) {
        rubble.push(rubbleX + randomBetween(randomGenerator, 0, 14), 344 - randomBetween(randomGenerator, 0, 16));
    }
    rubble.push(960, 360);
    markup += polygon(rubble, PALETTE.ink);
    const cellStyle = motifStyle('#2a0a10', '#2a0a10', PALETTE.red, '#ffb0a0');
    markup += placeMotif('plagueCells', cellStyle, randomGenerator, 130, 330, 2.3, false, withOpacity(0.5));
    markup += placeMotif('plagueCells', cellStyle, randomGenerator, 850, 210, 1.7, true, withOpacity(0.42));
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

function sceneCorporateDominion(prefix, randomGenerator) {
    const baseY = 296;
    const defs = verticalGradient(prefix + 'sky', 0, baseY, [[0, PALETTE.ink], [0.6, mixColors(PALETTE.night, PALETTE.teal, 0.14)], [1, mixColors(PALETTE.night, PALETTE.gold, 0.42)]]) +
        radialGradient(prefix + 'halo', 480, 128, 260, [[0, PALETTE.gold, 0.4], [1, PALETTE.gold, 0]]) +
        verticalGradient(prefix + 'tower', 30, baseY, [[0, '#07182c'], [1, '#020813']]) +
        wideVignetteDefinition(prefix);
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    markup += starDots(randomGenerator, 50, 0, 960, 120);
    markup += wideRays(480, 128, 12, PALETTE.gold, 0.045);
    markup += circle(480, 128, 260, 'url(#' + prefix + 'halo)');
    const towerPitch = 50;
    const towerWidth = 44;
    let windowPath = '';
    let edgePath = '';
    for (let towerIndex = -9; towerIndex <= 9; towerIndex += 1) {
        const towerLeft = 480 + towerIndex * towerPitch - towerWidth / 2;
        const towerHeight = Math.max(22, 262 - Math.abs(towerIndex) * 29 + (towerIndex === 0 ? 0 : randomBetween(randomGenerator, -8, 8)));
        markup += rect(towerLeft, baseY - towerHeight, towerWidth, towerHeight, 'url(#' + prefix + 'tower)');
        edgePath += 'M' + numbers(towerLeft, baseY) + 'V' + formatNumber(baseY - towerHeight) + 'H' + formatNumber(towerLeft + towerWidth);
        for (let columnIndex = 0; columnIndex < 5; columnIndex += 1) {
            windowPath += 'M' + numbers(towerLeft + 6 + columnIndex * 8, baseY - towerHeight + 8) + 'V' + formatNumber(baseY - 4);
        }
    }
    markup += flatStrokedPath(windowPath, '#0d2740', 4, ' stroke-dasharray="4 4"');
    markup += strokedPath(edgePath, PALETTE.teal, 0.7, withOpacity(0.5));
    markup += line(480, baseY - 262, 480, 8, PALETTE.gold, 1) + circle(480, 8, 2.4, PALETTE.gold);
    // the eye of windows
    let eyeMarkup = '';
    let irisMarkup = '';
    for (let towerIndex = -2; towerIndex <= 2; towerIndex += 1) {
        const towerLeft = 480 + towerIndex * towerPitch - towerWidth / 2;
        for (let columnIndex = 0; columnIndex < 5; columnIndex += 1) {
            const windowX = towerLeft + 6 + columnIndex * 8;
            for (let rowIndex = 0; rowIndex < 12; rowIndex += 1) {
                const windowY = baseY - 262 + 8 + 8 * (rowIndex + 5) + 2;
                const offsetX = windowX - 480;
                const offsetY = windowY - 128;
                const lidHalfHeight = 34 * (1 - Math.pow(offsetX / 104, 2));
                const pupilDistance = Math.hypot(offsetX, offsetY);
                if (Math.abs(offsetY) < lidHalfHeight && pupilDistance > 11) {
                    if (pupilDistance < 25) {
                        irisMarkup += 'M' + numbers(windowX, windowY) + 'h0.01';
                    } else {
                        eyeMarkup += 'M' + numbers(windowX, windowY) + 'h0.01';
                    }
                }
            }
        }
    }
    markup += '<path d="' + eyeMarkup + '" fill="none" stroke="#f6e6a8" stroke-width="4.2" stroke-linecap="square"/>';
    markup += '<path d="' + irisMarkup + '" fill="none" stroke="' + PALETTE.teal + '" stroke-width="4.2" stroke-linecap="square"/>';
    markup += rect(0, baseY, 960, 64, '#01040b') + line(0, baseY, 960, baseY, PALETTE.gold, 0.8, withOpacity(0.6));
    markup += perspectiveFloor(480, baseY, mixColors(PALETTE.night, PALETTE.gold, 0.4), 0.45);
    // citizens as barcodes
    const headPositions = [];
    for (let citizenIndex = 0; citizenIndex < 25; citizenIndex += 1) {
        const citizenLeft = 8 + citizenIndex * 38.4 + randomBetween(randomGenerator, -3, 3);
        const citizenHeight = randomBetween(randomGenerator, 24, 34);
        let dashPattern = '';
        for (let barIndex = 0; barIndex < 8; barIndex += 1) {
            dashPattern += (barIndex === 0 ? '' : ' ') + formatNumber(randomBetween(randomGenerator, 0.8, 3.6));
        }
        markup += line(citizenLeft, 352 - citizenHeight / 2, citizenLeft + 22, 352 - citizenHeight / 2, PALETTE.pale, formatNumber(citizenHeight), ' stroke-dasharray="' + dashPattern + '"' + withOpacity(0.85));
        headPositions.push(citizenLeft + 11, 352 - citizenHeight - 8);
    }
    markup += dotField(headPositions, PALETTE.pale, 10, withOpacity(0.85));
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

function scenePanopticonPeace(prefix, randomGenerator) {
    const centerX = 480;
    const cityY = 268;
    const lensY = 62;
    const calmBlue = mixColors(PALETTE.pale, PALETTE.blue, 0.35);
    const defs = verticalGradient(prefix + 'sky', 0, 360, [[0, mixColors(PALETTE.night, PALETTE.blue, 0.1)], [0.4, mixColors(PALETTE.night, calmBlue, 0.3)], [1, mixColors(PALETTE.night, calmBlue, 0.12)]]) +
        radialGradient(prefix + 'halo', centerX, lensY, 250, [[0, PALETTE.white, 0.6], [0.4, calmBlue, 0.2], [1, calmBlue, 0]]) +
        verticalGradient(prefix + 'cone', lensY, 360, [[0, PALETTE.white, 0.22], [1, PALETTE.white, 0.02]]) +
        wideVignetteDefinition(prefix);
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    let hazePath = '';
    for (let hazeY = 14; hazeY < 124; hazeY += 9) {
        hazePath += 'M0 ' + hazeY + 'H960';
    }
    markup += strokedPath(hazePath, calmBlue, 0.5, withOpacity(0.14));
    markup += circle(centerX, lensY, 250, 'url(#' + prefix + 'halo)');
    markup += polygon([centerX - 44, lensY, centerX + 44, lensY, 1010, 360, -50, 360], 'url(#' + prefix + 'cone)');
    // the radial city
    const ringCount = 7;
    for (let ringIndex = ringCount; ringIndex >= 1; ringIndex -= 1) {
        const ringRadiusX = 44 + ringIndex * 66;
        const ringRadiusY = ringRadiusX * 0.3;
        const blockDepth = 5 + ringIndex * 1.7;
        markup += ellipse(centerX, cityY, ringRadiusX, ringRadiusY, 'none', strokeAttributes(mixColors(PALETTE.navy, calmBlue, 0.2 + ringIndex * 0.035), formatNumber(blockDepth)) +
            ' stroke-dasharray="' + numbers(ringRadiusX * 0.2, ringRadiusX * 0.045) + '"');
        markup += ellipse(centerX, cityY - blockDepth / 2, ringRadiusX, ringRadiusY, 'none', strokeAttributes(PALETTE.white, 1.4) + ' stroke-dasharray="1 ' + formatNumber(ringRadiusX * 0.049) + '" stroke-linecap="round"' + withOpacity(0.75));
        markup += ellipse(centerX, cityY + blockDepth / 2 + 1, ringRadiusX, ringRadiusY, 'none', strokeAttributes(PALETTE.ink, 1.2) + withOpacity(0.6));
    }
    let avenuePath = '';
    for (let avenueIndex = 0; avenueIndex < 16; avenueIndex += 1) {
        const angle = (avenueIndex + 0.5) / 16 * Math.PI * 2;
        avenuePath += 'M' + numbers(centerX + Math.cos(angle) * 60, cityY + Math.sin(angle) * 18) + 'L' + numbers(centerX + Math.cos(angle) * 560, cityY + Math.sin(angle) * 168);
    }
    markup += strokedPath(avenuePath, mixColors(PALETTE.night, calmBlue, 0.16), 3.4);
    markup += strokedPath(avenuePath, calmBlue, 0.5, withOpacity(0.4));
    markup += ellipse(centerX, cityY, 56, 17, '#030b18', strokeAttributes(calmBlue, 1));
    markup += polygon([centerX - 9, cityY, centerX - 5, cityY - 98, centerX + 5, cityY - 98, centerX + 9, cityY], '#06142b', strokeAttributes(calmBlue, 0.9));
    markup += strokedPath('M' + numbers(centerX, cityY - 4) + 'V' + formatNumber(cityY - 94), calmBlue, 0.6, ' stroke-dasharray="2 4"');
    markup += ellipse(centerX, cityY - 100, 13, 5, '#06142b', strokeAttributes(calmBlue, 0.9)) + circle(centerX, cityY - 106, 6, PALETTE.white);
    // the one lens
    markup += circle(centerX, lensY, 50, '#030b18', strokeAttributes(PALETTE.pale, 1.6));
    markup += circle(centerX, lensY, 43, 'none', strokeAttributes(calmBlue, 0.6) + ' stroke-dasharray="1.5 3"');
    markup += circle(centerX, lensY, 33, mixColors(PALETTE.navy, calmBlue, 0.4), strokeAttributes(PALETTE.pale, 0.8));
    markup += circle(centerX, lensY, 20, calmBlue) + circle(centerX, lensY, 9.5, PALETTE.ink) + circle(centerX - 8, lensY - 9, 4, PALETTE.white, withOpacity(0.9));
    markup += strokedPath('M' + numbers(centerX - 40, lensY - 16) + 'A43 43 0 0 1 ' + numbers(centerX - 16, lensY - 40), PALETTE.white, 2, withOpacity(0.6));
    markup += strokedPath('M' + numbers(centerX - 420, lensY) + 'H' + formatNumber(centerX - 60) + 'M' + numbers(centerX + 60, lensY) + 'H' + formatNumber(centerX + 420), calmBlue, 0.5, ' stroke-dasharray="1 9"' + withOpacity(0.6));
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

// ---------------------------------------------------------------------------
// Wide scenes for the moments of the world and for the finales that had none of their own
// ---------------------------------------------------------------------------

// A monolith with nobody near it (drawMonolith stands people around its foot).
function bareMonolith(centerX, baseY, monolithWidth, monolithHeight, style) {
    const leftX = centerX - monolithWidth / 2;
    const rightX = centerX + monolithWidth / 2;
    const sideWidth = monolithWidth * 0.26;
    let markup = polygon([leftX, baseY, leftX, baseY - monolithHeight, rightX, baseY - monolithHeight, rightX, baseY], style.body, strokeAttributes(style.line, 0.8));
    markup += polygon([rightX, baseY, rightX, baseY - monolithHeight, rightX + sideWidth, baseY - monolithHeight * 0.95, rightX + sideWidth, baseY], style.shade);
    markup += line(rightX, baseY - monolithHeight, rightX, baseY, style.light, 1.1);
    let latticePath = '';
    const bandHeight = monolithHeight / 8;
    for (let bandIndex = 0; bandIndex < 8; bandIndex += 1) {
        const bandTop = baseY - monolithHeight + bandIndex * bandHeight;
        latticePath += 'M' + numbers(leftX + 2, bandTop + 2) + 'L' + numbers(rightX - 2, bandTop + bandHeight - 2) +
            'M' + numbers(rightX - 2, bandTop + 2) + 'L' + numbers(leftX + 2, bandTop + bandHeight - 2);
    }
    return markup + strokedPath(latticePath, style.line, 0.5, withOpacity(0.35));
}

// One dish on its mast, turned by aimDegrees (positive leans the bowl to the right).
function aimedDish(centerX, baseY, dishScale, aimDegrees, style) {
    return group('translate(' + numbers(centerX, baseY) + ') scale(' + (Math.round(dishScale * 1000) / 1000) + ')',
        polygon([-6, 0, -2.5, -30, 2.5, -30, 6, 0], style.body, strokeAttributes(style.line, 0.7)) +
        rect(-11, -3, 22, 3, style.body) +
        group('rotate(' + formatNumber(aimDegrees) + ' 0 -32)',
            strokedPath('M-24 -34L0 -58L24 -34', style.line, 0.7) +
            filledPath('M-26 -34Q0 -8 26 -34Z', style.body, strokeAttributes(style.line, 1)) +
            line(-26, -34, 26, -34, style.light, 1, withOpacity(0.7)) +
            circle(0, -58, 2.2, style.light)));
}

// The title's horizon, the watcher on the causeway, and the sun gone behind the monolith.
function sceneThreshold(prefix, randomGenerator) {
    const horizonY = 236;
    const sunX = 480;
    const sunRadius = 94;
    const monolithHalfWidth = 76;
    const monolithTopY = 30;
    const lowColor = mixColors(PALETTE.night, PALETTE.pale, 0.5);
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.ink], [0.5, mixColors(PALETTE.night, PALETTE.violet, 0.14)], [0.85, mixColors(PALETTE.night, PALETTE.pale, 0.26)], [1, lowColor]]) +
        verticalGradient(prefix + 'ground', horizonY, 360, [[0, mixColors(PALETTE.night, PALETTE.pale, 0.2)], [0.5, PALETTE.navy], [1, PALETTE.ink]]) +
        radialGradient(prefix + 'halo', sunX, horizonY - 20, 320, [[0, PALETTE.white, 0.85], [0.3, PALETTE.pale, 0.3], [1, PALETTE.blue, 0]]) +
        wideVignetteDefinition(prefix) +
        '<filter id="' + prefix + 'glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>';
    const humanStyle = motifStyle(mixColors(lowColor, PALETTE.night, 0.86), mixColors(lowColor, PALETTE.night, 0.7), mixColors(lowColor, PALETTE.night, 0.4), mixColors(lowColor, PALETTE.night, 0.55));
    const machineStyle = motifStyle('#030a18', '#0a1c36', PALETTE.pale, PALETTE.white);
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    markup += starDots(randomGenerator, 150, 0, 960, 190);
    for (let ringIndex = 1; ringIndex <= 4; ringIndex += 1) {
        markup += circle(sunX, horizonY, sunRadius + ringIndex * 52, 'none', strokeAttributes(PALETTE.pale, 0.5) + ' stroke-dasharray="' + (ringIndex % 2 === 0 ? '1 13' : '6 22') + '"' + withOpacity(0.16));
    }
    markup += circle(sunX, horizonY - 20, 320, 'url(#' + prefix + 'halo)');
    // what is left of the sun: two white slivers on either side of the slab
    markup += circle(sunX, horizonY, sunRadius + 8, PALETTE.white, ' filter="url(#' + prefix + 'glow)"' + withOpacity(0.75));
    markup += circle(sunX, horizonY, sunRadius, PALETTE.white);
    // the human age on the left has gone cold; the next age on the right is lit
    markup += placeMotif('towerBlocks', humanStyle, randomGenerator, 230, horizonY + 1, 0.8, false);
    markup += placeMotif('factory', humanStyle, randomGenerator, 112, horizonY + 1, 1.15, false);
    markup += placeMotif('colonnade', humanStyle, randomGenerator, 318, horizonY + 1, 0.62, false);
    markup += placeMotif('serverRacks', machineStyle, randomGenerator, 676, horizonY + 1, 0.6, false);
    markup += placeMotif('coolingTowers', machineStyle, randomGenerator, 890, horizonY + 1, 0.8, true);
    markup += placeMotif('neuralLattice', motifStyle('#030a18', '#030a18', PALETTE.pale, PALETTE.white), randomGenerator, 850, 128, 0.9, false);
    // the monolith in front of the sun, lit only at its edges
    markup += rect(sunX - monolithHalfWidth, monolithTopY, monolithHalfWidth * 2, horizonY - monolithTopY + 1, PALETTE.ink);
    markup += strokedPath('M' + numbers(sunX - monolithHalfWidth, horizonY) + 'V' + formatNumber(monolithTopY) + 'H' + formatNumber(sunX + monolithHalfWidth) + 'V' + formatNumber(horizonY),
        PALETTE.white, 1.3, withOpacity(0.85));
    let facePath = '';
    for (let bandIndex = 0; bandIndex < 9; bandIndex += 1) {
        const bandTop = monolithTopY + 6 + bandIndex * 22;
        facePath += 'M' + numbers(sunX - monolithHalfWidth + 6, bandTop) + 'L' + numbers(sunX + monolithHalfWidth - 6, bandTop + 20) +
            'M' + numbers(sunX + monolithHalfWidth - 6, bandTop) + 'L' + numbers(sunX - monolithHalfWidth + 6, bandTop + 20);
    }
    markup += strokedPath(facePath, PALETTE.slate, 0.5, withOpacity(0.3));
    markup += rect(0, horizonY, 960, 124, 'url(#' + prefix + 'ground)');
    markup += line(0, horizonY, 960, horizonY, PALETTE.white, 0.9, withOpacity(0.55));
    markup += waterLines(randomGenerator, horizonY, sunX, monolithHalfWidth + 14, mixColors(PALETTE.night, PALETTE.pale, 0.3), PALETTE.white);
    // the shadow of the slab comes across the water to the watcher
    markup += polygon([sunX - monolithHalfWidth, horizonY + 1, sunX + monolithHalfWidth, horizonY + 1, sunX + 150, 360, sunX - 150, 360], PALETTE.ink, withOpacity(0.72));
    markup += filledPath('M0 360V330Q200 312 380 318Q450 320 474 312H486Q510 320 580 322Q760 326 960 340V360Z', PALETTE.ink);
    markup += strokedPath('M0 330Q200 312 380 318Q450 320 474 312H486Q510 320 580 322Q760 326 960 340', mixColors(PALETTE.night, PALETTE.pale, 0.45), 0.9);
    markup += standingFigure(sunX, 313, 30, PALETTE.ink);
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

// The walled garden: wheat under a soft dome, people small and fed, large hands at the edges. No horizon.
function sceneGarden(prefix, randomGenerator) {
    const apexX = 480;
    const apexY = -70;
    const softGold = '#f2e2a8';
    const defs = verticalGradient(prefix + 'air', 0, 360, [[0, mixColors(PALETTE.night, PALETTE.teal, 0.16)], [0.55, mixColors(PALETTE.night, PALETTE.gold, 0.26)], [1, mixColors(PALETTE.night, PALETTE.gold, 0.12)]]) +
        radialGradient(prefix + 'lamp', apexX, apexY + 40, 520, [[0, '#fff4d6', 0.7], [0.45, PALETTE.gold, 0.16], [1, PALETTE.night, 0]]) +
        verticalGradient(prefix + 'field', 190, 360, [[0, mixColors(PALETTE.night, PALETTE.gold, 0.5)], [1, mixColors(PALETTE.ink, PALETTE.gold, 0.14)]]) +
        wideVignetteDefinition(prefix);
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'air)') + rect(0, 0, 960, 360, 'url(#' + prefix + 'lamp)');
    // the dome seen from inside: ribs from the apex, rings around it
    let ribPath = '';
    for (let ribIndex = 0; ribIndex <= 16; ribIndex += 1) {
        const angle = Math.PI * ribIndex / 16;
        ribPath += 'M' + numbers(apexX, apexY) + 'Q' + numbers(apexX - Math.cos(angle) * 420, apexY + 120, apexX - Math.cos(angle) * 760, 230 - Math.sin(angle) * 40);
    }
    for (let ringIndex = 1; ringIndex <= 5; ringIndex += 1) {
        markup += ellipse(apexX, apexY, ringIndex * 150, ringIndex * 44, 'none', strokeAttributes(softGold, 0.8) + withOpacity(0.2));
    }
    markup += strokedPath(ribPath, softGold, 0.9, withOpacity(0.24));
    markup += circle(apexX, apexY + 8, 26, '#fff4d6', withOpacity(0.5));
    // the wall that closes the garden
    const wallColor = mixColors(PALETTE.ink, PALETTE.gold, 0.16);
    markup += filledPath('M-20 214Q480 152 980 214L980 246Q480 184 -20 246Z', wallColor);
    markup += strokedPath('M-20 214Q480 152 980 214', softGold, 1, withOpacity(0.6));
    let buttressPath = '';
    for (let buttressIndex = 0; buttressIndex <= 24; buttressIndex += 1) {
        const buttressX = -20 + buttressIndex * 41.7;
        const curveShare = (buttressX + 20) / 1000;
        const wallTopY = 214 - 124 * curveShare * (1 - curveShare);
        buttressPath += 'M' + numbers(buttressX, wallTopY + 3) + 'V' + formatNumber(wallTopY + 30);
    }
    markup += flatStrokedPath(buttressPath, mixColors(wallColor, softGold, 0.25), 2.2, withOpacity(0.7));
    markup += filledPath('M-20 242Q480 180 980 242V360H-20Z', 'url(#' + prefix + 'field)');
    // the tree in the middle of the garden
    const branchPaths = [];
    const leafPositions = [];
    growBranches(apexX, 268, 0, 44, 5, branchPaths, leafPositions);
    const treeColor = mixColors(PALETTE.ink, PALETTE.gold, 0.18);
    for (let depth = 0; depth < branchPaths.length; depth += 1) {
        markup += strokedPath(branchPaths[depth], treeColor, 1 + depth * 1.1);
    }
    markup += dotField(leafPositions, mixColors(mixColors(PALETTE.teal, softGold, 0.5), PALETTE.night, 0.25), 10, withOpacity(0.85));
    const farWheat = motifStyle(mixColors(PALETTE.night, PALETTE.gold, 0.36), mixColors(PALETTE.night, PALETTE.gold, 0.3), mixColors(PALETTE.night, PALETTE.gold, 0.7), softGold);
    const nearWheat = motifStyle(mixColors(PALETTE.ink, PALETTE.gold, 0.2), mixColors(PALETTE.ink, PALETTE.gold, 0.14), PALETTE.gold, '#fff1cf');
    for (let clumpIndex = 0; clumpIndex < 5; clumpIndex += 1) {
        markup += placeMotif('wheatField', farWheat, randomGenerator, 96 + clumpIndex * 192, 278, 0.62, clumpIndex % 2 === 1);
    }
    // people among the wheat: small, standing in pairs, a child between them
    const peopleColor = mixColors(PALETTE.ink, PALETTE.gold, 0.1);
    const peoplePositions = [150, 196, 318, 336, 612, 640, 666, 790, 842];
    for (let personIndex = 0; personIndex < peoplePositions.length; personIndex += 1) {
        const personHeight = personIndex % 3 === 1 ? 15 : randomBetween(randomGenerator, 22, 27);
        markup += standingFigure(peoplePositions[personIndex], 290 + randomBetween(randomGenerator, -3, 4), personHeight, peopleColor);
    }
    for (let clumpIndex = 0; clumpIndex < 4; clumpIndex += 1) {
        markup += placeMotif('wheatField', nearWheat, randomGenerator, 120 + clumpIndex * 240, 366, 1.5, clumpIndex % 2 === 0);
    }
    // the keepers' hands, open, at the two edges
    const handStyle = motifStyle(mixColors(PALETTE.ink, PALETTE.gold, 0.12), mixColors(PALETTE.ink, PALETTE.gold, 0.12), mixColors(PALETTE.night, PALETTE.gold, 0.6), '#fff4d6');
    markup += group('translate(0 380)', singleHand(40, 2, 20, handStyle) + singleHand(920, 2, -20, handStyle));
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

// The silence: dishes all listening to the same point of the sky, a monolith, a plain. Nobody.
function sceneSilence(prefix, randomGenerator) {
    const horizonY = 268;
    const signalX = 742;
    const signalY = 58;
    const ashViolet = mixColors(PALETTE.pale, PALETTE.violet, 0.35);
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.ink], [0.6, mixColors(PALETTE.night, PALETTE.violet, 0.12)], [1, mixColors(PALETTE.night, ashViolet, 0.3)]]) +
        verticalGradient(prefix + 'ground', horizonY, 360, [[0, mixColors(PALETTE.night, ashViolet, 0.16)], [1, PALETTE.ink]]) +
        radialGradient(prefix + 'signal', signalX, signalY, 90, [[0, PALETTE.white, 0.5], [1, ashViolet, 0]]) +
        wideVignetteDefinition(prefix);
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    markup += starDots(randomGenerator, 60, 0, 960, 200);
    markup += circle(signalX, signalY, 90, 'url(#' + prefix + 'signal)') + circle(signalX, signalY, 2.6, PALETTE.white) +
        circle(signalX, signalY, 9, 'none', strokeAttributes(ashViolet, 0.6) + withOpacity(0.7)) + circle(signalX, signalY, 17, 'none', strokeAttributes(ashViolet, 0.5) + ' stroke-dasharray="1 4"' + withOpacity(0.5));
    markup += rect(0, horizonY, 960, 92, 'url(#' + prefix + 'ground)');
    markup += line(0, horizonY, 960, horizonY, ashViolet, 0.7, withOpacity(0.45));
    markup += perspectiveFloor(300, horizonY, mixColors(PALETTE.night, ashViolet, 0.3), 0.35);
    // a line of pylons going to the horizon, carrying power to nobody
    const pylonStroke = mixColors(PALETTE.night, ashViolet, 0.32);
    for (let pylonIndex = 0; pylonIndex < 6; pylonIndex += 1) {
        const pylonShare = Math.pow(0.7, pylonIndex);
        markup += group('translate(' + numbers(960 - 40 - pylonIndex * 70 * pylonShare * 1.4, horizonY + 40 * pylonShare) + ')', latticePylon(0, Math.round(pylonShare * 100) / 100, pylonStroke));
    }
    // the monolith, far off, its shadow long across the plain
    const monolithStyle = motifStyle('#04060f', '#0a0c1c', mixColors(PALETTE.slate, ashViolet, 0.4), ashViolet);
    markup += polygon([286, horizonY + 1, 314, horizonY + 1, 60, 300, 40, 296], PALETTE.ink, withOpacity(0.6));
    markup += bareMonolith(300, horizonY + 1, 30, 150, monolithStyle);
    // rows of dishes, nearer and larger, all turned to the same point
    const dishStyle = motifStyle(mixColors(PALETTE.ink, ashViolet, 0.1), mixColors(PALETTE.ink, ashViolet, 0.2), mixColors(PALETTE.night, ashViolet, 0.6), PALETTE.white);
    const rows = [{ baseY: horizonY + 8, dishScale: 0.34, pitch: 52 }, { baseY: horizonY + 24, dishScale: 0.52, pitch: 78 }, { baseY: horizonY + 50, dishScale: 0.8, pitch: 118 }, { baseY: horizonY + 98, dishScale: 1.7, pitch: 250 }];
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
        const row = rows[rowIndex];
        for (let dishX = 380 + (rowIndex % 2) * row.pitch / 2 - row.pitch * 4; dishX < 1000; dishX += row.pitch) {
            if (Math.abs(dishX - 300) < 40 && rowIndex < 2) continue;
            markup += aimedDish(dishX, row.baseY, row.dishScale, 34, dishStyle);
        }
    }
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

// The Displacement: the factory stands idle, its people walk the road away; across the plain the new halls are lit.
function sceneDisplacement(prefix, randomGenerator) {
    const horizonY = 262;
    const sunX = 760;
    const lowColor = mixColors(PALETTE.night, PALETTE.gold, 0.6);
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.night], [0.55, mixColors(PALETTE.night, PALETTE.orange, 0.2)], [1, lowColor]]) +
        verticalGradient(prefix + 'ground', horizonY, 360, [[0, mixColors(PALETTE.night, PALETTE.gold, 0.26)], [1, PALETTE.ink]]) +
        radialGradient(prefix + 'halo', sunX, horizonY, 260, [[0, '#fff1cf', 0.7], [0.3, PALETTE.gold, 0.25], [1, PALETTE.gold, 0]]) +
        wideVignetteDefinition(prefix);
    const idleStyle = motifStyle(mixColors(PALETTE.ink, lowColor, 0.12), mixColors(PALETTE.ink, lowColor, 0.22), mixColors(PALETTE.night, lowColor, 0.45), mixColors(PALETTE.ink, lowColor, 0.3));
    const newStyle = motifStyle(mixColors(lowColor, PALETTE.night, 0.62), mixColors(lowColor, PALETTE.night, 0.45), PALETTE.pale, PALETTE.white);
    const walkerStyle = motifStyle(PALETTE.ink, '#06101c', mixColors(PALETTE.night, PALETTE.gold, 0.5), PALETTE.gold);
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    markup += starDots(randomGenerator, 40, 0, 960, 110);
    markup += circle(sunX, horizonY, 260, 'url(#' + prefix + 'halo)') + circle(sunX, horizonY, 40, '#fff1cf');
    markup += placeMotif('serverRacks', newStyle, randomGenerator, 650, horizonY + 1, 0.75, false);
    markup += placeMotif('coolingTowers', newStyle, randomGenerator, 870, horizonY + 1, 0.7, true);
    markup += placeMotif('dishArray', newStyle, randomGenerator, 540, horizonY + 1, 0.5, false);
    markup += rect(0, horizonY, 960, 98, 'url(#' + prefix + 'ground)');
    markup += line(0, horizonY, 960, horizonY, '#fff1cf', 0.8, withOpacity(0.45));
    // the idle works, large and dark, no smoke and no lit window
    markup += placeMotif('factory', idleStyle, randomGenerator, 210, horizonY + 6, 1.75, false);
    markup += placeMotif('towerBlocks', idleStyle, randomGenerator, 420, horizonY + 2, 0.7, false);
    // the road from its gate toward us, and the people on it, with long shadows away from the low sun
    markup += polygon([300, horizonY + 6, 330, horizonY + 6, 640, 360, 300, 360], mixColors(PALETTE.night, PALETTE.gold, 0.18));
    markup += strokedPath('M315 ' + formatNumber(horizonY + 8) + 'L470 360', mixColors(PALETTE.night, PALETTE.gold, 0.5), 0.8, ' stroke-dasharray="10 9"' + withOpacity(0.7));
    markup += placeMotif('walkers', walkerStyle, randomGenerator, 430, 330, 1.25, false);
    let shadowPath = '';
    for (let shadowIndex = 0; shadowIndex < 9; shadowIndex += 1) {
        const footX = 330 + shadowIndex * 24;
        shadowPath += 'M' + numbers(footX, 331) + 'L' + numbers(footX - 46 - shadowIndex * 3, 338);
    }
    markup += strokedPath(shadowPath, PALETTE.ink, 2.4, withOpacity(0.55));
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

// The Breach: war is back. Ships on the water, a silo open on the shore, drones and searchlights over a red horizon.
function sceneBreach(prefix, randomGenerator) {
    const horizonY = 250;
    const lowColor = mixColors(PALETTE.night, PALETTE.red, 0.5);
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.ink], [0.6, mixColors(PALETTE.night, PALETTE.red, 0.16)], [1, lowColor]]) +
        verticalGradient(prefix + 'sea', horizonY, 360, [[0, mixColors(PALETTE.night, PALETTE.red, 0.2)], [1, PALETTE.ink]]) +
        radialGradient(prefix + 'fire', 170, horizonY, 240, [[0, '#ffb070', 0.55], [0.4, PALETTE.red, 0.2], [1, PALETTE.red, 0]]) +
        wideVignetteDefinition(prefix);
    const farStyle = motifStyle(mixColors(lowColor, PALETTE.night, 0.62), mixColors(lowColor, PALETTE.night, 0.45), mixColors(lowColor, PALETTE.pale, 0.2), '#ffb070');
    const nearStyle = motifStyle('#05070d', '#0d0a10', mixColors(PALETTE.night, PALETTE.red, 0.6), '#ffd0b0');
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    markup += starDots(randomGenerator, 50, 0, 960, 120);
    markup += circle(170, horizonY, 240, 'url(#' + prefix + 'fire)');
    // two searchlights crossing in the sky
    markup += polygon([600, horizonY - 20, 270, 0, 330, 0], PALETTE.pale, withOpacity(0.08)) + polygon([840, horizonY - 60, 520, 0, 570, 0], PALETTE.pale, withOpacity(0.07));
    markup += placeMotif('droneSwarm', motifStyle(PALETTE.ink, PALETTE.ink, '#1c0a0c', PALETTE.red), randomGenerator, 430, 120, 1.25, false);
    markup += placeMotif('colonnade', farStyle, randomGenerator, 120, horizonY + 1, 0.55, false);
    markup += placeMotif('towerBlocks', farStyle, randomGenerator, 300, horizonY + 1, 0.6, false);
    markup += rect(0, horizonY, 960, 110, 'url(#' + prefix + 'sea)');
    markup += line(0, horizonY, 960, horizonY, '#ffb070', 0.8, withOpacity(0.45));
    markup += waterLines(randomGenerator, horizonY, 170, 40, mixColors(PALETTE.night, PALETTE.red, 0.4), '#ffb070');
    markup += placeMotif('warships', farStyle, randomGenerator, 610, horizonY + 14, 1.25, true);
    // the near shore: a silo opening, the watchtower, a few people looking out
    markup += filledPath('M0 360V312Q140 296 260 302Q380 308 460 330Q520 346 560 360Z', PALETTE.ink);
    markup += strokedPath('M0 312Q140 296 260 302Q380 308 460 330', mixColors(PALETTE.night, PALETTE.red, 0.6), 0.9);
    markup += placeMotif('missileSilo', nearStyle, randomGenerator, 150, 306, 0.9, false);
    markup += filledPath('M960 360V318Q860 300 760 306Q700 310 660 360Z', PALETTE.ink);
    markup += placeMotif('watchtower', nearStyle, randomGenerator, 850, 316, 1, true);
    markup += standingFigure(330, 305, 18, PALETTE.ink) + standingFigure(346, 307, 15, PALETTE.ink) + standingFigure(364, 309, 17, PALETTE.ink);
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

// The Reckoning: the house of a state, lit from inside by a cold white light; a lattice where the flag was;
// the city beside it with its lights going out; the people small in the square, in front of it.
function sceneReckoning(prefix, randomGenerator) {
    const horizonY = 252;
    const houseX = 480;
    const ashViolet = mixColors(PALETTE.pale, PALETTE.violet, 0.4);
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.ink], [0.55, mixColors(PALETTE.night, PALETTE.violet, 0.2)], [1, mixColors(PALETTE.night, ashViolet, 0.24)]]) +
        verticalGradient(prefix + 'square', horizonY, 360, [[0, mixColors(PALETTE.night, ashViolet, 0.18)], [1, PALETTE.ink]]) +
        radialGradient(prefix + 'door', houseX, horizonY - 40, 260, [[0, PALETTE.white, 0.55], [0.4, ashViolet, 0.16], [1, ashViolet, 0]]) +
        verticalGradient(prefix + 'beam', horizonY, 360, [[0, PALETTE.white, 0.32], [1, PALETTE.white, 0.02]]) +
        wideVignetteDefinition(prefix);
    const litCityStyle = motifStyle(mixColors(PALETTE.ink, PALETTE.violet, 0.12), mixColors(PALETTE.ink, PALETTE.violet, 0.2), mixColors(PALETTE.night, ashViolet, 0.35), PALETTE.gold);
    const darkCityStyle = motifStyle(mixColors(PALETTE.ink, PALETTE.violet, 0.12), mixColors(PALETTE.ink, PALETTE.violet, 0.2), mixColors(PALETTE.night, ashViolet, 0.35), mixColors(PALETTE.ink, PALETTE.violet, 0.2));
    const houseStyle = motifStyle('#04050d', '#0a0a1a', mixColors(PALETTE.night, ashViolet, 0.55), PALETTE.white);
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    markup += starDots(randomGenerator, 70, 0, 960, 160);
    markup += circle(houseX, horizonY - 40, 260, 'url(#' + prefix + 'door)');
    markup += placeMotif('towerBlocks', litCityStyle, randomGenerator, 150, horizonY + 1, 1.1, false);
    markup += placeMotif('towerBlocks', litCityStyle, randomGenerator, 290, horizonY + 1, 0.8, true);
    markup += placeMotif('towerBlocks', darkCityStyle, randomGenerator, 680, horizonY + 1, 0.85, false);
    markup += placeMotif('towerBlocks', darkCityStyle, randomGenerator, 830, horizonY + 1, 1.15, true);
    // the white light between the columns, then the house in front of it
    markup += rect(houseX - 100, horizonY - 110, 200, 92, PALETTE.white, withOpacity(0.88));
    markup += placeMotif('colonnade', houseStyle, randomGenerator, houseX, horizonY + 1, 1.6, false);
    markup += placeMotif('neuralLattice', motifStyle('#04050d', '#04050d', ashViolet, PALETTE.white), randomGenerator, houseX, horizonY - 168, 0.8, false);
    markup += rect(0, horizonY, 960, 108, 'url(#' + prefix + 'square)');
    markup += line(0, horizonY, 960, horizonY, ashViolet, 0.7, withOpacity(0.5));
    markup += perspectiveFloor(houseX, horizonY, mixColors(PALETTE.night, ashViolet, 0.3), 0.4);
    markup += polygon([houseX - 100, horizonY + 1, houseX + 100, horizonY + 1, houseX + 260, 360, houseX - 260, 360], 'url(#' + prefix + 'beam)');
    // the people in the square: some face the house, some have turned away
    markup += placeMotif('crowd', motifStyle(PALETTE.ink, '#06070f', ashViolet, PALETTE.white), randomGenerator, houseX - 20, 330, 1.05, false);
    let shadowPath = '';
    for (let shadowIndex = 0; shadowIndex < 12; shadowIndex += 1) {
        const footX = houseX - 120 + shadowIndex * 22;
        shadowPath += 'M' + numbers(footX, 331) + 'L' + numbers(footX + (footX - houseX) * 0.5, 356);
    }
    markup += strokedPath(shadowPath, PALETTE.ink, 3, withOpacity(0.6));
    markup += standingFigure(200, 300, 16, PALETTE.ink) + standingFigure(214, 302, 12, PALETTE.ink) + standingFigure(780, 304, 17, PALETTE.ink);
    // ash in the air
    const ashPositions = [];
    for (let ashIndex = 0; ashIndex < 70; ashIndex += 1) {
        ashPositions.push(randomBetween(randomGenerator, 0, 960), randomBetween(randomGenerator, 0, 340));
    }
    markup += dotField(ashPositions, ashViolet, 1.6, withOpacity(0.35));
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

// The Last Years: a red sun half gone into the water, a great hourglass almost run through, people on the causeway.
function sceneLastYears(prefix, randomGenerator) {
    const horizonY = 248;
    const sunX = 640;
    const sunColor = mixColors(PALETTE.red, PALETTE.orange, 0.4);
    const lowColor = mixColors(PALETTE.night, PALETTE.orange, 0.42);
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.ink], [0.6, mixColors(PALETTE.night, PALETTE.red, 0.2)], [1, lowColor]]) +
        verticalGradient(prefix + 'ground', horizonY, 360, [[0, mixColors(PALETTE.night, PALETTE.red, 0.24)], [0.5, PALETTE.navy], [1, PALETTE.ink]]) +
        radialGradient(prefix + 'halo', sunX, horizonY, 230, [[0, sunColor, 0.45], [1, sunColor, 0]]) +
        wideVignetteDefinition(prefix);
    const farStyle = motifStyle(mixColors(lowColor, PALETTE.night, 0.65), mixColors(lowColor, PALETTE.night, 0.5), mixColors(lowColor, PALETTE.pale, 0.2), '#ffd9a8');
    const glassStyle = motifStyle('#05060c', mixColors(PALETTE.navy, PALETTE.red, 0.16), mixColors(PALETTE.night, '#ffd9a8', 0.55), '#ffd9a8');
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)');
    markup += starDots(randomGenerator, 90, 0, 960, 140);
    markup += circle(sunX, horizonY, 230, 'url(#' + prefix + 'halo)');
    markup += filledPath('M' + numbers(sunX - 70, horizonY) + 'A70 70 0 0 1 ' + numbers(sunX + 70, horizonY) + 'Z', sunColor);
    let bandY = horizonY - 34;
    let bandThickness = 1.4;
    while (bandY < horizonY) {
        markup += rect(sunX - 72, bandY, 144, bandThickness, mixColors(lowColor, PALETTE.night, 0.4));
        bandY += bandThickness + 7;
        bandThickness += 1.4;
    }
    markup += placeMotif('colonnade', farStyle, randomGenerator, 110, horizonY + 1, 0.7, false);
    markup += placeMotif('broadcastMast', farStyle, randomGenerator, 880, horizonY + 1, 0.8, false);
    markup += rect(0, horizonY, 960, 112, 'url(#' + prefix + 'ground)');
    markup += line(0, horizonY, 960, horizonY, '#ffd9a8', 0.8, withOpacity(0.4));
    markup += waterLines(randomGenerator, horizonY, sunX, 70, mixColors(PALETTE.night, PALETTE.red, 0.4), sunColor);
    markup += filledPath('M0 360V326Q200 308 380 314Q520 318 600 314Q760 318 960 334V360Z', PALETTE.ink);
    markup += strokedPath('M0 326Q200 308 380 314Q520 318 600 314Q760 318 960 334', mixColors(PALETTE.night, '#ffd9a8', 0.45), 0.9);
    // the glass is almost run through: a generator that always answers low keeps the upper bulb nearly empty
    markup += placeMotif('hourglass', glassStyle, function almostEmpty() { return 0.02; }, 330, 318, 2.1, false);
    const watcherPositions = [470, 492, 540, 556, 610, 700];
    for (let watcherIndex = 0; watcherIndex < watcherPositions.length; watcherIndex += 1) {
        markup += standingFigure(watcherPositions[watcherIndex], 316, watcherIndex === 3 ? 13 : randomBetween(randomGenerator, 20, 25), PALETTE.ink);
    }
    return wrapWideScene(defs, markup + wideVignette(prefix));
}

const ENDING_SCENES = {
    victory: sceneVictory,
    defeat: sceneDefeat,
    time: sceneTime,
    silicon_ascendancy: sceneSiliconAscendancy,
    butlerian_accord: sceneButlerianAccord,
    great_collapse: sceneGreatCollapse,
    corporate_dominion: sceneCorporateDominion,
    panopticon_peace: scenePanopticonPeace,
    threshold: sceneThreshold,
    garden: sceneGarden,
    silence: sceneSilence,
    displacement: sceneDisplacement,
    breach: sceneBreach,
    reckoning: sceneReckoning,
    last_years: sceneLastYears
};

export function endingArtSvg(endingKey) {
    const knownKey = Object.prototype.hasOwnProperty.call(ENDING_SCENES, endingKey) ? endingKey : 'time';
    const seed = hashString('ending|' + knownKey);
    return ENDING_SCENES[knownKey]('en' + seed.toString(36), createRandomGenerator(seed));
}

// The stages and the two endings of the world, each with a picture of its own.
const SCENE_KEY_BY_FINALE = {
    last_day: 'silicon_ascendancy',
    garden: 'garden',
    silence: 'silence',
    ruin: 'great_collapse',
    accord: 'butlerian_accord',
    company_world: 'corporate_dominion',
    glass_world: 'panopticon_peace',
    free_world: 'victory',
    divided_world: 'time'
};

// The five moments that stop the game, each with a picture no other moment uses.
const SCENE_KEY_BY_MOMENT = {
    displacement: 'displacement',
    breach: 'breach',
    threshold: 'threshold',
    reckoning: 'reckoning',
    last_years: 'last_years'
};

export function finaleArtSvg(finaleId) {
    return endingArtSvg(SCENE_KEY_BY_FINALE[finaleId] || 'time');
}

export function momentArtSvg(momentId) {
    return endingArtSvg(SCENE_KEY_BY_MOMENT[momentId] || 'threshold');
}

export function titleArtSvg() {
    const prefix = 'tt' + hashString('title').toString(36);
    const randomGenerator = createRandomGenerator(hashString('the last day of ais'));
    const horizonY = 236;
    const sunX = 480;
    const lowColor = mixColors(PALETTE.night, PALETTE.orange, 0.7);
    const defs = verticalGradient(prefix + 'sky', 0, horizonY, [[0, PALETTE.night], [0.45, mixColors(PALETTE.night, PALETTE.violet, 0.22)], [0.8, mixColors(PALETTE.night, PALETTE.rose, 0.38)], [1, lowColor]]) +
        horizontalGradient(prefix + 'ages', 0, 960, [[0, PALETTE.orange, 0.16], [0.5, PALETTE.orange, 0], [0.5, PALETTE.blue, 0], [1, PALETTE.blue, 0.3]]) +
        verticalGradient(prefix + 'ground', horizonY, 360, [[0, mixColors(PALETTE.night, PALETTE.rose, 0.3)], [0.5, PALETTE.navy], [1, PALETTE.ink]]) +
        radialGradient(prefix + 'halo', sunX, horizonY, 330, [[0, '#fff1cf', 0.8], [0.28, PALETTE.orange, 0.34], [1, PALETTE.orange, 0]]) +
        wideVignetteDefinition(prefix) +
        '<filter id="' + prefix + 'glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>';
    const oldStyle = motifStyle(mixColors(lowColor, PALETTE.night, 0.8), mixColors(lowColor, PALETTE.night, 0.6), mixColors(lowColor, '#ffd9a8', 0.25), '#ffd9a8');
    const oldFarStyle = motifStyle(mixColors(lowColor, PALETTE.night, 0.55), mixColors(lowColor, PALETTE.night, 0.4), mixColors(lowColor, '#ffd9a8', 0.3), '#ffd9a8');
    const newStyle = motifStyle('#030a18', '#0a1c36', PALETTE.blue, PALETTE.white);
    const newFarStyle = motifStyle(mixColors(mixColors(lowColor, PALETTE.blue, 0.5), PALETTE.night, 0.6), mixColors(lowColor, PALETTE.night, 0.4), PALETTE.blue, '#dffff6');
    let markup = rect(0, 0, 960, 360, 'url(#' + prefix + 'sky)') + rect(0, 0, 960, 360, 'url(#' + prefix + 'ages)');
    markup += starDots(randomGenerator, 120, 0, 960, 170);
    markup += wideRays(sunX, horizonY, 13, '#ffd9a8', 0.06);
    for (let ringIndex = 1; ringIndex <= 4; ringIndex += 1) {
        markup += circle(sunX, horizonY, 96 + ringIndex * 52, 'none', strokeAttributes(PALETTE.pale, 0.5) + ' stroke-dasharray="' + (ringIndex % 2 === 0 ? '1 7' : '14 6') + '"' + withOpacity(0.22));
    }
    markup += circle(sunX, horizonY, 330, 'url(#' + prefix + 'halo)');
    markup += circle(sunX, horizonY, 100, '#ffb070', ' filter="url(#' + prefix + 'glow)"' + withOpacity(0.7));
    markup += circle(sunX, horizonY, 94, '#fff1cf');
    let bandY = horizonY - 58;
    let bandThickness = 1.4;
    while (bandY < horizonY) {
        markup += rect(sunX - 96, bandY, 192, bandThickness, mixColors(lowColor, PALETTE.rose, 0.3));
        bandY += bandThickness + 9.5;
        bandThickness += 1.5;
    }
    // the human age on the left, the next age on the right
    markup += placeMotif('towerBlocks', oldFarStyle, randomGenerator, 230, horizonY + 1, 0.8, false);
    markup += placeMotif('factory', oldStyle, randomGenerator, 112, horizonY + 1, 1.15, false);
    markup += placeMotif('colonnade', oldStyle, randomGenerator, 318, horizonY + 1, 0.62, false);
    markup += placeMotif('serverRacks', newFarStyle, randomGenerator, 668, horizonY + 1, 0.6, false);
    markup += placeMotif('monolith', newStyle, randomGenerator, 760, horizonY + 1, 1.3, true);
    markup += placeMotif('coolingTowers', newFarStyle, randomGenerator, 890, horizonY + 1, 0.8, true);
    markup += placeMotif('neuralLattice', motifStyle('#030a18', '#030a18', PALETTE.blue, PALETTE.white), randomGenerator, 868, 136, 0.78, false);
    markup += strokedPath('M96 96l7 5l7 -5M132 78l6 4l6 -4M168 104l5 3.5l5 -3.5M214 70l5 3.5l5 -3.5M258 92l4 3l4 -3', mixColors(PALETTE.night, '#ffd9a8', 0.6), 1.2);
    markup += strokedPath('M630 84l5 3.5l5 -3.5M676 66l5 3.5l5 -3.5M704 98l6 4l6 -4M742 60l6 4l6 -4M786 84l7 5l7 -5', PALETTE.blue, 1.2);
    markup += rect(0, horizonY, 960, 124, 'url(#' + prefix + 'ground)');
    markup += line(0, horizonY, 960, horizonY, '#fff1cf', 0.9, withOpacity(0.55));
    markup += waterLines(randomGenerator, horizonY, sunX, 92, mixColors(PALETTE.night, PALETTE.rose, 0.45), '#fff1cf');
    // the watcher on the causeway
    markup += filledPath('M0 360V330Q200 312 380 318Q450 320 474 312H486Q510 320 580 322Q760 326 960 340V360Z', PALETTE.ink);
    markup += strokedPath('M0 330Q200 312 380 318Q450 320 474 312H486Q510 320 580 322Q760 326 960 340', mixColors(PALETTE.night, '#ffd9a8', 0.5), 0.9);
    markup += standingFigure(sunX, 313, 30, PALETTE.ink);
    markup += polygon([sunX - 4, 313, sunX + 4, 313, sunX + 16, 360, sunX - 16, 360], PALETTE.ink, withOpacity(0.5));
    return wrapWideScene(defs, markup + wideVignette(prefix));
}
