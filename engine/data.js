// Turns the raw JSON data files into the normalized game data the engine works with.
// The caller loads the files (fetch in the browser, fs in Node) and passes their parsed contents.
import { POLITICAL_IDEOLOGIES } from './schema.js';

// File names (relative to the data directory) the caller must load, keyed by property name.
export const DATA_FILES = {
    countries: 'countries.json',
    actors: 'actors.json',
    ideology: 'ideo.json',
    economy: 'economy.json',
    softPower: 'softpower.json',
    population: 'population.json',
    initialTechs: 'initial_techs.json',
    events: 'world_events.json',
    futureHistory: 'future_history.json',
};

const SECTOR_IDS = ['government', 'minor_corps'];

export function buildGameData(rawFiles) {
    const ideologyColumns = rawFiles.ideology.columns;
    const politicalColumns = ideologyColumns.filter(function (column) { return column.group === 'pol'; });
    const nonStateColumns = ideologyColumns.filter(function (column) { return column.group === 'nsa'; });

    const countries = rawFiles.countries.countries.map(function (country) {
        return Object.assign({}, country);
    });
    const countryIds = countries.map(function (country) { return country.id; });

    // Political shares (normalized to 1) and follower shares (raw fractions) per country.
    const politicalShares = {};
    const followerShares = {};
    for (const countryId of countryIds) {
        const row = rawFiles.ideology.data[countryId] || [];
        const shares = {};
        let politicalTotal = 0;
        for (const column of politicalColumns) {
            const value = Math.max(0, row[column.col] || 0);
            shares[column.id] = value;
            politicalTotal += value;
        }
        for (const ideology of POLITICAL_IDEOLOGIES) {
            shares[ideology] = politicalTotal > 0 ? (shares[ideology] || 0) / politicalTotal : 0.25;
        }
        politicalShares[countryId] = shares;

        const followers = {};
        for (const column of nonStateColumns) followers[column.id] = Math.max(0, row[column.col] || 0);
        followerShares[countryId] = followers;
    }

    const nonStateActors = nonStateColumns.map(function (column) {
        const agenda = rawFiles.actors.nonStateActors[column.id] || {};
        return Object.assign({ id: column.id, name: column.name, icon: column.ico, kind: column.type }, agenda);
    });

    const corporationEntries = rawFiles.economy.filter(function (entry) { return !SECTOR_IDS.includes(entry.id); });
    const corporations = corporationEntries.map(function (entry) {
        const profile = rawFiles.actors.corporations[entry.id] || { home: 'USA', researchIntensity: 1, aggression: 0.5 };
        return {
            id: entry.id, name: entry.name, icon: entry.ico, sector: entry.type,
            home: profile.home, researchIntensity: profile.researchIntensity, aggression: profile.aggression, safetyFocus: profile.safetyFocus || 0,
            shares: Object.assign({}, entry.shares),
        };
    });

    // Soft power matrix: softPower[from][to] on a 0–100 scale.
    const softPower = {};
    const softPowerOrder = rawFiles.softPower.countries;
    for (const fromId of countryIds) {
        softPower[fromId] = {};
        const row = rawFiles.softPower.data[fromId];
        for (const toId of countryIds) {
            if (fromId === toId) continue;
            const columnIndex = softPowerOrder.indexOf(toId);
            softPower[fromId][toId] = row && columnIndex >= 0 ? row[columnIndex] : 5;
        }
    }

    // Initial techs: the legacy file keys corporations and non-state actors by display name, in data order.
    const initialTechs = { countries: {}, corporations: {}, nonStateActors: {} };
    for (const countryId of countryIds) initialTechs.countries[countryId] = (rawFiles.initialTechs.countries[countryId] || []).slice();
    const corporationTechLists = Object.values(rawFiles.initialTechs.corps);
    corporations.forEach(function (corporation, index) {
        initialTechs.corporations[corporation.id] = (corporationTechLists[index] || []).slice();
    });
    const nonStateTechLists = Object.values(rawFiles.initialTechs.nsas);
    nonStateActors.forEach(function (nonStateActor, index) {
        initialTechs.nonStateActors[nonStateActor.id] = (nonStateTechLists[index] || []).slice();
    });

    return {
        countries: countries,
        countryIds: countryIds,
        initialWars: rawFiles.countries.initialWars || [],
        politicalShares: politicalShares,
        followerShares: followerShares,
        nonStateActors: nonStateActors,
        corporations: corporations,
        softPower: softPower,
        populationProjections: rawFiles.population.projections,
        initialTechs: initialTechs,
        events: (rawFiles.events || []).concat(rawFiles.futureHistory || []),
    };
}
