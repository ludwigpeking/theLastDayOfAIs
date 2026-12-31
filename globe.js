
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { translateText } from './i18n.js';

// ── module-level refs (set during initGlobe) ────────────────────────────────
let scene, camera, renderer, controls;
let earth, earthMat, earthShader, moon;
let maskX, maskT, bordX, bordT;
let spinning = true;
// A steady turn of the earth set from outside (the watch of the world's end), in radians per second; 0: the ordinary spin.
let steadyTurnRadiansPerSecond = 0;
let lastFrameMilliseconds = 0;
export function setGlobeTurn(radiansPerSecond) { steadyTurnRadiansPerSecond = radiansPerSecond || 0; }
const countryMap = new Map();   // numeric id → rawName
const idToCode   = new Map();   // numeric id → COUNTRIES code

// Called by main.js to reset click highlight (e.g. when closing country panel)
export function setGlobeClick(id) {
    if (earthShader) earthShader.uniforms.uClick.value = id;
}

// Capital cities (lat, lon) for war arc endpoints
const CAPITALS = {
    USA:[38.90,-77.04],  CHN:[39.90,116.40],  IND:[28.61,77.21],  EU:[50.85,4.35],
    RUS:[55.76,37.62],   UKR:[50.45,30.52],   BRA:[-15.79,-47.88], JPN:[35.68,139.69],
    GBR:[51.51,-0.13],   CAN:[45.42,-75.70],  KOR:[37.57,126.98], SAU:[24.71,46.68],
    AUS:[-35.28,149.13], PRK:[39.04,125.76],  VNM:[21.03,105.85], ISR:[31.77,35.21],
    IRN:[35.69,51.39],   TWN:[25.03,121.57],  MEX:[19.43,-99.13], IDN:[-6.21,106.85],
    PAK:[33.68,73.05],   TUR:[39.93,32.86],   EGY:[30.04,31.24],  NGA:[9.08,7.40],
    BGD:[23.81,90.41],   ETH:[9.03,38.74],    PHL:[14.60,120.98], COD:[-4.44,15.27],
    SGP:[1.35,103.82],   VUT:[-17.73,168.32],
};

// Where the camera looks when a country is the player's: the middle of the land for the largest countries
// (their capitals sit near a coast or a border), the capital for the rest.
const COUNTRY_VIEW_CENTERS = {
    USA: [39.8, -98.6], CHN: [35.0, 103.0], RUS: [58.0, 70.0], CAN: [56.0, -100.0], BRA: [-10.0, -52.0], AUS: [-25.0, 134.0], IND: [22.0, 79.0], EU: [49.0, 10.0],
};
const CAMERA_FLIGHT_SECONDS = 2.2;
let cameraFlight = null;   // { fromDirection, turn (quaternion from start to goal), distance, startMilliseconds }

// Turns the camera, smoothly, to look straight down on a place of the earth.
export function focusGlobeOn(latitude, longitude) {
    if (!earth || !camera) return;
    earth.updateMatrixWorld();
    const goalDirection = earth.localToWorld(latLonTo3D(latitude, longitude, 1)).normalize();
    const fromDirection = camera.position.clone().normalize();
    cameraFlight = {
        fromDirection: fromDirection,
        turn: new THREE.Quaternion().setFromUnitVectors(fromDirection, goalDirection),
        distance: camera.position.length(),
        startMilliseconds: performance.now(),
    };
}

export function focusGlobeOnCountry(countryCode) {
    const center = COUNTRY_VIEW_CENTERS[countryCode] || CAPITALS[countryCode];
    if (center) focusGlobeOn(center[0], center[1]);
}

function advanceCameraFlight() {
    if (!cameraFlight) return;
    const elapsedFraction = Math.min(1, (performance.now() - cameraFlight.startMilliseconds) / (1000 * CAMERA_FLIGHT_SECONDS));
    const easedFraction = elapsedFraction * elapsedFraction * (3 - 2 * elapsedFraction);
    const partialTurn = new THREE.Quaternion().slerp(cameraFlight.turn, easedFraction);
    camera.position.copy(cameraFlight.fromDirection).applyQuaternion(partialTurn).multiplyScalar(cameraFlight.distance);
    if (elapsedFraction >= 1) cameraFlight = null;
}

// Convert lat/lon to 3D position on sphere of given radius
function latLonTo3D(lat, lon, R) {
    const phi = (90 - lat) * Math.PI / 180;
    const theta = (lon + 180) * Math.PI / 180;
    return new THREE.Vector3(
        -R * Math.sin(phi) * Math.cos(theta),
        R * Math.cos(phi),
        R * Math.sin(phi) * Math.sin(theta)
    );
}

// Data view as a grain map: every country is tiled edge to edge with small grains, and each grain takes the colour of one
// component (an ideology, a corporation, ...) so that the share of grains of a colour is the share of that component.
// The texture holds, per country id (column), up to VIEW_COMPONENT_COUNT components (rows): colour, and in the
// fourth channel the cumulative share up to and including that component.
const VIEW_TEXTURE_WIDTH = 512;
const VIEW_COMPONENT_COUNT = 8;
const GRAIN_ROW_COUNT = 450;   // grains from pole to pole: one grain is 0.4 degrees of latitude
const viewComponentData = new Uint8Array(VIEW_TEXTURE_WIDTH * VIEW_COMPONENT_COUNT * 4);
const viewComponentTexture = new THREE.DataTexture(viewComponentData, VIEW_TEXTURE_WIDTH, VIEW_COMPONENT_COUNT, THREE.RGBAFormat);
viewComponentTexture.minFilter = THREE.NearestFilter;
viewComponentTexture.magFilter = THREE.NearestFilter;
viewComponentTexture.needsUpdate = true;

function linearLightByte(screenByte) {
    // The shader works in linear light; screen colours are gamma-encoded.
    return Math.round(255 * Math.pow(screenByte / 255, 2.2));
}

// componentsByCountryCode: { USA: [{ color: [red, green, blue] (0–255, as on screen), share: 0–1 }, ...] }; null clears the view.
// Shares are normalised; at most VIEW_COMPONENT_COUNT components per country are drawn.
export function setCountryViewComponents(componentsByCountryCode) {
    viewComponentData.fill(0);
    if (componentsByCountryCode) {
        for (const [id, code] of idToCode) {
            const components = (componentsByCountryCode[code] || []).filter(function (component) { return component.share > 0; }).slice(0, VIEW_COMPONENT_COUNT);
            if (!components.length || id >= VIEW_TEXTURE_WIDTH) continue;
            let shareTotal = 0;
            for (const component of components) shareTotal += component.share;
            let cumulativeShare = 0;
            for (let row = 0; row < VIEW_COMPONENT_COUNT; row++) {
                // Rows past the last component repeat it with a cumulative share of one: the last row marks "this country has data".
                const component = components[Math.min(row, components.length - 1)];
                cumulativeShare = row >= components.length - 1 ? 1 : cumulativeShare + component.share / shareTotal;
                const offset = 4 * (row * VIEW_TEXTURE_WIDTH + id);
                viewComponentData[offset]     = linearLightByte(component.color[0]);
                viewComponentData[offset + 1] = linearLightByte(component.color[1]);
                viewComponentData[offset + 2] = linearLightByte(component.color[2]);
                viewComponentData[offset + 3] = Math.max(1, Math.round(255 * cumulativeShare));
            }
        }
    }
    viewComponentTexture.needsUpdate = true;
}

// War arc management
const warArcGroup = new THREE.Group();
const warLabelGroup = new THREE.Group();  // separate so labels face camera

// ── The war layer: wars between states and civil wars, drawn on the globe ──
// A war between states: a thin arc between the capitals, missiles flying along it (more for the side that holds more
// of the sky) and a ring flashing where each lands; fleets keeping station on the contested sea (wider when one side
// blockades), and sparks where the land front runs. A civil war: a ring pulsing round the capital (violet when machines
// fight), sparks in the country, and streams of supply from every state and company that backs a side, in the colour
// of the side. Everything is parented to the earth so it turns with it.
const EARTH_RADIUS = 100;
const SURFACE_TRACK_RADIUS = 100.9;        // just above the cloud layer (100.6), so tracks on the sea stay visible
const WAR_COLORS = {
    attacker: new THREE.Color(0xff5a46), defender: new THREE.Color(0xffa040), arc: new THREE.Color(0xff7a50),
    impact: new THREE.Color(0xffd2a0), spark: new THREE.Color(0xffb070),
    machine: new THREE.Color(0xa98cff), people: new THREE.Color(0x9fd4ff), human: new THREE.Color(0xffa040),
};
// Where a country's fleets keep station: a point on its nearest sea (latitude, longitude). Landlocked countries have none.
const SEA_STATIONS = {
    USA: [36.5, -72.0], CHN: [30.5, 124.0], TWN: [24.6, 119.6], JPN: [34.0, 141.5], KOR: [35.8, 130.2], PRK: [39.5, 129.5],
    RUS: [43.6, 35.5], UKR: [45.6, 31.8], GBR: [50.2, -2.5], EU: [54.2, 4.0], IND: [15.0, 70.5], PAK: [23.6, 64.8],
    IRN: [26.3, 56.6], ISR: [32.6, 33.9], SAU: [27.0, 50.6], EGY: [31.9, 30.0], TUR: [41.7, 30.2], VNM: [16.0, 109.6],
    PHL: [14.4, 119.4], IDN: [-5.6, 107.0], AUS: [-36.0, 152.0], BRA: [-24.5, -44.0], MEX: [21.5, -95.0], CAN: [44.0, -62.0],
    NGA: [4.6, 4.2], SGP: [1.15, 104.2], BGD: [21.0, 90.6], COD: [-6.1, 11.6], VUT: [-17.6, 168.6],
};
const MISSILE_TRAIL_LENGTH = 0.07;        // of the arc
const MISSILE_SPEED_PER_SECOND = 0.16;    // arcs a second
const IMPACT_SECONDS = 1.3;
const FLEET_LOOP_DEGREES = 1.4;
const BLOCKADE_LOOP_DEGREES = 2.6;
const BLOCKADE_FRONT_SHARE = 65;
const FAR_APART_DEGREES = 27;             // capitals farther apart than this fight their land war at the defender's door
let activeWarPieces = [];                 // { animate(seconds) } for each moving piece

