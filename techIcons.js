// ═══════════════════════════════════════════
//  TECHNOLOGY ICONS
// ═══════════════════════════════════════════
// One line drawing for each idea a technology can be about (a chip, a brain, an eye, a strand of DNA ...), so that a box
// of the technology tree says at a glance what it is. Technologies about the same thing share an icon.
// Every icon is drawn on a grid of 24 × 24 as SVG path data: `stroke` is drawn as a line of TECH_ICON_STROKE_WIDTH with
// round ends, `fill` (optional) is filled solid. The same strings are drawn on a canvas (Path2D) and in the page (<svg>).

export const TECH_ICON_GRID_SIZE = 24;
export const TECH_ICON_STROKE_WIDTH = 1.9;

// ── Small builders of path data ──
function numberText(value) { return String(Math.round(value * 100) / 100); }
function circlePath(centerX, centerY, radius) {
    return 'M' + numberText(centerX - radius) + ' ' + numberText(centerY) +
        'a' + numberText(radius) + ' ' + numberText(radius) + ' 0 1 0 ' + numberText(2 * radius) + ' 0' +
        'a' + numberText(radius) + ' ' + numberText(radius) + ' 0 1 0 ' + numberText(-2 * radius) + ' 0z';
}
function dotsPath(pointList, radius) {
    let path = '';
    for (let pointIndex = 0; pointIndex < pointList.length; pointIndex += 2) path += circlePath(pointList[pointIndex], pointList[pointIndex + 1], radius);
    return path;
}
// A line between two circles that stops at their edges, so that a hollow node is not crossed by its links.
function linkBetweenCircles(firstX, firstY, firstRadius, secondX, secondY, secondRadius) {
    const distance = Math.hypot(secondX - firstX, secondY - firstY);
    const directionX = (secondX - firstX) / distance, directionY = (secondY - firstY) / distance;
    return 'M' + numberText(firstX + directionX * firstRadius) + ' ' + numberText(firstY + directionY * firstRadius) +
        'L' + numberText(secondX - directionX * secondRadius) + ' ' + numberText(secondY - directionY * secondRadius);
}
// An ellipse turned by an angle (degrees), as two arcs.
function turnedEllipsePath(centerX, centerY, radiusAlong, radiusAcross, angleDegrees) {
    const angleRadians = angleDegrees * Math.PI / 180;
    const offsetX = Math.cos(angleRadians) * radiusAlong, offsetY = Math.sin(angleRadians) * radiusAlong;
    const startPoint = numberText(centerX + offsetX) + ' ' + numberText(centerY + offsetY);
    const endPoint = numberText(centerX - offsetX) + ' ' + numberText(centerY - offsetY);
    const arcHead = 'A' + numberText(radiusAlong) + ' ' + numberText(radiusAcross) + ' ' + numberText(angleDegrees) + ' 1 0 ';
    return 'M' + startPoint + arcHead + endPoint + arcHead + startPoint + 'z';
}
// The point at an angle (degrees, 0 = to the right, clockwise on screen) and a radius from a centre.
function polarPoint(centerX, centerY, radius, angleDegrees) {
    const angleRadians = angleDegrees * Math.PI / 180;
    return [centerX + Math.cos(angleRadians) * radius, centerY + Math.sin(angleRadians) * radius];
}
// The three blades of the radiation sign.
function radiationBladesPath() {
    let path = '';
    [-90, 30, 150].forEach(function (bladeAngle) {
        const innerStart = polarPoint(12, 12, 3.4, bladeAngle - 30), outerStart = polarPoint(12, 12, 9.5, bladeAngle - 30);
        const outerEnd = polarPoint(12, 12, 9.5, bladeAngle + 30), innerEnd = polarPoint(12, 12, 3.4, bladeAngle + 30);
        path += 'M' + numberText(innerStart[0]) + ' ' + numberText(innerStart[1]) + 'L' + numberText(outerStart[0]) + ' ' + numberText(outerStart[1]) +
            'A9.5 9.5 0 0 1 ' + numberText(outerEnd[0]) + ' ' + numberText(outerEnd[1]) +
            'L' + numberText(innerEnd[0]) + ' ' + numberText(innerEnd[1]) + 'A3.4 3.4 0 0 0 ' + numberText(innerStart[0]) + ' ' + numberText(innerStart[1]) + 'z';
    });
    return path;
}
// A virus: a round body with knobbed spikes.
function virusPaths() {
    let spikePath = '', knobPoints = [];
    for (let spikeIndex = 0; spikeIndex < 8; spikeIndex += 1) {
        const spikeAngle = spikeIndex * 45 + 22.5;
        const spikeStart = polarPoint(12, 12, 5.6, spikeAngle), spikeEnd = polarPoint(12, 12, 8.4, spikeAngle);
        spikePath += 'M' + numberText(spikeStart[0]) + ' ' + numberText(spikeStart[1]) + 'L' + numberText(spikeEnd[0]) + ' ' + numberText(spikeEnd[1]);
        const knobCentre = polarPoint(12, 12, 9.6, spikeAngle);
        knobPoints = knobPoints.concat(knobCentre);
    }
    return { stroke: circlePath(12, 12, 5.6) + spikePath, fill: dotsPath(knobPoints, 1.35) + dotsPath([10.2, 10.6, 13.8, 11.6, 11.4, 14.2], 1) };
}
// Nodes joined by links: hollow nodes, links stopping at their edges.
function nodeGraphPath(nodeList, nodeRadius, linkList) {
    let path = '';
    for (let nodeIndex = 0; nodeIndex < nodeList.length; nodeIndex += 1) path += circlePath(nodeList[nodeIndex][0], nodeList[nodeIndex][1], nodeRadius);
    linkList.forEach(function (link) {
        const firstNode = nodeList[link[0]], secondNode = nodeList[link[1]];
        path += linkBetweenCircles(firstNode[0], firstNode[1], nodeRadius, secondNode[0], secondNode[1], nodeRadius);
    });
    return path;
}

