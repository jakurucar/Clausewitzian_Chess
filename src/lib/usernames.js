const ADJECTIVES = [
    'Sneaky', 'Dizzy', 'Wobbly', 'Grumpy', 'Spooky', 'Wiggly', 'Snarky',
    'Bouncy', 'Zesty', 'Cranky', 'Funky', 'Quirky', 'Wacky', 'Zippy',
    'Plucky', 'Snazzy', 'Jazzy', 'Cheeky', 'Loopy', 'Sassy', 'Feisty',
    'Scrappy', 'Frisky', 'Spiffy', 'Giddy', 'Perky', 'Jolly', 'Sprightly',
    'Nervy', 'Brash',
];

const NOUNS = [
    'Rook', 'Bishop', 'Knight', 'Pawn', 'Queen', 'King', 'Gambit',
    'Sacrifice', 'Checkmate', 'Fianchetto', 'Zugzwang', 'Fork', 'Pin',
    'Skewer', 'Castling', 'Promotion', 'EnPassant', 'Blitz', 'Desperado',
    'Ninja', 'Wizard', 'Ghost', 'Phantom', 'Chaos', 'Stalemate',
];

// Pre-computed Set for O(1) lookup — 750 valid combinations.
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