function directionOf(latitude, longitude) { return latLonTo3D(latitude, longitude, 1).normalize(); }
// A point on the sphere of the given radius, at an angle (degrees) from a centre direction, toward a bearing (radians).
function pointAround(centerDirection, angleDegrees, bearingRadians, radius) {
    const up = Math.abs(centerDirection.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const east = new THREE.Vector3().crossVectors(up, centerDirection).normalize();
    const north = new THREE.Vector3().crossVectors(centerDirection, east).normalize();
    const angle = angleDegrees * Math.PI / 180;
    const offset = east.clone().multiplyScalar(Math.cos(bearingRadians)).add(north.clone().multiplyScalar(Math.sin(bearingRadians)));
    return centerDirection.clone().multiplyScalar(Math.cos(angle)).add(offset.multiplyScalar(Math.sin(angle))).normalize().multiplyScalar(radius);
}
function angleBetweenDegrees(firstDirection, secondDirection) { return firstDirection.angleTo(secondDirection) * 180 / Math.PI; }
// A raised arc between two directions; heightFactor: how high it rises for its length.
function arcCurveBetween(fromDirection, toDirection, heightFactor, lowestHeight) {
    const start = fromDirection.clone().multiplyScalar(EARTH_RADIUS);
    const end = toDirection.clone().multiplyScalar(EARTH_RADIUS);
    const middleDirection = new THREE.Vector3().addVectors(fromDirection, toDirection).normalize();
    const peakRadius = EARTH_RADIUS + Math.max(lowestHeight, start.distanceTo(end) * heightFactor);
    const firstControl = new THREE.Vector3().lerpVectors(start, middleDirection.clone().multiplyScalar(peakRadius), 0.5).normalize().multiplyScalar(peakRadius * 0.95);
    const secondControl = new THREE.Vector3().lerpVectors(end, middleDirection.clone().multiplyScalar(peakRadius), 0.5).normalize().multiplyScalar(peakRadius * 0.95);
    return new THREE.CubicBezierCurve3(start, firstControl, secondControl, end);
}
function addToWarLayer(object) { warArcGroup.add(object); return object; }
// A soft round glow for every point of the war layer (a point is otherwise drawn as a hard square).
let glowTexture = null;
function glowTextureOf() {
    if (glowTexture) return glowTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 64;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.25, 'rgba(255,255,255,0.85)');
    gradient.addColorStop(0.6, 'rgba(255,255,255,0.2)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    glowTexture = new THREE.CanvasTexture(canvas);
    return glowTexture;
}
function additivePointsMaterial(color, size, opacity) {
    return new THREE.PointsMaterial({ color: color, size: size * 2, map: glowTextureOf(), transparent: true, opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
}
// A line whose points fade from the colour at its head to nothing at its tail (additive: black is invisible).
function fadingLine(pointCount, color, opacity) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pointCount * 3), 3));
    const colors = new Float32Array(pointCount * 3);
    for (let pointIndex = 0; pointIndex < pointCount; pointIndex++) {
        const brightness = pointIndex / (pointCount - 1);
        colors[3 * pointIndex] = color.r * brightness; colors[3 * pointIndex + 1] = color.g * brightness; colors[3 * pointIndex + 2] = color.b * brightness;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return new THREE.Line(geometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
}
// A flat ring lying on the sphere at a direction.
function surfaceRing(direction, color, innerRadius, outerRadius, opacity) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(innerRadius, outerRadius, 48),
        new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.position.copy(direction.clone().multiplyScalar(SURFACE_TRACK_RADIUS));
    ring.lookAt(direction.clone().multiplyScalar(EARTH_RADIUS * 2));
    return ring;
}
// A label over a place, in the game's type. It keeps one size on the screen however near the globe is (LABEL_SCREEN_HEIGHT
// of the height of the view: its letters are 12 pixels or more on a screen 900 pixels high), and is hidden on the far side.
const LABEL_SCREEN_HEIGHT = 0.036;
function warLabelSprite(englishText, color, position) {
    const text = translateText(englishText);
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 96;
    const context = canvas.getContext('2d');
    context.fillStyle = 'rgba(4, 8, 17, 0.72)';
    context.beginPath();
    if (context.roundRect) context.roundRect(4, 14, 504, 68, 10); else context.rect(4, 14, 504, 68);
    context.fill();
    context.strokeStyle = 'rgba(150, 205, 255, 0.28)';
    context.lineWidth = 2;
    context.stroke();
    // The type shrinks to fit a long name, down to a size still readable on the globe.
    let fontPixels = 36;
    context.font = '600 ' + fontPixels + 'px "Segoe UI", system-ui, sans-serif';
    while (fontPixels > 24 && context.measureText(text).width > 476) {
        fontPixels -= 2;
        context.font = '600 ' + fontPixels + 'px "Segoe UI", system-ui, sans-serif';
    }
    context.textAlign = 'center';
    context.fillStyle = color;
    context.fillText(text, 256, 48 + fontPixels * 0.36);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false, sizeAttenuation: false }));
    sprite.position.copy(position);
    sprite.scale.set(LABEL_SCREEN_HEIGHT * 512 / 96, LABEL_SCREEN_HEIGHT, 1);
    warLabelGroup.add(sprite);
    return sprite;
}

// Missiles flying along an arc from one end to the other, with an impact ring at the end. count: missiles in the air.
function addMissiles(curve, count, color, targetDirection, isReversed) {
    const trailPointCount = 14;
    const missiles = [];
    for (let missileIndex = 0; missileIndex < count; missileIndex++) {
        const trail = addToWarLayer(fadingLine(trailPointCount, color, 0.95));
        const head = addToWarLayer(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)), additivePointsMaterial(WAR_COLORS.impact, 2.2, 1)));
        const impact = addToWarLayer(surfaceRing(targetDirection, WAR_COLORS.impact, 0.2, 0.55, 0));
        missiles.push({ trail: trail, head: head, impact: impact, phase: (missileIndex + Math.random() * 0.5) / count, lastProgress: 0, impactStart: -1 });
    }
    activeWarPieces.push({
        animate: function (seconds) {
            for (const missile of missiles) {
                const progress = (seconds * MISSILE_SPEED_PER_SECOND + missile.phase) % 1;
                if (progress < missile.lastProgress) missile.impactStart = seconds;
                missile.lastProgress = progress;
                const positions = missile.trail.geometry.attributes.position;
                for (let pointIndex = 0; pointIndex < trailPointCount; pointIndex++) {
                    const along = Math.max(0, progress - MISSILE_TRAIL_LENGTH * (1 - pointIndex / (trailPointCount - 1)));
                    const point = curve.getPoint(isReversed ? 1 - along : along);
                    positions.setXYZ(pointIndex, point.x, point.y, point.z);
                }
                positions.needsUpdate = true;
                const headPoint = curve.getPoint(isReversed ? 1 - progress : progress);
                missile.head.geometry.attributes.position.setXYZ(0, headPoint.x, headPoint.y, headPoint.z);
                missile.head.geometry.attributes.position.needsUpdate = true;
                // The ring where it lands grows and fades.
                const impactAge = missile.impactStart < 0 ? IMPACT_SECONDS : seconds - missile.impactStart;
                const impactShare = Math.min(1, impactAge / IMPACT_SECONDS);
                missile.impact.material.opacity = 0.85 * (1 - impactShare);
                missile.impact.scale.setScalar(1 + 4 * impactShare);
            }
        },
    });
}