const VIRUS_PATHS = virusPaths();

// ── The icons ──
// label: what the icon stands for, for the sheet of icons and for the title of an icon in the page.
export const TECH_ICONS = {
    chip: { label: 'Chip, compute',
        stroke: 'M7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z' +
            'M9.5 2.5V6M12 2.5V6M14.5 2.5V6M9.5 18v3.5M12 18v3.5M14.5 18v3.5M2.5 9.5H6M2.5 12H6M2.5 14.5H6M18 9.5h3.5M18 12h3.5M18 14.5h3.5',
        fill: 'M9.5 9.5h5v5h-5z' },
    neuralNet: { label: 'Neural network',
        stroke: 'M4 7.5L12 4.5M4 7.5L12 12M4 7.5L12 19.5M4 16.5L12 4.5M4 16.5L12 12M4 16.5L12 19.5M12 4.5L20 12M12 12L20 12M12 19.5L20 12',
        fill: dotsPath([4, 7.5, 4, 16.5, 12, 4.5, 12, 12, 12, 19.5, 20, 12], 2.1) },
    network: { label: 'Network of agents',
        stroke: nodeGraphPath([[12, 4.5], [4.5, 10], [19.5, 10], [7.5, 19.5], [16.5, 19.5], [12, 12.5]], 2.3,
            [[0, 1], [0, 2], [1, 3], [2, 4], [3, 4], [5, 0], [5, 1], [5, 2], [5, 3], [5, 4]]) },
    speech: { label: 'Language model',
        stroke: 'M12 4c5 0 9 3.1 9 7s-4 7-9 7c-1.1 0-2.2-.15-3.2-.45L4 20l1.3-4.1C3.8 14.6 3 12.9 3 11c0-3.9 4-7 9-7z',
        fill: dotsPath([8, 11, 12, 11, 16, 11], 1.35) },
    database: { label: 'Memory, stored knowledge',
        stroke: turnedEllipsePath(12, 5.5, 8, 2.6, 0) + 'M4 5.5v13c0 1.45 3.6 2.6 8 2.6s8-1.15 8-2.6v-13' +
            'M4 10c0 1.45 3.6 2.6 8 2.6s8-1.15 8-2.6M4 14.4c0 1.45 3.6 2.6 8 2.6s8-1.15 8-2.6' },
    serverRack: { label: 'Data centre',
        stroke: 'M4 3h16v5H4zM4 9.5h16v5H4zM4 16h16v5H4zM11 5.5h6M11 12h6M11 18.5h6',
        fill: dotsPath([7, 5.5, 7, 12, 7, 18.5], 1.2) },
    robot: { label: 'Robot, autonomous agent',
        stroke: 'M7 8h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM12 8V4.6M9.5 16.5h5M2.5 12.5v3M21.5 12.5v3',
        fill: dotsPath([12, 3.6, 9.2, 12.5, 14.8, 12.5], 1.45) },
    stopwatch: { label: 'Speed, time',
        stroke: circlePath(12, 13.5, 7.5) + 'M9.5 2.5h5M12 2.5V6M12 13.5l3.2-3.2M18.3 6.6l1.6-1.6' },
    cycle: { label: 'Self-improvement loop',
        stroke: 'M3.6 12A8.4 8.4 0 0 1 18.9 7.2M20.4 12A8.4 8.4 0 0 1 5.1 16.8M19.5 2.8v4.7h-4.7M4.5 21.2v-4.7h4.7M12 15.5v-7M9.2 11.2L12 8.4l2.8 2.8' },
    code: { label: 'Software, code',
        stroke: 'M8 6.5L2.5 12 8 17.5M16 6.5l5.5 5.5-5.5 5.5M13.8 4.5l-3.6 15' },
    bug: { label: 'Cyberattack, exploit',
        stroke: 'M9 8.2a3 3 0 0 1 6 0M7.5 10.5h9v3.8a4.5 4.5 0 0 1-9 0zM12 10.5v8.2M7.5 12.5H3.5M7.5 16l-3.2 1.8M16.5 12.5h4M16.5 16l3.2 1.8' +
            'M8.6 9.2L5.6 7M15.4 9.2l3-2.2M10.2 5.6L8.8 3.2M13.8 5.6l1.4-2.4' },
    factory: { label: 'Factory, production',
        stroke: 'M2 21h20M3 21v-9l5 3.2V12l5 3.2V12l5 3.2V4.5h3V21',
        fill: 'M5.5 17h2.4v2.2H5.5zM10.5 17h2.4v2.2h-2.4zM15.5 17h2.4v2.2h-2.4z' },
    brain: { label: 'Brain',
        stroke: 'M12 5.5C11 4 8 3.8 7 5.8 5 5.8 3.8 7.8 4.5 9.6 3 10.6 3 13.4 4.5 14.4 4 16.4 5.6 18.4 7.6 18.2 8.6 20 11 20.2 12 18.6' +
            'M12 5.5C13 4 16 3.8 17 5.8c2 0 3.2 2 2.5 3.8 1.5 1 1.5 3.8 0 4.8.5 2-1.1 4-3.1 3.8-1 1.8-3.4 2-4.4.4M12 5.5v13.1' +
            'M7.2 9.4c1.3 0 2.2.9 2.2 2.1M4.6 12h2.6M7.6 15.2c1.1 0 1.9.6 2.1 1.6M16.8 9.4c-1.3 0-2.2.9-2.2 2.1M19.4 12h-2.6M16.4 15.2c-1.1 0-1.9.6-2.1 1.6' },
    headInterface: { label: 'Brain–computer interface',
        stroke: 'M15 21.5v-3h2.4a1.6 1.6 0 0 0 1.6-1.6v-2.6l2.2-.6-2.1-3.6C18.6 6 15.6 2.8 11 2.8 6.6 2.8 3.4 6.2 3.4 10.6c0 2.6 1.2 4.7 3 6v4.9' +
            'M5.6 10.6h2.2l1.4-3 1.9 6 1.4-3h2.6' },
    crowd: { label: 'Society, many people',
        stroke: circlePath(12, 7.8, 2.8) + 'M6.8 20v-1.2a5.2 5.2 0 0 1 10.4 0V20' + circlePath(5.2, 9.8, 2.1) + circlePath(18.8, 9.8, 2.1) +
            'M1.8 18v-.6a3.6 3.6 0 0 1 5.3-3.2M22.2 18v-.6a3.6 3.6 0 0 0-5.3-3.2' },
    eye: { label: 'Surveillance',
        stroke: 'M1.8 12S5.5 5 12 5s10.2 7 10.2 7-3.7 7-10.2 7S1.8 12 1.8 12z' + circlePath(12, 12, 3.3),
        fill: circlePath(12, 12, 1.4) },
    faceScan: { label: 'Recognition, computer vision',
        stroke: 'M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8.8 15.2c1.8 1.6 4.6 1.6 6.4 0',
        fill: dotsPath([9.2, 10, 14.8, 10], 1.35) },
    personForecast: { label: 'Predicting behaviour',
        stroke: circlePath(7.5, 7, 2.8) + 'M2.5 20v-1.5a5 5 0 0 1 10 0V20M14.5 13h1.6M18 13h.3M17.8 9.6l3.4 3.4-3.4 3.4' },
    idCard: { label: 'Identity, a person on record',
        stroke: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z' + circlePath(8, 10.4, 2.1) +
            'M4.8 16.2a3.2 3.2 0 0 1 6.4 0M14 9.5h5M14 12.5h5M14 15.5h3' },
    dna: { label: 'DNA, molecular biology',
        stroke: 'M8 2.5c0 4.75 8 4.75 8 9.5s-8 4.75-8 9.5M16 2.5c0 4.75-8 4.75-8 9.5s8 4.75 8 9.5M9.3 5.4h5.4M9.3 9.1h5.4M9.3 14.9h5.4M9.3 18.6h5.4' },
    virus: { label: 'Pathogen, bioweapon', stroke: VIRUS_PATHS.stroke, fill: VIRUS_PATHS.fill },
    pill: { label: 'Medicine',
        stroke: 'M9.97 18.97L18.97 9.97A3.5 3.5 0 0 0 14.03 5.03L5.03 14.03A3.5 3.5 0 0 0 9.97 18.97zM9.53 9.53l4.94 4.94' },
    flask: { label: 'Science, laboratory',
        stroke: 'M8.5 2.8h7M10 2.8v6.4L4.6 18.6A1.7 1.7 0 0 0 6.1 21.2h11.8a1.7 1.7 0 0 0 1.5-2.6L14 9.2V2.8M7.2 15h9.6',
        fill: dotsPath([10.5, 17.8, 13.6, 18.4], 1) },
    atom: { label: 'Atoms, quantum, matter',
        stroke: turnedEllipsePath(12, 12, 9.8, 3.8, 0) + turnedEllipsePath(12, 12, 9.8, 3.8, 60) + turnedEllipsePath(12, 12, 9.8, 3.8, 120),
        fill: circlePath(12, 12, 1.8) },
    drone: { label: 'Drone',
        stroke: 'M10 9.5h4a.5.5 0 0 1 .5.5v4a.5.5 0 0 1-.5.5h-4a.5.5 0 0 1-.5-.5v-4a.5.5 0 0 1 .5-.5z' +
            'M9.5 9.5L7.9 7.9M14.5 9.5l1.6-1.6M9.5 14.5l-1.6 1.6M14.5 14.5l1.6 1.6' +
            circlePath(5.8, 5.8, 3) + circlePath(18.2, 5.8, 3) + circlePath(5.8, 18.2, 3) + circlePath(18.2, 18.2, 3) },
    satellite: { label: 'Satellite, orbit',
        stroke: 'M10 9h4v6h-4zM2 9.5h5.5v5H2zM16.5 9.5H22v5h-5.5zM4.75 9.5v5M19.25 9.5v5M7.5 12H10M14 12h2.5M12 9V6.6M9 4.6a4.2 4.2 0 0 1 6 0' },
    radar: { label: 'Sensors, radar',
        stroke: circlePath(12, 12, 9.4) + circlePath(12, 12, 5) + 'M12 12l6.6-6.6',
        fill: dotsPath([12, 12, 7.6, 8.4, 15.4, 16.2], 1.35) },
    crosshair: { label: 'Weapons, targeting',
        stroke: circlePath(12, 12, 7.2) + 'M12 2v5.5M12 16.5V22M2 12h5.5M16.5 12H22',
        fill: circlePath(12, 12, 1.6) },
    radiation: { label: 'Nuclear',
        stroke: circlePath(12, 12, 10.6), fill: radiationBladesPath() + circlePath(12, 12, 2) },
    shield: { label: 'Safety, protection',
        stroke: 'M12 2.8l8 3v5.7c0 5-3.4 8.4-8 9.7-4.6-1.3-8-4.7-8-9.7V5.8zM8.4 12l2.6 2.6 4.6-5' },
    lock: { label: 'Containment, cryptography',
        stroke: 'M6 10.5h12a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8.5a1 1 0 0 1 1-1zM8 10.5V7.5a4 4 0 0 1 8 0v3M12 15.6v2.2',
        fill: circlePath(12, 15, 1.5) },
    documentCheck: { label: 'Proof, verification',
        stroke: 'M6 2.8h8.2L19 7.6V21.2H6zM14 2.8v5h5M8.8 14.4l2.2 2.2 4.4-4.8' },
    magnifier: { label: 'Inspection, interpretability',
        stroke: circlePath(10.5, 10.5, 6.8) + 'M15.4 15.4L21 21M7.2 9.4a3.6 3.6 0 0 1 2.4-2.6' },
    scales: { label: 'Law, justice',
        stroke: 'M12 3.5v16.5M7 20.5h10M4 7h16M4 7L1.6 13.2M4 7l2.4 6.2M20 7l-2.4 6.2M20 7l2.4 6.2' +
            'M1.4 13.2a2.6 2.6 0 0 0 5.2 0zM17.4 13.2a2.6 2.6 0 0 0 5.2 0z',
        fill: circlePath(12, 3.8, 1.4) },
    ballot: { label: 'Democracy, the vote',
        stroke: 'M8 12.5V3.2h8v9.3M3.8 12.5h16.4V21H3.8zM8 12.5h8M10.2 8l1.5 1.5 2.8-3' },
    capitol: { label: 'The state, government',
        stroke: 'M2.5 9.5L12 3.5l9.5 6zM4 21.5h16M2.5 21.5h19M5.5 12v7.5M10 12v7.5M14 12v7.5M18.5 12v7.5M3.5 12h17' },
    skyscraper: { label: 'Corporation',
        stroke: 'M5.5 21V3.5h8V21M13.5 21V9.5h5.5V21M2.5 21h19',
        fill: 'M8 6h1.6v1.6H8zM10.4 6H12v1.6h-1.6zM8 9.6h1.6v1.6H8zM10.4 9.6H12v1.6h-1.6zM8 13.2h1.6v1.6H8zM10.4 13.2H12v1.6h-1.6zM15.4 12.4H17V14h-1.6zM15.4 16H17v1.6h-1.6z' },
    handshake: { label: 'Treaty, diplomacy',
        stroke: 'M1.5 10.5l3-1.5 3 6.5-3 1.5zM22.5 10.5l-3-1.5-3 6.5 3 1.5zM6 12.2l3.4-4.2h3.6l-3.4 3.2a1.4 1.4 0 0 0 2 2l2.4-1.8 3.4 3.2M18 12.2l-2-4.2h-3' +
            'M7.6 15l3.3 3.3a1.3 1.3 0 0 0 1.8-1.8M10.5 14.2l2.8 2.8a1.3 1.3 0 0 0 1.8-1.8M13 12.8l2.6 2.6a1.3 1.3 0 0 0 1.4-2.1' },
    globe: { label: 'The world',
        stroke: circlePath(12, 12, 9.4) + turnedEllipsePath(12, 12, 9.4, 4.2, 90) + 'M2.6 12h18.8M4 7.2h16M4 16.8h16' },
    chart: { label: 'Growth, forecasting',
        stroke: 'M3 3v18h18M7 16l4-5 3 3 6-7M15.8 7H20v4.2' },
    coins: { label: 'Money, finance',
        stroke: turnedEllipsePath(9, 5.8, 6, 2.4, 0) + 'M3 5.8V16c0 1.3 2.7 2.4 6 2.4M15 5.8v4.2M3 9.2c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4M3 12.6c0 1.3 2.7 2.4 6 2.4' +
            circlePath(16, 15.6, 5.4) + 'M16 12.8v5.6' },
    truck: { label: 'Logistics, supply',
        stroke: 'M2 5.5h12v10.5H2zM14 9.5h4.2l3.3 3.6V16H14M8.2 16H9.8' + circlePath(6, 17.6, 2.1) + circlePath(17.6, 17.6, 2.1) },
    reactor: { label: 'Power plant, energy',
        stroke: 'M5 21.2C7.2 17.2 7.6 13.2 7.2 10h9.6c-.4 3.2 0 7.2 2.2 11.2M2.5 21.2h19M8.6 7.4a2.1 2.1 0 0 1 1.8-2.9 2.6 2.6 0 0 1 4.6-.6 2.1 2.1 0 0 1 1.6 3.5' },
    power: { label: 'Off switch',
        stroke: 'M12 2.8v8.4M7 5.8a8 8 0 1 0 10 0' },
    heart: { label: 'Human values, care',
        stroke: 'M12 20.2S3.5 15 3.5 9.4A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.5 2.6C20.5 15 12 20.2 12 20.2z' },
    gradCap: { label: 'Education',
        stroke: 'M1.8 9.2L12 4.2l10.2 5L12 14.2zM6 11.4v4.8c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.8M22.2 9.2v5.6' },
    palette: { label: 'Art, culture',
        stroke: 'M12 3a9 9 0 0 0 0 18c1.4 0 2.1-1 2.1-2 0-1.3-1-1.6-1-2.7 0-1 .8-1.8 2-1.8h2.4A4.5 4.5 0 0 0 21 10c0-3.9-4-7-9-7z',
        fill: dotsPath([7.4, 11.2, 9.2, 7.2, 13.6, 6.4, 17, 9], 1.45) },
    mask: { label: 'Fakes, deception',
        stroke: 'M4 4.2c5.2 2 10.8 2 16 0V11c0 5.2-3.6 9.4-8 9.4S4 16.2 4 11zM7.2 10.4c.9-.9 2.5-.9 3.4 0M13.4 10.4c.9-.9 2.5-.9 3.4 0M9.4 16c1.6-1.1 3.6-1.1 5.2 0' },
    megaphone: { label: 'Propaganda',
        stroke: 'M3 9.5h3.5L15 4.5v15l-8.5-5H3zM6.5 14.5l1.4 5h2.6l-1.4-5M18 9a4.2 4.2 0 0 1 0 6M20.4 6.6a7.6 7.6 0 0 1 0 10.8' },
    censor: { label: 'Censorship',
        stroke: 'M5 2.8h14v18.4H5z',
        fill: 'M7.5 5.8h9v2.4h-9zM7.5 10.2h5.5v2.4H7.5zM7.5 14.6h9v2.4h-9z' },
    prisonBars: { label: 'Detention',
        stroke: 'M3.5 3h17v18h-17zM8 3v18M12 3v18M16 3v18M3.5 10.5h17' },
    pawn: { label: 'Strategy, games',
        stroke: circlePath(12, 6.4, 2.8) + 'M8.6 10.5h6.8M10.4 10.6c0 3-1 5.6-3 7.6h9.2c-2-2-3-4.6-3-7.6M6 18.4h12v2.8H6z' }
};

