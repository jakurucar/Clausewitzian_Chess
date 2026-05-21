'use strict';

const { adjectives: ADJECTIVES, nouns: NOUNS } = require('../data/usernames.json');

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

module.exports = { ADJECTIVES, NOUNS, VALID_USERNAMES, isValidUsername, randomUsername };