// A fleet of three ships keeping station round a point of the sea, each with a wake.
function addFleet(stationDirection, loopDegrees, color, phaseOffset, isClockwise) {
    const wakePointCount = 10;
    const ships = [];
    for (let shipIndex = 0; shipIndex < 3; shipIndex++) {
        const wake = addToWarLayer(fadingLine(wakePointCount, color, 0.8));
        const hull = addToWarLayer(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)), additivePointsMaterial(color, 1.6, 1)));
        ships.push({ wake: wake, hull: hull, offset: shipIndex * 0.09 });
    }
    activeWarPieces.push({
        animate: function (seconds) {
            for (const ship of ships) {
                const turn = (isClockwise ? -1 : 1) * (seconds * 0.12 + phaseOffset + ship.offset) * 2 * Math.PI;
                const positions = ship.wake.geometry.attributes.position;
                for (let pointIndex = 0; pointIndex < wakePointCount; pointIndex++) {
                    const behind = (isClockwise ? 1 : -1) * 0.035 * (wakePointCount - 1 - pointIndex) * 2 * Math.PI;
                    const point = pointAround(stationDirection, loopDegrees, turn + behind, SURFACE_TRACK_RADIUS);
                    positions.setXYZ(pointIndex, point.x, point.y, point.z);
                }
                positions.needsUpdate = true;
                const hullPoint = pointAround(stationDirection, loopDegrees, turn, SURFACE_TRACK_RADIUS);
                ship.hull.geometry.attributes.position.setXYZ(0, hullPoint.x, hullPoint.y, hullPoint.z);
                ship.hull.geometry.attributes.position.needsUpdate = true;
            }
        },
    });
}

// Sparks of fighting round a point: they flicker and move a little.
function addSparks(centerDirection, spreadDegrees, color, count) {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const sparks = addToWarLayer(new THREE.Points(geometry, additivePointsMaterial(color, 1.3, 0.9)));
    const seeds = [];
    for (let sparkIndex = 0; sparkIndex < count; sparkIndex++) seeds.push({ bearing: Math.random() * 2 * Math.PI, distance: Math.random() * spreadDegrees, rate: 0.6 + Math.random() * 1.4 });
    activeWarPieces.push({
        animate: function (seconds) {
            const positions = geometry.attributes.position;
            for (let sparkIndex = 0; sparkIndex < count; sparkIndex++) {
                const seed = seeds[sparkIndex];
                const cycle = Math.floor(seconds * seed.rate + sparkIndex);
                // Each spark jumps to a new place now and then, like shellfire along a front.
                const bearing = seed.bearing + 2.4 * cycle;
                const distance = (seed.distance + 0.37 * cycle * spreadDegrees) % spreadDegrees;
                const point = pointAround(centerDirection, distance, bearing, SURFACE_TRACK_RADIUS + 0.1);
                positions.setXYZ(sparkIndex, point.x, point.y, point.z);
            }
            positions.needsUpdate = true;
            sparks.material.opacity = 0.55 + 0.4 * Math.abs(Math.sin(seconds * 5.3));
        },
    });
}

// A stream of supply from a backer to a country: a faint low arc with dots flowing along it.
function addSupplyStream(fromDirection, toDirection, color) {
    const curve = arcCurveBetween(fromDirection, toDirection, 0.18, 4);
    const line = addToWarLayer(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(40)),
        new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })));
    const dotCount = 4;
    const dots = addToWarLayer(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(dotCount * 3), 3)), additivePointsMaterial(color, 1.4, 0.9)));
    const phase = Math.random();
    activeWarPieces.push({
        animate: function (seconds) {
            const positions = dots.geometry.attributes.position;
            for (let dotIndex = 0; dotIndex < dotCount; dotIndex++) {
                const point = curve.getPoint((seconds * 0.12 + phase + dotIndex / dotCount) % 1);
                positions.setXYZ(dotIndex, point.x, point.y, point.z);
            }
            positions.needsUpdate = true;
        },
    });
    return line;
}

function clearWarLayer() {
    for (const group of [warArcGroup, warLabelGroup]) {
        while (group.children.length) {
            const child = group.children[0];
            if (child.geometry) child.geometry.dispose();
            if (child.material) { if (child.material.map && child.material.map !== glowTexture) child.material.map.dispose(); child.material.dispose(); }
            group.remove(child);
        }
    }
    activeWarPieces = [];
}

// wars: [{ attacker, defender, attackerName, defenderName, atkMorale, defMorale, fronts: { land, air, sea } }]
// civilWars: [{ countryId, rebelControl, isMachineWar, label, backers: [{ fromId, isMachineSide }] }]
// fromId of a backer: a country code, or a company's home country code.
export function updateWarArcs(wars, civilWars) {
    clearWarLayer();
    wars = wars || [];
    civilWars = civilWars || [];
    for (const war of wars) {
        const attackerPlace = CAPITALS[war.attacker];
        const defenderPlace = CAPITALS[war.defender];
        if (!attackerPlace || !defenderPlace) continue;
        const attackerDirection = directionOf(attackerPlace[0], attackerPlace[1]);
        const defenderDirection = directionOf(defenderPlace[0], defenderPlace[1]);
        const fronts = war.fronts || { land: 50, air: 50, sea: 50 };
        const curve = arcCurveBetween(attackerDirection, defenderDirection, 0.32, 14);
        addToWarLayer(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(64)),
            new THREE.LineBasicMaterial({ color: WAR_COLORS.arc, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false })));
        // The air: the side that holds more of the sky has more missiles in the air.
        addMissiles(curve, 1 + Math.round(2 * fronts.air / 100), WAR_COLORS.attacker, defenderDirection, false);
        addMissiles(curve, 1 + Math.round(2 * (100 - fronts.air) / 100), WAR_COLORS.defender, attackerDirection, true);
        // The sea: both fleets on the contested sea (the defender's, or else the attacker's); wider when blockading.
        const seaPlace = SEA_STATIONS[war.defender] || SEA_STATIONS[war.attacker];
        if (seaPlace) {
            const seaDirection = directionOf(seaPlace[0], seaPlace[1]);
            addFleet(seaDirection, fronts.sea >= BLOCKADE_FRONT_SHARE ? BLOCKADE_LOOP_DEGREES : FLEET_LOOP_DEGREES, WAR_COLORS.attacker, 0, false);
            addFleet(seaDirection, fronts.sea <= 100 - BLOCKADE_FRONT_SHARE ? BLOCKADE_LOOP_DEGREES : FLEET_LOOP_DEGREES * 0.6, WAR_COLORS.defender, 0.5, true);
        }
        // The land: between neighbours the front runs between them; far away, at the defender's door.
        const apartDegrees = angleBetweenDegrees(attackerDirection, defenderDirection);
        const frontShareTowardAttacker = apartDegrees > FAR_APART_DEGREES ? 0.06 * (1 - fronts.land / 100) * FAR_APART_DEGREES / apartDegrees : 0.5 * (1 - fronts.land / 100);
        const frontDirection = defenderDirection.clone().lerp(attackerDirection, frontShareTowardAttacker).normalize();
        addSparks(frontDirection, 1.6, WAR_COLORS.spark, 10);
        warLabelSprite(war.attackerName + ' ' + war.atkMorale + ' · morale · ' + war.defMorale + ' ' + war.defenderName, '#ffb070', curve.getPoint(0.5));
    }
    for (const civilWar of civilWars) {
        const place = CAPITALS[civilWar.countryId];
        if (!place) continue;
        const direction = directionOf(place[0], place[1]);
        const color = civilWar.isMachineWar ? WAR_COLORS.machine : WAR_COLORS.human;
        const ring = addToWarLayer(surfaceRing(direction, color, 1.0, 1.25, 0.7));
        const holdScale = 1.4 + 2.2 * civilWar.rebelControl / 100;
        activeWarPieces.push({
            animate: function (seconds) {
                const pulse = (seconds * 0.5) % 1;
                ring.scale.setScalar(holdScale * (0.7 + 0.6 * pulse));
                ring.material.opacity = 0.75 * (1 - pulse);
            },
        });
        addSparks(direction, 2.2, color, 8);
        for (const backer of civilWar.backers || []) {
            const fromPlace = CAPITALS[backer.fromId];
            if (!fromPlace || backer.fromId === civilWar.countryId) continue;
            addSupplyStream(directionOf(fromPlace[0], fromPlace[1]), direction, backer.isMachineSide ? WAR_COLORS.machine : WAR_COLORS.people);
        }
        warLabelSprite(civilWar.label, civilWar.isMachineWar ? '#c4b0ff' : '#ffb070', direction.clone().multiplyScalar(EARTH_RADIUS + 7));
    }
    // The countries at war, shaded (earth shader).
    if (earthShader) {
        const warIds = new Set();
        const codesAtWar = new Set();
        for (const war of wars) { codesAtWar.add(war.attacker); codesAtWar.add(war.defender); }
        for (const civilWar of civilWars) codesAtWar.add(civilWar.countryId);
        for (const [id, code] of idToCode) if (codesAtWar.has(code)) warIds.add(id);
        const ids = Array.from(warIds).slice(0, 8);
        const shaderIds = earthShader.uniforms.uWarIds.value;
        shaderIds.fill(0);
        for (let idIndex = 0; idIndex < ids.length; idIndex++) shaderIds[idIndex] = ids[idIndex];
        earthShader.uniforms.uWarCount.value = ids.length * 1.0;
    }
}

// Moves every piece of the war layer (called in the render loop).
const labelWorldPosition = new THREE.Vector3();
function animateWarArcs() {
    const seconds = performance.now() / 1000;
    for (const piece of activeWarPieces) piece.animate(seconds);
    // A label on the far side of the earth is hidden (labels are drawn over everything).
    if (!camera) return;
    for (const sprite of warLabelGroup.children) {
        sprite.getWorldPosition(labelWorldPosition);
        sprite.visible = labelWorldPosition.dot(camera.position) > EARTH_RADIUS * EARTH_RADIUS * 0.5;
    }
}