// ── Which icon explains which technology ──
const ICON_FOR_TECHNOLOGIES = {
    chip: ['advanced_semiconductor', 'photonic_packaging', 'neuromorphic', 'hardware_governance', 'real_time_inference'],
    neuralNet: ['transformer', 'sparse_moe', 'multimodal'],
    network: ['knowledge_graphs', 'multi_agent', 'mesh_net', 'latent_protocols'],
    speech: ['llm_frontier', 'companion_models'],
    database: ['retrieval_aug', 'continual_learning'],
    serverRack: ['gigawatt_campus', 'multimodal_infra'],
    robot: ['autonomous_agent', 'humanoid_fleets', 'self_replicating', 'robotic_foundation'],
    stopwatch: ['ooda', 'long_horizon_agents'],
    cycle: ['recursive_si', 'recursive_code'],
    code: ['code_agi'],
    bug: ['cyberweapons'],
    factory: ['production_agi', 'labor_displacement'],
    brain: ['neuro_science', 'connectomics', 'brain_emulation'],
    headInterface: ['wearable_neural', 'bci', 'cog_enhancement', 'neural_surv'],
    crowd: ['hive_mind', 'cog_elite', 'darkweb_cults'],
    eye: ['panopticon', 'glass_fortress', 'blackmail_infra'],
    faceScan: ['recognition_ml'],
    personForecast: ['behavioral_ml', 'behavioral_pred'],
    idCard: ['provenance', 'personal_delegates', 'social_credit'],
    dna: ['molecular_ml', 'embryo_selection', 'virtual_cell'],
    virus: ['bioweapons', 'pandemic_warfare'],
    pill: ['drug_synthesis', 'longevity'],
    flask: ['science_agi', 'self_driving_labs', 'automated_rnd'],
    atom: ['quantum_ml', 'atomic_manufacturing', 'materials_agi'],
    drone: ['autonomous_drone', 'drone_swarms', 'garage_arsenal'],
    satellite: ['orbital_compute', 'strategic_intel'],
    radar: ['battlefield_perception', 'transparent_oceans'],
    crosshair: ['asym_warfare', 'open_src_weapons'],
    radiation: ['weapons_design_agi', 'launch_on_inference'],
    shield: ['value_alignment', 'swarm_shield', 'biosecurity_screening'],
    lock: ['zk_verification', 'ai_control'],
    documentCheck: ['formal_safety', 'successor_alignment'],
    magnifier: ['agi_interp', 'deception_detection'],
    scales: ['computational_law', 'const_agi'],
    ballot: ['synthetic_dem', 'oversight_protocols'],
    capitol: ['daga', 'sim_governance'],
    skyscraper: ['corp_sovereign', 'gov_service'],
    handshake: ['intl_treaty', 'machine_diplomacy'],
    globe: ['world_model'],
    chart: ['scaling_laws', 'strat_forecasting'],
    coins: ['financial_warfare', 'ubi_engine', 'agent_economy', 'market_pred_agi'],
    truck: ['predictive_logistics', 'supply_chain_agi'],
    reactor: ['firm_power', 'fusion_pilot'],
    power: ['offswitch_grid'],
    heart: ['value_learning', 'rlhf', 'model_welfare'],
    gradCap: ['mastery_tutors'],
    palette: ['art_agi', 'generative_ai', 'cultural_agi'],
    mask: ['synthetic_media', 'epistemicide'],
    megaphone: ['propaganda_agi'],
    censor: ['censorship_agi', 'info_monopoly'],
    prisonBars: ['pred_detention'],
    pawn: ['inter_agi_games']
};

