import data from '../../data/usernames.json';

const ADJECTIVES = data.adjectives;
const NOUNS = data.nouns;

const VALID_USERNAMES = new Set(
    ADJECTIVES.flatMap((adj) => NOUNS.map((noun) => `${adj}${noun}`))
);

function isValidUsername(name) {
    return VALID_USERNAMES.has(name);
}

function randomUsername() {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
    return `${adj}${noun}`;
}

export { ADJECTIVES, NOUNS, VALID_USERNAMES, isValidUsername, randomUsername };
