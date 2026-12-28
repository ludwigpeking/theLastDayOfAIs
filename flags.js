// Flags drawn as small vector images, so they look the same on every system: Windows draws a flag emoji as two plain
// letters. Each flag is simplified for icon size, on a 30 × 20 field. Keyed by the two letters of the flag emoji.

const FIELD_WIDTH = 30;
const FIELD_HEIGHT = 20;

// A star with the given number of points, as an SVG polygon; the first point at startAngleDegrees (-90 points up).
function starPolygon(centerX, centerY, outerRadius, fill, pointCount, innerRadiusShare, startAngleDegrees) {
    const points = pointCount || 5;
    const innerShare = innerRadiusShare || 0.382;
    const startAngle = (startAngleDegrees === undefined ? -90 : startAngleDegrees) * Math.PI / 180;
    const corners = [];
    for (let cornerIndex = 0; cornerIndex < points * 2; cornerIndex++) {
        const radius = cornerIndex % 2 === 0 ? outerRadius : outerRadius * innerShare;
        const angle = startAngle + cornerIndex * Math.PI / points;
        corners.push((centerX + radius * Math.cos(angle)).toFixed(2) + ',' + (centerY + radius * Math.sin(angle)).toFixed(2));
    }
    return '<polygon points="' + corners.join(' ') + '" fill="' + fill + '"/>';
}

function rectangle(x, y, width, height, fill) {
    return '<rect x="' + x + '" y="' + y + '" width="' + width + '" height="' + height + '" fill="' + fill + '"/>';
}
function circle(centerX, centerY, radius, fill) {
    return '<circle cx="' + centerX + '" cy="' + centerY + '" r="' + radius + '" fill="' + fill + '"/>';
}
function horizontalBands(colours) {
    const bandHeight = FIELD_HEIGHT / colours.length;
    return colours.map(function (colour, bandIndex) { return rectangle(0, bandIndex * bandHeight, FIELD_WIDTH, bandHeight + 0.05, colour); }).join('');
}
function verticalBands(colours) {
    const bandWidth = FIELD_WIDTH / colours.length;
    return colours.map(function (colour, bandIndex) { return rectangle(bandIndex * bandWidth, 0, bandWidth + 0.05, FIELD_HEIGHT, colour); }).join('');
}

const UNION_JACK = rectangle(0, 0, 30, 20, '#012169')
    + '<path d="M0,0 L30,20 M30,0 L0,20" stroke="#fff" stroke-width="4"/>'
    + '<path d="M0,0 L30,20 M30,0 L0,20" stroke="#C8102E" stroke-width="1.4"/>'
    + '<path d="M15,0 V20 M0,10 H30" stroke="#fff" stroke-width="6"/>'
    + '<path d="M15,0 V20 M0,10 H30" stroke="#C8102E" stroke-width="3.6"/>';

function unitedStatesFlag() {
    const stripeHeight = FIELD_HEIGHT / 13;
    let drawing = rectangle(0, 0, 30, 20, '#fff');
    for (let stripeIndex = 0; stripeIndex < 13; stripeIndex += 2) drawing += rectangle(0, stripeIndex * stripeHeight, 30, stripeHeight, '#B22234');
    drawing += rectangle(0, 0, 12, stripeHeight * 7, '#3C3B6E');
    for (let row = 0; row < 4; row++) for (let column = 0; column < 5; column++) drawing += circle(1.4 + column * 2.3, 1.5 + row * 2.4, 0.5, '#fff');
    return drawing;
}

function europeanUnionFlag() {
    let drawing = rectangle(0, 0, 30, 20, '#003399');
    for (let starIndex = 0; starIndex < 12; starIndex++) {
        const angle = starIndex * Math.PI / 6;
        drawing += starPolygon(15 + 6.4 * Math.cos(angle), 10 + 6.4 * Math.sin(angle), 1.15, '#FFCC00');
    }
    return drawing;
}

function koreaTrigrams() {
    // Four groups of three bars at the corners, across the diagonals.
    const corners = [[6.2, 4.4, 33.7], [23.8, 4.4, -33.7], [6.2, 15.6, -33.7], [23.8, 15.6, 33.7]];
    return corners.map(function (corner) {
        let bars = '';
        for (let barIndex = -1; barIndex <= 1; barIndex++) bars += rectangle(-2.2, barIndex * 1.3 - 0.4, 4.4, 0.8, '#000');
        return '<g transform="translate(' + corner[0] + ',' + corner[1] + ') rotate(' + (corner[2] + 90) + ')">' + bars + '</g>';
    }).join('');
}