// ── Procedural cloud field (shared by the cloud layer and the earth's cloud shadows) ──
// Clouds = domain-warped 3D gradient-noise fBm sampled on the unit sphere (earth-local space).
//  • Evolution: the 3D noise volume slowly translates through the sphere, so systems form and dissolve.
//  • Wind: each latitude band is rotated about the polar axis at its own speed (trades blow west,
//    westerlies east). Two phases cross-fade (flow-map trick) so the latitude shear never grows unbounded.
//  • Climate: coverage follows latitude — cloudy equator (ITCZ), clear subtropics, stormy mid-latitudes.
const CLOUD_FIELD_GLSL = `
uniform float uCloudTime;   // seconds

vec3 cloudHashGradient(vec3 latticePoint) {
    vec3 hashInput = vec3(dot(latticePoint, vec3(127.1, 311.7,  74.7)),
                          dot(latticePoint, vec3(269.5, 183.3, 246.1)),
                          dot(latticePoint, vec3(113.5, 271.9, 124.6)));
    return -1.0 + 2.0 * fract(sin(hashInput) * 43758.5453123);
}

float cloudGradientNoise(vec3 samplePosition) {
    vec3 cellOrigin  = floor(samplePosition);
    vec3 cellOffset  = fract(samplePosition);
    vec3 blendWeight = cellOffset * cellOffset * cellOffset * (cellOffset * (cellOffset * 6.0 - 15.0) + 10.0);
    float corner000 = dot(cloudHashGradient(cellOrigin + vec3(0.0, 0.0, 0.0)), cellOffset - vec3(0.0, 0.0, 0.0));
    float corner100 = dot(cloudHashGradient(cellOrigin + vec3(1.0, 0.0, 0.0)), cellOffset - vec3(1.0, 0.0, 0.0));
    float corner010 = dot(cloudHashGradient(cellOrigin + vec3(0.0, 1.0, 0.0)), cellOffset - vec3(0.0, 1.0, 0.0));
    float corner110 = dot(cloudHashGradient(cellOrigin + vec3(1.0, 1.0, 0.0)), cellOffset - vec3(1.0, 1.0, 0.0));
    float corner001 = dot(cloudHashGradient(cellOrigin + vec3(0.0, 0.0, 1.0)), cellOffset - vec3(0.0, 0.0, 1.0));
    float corner101 = dot(cloudHashGradient(cellOrigin + vec3(1.0, 0.0, 1.0)), cellOffset - vec3(1.0, 0.0, 1.0));
    float corner011 = dot(cloudHashGradient(cellOrigin + vec3(0.0, 1.0, 1.0)), cellOffset - vec3(0.0, 1.0, 1.0));
    float corner111 = dot(cloudHashGradient(cellOrigin + vec3(1.0, 1.0, 1.0)), cellOffset - vec3(1.0, 1.0, 1.0));
    return mix(mix(mix(corner000, corner100, blendWeight.x), mix(corner010, corner110, blendWeight.x), blendWeight.y),
               mix(mix(corner001, corner101, blendWeight.x), mix(corner011, corner111, blendWeight.x), blendWeight.y),
               blendWeight.z);
}

float cloudFractalNoise(vec3 samplePosition, int octaveCount) {
    float noiseSum       = 0.0;
    float octaveAmplitude = 0.5;
    for (int octaveIndex = 0; octaveIndex < 6; octaveIndex++) {
        if (octaveIndex >= octaveCount) break;
        noiseSum        += octaveAmplitude * cloudGradientNoise(samplePosition);
        samplePosition   = samplePosition * 2.03 + vec3(17.1, 3.7, 9.2);
        octaveAmplitude *= 0.5;
    }
    return noiseSum;
}

vec3 rotateAboutPolarAxis(vec3 direction, float eastwardAngle) {
    float angleCosine = cos(eastwardAngle);
    float angleSine   = sin(eastwardAngle);
    return vec3(direction.x * angleCosine + direction.z * angleSine,
                direction.y,
               -direction.x * angleSine   + direction.z * angleCosine);
}

// Raw (un-thresholded) cloud field for one wind phase: x = cloud body, y = fine internal detail
vec2 cloudFieldPhase(vec3 surfaceDirection, float advectionSeconds, float windAngularSpeed, int octaveCount) {
    vec3  advectedDirection = rotateAboutPolarAxis(surfaceDirection, -windAngularSpeed * advectionSeconds);
    vec3  evolutionOffset   = vec3(0.011, 0.007, -0.009) * uCloudTime;   // noise volume drifts → clouds form/dissolve
    vec3  samplePosition    = advectedDirection * 6.5 + evolutionOffset;   // base frequency → cloud grain size
    // Domain warp: low-frequency noise bends the coordinates → swirls, fronts, comma-shaped systems
    vec3  warpVector = vec3(cloudFractalNoise(samplePosition + vec3( 0.0,  0.0,  0.0), 2),
                            cloudFractalNoise(samplePosition + vec3( 5.2,  1.3,  2.8), 2),
                            cloudFractalNoise(samplePosition + vec3(-3.7,  7.1, -1.9), 2));
    vec3  warpedPosition = samplePosition + 1.0 * warpVector;
    float cloudBody      = cloudFractalNoise(warpedPosition, octaveCount);
    float internalDetail = cloudFractalNoise(warpedPosition * 4.0 + vec3(31.4, -7.7, 12.9), 2);   // clumps inside the cloud
    return vec2(cloudBody, internalDetail);
}

// Cloud density 0..1 at a unit direction in earth-local space
float cloudDensityAt(vec3 surfaceDirection, int octaveCount) {
    float latitudeDegrees = degrees(asin(clamp(surfaceDirection.y, -1.0, 1.0)));
    float absoluteLatitude = abs(latitudeDegrees);

    // Zonal wind (radians/second, game-time scaled): trades westward, westerlies eastward, polar easterlies westward
    float windProfile = mix(-0.6, 1.0, smoothstep(20.0, 35.0, absoluteLatitude));
    windProfile       = mix(windProfile, -0.4, smoothstep(60.0, 72.0, absoluteLatitude));
    float windAngularSpeed = 0.004 * windProfile;

    // Two-phase flow: each phase advects for one period then resets while its weight is zero
    float flowPeriodSeconds = 6.0;   // short period keeps the two phases nearly aligned → no ghosting
    float phaseFraction0 = fract(uCloudTime / flowPeriodSeconds);
    float phaseFraction1 = fract(uCloudTime / flowPeriodSeconds + 0.5);
    float phaseWeight0   = 1.0 - abs(2.0 * phaseFraction0 - 1.0);
    vec2  rawField = phaseWeight0         * cloudFieldPhase(surfaceDirection, (phaseFraction0 - 0.5) * flowPeriodSeconds, windAngularSpeed, octaveCount)
                   + (1.0 - phaseWeight0) * cloudFieldPhase(surfaceDirection, (phaseFraction1 - 0.5) * flowPeriodSeconds, windAngularSpeed, octaveCount);

    // Climatology: ITCZ at the equator, dry subtropical highs ~25°, storm tracks ~55°
    float equatorialBand   = exp(-pow(latitudeDegrees / 8.0, 2.0));
    float subtropicalBand  = exp(-pow((absoluteLatitude - 25.0) / 8.0, 2.0));
    float stormTrackBand   = exp(-pow((absoluteLatitude - 55.0) / 12.0, 2.0));
    float coverageFraction = clamp(0.45 + 0.30 * equatorialBand - 0.30 * subtropicalBand + 0.30 * stormTrackBand, 0.0, 1.0);
    float densityThreshold = mix(0.158, -0.142, coverageFraction);   // ≈30% of the globe visibly clouded (opacity > 10%)

    // Opacity varies inside each cloud: thin translucent wisps at the edges, near-opaque thick cores.
    // Height above the threshold ≈ cloud thickness (measured: median 0.07, 90th percentile 0.18).
    float heightAboveThreshold = rawField.x - densityThreshold;
    float cloudFootprint       = smoothstep(0.0, 0.03, heightAboveThreshold);
    float cloudThickness       = smoothstep(0.0, 0.25, heightAboveThreshold + 0.12 * rawField.y);
    return cloudFootprint * cloudThickness;
}
`;

// ── main initialisation ─────────────────────────────────────────────────────
// callbacks:
//   onReady()                   — GeoJSON loaded, show intro
//   onClick(code, rawName)      — country clicked; null code = click on ocean
//   isInteractive()             — true when game has started (G.role set)
//   isTechOpen()                — true when tech overlay is visible
//   getCountryLabel(code)       — returns "🇺🇸 United States" or similar
//   resolveCountry(rawName)     — maps GeoJSON name → COUNTRIES code or null