export const TECH_ICON_KEY_BY_TECH_ID = {};
Object.keys(ICON_FOR_TECHNOLOGIES).forEach(function (iconKey) {
    ICON_FOR_TECHNOLOGIES[iconKey].forEach(function (techId) { TECH_ICON_KEY_BY_TECH_ID[techId] = iconKey; });
});
// The icon drawn for a technology that has none of its own (a technology added later).
export const TECH_ICON_FALLBACK_KEY = 'chip';

export function techIconKeyOf(techId) { return TECH_ICON_KEY_BY_TECH_ID[techId] || TECH_ICON_FALLBACK_KEY; }

// ── Drawing ──
const pathObjectsByIconKey = {};
function pathObjectsOf(iconKey) {
    if (!pathObjectsByIconKey[iconKey]) {
        const icon = TECH_ICONS[iconKey] || TECH_ICONS[TECH_ICON_FALLBACK_KEY];
        pathObjectsByIconKey[iconKey] = { stroke: icon.stroke ? new Path2D(icon.stroke) : null, fill: icon.fill ? new Path2D(icon.fill) : null };
    }
    return pathObjectsByIconKey[iconKey];
}

// Draws the icon of a technology on a canvas, its top left corner at x, y, sizePixels wide and high, in one colour.
export function drawTechIcon(context, techId, x, y, sizePixels, color) {
    const paths = pathObjectsOf(techIconKeyOf(techId));
    context.save();
    context.translate(x, y);
    context.scale(sizePixels / TECH_ICON_GRID_SIZE, sizePixels / TECH_ICON_GRID_SIZE);
    context.lineWidth = TECH_ICON_STROKE_WIDTH;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = color;
    context.fillStyle = color;
    if (paths.stroke) context.stroke(paths.stroke);
    if (paths.fill) context.fill(paths.fill);
    context.restore();
}

// The same icon as inline SVG, sizePixels wide and high; it takes the colour of the text around it unless one is given.
export function techIconSvgByKey(iconKey, sizePixels, color) {
    const icon = TECH_ICONS[iconKey] || TECH_ICONS[TECH_ICON_FALLBACK_KEY];
    const paint = color || 'currentColor';
    return '<svg class="tech-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' + sizePixels + '" height="' + sizePixels +
        '" aria-hidden="true" fill="none" stroke="' + paint + '" stroke-width="' + TECH_ICON_STROKE_WIDTH + '" stroke-linecap="round" stroke-linejoin="round">' +
        (icon.stroke ? '<path d="' + icon.stroke + '"/>' : '') + (icon.fill ? '<path d="' + icon.fill + '" fill="' + paint + '" stroke="none"/>' : '') + '</svg>';
}
export function techIconSvg(techId, sizePixels, color) { return techIconSvgByKey(techIconKeyOf(techId), sizePixels, color); }