const FLAG_DRAWINGS = {
    US: unitedStatesFlag,
    CN: function () {
        return rectangle(0, 0, 30, 20, '#DE2910') + starPolygon(5, 5, 3, '#FFDE00')
            + starPolygon(10, 2, 1, '#FFDE00') + starPolygon(12, 4, 1, '#FFDE00') + starPolygon(12, 7, 1, '#FFDE00') + starPolygon(10, 9, 1, '#FFDE00');
    },
    IN: function () {
        return horizontalBands(['#FF9933', '#fff', '#138808'])
            + '<circle cx="15" cy="10" r="2.5" fill="none" stroke="#000080" stroke-width="0.5"/>' + circle(15, 10, 0.6, '#000080');
    },
    EU: europeanUnionFlag,
    RU: function () { return horizontalBands(['#fff', '#0039A6', '#D52B1E']); },
    UA: function () { return horizontalBands(['#0057B7', '#FFD700']); },
    BR: function () {
        return rectangle(0, 0, 30, 20, '#009C3B') + '<polygon points="3,10 15,2.2 27,10 15,17.8" fill="#FFDF00"/>'
            + circle(15, 10, 4.6, '#002776') + '<path d="M10.6,9.1 Q15,7.6 19.5,10.9" stroke="#fff" stroke-width="0.8" fill="none"/>';
    },
    JP: function () { return rectangle(0, 0, 30, 20, '#fff') + circle(15, 10, 6, '#BC002D'); },
    GB: function () { return UNION_JACK; },
    CA: function () {
        return rectangle(0, 0, 30, 20, '#fff') + rectangle(0, 0, 7.5, 20, '#D80621') + rectangle(22.5, 0, 7.5, 20, '#D80621')
            + '<polygon fill="#D80621" points="15,3.2 16.2,5.6 17.6,5 17.2,8.2 19.4,6.6 19,8 21,8.4 19.8,10 20.6,10.8 16,11.6 16.2,13.6 15.4,13.6 15.4,16.4 14.6,16.4 14.6,13.6 13.8,13.6 14,11.6 9.4,10.8 10.2,10 9,8.4 11,8 10.6,6.6 12.8,8.2 12.4,5 13.8,5.6"/>';
    },
    KR: function () {
        return rectangle(0, 0, 30, 20, '#fff')
            + '<g transform="rotate(33.7,15,10)">'
            + '<path d="M10,10 A5,5 0 0,1 20,10 Z" fill="#CD2E3A"/><path d="M10,10 A5,5 0 0,0 20,10 Z" fill="#0047A0"/>'
            + circle(12.5, 10, 2.5, '#CD2E3A') + circle(17.5, 10, 2.5, '#0047A0') + '</g>' + koreaTrigrams();
    },
    SA: function () {
        return rectangle(0, 0, 30, 20, '#006C35')
            + '<path d="M8,7.6 Q10.5,5.4 13,7.6 T18,7.6 T23,7.2" stroke="#fff" stroke-width="1.2" fill="none"/>'
            + '<path d="M8,13 H22 M20.8,11.9 V14.1" stroke="#fff" stroke-width="0.9"/>';
    },
    AU: function () {
        return rectangle(0, 0, 30, 20, '#012169') + '<g transform="scale(0.5)">' + UNION_JACK + '</g>'
            + starPolygon(7.5, 15, 2.2, '#fff', 7) + starPolygon(22.5, 16.2, 1.2, '#fff', 7) + starPolygon(19.6, 9.2, 1.2, '#fff', 7)
            + starPolygon(22.5, 3.8, 1.2, '#fff', 7) + starPolygon(25.6, 8.4, 1.2, '#fff', 7) + starPolygon(24, 11.4, 0.7, '#fff');
    },
    KP: function () {
        return rectangle(0, 0, 30, 20, '#024FA2') + rectangle(0, 3.3, 30, 13.4, '#fff') + rectangle(0, 4.2, 30, 11.6, '#ED1C27')
            + circle(10, 10, 3.6, '#fff') + starPolygon(10, 10, 3.4, '#ED1C27');
    },
    VN: function () { return rectangle(0, 0, 30, 20, '#DA251D') + starPolygon(15, 10, 6, '#FFCD00'); },
    IL: function () {
        return rectangle(0, 0, 30, 20, '#fff') + rectangle(0, 2, 30, 3, '#0038B8') + rectangle(0, 15, 30, 3, '#0038B8')
            + '<path d="M15,6.2 L18.3,11.9 L11.7,11.9 Z M15,13.8 L18.3,8.1 L11.7,8.1 Z" fill="none" stroke="#0038B8" stroke-width="0.9"/>';
    },
    IR: function () {
        return horizontalBands(['#239F40', '#fff', '#DA0000'])
            + '<path d="M13.6,8 Q13,10.2 15,12 Q17,10.2 16.4,8 M15,7.6 V12" stroke="#DA0000" stroke-width="0.6" fill="none"/>';
    },
    TW: function () {
        return rectangle(0, 0, 30, 20, '#FE0000') + rectangle(0, 0, 15, 10, '#000095')
            + starPolygon(7.5, 5, 3.6, '#fff', 12, 0.62) + circle(7.5, 5, 2.1, '#000095') + circle(7.5, 5, 1.75, '#fff');
    },
    MX: function () {
        return verticalBands(['#006847', '#fff', '#CE1126'])
            + circle(15, 9.6, 2.1, '#8C5A2B') + '<path d="M12.6,11.4 Q15,13.4 17.4,11.4" stroke="#006847" stroke-width="0.7" fill="none"/>';
    },
    ID: function () { return horizontalBands(['#CE1126', '#fff']); },
    PK: function () {
        return rectangle(0, 0, 30, 20, '#01411C') + rectangle(0, 0, 7.5, 20, '#fff')
            + circle(19, 10, 5.4, '#fff') + circle(20.7, 8.5, 4.6, '#01411C') + starPolygon(22, 7.2, 1.7, '#fff', 5, 0.382, -60);
    },
    TR: function () {
        return rectangle(0, 0, 30, 20, '#E30A17') + circle(11.5, 10, 5, '#fff') + circle(12.8, 10, 4, '#E30A17')
            + starPolygon(18, 10, 2.5, '#fff', 5, 0.382, 180);
    },
    EG: function () {
        return horizontalBands(['#CE1126', '#fff', '#000'])
            + '<path d="M13.9,8 H16.1 L16.4,10.6 L15,11.8 L13.6,10.6 Z" fill="#C09300"/>';
    },
    NG: function () { return verticalBands(['#008751', '#fff', '#008751']); },
    BD: function () { return rectangle(0, 0, 30, 20, '#006A4E') + circle(13.5, 10, 6, '#F42A41'); },
    ET: function () {
        return horizontalBands(['#078930', '#FCDD09', '#DA121A']) + circle(15, 10, 4.2, '#0F47AF')
            + '<polygon points="' + starOutlinePoints(15, 10, 3) + '" fill="none" stroke="#FCDD09" stroke-width="0.5"/>';
    },
    PH: function () {
        return horizontalBands(['#0038A8', '#CE1126']) + '<polygon points="0,0 17.3,10 0,20" fill="#fff"/>'
            + starPolygon(5.8, 10, 3, '#FCD116', 8, 0.5) + circle(5.8, 10, 1.3, '#FCD116')
            + starPolygon(1.8, 2.6, 0.8, '#FCD116') + starPolygon(1.8, 17.4, 0.8, '#FCD116') + starPolygon(14, 10, 0.8, '#FCD116');
    },
    CD: function () {
        return rectangle(0, 0, 30, 20, '#007FFF')
            + '<polygon points="0,15 22,0 30,0 30,5 8,20 0,20" fill="#F7D618"/>'
            + '<polygon points="0,17.2 25.3,0 30,0 30,2.8 4.7,20 0,20" fill="#CE1021"/>'
            + starPolygon(6, 5, 3.6, '#F7D618');
    },
    SG: function () {
        let drawing = horizontalBands(['#EF3340', '#fff']) + circle(6.2, 5, 3.3, '#fff') + circle(7.6, 5, 3.1, '#EF3340');
        for (let starIndex = 0; starIndex < 5; starIndex++) {
            const angle = -Math.PI / 2 + starIndex * 2 * Math.PI / 5;
            drawing += starPolygon(9.6 + 1.8 * Math.cos(angle), 5 + 1.8 * Math.sin(angle), 0.75, '#fff');
        }
        return drawing;
    },
    VU: function () {
        return horizontalBands(['#D21034', '#009543']) + rectangle(0, 8.2, 30, 3.6, '#000') + rectangle(0, 9.2, 30, 1.6, '#FDCE12')
            + '<polygon points="0,0 14.2,10 0,20" fill="#FDCE12"/><polygon points="0,1.6 12.2,10 0,18.4" fill="#000"/>'
            + '<circle cx="4.6" cy="10" r="1.6" fill="none" stroke="#FDCE12" stroke-width="0.45"/>';
    },
};

function starOutlinePoints(centerX, centerY, outerRadius) {
    const corners = [];
    for (let cornerIndex = 0; cornerIndex < 10; cornerIndex++) {
        const radius = cornerIndex % 2 === 0 ? outerRadius : outerRadius * 0.382;
        const angle = -Math.PI / 2 + cornerIndex * Math.PI / 5;
        corners.push((centerX + radius * Math.cos(angle)).toFixed(2) + ',' + (centerY + radius * Math.sin(angle)).toFixed(2));
    }
    return corners.join(' ');
}

const drawnFlagCache = {};

// The drawn flag for two country letters (as in a flag emoji), or null when the game has no drawing for it.
export function flagSvg(countryLetters) {
    const drawing = FLAG_DRAWINGS[countryLetters];
    if (!drawing) return null;
    if (!drawnFlagCache[countryLetters]) {
        drawnFlagCache[countryLetters] = '<svg class="flag-image" viewBox="0 0 ' + FIELD_WIDTH + ' ' + FIELD_HEIGHT
            + '" preserveAspectRatio="none" aria-hidden="true">' + drawing() + '</svg>';
    }
    return drawnFlagCache[countryLetters];
}