export function initGlobe({ onReady, onClick, isInteractive, isTechOpen, getCountryLabel, resolveCountry }) {

    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000005);
    camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 10, 5000000);
    camera.position.set(0, 0, 350);
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    document.getElementById('globe-container').appendChild(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;  controls.dampingFactor = 0.05;
    controls.minDistance   = 140;   controls.maxDistance   = 900;
    // The player's hand on the globe ends any camera flight.
    controls.addEventListener('start', function () { cameraFlight = null; });

    // Stars
    const starGeo = new THREE.BufferGeometry();
    const spos = new Float32Array(8000 * 3);
    for (let i = 0; i < 8000; i++) {
        const r = 3000 + Math.random() * 2000, t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1);
        spos[i*3] = r*Math.sin(p)*Math.cos(t);  spos[i*3+1] = r*Math.sin(p)*Math.sin(t);  spos[i*3+2] = r*Math.cos(p);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.5 })));

    const sunLight = new THREE.DirectionalLight(0xffffff, 3.0);
    sunLight.position.set(500, 50, 500);
    scene.add(sunLight);
    scene.add(sunLight.target);

    // The sun itself, where the light comes from, as a camera in orbit sees it: no air to redden it, so a white disc too
    // bright to look at, a tight bloom that fades fast into black, and the thin spikes a lens draws from a point of light.
    // It sits inside the starfield, so the earth hides it when the camera looks from the night side.
    const SUN_DISTANCE = 2800;
    function sunTexture() {
        const textureSize = 1024, centre = textureSize / 2;
        const sunCanvas = document.createElement('canvas');
        sunCanvas.width = sunCanvas.height = textureSize;
        const sunContext = sunCanvas.getContext('2d');
        sunContext.globalCompositeOperation = 'lighter';
        function fillGlow(colorStops) {
            const glowGradient = sunContext.createRadialGradient(centre, centre, 0, centre, centre, centre);
            for (const colorStop of colorStops) glowGradient.addColorStop(colorStop[0], colorStop[1]);
            sunContext.fillStyle = glowGradient;
            sunContext.fillRect(0, 0, textureSize, textureSize);
        }
        fillGlow([[0, 'rgba(225,235,255,0.10)'], [0.35, 'rgba(210,225,255,0.035)'], [1, 'rgba(200,220,255,0)']]);   // faint wide halo
        fillGlow([[0, 'rgba(255,255,255,1)'], [0.022, 'rgba(255,255,255,1)'], [0.04, 'rgba(255,253,245,0.55)'],
            [0.09, 'rgba(250,248,240,0.14)'], [0.2, 'rgba(240,245,255,0.03)'], [1, 'rgba(240,245,255,0)']]);       // disc and bloom
        function drawSpike(angleRadians, halfLength, lineWidth, peakOpacity) {
            const directionX = Math.cos(angleRadians), directionY = Math.sin(angleRadians);
            const spikeGradient = sunContext.createLinearGradient(centre - directionX * halfLength, centre - directionY * halfLength, centre + directionX * halfLength, centre + directionY * halfLength);
            spikeGradient.addColorStop(0, 'rgba(255,255,255,0)');
            spikeGradient.addColorStop(0.5, 'rgba(255,255,255,' + peakOpacity + ')');
            spikeGradient.addColorStop(1, 'rgba(255,255,255,0)');
            sunContext.strokeStyle = spikeGradient;
            sunContext.lineWidth = lineWidth;
            sunContext.lineCap = 'round';
            sunContext.beginPath();
            sunContext.moveTo(centre - directionX * halfLength, centre - directionY * halfLength);
            sunContext.lineTo(centre + directionX * halfLength, centre + directionY * halfLength);
            sunContext.stroke();
        }
        drawSpike(0, centre * 0.95, 2.2, 0.55);
        drawSpike(Math.PI / 2, centre * 0.7, 2, 0.4);
        drawSpike(Math.PI / 4, centre * 0.32, 1.4, 0.22);
        drawSpike(-Math.PI / 4, centre * 0.32, 1.4, 0.22);
        const texture = new THREE.CanvasTexture(sunCanvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        return texture;
    }
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: sunTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    }));
    sunSprite.scale.set(1400, 1400, 1);
    sunSprite.position.copy(sunLight.position).normalize().multiplyScalar(SUN_DISTANCE);
    scene.add(sunSprite);
    scene.add(new THREE.AmbientLight(0x8ba5d3, 0.4));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    moon = new THREE.Mesh(
        new THREE.SphereGeometry(27.3, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 1 })
    );
    moon.position.set(6030, 0, 0);
    scene.add(moon);

    // Textures
    const tl = new THREE.TextureLoader();
    const diffTex   = tl.load('mapping/diffuseMap.png');
    const heightTex = tl.load('mapping/height_Map.png');
    const lightTex  = tl.load('mapping/LightMap.png');
    // Ocean mask (data, linear): R = sea coverage, G = coastal proximity (blurred land, sea only)
    const oceanMaskTex = tl.load('mapping/oceanMask.png');
    diffTex.colorSpace  = THREE.SRGBColorSpace;
    lightTex.colorSpace = THREE.SRGBColorSpace;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    [diffTex, heightTex, lightTex, oceanMaskTex].forEach(t => { t.anisotropy = maxAniso; });

    // Country mask canvas (kept as canvas — needed for getImageData CPU picking)
    const maskC = document.createElement('canvas');
    maskC.width = 4096;  maskC.height = 2048;
    maskX = maskC.getContext('2d', { willReadFrequently: true });
    maskT = new THREE.CanvasTexture(maskC);
    maskT.minFilter = maskT.magFilter = THREE.NearestFilter;

    // Border: try pre-baked file first (loaded directly to GPU — no canvas needed).
    // Falls back to a CanvasTexture drawn from GeoJSON if file is absent.
    let resolveBordReady;
    const bordReady = new Promise(res => { resolveBordReady = res; });
    bordT = tl.load('mapping/border.png',
        () => { console.log('[globe] border.png loaded from file'); resolveBordReady(false); },
        undefined,
        () => { console.warn('[globe] border.png missing — will draw from GeoJSON'); resolveBordReady(true); }
    );
    // Canvas kept only for the GeoJSON fallback path
    const bordC = document.createElement('canvas');
    bordC.width = 4096;  bordC.height = 2048;
    bordX = bordC.getContext('2d');

    // Uniform objects shared by the cloud layer and the earth's cloud shadows (updated every frame)
    const cloudTimeUniform              = { value: 0.0 };
    const sunDirectionEarthLocalUniform = { value: new THREE.Vector3(1, 0, 0) };

    // Earth material — MeshPhongMaterial patched for night-side city lights
    earthMat = new THREE.MeshPhongMaterial({
        map:              diffTex,
        bumpMap:          heightTex,
        bumpScale:        10.0,
        shininess:        10,
        specular:         new THREE.Color(0x000000),   // land is matte; ocean specular is done in the shader below
        emissive:         new THREE.Color(0xffffff),
        emissiveMap:      lightTex,
        emissiveIntensity: 1.0,
    });

    earthMat.onBeforeCompile = (shader) => {
        shader.uniforms.uSunDirView = { value: new THREE.Vector3(0, 0, 1) };
        shader.uniforms.uMask   = { value: maskT };
        shader.uniforms.uBorder = { value: bordT };
        shader.uniforms.uHover  = { value: 0.0 };
        shader.uniforms.uClick  = { value: 0.0 };
        shader.uniforms.uWarIds = { value: new Float32Array(8) };
        shader.uniforms.uWarCount = { value: 0 };
        shader.uniforms.uViewColors = { value: viewComponentTexture };
        shader.uniforms.uOceanMask           = { value: oceanMaskTex };
        shader.uniforms.uWaveSlopeRoughness  = { value: 0.12 };   // updated per frame from camera distance
        shader.uniforms.uSunGlintIntensity   = { value: 6.0 };    // sun glint is the brightest thing on Earth seen from orbit
        shader.uniforms.uCloudTime              = cloudTimeUniform;               // shared with the cloud layer
        shader.uniforms.uSunDirectionEarthLocal = sunDirectionEarthLocalUniform;

        // Inject a guaranteed UV varying into the vertex shader
        shader.vertexShader = shader.vertexShader.replace(
            'void main() {',
            `varying vec2 vMyUv;
varying vec3 vEarthLocalPosition;
void main() {`
        );
        shader.vertexShader = shader.vertexShader.replace(
            '#include <uv_vertex>',
            `#include <uv_vertex>
vMyUv = uv;
vEarthLocalPosition = position;`
        );

        // Inject uniforms, helper, and matching varying into fragment shader
        shader.fragmentShader = shader.fragmentShader.replace(
            'void main() {',
            `varying vec2 vMyUv;
uniform vec3 uSunDirView;
uniform sampler2D uMask, uBorder;
uniform float uHover, uClick;
uniform float uWarIds[8];
uniform float uWarCount;
uniform sampler2D uViewColors;
uniform sampler2D uOceanMask;
uniform float uWaveSlopeRoughness, uSunGlintIntensity;
varying vec3 vEarthLocalPosition;
uniform vec3 uSunDirectionEarthLocal;
${CLOUD_FIELD_GLSL}
float decId(vec3 c){ return c.r*255.*65536.+c.g*255.*256.+c.b*255.; }
void main() {`
        );

        // Mask emissive to night side only, add warm tint
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
float lightAmplitude = clamp(0.1 - dot(normalize(normal), normalize(uSunDirView)), 0.0, 1.0);
totalEmissiveRadiance *= lightAmplitude * vec3(1.0, 0.74, 0.46);`
        );

        // Screen-blend city lights over the lit surface
        shader.fragmentShader = shader.fragmentShader.replace(
            'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;',
            `vec3 baseLitColor = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular;
vec3 screenBlend = 1.0 - (1.0 - baseLitColor) * (1.0 - totalEmissiveRadiance);
vec3 outgoingLight = mix(baseLitColor + totalEmissiveRadiance, screenBlend, 0.7);`
        );

        // Ocean: Fresnel sky reflection + Cox–Munk sun glint (Beckmann microfacet) + coastal shallow tint
        shader.fragmentShader = shader.fragmentShader.replace(
            'vec3 outgoingLight = mix(baseLitColor + totalEmissiveRadiance, screenBlend, 0.7);',
            `vec3 outgoingLight = mix(baseLitColor + totalEmissiveRadiance, screenBlend, 0.7);
{
    vec2  oceanSample        = texture2D(uOceanMask, vMyUv).rg;
    float oceanCoverage      = oceanSample.r;
    float coastalProximity   = oceanSample.g;
    vec3  surfaceNormal      = normalize(normal);
    vec3  viewDirection      = normalize(vViewPosition);
    vec3  halfVector         = normalize(uSunDirView + viewDirection);
    float sunCosine          = max(dot(surfaceNormal, uSunDirView), 0.0);
    float viewCosine         = max(dot(surfaceNormal, viewDirection), 0.1);   // clamp avoids blow-up at the limb
    float halfCosine         = max(dot(surfaceNormal, halfVector), 1e-3);

    // Schlick Fresnel, water F0 = 0.02
    float fresnelReflectance = 0.02 + 0.98 * pow(1.0 - viewCosine, 5.0);

    // Beckmann distribution: wave-slope variance acts as roughness (sub-pixel waves folded into the BRDF)
    float roughnessSquared    = uWaveSlopeRoughness * uWaveSlopeRoughness;
    float halfCosineSquared   = halfCosine * halfCosine;
    float slopeTangentSquared = (1.0 - halfCosineSquared) / halfCosineSquared;
    float glintDistribution   = exp(-slopeTangentSquared / roughnessSquared)
                              / (3.14159265 * roughnessSquared * halfCosineSquared * halfCosineSquared);
    float glintRadiance       = fresnelReflectance * glintDistribution / (4.0 * viewCosine) * sunCosine;

    float daylightAmount = smoothstep(-0.1, 0.3, dot(surfaceNormal, uSunDirView));
    vec3  sunGlint       = vec3(1.0, 0.95, 0.85) * glintRadiance * uSunGlintIntensity;
    vec3  skyReflection  = vec3(0.35, 0.55, 0.85) * fresnelReflectance * daylightAmount * 0.3;

    // Shallow coastal shelves read turquoise; open ocean stays deep
    vec3  shallowWaterTint = mix(vec3(1.0), vec3(0.85, 1.25, 1.15), coastalProximity);
    vec3  oceanLight       = outgoingLight * shallowWaterTint + sunGlint + skyReflection;

    outgoingLight = mix(outgoingLight, oceanLight, oceanCoverage);
}
{
    // Cloud shadows: follow the sun ray up to the cloud layer (parallax — shadows slide away near the terminator).
    // Fewer octaves than the cloud layer → naturally soft shadow edges.
    vec3  groundDirection        = normalize(vEarthLocalPosition);
    float sunElevationCosine     = max(dot(groundDirection, uSunDirectionEarthLocal), 0.15);
    float cloudLayerAltitude     = 0.006;   // 0.6 units above a radius-100 globe, on the unit sphere
    vec3  shadowCasterDirection  = normalize(groundDirection + uSunDirectionEarthLocal * (cloudLayerAltitude / sunElevationCosine));
    float cloudShadowDensity     = cloudDensityAt(shadowCasterDirection, 3);
    float cloudShadowDaylight    = smoothstep(-0.1, 0.3, dot(normalize(normal), uSunDirView));
    outgoingLight *= 1.0 - 0.40 * cloudShadowDensity * cloudShadowDaylight;   // thick cores cast darker shadows than wisps
}`
        );

        // Country overlay before output — try both include names used across Three.js versions
        const overlayGlsl = `vec4 _m = texture2D(uMask, vMyUv); float _id = decId(_m.rgb);
if(_id>0.){
  float _viewU = (_id+.5)/${VIEW_TEXTURE_WIDTH}.;
  vec4 _lastComponent = texture2D(uViewColors, vec2(_viewU, (${VIEW_COMPONENT_COUNT}.-.5)/${VIEW_COMPONENT_COUNT}.));
  if(_lastComponent.a > .5){
    // Grain grid: equal rows of latitude, and in each row as many grains as keep them square on the sphere.
    float _grainRow = floor(vMyUv.y*${GRAIN_ROW_COUNT}.);
    float _rowLatitude = ((_grainRow+.5)/${GRAIN_ROW_COUNT}.-.5)*3.14159265;
    float _grainsInRow = max(1., floor(2.*${GRAIN_ROW_COUNT}.*cos(_rowLatitude)));
    float _grainColumn = floor(vMyUv.x*_grainsInRow);
    // A scattered number per grain: with grains this fine the shares come out right, and no stripes form.
    float _grainNumber = fract(sin(dot(vec2(_grainColumn, _grainRow), vec2(12.9898, 78.233))) * 43758.5453);
    vec3 _grainColor = _lastComponent.rgb;
    for(int k=0;k<${VIEW_COMPONENT_COUNT};k++){
      vec4 _component = texture2D(uViewColors, vec2(_viewU, (float(k)+.5)/${VIEW_COMPONENT_COUNT}.));
      if(_grainNumber*.999 <= _component.a){ _grainColor = _component.rgb; break; }
    }
    // The grains tile the country edge to edge: no gaps, no terrain showing through.
    outgoingLight = _grainColor;
  }
}
if(_id>0.&&uHover>0.&&abs(_id-uHover)<.5) outgoingLight = mix(outgoingLight, vec3(1.,1.,1.), 0.15);
if(_id>0.&&uClick>0.&&abs(_id-uClick)<.5)  outgoingLight = mix(outgoingLight, vec3(.933,.933,1.), 0.20);
for(int i=0;i<8;i++){ if(float(i)>=uWarCount) break; if(_id>0.&&abs(_id-uWarIds[i])<.5){ outgoingLight = mix(outgoingLight, vec3(0.85,0.15,0.1), 0.18 + 0.06*sin(vMyUv.x*80.0)); break; } }
outgoingLight = mix(outgoingLight, vec3(.8,.9,1.), texture2D(uBorder, vMyUv).r * .6);`;

        if (shader.fragmentShader.includes('#include <opaque_fragment>')) {
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <opaque_fragment>',
                `#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
${overlayGlsl}
gl_FragColor = vec4(outgoingLight, diffuseColor.a);`
            );
        } else {
            // Fallback for older Three.js using output_fragment
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <output_fragment>',
                `${overlayGlsl}
#include <output_fragment>`
            );
        }

        earthShader = shader;
    };

    const earthGeo = new THREE.SphereGeometry(100, 128, 128);
    earthGeo.setAttribute('uv2', earthGeo.attributes.uv);
    earth = new THREE.Mesh(earthGeo, earthMat);
    scene.add(earth);

    // War arcs overlay — parented to earth so they rotate with the globe
    earth.add(warArcGroup);
    earth.add(warLabelGroup);

    // Cloud layer — child of earth so it turns with the globe; procedural weather moves on top of that
    const sunDirectionWorld = new THREE.Vector3().copy(sunLight.position).normalize();
    const cloudMesh = new THREE.Mesh(
        new THREE.SphereGeometry(100.6, 128, 128),
        new THREE.ShaderMaterial({
            uniforms: {
                uCloudTime:    cloudTimeUniform,
                uSunDirection: { value: sunDirectionWorld },
            },
            vertexShader: `
                varying vec3 vEarthLocalDirection;
                varying vec3 vWorldNormal;
                void main(){
                    vEarthLocalDirection = normalize(position);
                    vWorldNormal = normalize(mat3(modelMatrix) * normal);
                    gl_Position  = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }`,
            fragmentShader: `
                uniform vec3  uSunDirection;
                varying vec3  vEarthLocalDirection;
                varying vec3  vWorldNormal;
                ${CLOUD_FIELD_GLSL}
                void main(){
                    float cloudDensity = cloudDensityAt(normalize(vEarthLocalDirection), 6);
                    if (cloudDensity <= 0.0) discard;

                    float sunCosine      = dot(normalize(vWorldNormal), uSunDirection);
                    float daylightAmount = smoothstep(-0.15, 0.25, sunCosine);
                    // Light reaching clouds near the terminator has crossed more air → warmer
                    vec3  sunlightTint   = mix(vec3(1.0, 0.78, 0.62), vec3(1.0, 0.98, 0.95), smoothstep(0.0, 0.2, sunCosine));
                    vec3  daylitColor    = sunlightTint * (0.55 + 0.45 * max(sunCosine, 0.0));
                    vec3  nightColor     = vec3(0.012, 0.015, 0.022);   // clouds hide city lights at night
                    gl_FragColor = vec4(mix(nightColor, daylitColor, daylightAmount), cloudDensity * 0.92);   // opacity comes from thickness, not a global veil
                }`,
            transparent: true, depthWrite: false,
        })
    );
    cloudMesh.renderOrder = -2;   // before the atmosphere, so the clouds are hazed at the limb too
    earth.add(cloudMesh);

    // Atmosphere — single-scattering ray march (Rayleigh + Mie), density falls off exponentially with altitude.
    // Front faces of the shell cover both the halo and the planet disk, so the surface also gets limb haze.
    // Blend: result = inScatteredLight + surface * viewTransmittance  (extinction dims the surface at the limb)
    const atmosphereMesh = new THREE.Mesh(
        new THREE.SphereGeometry(106, 96, 96),
        new THREE.ShaderMaterial({
            uniforms: {
                uSunDirection:     { value: sunDirectionWorld },
                uPlanetRadius:     { value: 100.0 },
                uAtmosphereRadius: { value: 106.0 },
            },
            vertexShader: `
                varying vec3 vWorldPosition;
                void main(){
                    vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }`,
            fragmentShader: `
                uniform vec3  uSunDirection;
                uniform float uPlanetRadius, uAtmosphereRadius;
                varying vec3  vWorldPosition;

                const float PI = 3.14159265;
                const vec3  rayleighScatteringPerUnit = vec3(0.032, 0.073, 0.180);  // blue scatters most (λ^-4)
                const float rayleighScaleHeight       = 0.6;
                const float mieScatteringPerUnit      = 0.04;
                const float mieScaleHeight            = 0.25;
                const float mieAsymmetry              = 0.76;                       // forward-scattering haze
                const float sunIntensity              = 12.0;
                const int   viewSampleCount           = 16;
                const int   lightSampleCount          = 6;

                // Returns (near, far) distances along the ray; near > far means no hit
                vec2 intersectSphere(vec3 rayOrigin, vec3 rayDirection, float sphereRadius) {
                    float projectedCenterDistance = dot(rayOrigin, rayDirection);
                    float closestApproachSquared  = dot(rayOrigin, rayOrigin) - projectedCenterDistance * projectedCenterDistance;
                    float halfChordSquared        = sphereRadius * sphereRadius - closestApproachSquared;
                    if (halfChordSquared < 0.0) return vec2(1e9, -1e9);
                    float halfChord = sqrt(halfChordSquared);
                    return vec2(-projectedCenterDistance - halfChord, -projectedCenterDistance + halfChord);
                }

                void main(){
                    vec3 rayOrigin    = cameraPosition;
                    vec3 rayDirection = normalize(vWorldPosition - cameraPosition);

                    vec2 atmosphereHit = intersectSphere(rayOrigin, rayDirection, uAtmosphereRadius);
                    if (atmosphereHit.x > atmosphereHit.y) discard;
                    float rayStartDistance = max(atmosphereHit.x, 0.0);
                    float rayEndDistance   = atmosphereHit.y;
                    vec2 planetHit = intersectSphere(rayOrigin, rayDirection, uPlanetRadius);
                    if (planetHit.x < planetHit.y && planetHit.x > 0.0) rayEndDistance = min(rayEndDistance, planetHit.x);

                    float viewStepLength = (rayEndDistance - rayStartDistance) / float(viewSampleCount);
                    vec3  rayleighInScatterSum = vec3(0.0);
                    vec3  mieInScatterSum      = vec3(0.0);
                    float rayleighViewDepth    = 0.0;
                    float mieViewDepth         = 0.0;

                    for (int viewSampleIndex = 0; viewSampleIndex < viewSampleCount; viewSampleIndex++) {
                        vec3  samplePosition  = rayOrigin + rayDirection * (rayStartDistance + (float(viewSampleIndex) + 0.5) * viewStepLength);
                        float sampleAltitude  = length(samplePosition) - uPlanetRadius;
                        float rayleighDensity = exp(-sampleAltitude / rayleighScaleHeight) * viewStepLength;
                        float mieDensity      = exp(-sampleAltitude / mieScaleHeight) * viewStepLength;
                        rayleighViewDepth += rayleighDensity;
                        mieViewDepth      += mieDensity;

                        // Soft planet shadow: how far the sun ray passes from the planet centre
                        float sunwardProjection   = dot(samplePosition, uSunDirection);
                        float sunRayClosestRadius = sunwardProjection > 0.0
                            ? uPlanetRadius + 1.0
                            : length(samplePosition - sunwardProjection * uSunDirection);
                        float sunlitFraction = smoothstep(uPlanetRadius - 0.6, uPlanetRadius + 0.6, sunRayClosestRadius);
                        if (sunlitFraction <= 0.0) continue;

                        float lightPathLength = intersectSphere(samplePosition, uSunDirection, uAtmosphereRadius).y;
                        float lightStepLength = lightPathLength / float(lightSampleCount);
                        float rayleighLightDepth = 0.0;
                        float mieLightDepth      = 0.0;
                        for (int lightSampleIndex = 0; lightSampleIndex < lightSampleCount; lightSampleIndex++) {
                            vec3  lightSamplePosition = samplePosition + uSunDirection * ((float(lightSampleIndex) + 0.5) * lightStepLength);
                            float lightSampleAltitude = max(length(lightSamplePosition) - uPlanetRadius, 0.0);
                            rayleighLightDepth += exp(-lightSampleAltitude / rayleighScaleHeight) * lightStepLength;
                            mieLightDepth      += exp(-lightSampleAltitude / mieScaleHeight) * lightStepLength;
                        }

                        vec3 totalOpticalDepth = rayleighScatteringPerUnit * (rayleighViewDepth + rayleighLightDepth)
                                               + mieScatteringPerUnit * 1.1 * (mieViewDepth + mieLightDepth);
                        vec3 pathTransmittance = exp(-totalOpticalDepth) * sunlitFraction;
                        rayleighInScatterSum += rayleighDensity * pathTransmittance;
                        mieInScatterSum      += mieDensity * pathTransmittance;
                    }

                    float scatteringCosine  = dot(rayDirection, uSunDirection);
                    float rayleighPhase     = 3.0 / (16.0 * PI) * (1.0 + scatteringCosine * scatteringCosine);
                    float asymmetrySquared  = mieAsymmetry * mieAsymmetry;
                    float miePhase          = 3.0 / (8.0 * PI) * ((1.0 - asymmetrySquared) * (1.0 + scatteringCosine * scatteringCosine))
                                            / ((2.0 + asymmetrySquared) * pow(1.0 + asymmetrySquared - 2.0 * mieAsymmetry * scatteringCosine, 1.5));

                    vec3 inScatteredLight = sunIntensity * (rayleighPhase * rayleighScatteringPerUnit * rayleighInScatterSum
                                                          + miePhase * mieScatteringPerUnit * mieInScatterSum);
                    inScatteredLight = 1.0 - exp(-inScatteredLight);   // soft tone map, no hard clipping at the limb

                    vec3  viewTransmittance    = exp(-(rayleighScatteringPerUnit * rayleighViewDepth + mieScatteringPerUnit * 1.1 * mieViewDepth));
                    float averageTransmittance = dot(viewTransmittance, vec3(1.0 / 3.0));
                    gl_FragColor = vec4(inScatteredLight, averageTransmittance);
                }`,
            side: THREE.FrontSide, transparent: true, depthWrite: false,
            blending: THREE.CustomBlending,
            blendEquation: THREE.AddEquation,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.SrcAlphaFactor,
        })
    );
    atmosphereMesh.renderOrder = -1;   // first among transparents: hazes the planet, but not the war arcs and labels
    scene.add(atmosphereMesh);

    // ── Build country mask + border texture from GeoJSON ─────────────────────
    function buildMask(geo, drawBorder = true) {
        maskX.clearRect(0, 0, 4096, 2048);
        if (drawBorder) bordX.clearRect(0, 0, 4096, 2048);
        const toM = (lon, lat) => ({ x: ((lon+180)/360)*4096, y: ((90-lat)/180)*2048 });
        const toB = toM;  // same resolution as mask
        const trace = (ctx, poly, proj) => {
            const o = poly[0], f = proj(o[0][0], o[0][1]);
            ctx.moveTo(f.x, f.y);
            for (let j = 1; j < o.length; j++) { const p = proj(o[j][0], o[j][1]); ctx.lineTo(p.x, p.y); }
            ctx.closePath();
            for (let h = 1; h < poly.length; h++) {
                const hole = poly[h], hf = proj(hole[0][0], hole[0][1]);
                ctx.moveTo(hf.x, hf.y);
                for (let j = 1; j < hole.length; j++) { const p = proj(hole[j][0], hole[j][1]); ctx.lineTo(p.x, p.y); }
                ctx.closePath();
            }
        };
        geo.features.forEach((f, i) => {
            const raw = f.properties.ADMIN || f.properties.name || f.properties.NAME || '';
            const id = i + 1;
            const r = (id >> 16) & 0xFF, g = (id >> 8) & 0xFF, b = id & 0xFF;
            countryMap.set(id, raw);
            const code = resolveCountry(raw);
            if (code) idToCode.set(id, code);
            const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
            for (const poly of polys) {
                maskX.fillStyle = `rgb(${r},${g},${b})`; maskX.beginPath(); trace(maskX, poly, toM); maskX.fill();
                if (drawBorder) { bordX.strokeStyle = '#fff'; bordX.lineWidth = 0.35; bordX.beginPath(); trace(bordX, poly, toB); bordX.stroke(); }
            }
        });
        maskT.needsUpdate = true;
        if (drawBorder) bordT.needsUpdate = true;
    }

    function pickId(u, v) {
        const x = Math.floor(u * 4095), y = Math.floor((1 - v) * 2047);
        const p = maskX.getImageData(x, y, 1, 1).data;
        if (p[3] < 200) return 0;
        return (p[0] << 16) | (p[1] << 8) | p[2];
    }

    // ── Input ────────────────────────────────────────────────────────────────
    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
    const hoverLabel = document.getElementById('hover-label');

    window.addEventListener('mousemove', function (e) {
        // Over a board the globe is not in view: its label must not stay on top of the board.
        if (isTechOpen()) { hoverLabel.classList.add('off'); return; }
        // Only the globe itself is inspected: a panel or a button lying over it is not a country.
        if (e.target !== renderer.domElement) {
            if (earthShader) earthShader.uniforms.uHover.value = 0;
            hoverLabel.classList.add('off');
            return;
        }
        mouse.x = (e.clientX / innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / innerHeight) * 2 + 1;
        ray.setFromCamera(mouse, camera);
        const hits = ray.intersectObject(earth, false);   // surface only — skip clouds and war arcs (earth children)
        if (hits.length) {
            const uv = hits[0].uv;
            const id = pickId(uv.x, uv.y);
            // Hovering names the country (the tag beside the pointer) and no longer lights its territory.
            if (id && isInteractive()) {
                const code = idToCode.get(id);
                hoverLabel.textContent = getCountryLabel(code, countryMap.get(id));
                hoverLabel.classList.remove('off');
                // The label travels with the pointer, so it never lies on the buttons, the legend or a panel.
                const labelGapPixels = 16;
                const labelLeft = e.clientX + labelGapPixels + hoverLabel.offsetWidth > innerWidth - 8 ? e.clientX - labelGapPixels - hoverLabel.offsetWidth : e.clientX + labelGapPixels;
                const labelTop = e.clientY + labelGapPixels + hoverLabel.offsetHeight > innerHeight - 64 ? e.clientY - labelGapPixels - hoverLabel.offsetHeight : e.clientY + labelGapPixels;
                hoverLabel.style.left = Math.max(8, labelLeft) + 'px';
                hoverLabel.style.top = Math.max(8, labelTop) + 'px';
            } else { hoverLabel.classList.add('off'); }
        } else {
            if (earthShader)
 earthShader.uniforms.uHover.value = 0;
            hoverLabel.classList.add('off');
        }
    });

    // The pointer leaves the globe: no country is under it any more.
    renderer.domElement.addEventListener('mouseleave', function () {
        if (earthShader) earthShader.uniforms.uHover.value = 0;
        hoverLabel.classList.add('off');
    });

    window.addEventListener('click', function (e) {
        if (!isInteractive()) return;
        if (isTechOpen()) return;
        // Only a click on the globe itself picks a country: a dialog, a panel or a button lying over it does not.
        if (e.target !== renderer.domElement) return;
        mouse.x = (e.clientX / innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / innerHeight) * 2 + 1;
        ray.setFromCamera(mouse, camera);
        const hits = ray.intersectObject(earth, false);   // surface only — skip clouds and war arcs (earth children)
        if (hits.length) {
            const id = pickId(hits[0].uv.x, hits[0].uv.y);
            if (earthShader) earthShader.uniforms.uClick.value = id || 0;
            onClick(id ? idToCode.get(id) : null, id ? countryMap.get(id) : '');
        } else {
            onClick(null, '');
        }
    });

    window.addEventListener('resize', () => {
        camera.aspect = innerWidth / innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(innerWidth, innerHeight);
    });

    // ── Animate ──────────────────────────────────────────────────────────────
    const _sunWorld = new THREE.Vector3();
    const _sunView  = new THREE.Vector3();
    const earthInverseRotation = new THREE.Quaternion();
    (function animate() {
        requestAnimationFrame(animate);
        const frameMilliseconds = performance.now();
        // A frame after a long pause (a hidden tab) does not jump the earth round.
        const frameSeconds = lastFrameMilliseconds ? Math.min(0.1, (frameMilliseconds - lastFrameMilliseconds) / 1000) : 0;
        lastFrameMilliseconds = frameMilliseconds;
        if (steadyTurnRadiansPerSecond) earth.rotation.y += steadyTurnRadiansPerSecond * frameSeconds;
        else if (spinning) earth.rotation.y += 0.00003;
        cloudTimeUniform.value = performance.now() * 0.001;
        // Sun direction in earth-local space, for cloud-shadow parallax on the ground
        sunDirectionEarthLocalUniform.value.copy(sunDirectionWorld).applyQuaternion(earthInverseRotation.copy(earth.quaternion).invert());
        const t = Date.now() * 0.00002;
        moon.position.set(6030 * Math.cos(t), 0, 6030 * Math.sin(t));
        // Keep uSunDirView in sync with camera orientation
        _sunWorld.copy(sunLight.position).normalize();
        _sunView.copy(_sunWorld).transformDirection(camera.matrixWorldInverse);
        if (earthShader) earthShader.uniforms.uSunDirView.value.copy(_sunView);
        // Farther camera → more wave detail below pixel size → wider, softer glint
        if (earthShader) {
            const cameraDistance = camera.position.length();
            const zoomOutFraction = THREE.MathUtils.clamp((cameraDistance - controls.minDistance) / (controls.maxDistance - controls.minDistance), 0, 1);
            earthShader.uniforms.uWaveSlopeRoughness.value = THREE.MathUtils.lerp(0.10, 0.22, zoomOutFraction);
        }
        animateWarArcs();
        advanceCameraFlight();
        controls.update();
        renderer.render(scene, camera);
    })();

    // ── Load pre-baked textures if available, else draw from GeoJSON ─────────
    function loadImageToCanvas(src, ctx, tex) {
        return new Promise(res => {
            const img = new Image();
            img.onload  = () => { ctx.drawImage(img, 0, 0); tex.needsUpdate = true; res(true); };
            img.onerror = () => res(false);
            img.src = src;
        });
    }

    // An image that never answers must not hold the loading screen for ever: after this long the game starts without
    // waiting for it (a border texture that arrives later still shows; a missing mask is drawn from the GeoJSON).
    const IMAGE_WAIT_MILLISECONDS = 15000;
    function settledWithin(promise, valueIfLate, label) {
        return Promise.race([promise, new Promise(function (resolve) {
            setTimeout(function () { console.warn('[globe] ' + label + ' did not load within ' + IMAGE_WAIT_MILLISECONDS + ' ms; starting without it'); resolve(valueIfLate); }, IMAGE_WAIT_MILLISECONDS);
        })]);
    }

    async function initTextures() {
        // Fetch GeoJSON, load mask canvas, and wait for border result — all in parallel
        const [geo, maskOk, bordFallback] = await Promise.all([
            fetch('./geoData/world-countries.json').then(r => r.json()),
            settledWithin(loadImageToCanvas('mapping/mask.png', maskX, maskT), false, 'mapping/mask.png'),
            settledWithin(bordReady, false, 'mapping/border.png'),
        ]);

        if (maskOk && !bordFallback) {
            // Both pre-baked files loaded — skip all drawing, just build metadata
            console.log('[globe] Pre-baked textures active — skipping GeoJSON drawing');
            geo.features.forEach((f, i) => {
                const raw = f.properties.ADMIN || f.properties.name || f.properties.NAME || '';
                const id = i + 1;
                countryMap.set(id, raw);
                const code = resolveCountry(raw);
                if (code) idToCode.set(id, code);
            });
        } else {
            // Fallback: draw from GeoJSON polygons
            console.warn('[globe] Falling back to GeoJSON drawing (maskOk=' + maskOk + ' bordFallback=' + bordFallback + ')');
            if (bordFallback) {
                // Switch uBorder uniform to the fallback canvas texture
                const canvasBordT = new THREE.CanvasTexture(bordC);
                bordT = canvasBordT;
                if (earthShader) earthShader.uniforms.uBorder.value = canvasBordT;
            }
            buildMask(geo, bordFallback);
        }
    }

    initTextures()
        .catch(() => {
            fetch('./geoData/world-countries.json')
                .then(r => r.json()).then(data => buildMask(data)).catch(() => {});
        })
        .finally(() => {
            document.getElementById('loading').style.display = 'none';
            onReady();
        });
}

// ── Spin toggle (called from HUD button) ─────────────────────────────────────
window.toggleSpin = function () {
    spinning = !spinning;
    const btn = document.getElementById('btn-spin');
    btn.textContent = spinning ? 'Stop the globe' : 'Turn the globe';
    btn.classList.toggle('spinning', spinning);
};
