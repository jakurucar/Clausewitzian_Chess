// Piece values for budget calculation (matches pieceCapabilitiesDefault in piece-config.ts)
export const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 2 };

// React-chessboard piece code (e.g. 'wP') → budget cost
export function getPieceValue(pieceCode) {
  if (!pieceCode || pieceCode.length < 2) return 0;
  return PIECE_VALUES[pieceCode[1]] ?? 0;
}

// Convert react-chessboard position object to FEN string
// position: { 'a1': 'wR', 'e1': 'wK', ... }
// S-11 NOTE: the side-to-move field reflects playerColor here, but mergeFENs always
// overwrites it with 'w' in the combined FEN. The per-player setup FEN side-to-move
// is therefore misleading and should not be relied on downstream — use the merged FEN.
export function positionToFEN(position, playerColor = 'white') {
  const ranks = [];
  for (let rank = 8; rank >= 1; rank--) {
    let row = '';
    let empty = 0;
    for (let fi = 0; fi < 8; fi++) {
      const sq = `${'abcdefgh'[fi]}${rank}`;
      const piece = position[sq];
      if (piece) {
        if (empty > 0) {
          row += empty;
          empty = 0;
        }
        if (piece[0] !== 'w' && piece[0] !== 'b')
          throw new Error(
            `positionToFEN: invalid piece code "${piece}" (expected 'wX' or 'bX' format)`
          );
        if (!'PNBRQKpnbrqk'.includes(piece[1]))
          throw new Error(
            `positionToFEN: invalid piece type "${piece[1]}" in code "${piece}" (expected P N B R Q K)`
          );
        // 'wP' → 'P', 'bP' → 'p'
        row += piece[0] === 'w' ? piece[1].toUpperCase() : piece[1].toLowerCase();
      } else {
        empty++;
      }
    }
    if (empty > 0) row += empty;
    ranks.push(row);
  }
  const side = playerColor === 'white' ? 'w' : 'b';
  return ranks.join('/') + ` ${side} - - 0 1`;
}

// Merge both players' setup FENs into a full starting FEN.
// White pieces occupy ranks 1–2 (FEN indices [6][7]).
// Black pieces occupy ranks 7–8 (FEN indices [0][1]).
// S-11: always returns ' w - - 0 1' as the suffix — the per-player side-to-move
// from positionToFEN is intentionally discarded here.
// playerColor: must be 'white' or 'black'. Any other value (including undefined) is rejected.
// Note: positionToFEN's playerColor parameter produces a side-to-move field that this function
// intentionally discards — the per-player FEN side-to-move is a dead value by design (S-11).
export function mergeFENs(myFEN, theirFEN, playerColor) {
  if (playerColor !== 'white' && playerColor !== 'black')
    throw new Error(`mergeFENs: playerColor must be 'white' or 'black', got "${playerColor}"`);
  const my = myFEN.split(' ')[0].split('/');
  const their = theirFEN.split(' ')[0].split('/');
  if (my.length !== 8)
    throw new Error(`mergeFENs: myFEN has ${my.length} ranks, expected 8. FEN: "${myFEN}"`);
  if (their.length !== 8)
    throw new Error(
      `mergeFENs: theirFEN has ${their.length} ranks, expected 8. FEN: "${theirFEN}"`
    );
  const VALID_RANK_RE = /^[rnbqkpRNBQKP1-8]+$/;
  function expandRank(rankStr) {
    return rankStr.split('').reduce((n, c) => n + (isNaN(c) ? 1 : parseInt(c, 10)), 0);
  }
  // Validate all 8 ranks from both FENs — a malformed rank in either FEN, even one
  // that won't appear in the merged result, is rejected early.
  for (const rank of my) {
    if (!VALID_RANK_RE.test(rank))
      throw new Error(`mergeFENs: myFEN rank "${rank}" contains invalid characters`);
    const sq = expandRank(rank);
    if (sq !== 8)
      throw new Error(`mergeFENs: myFEN rank "${rank}" expands to ${sq} squares, expected 8`);
  }
  for (const rank of their) {
    if (!VALID_RANK_RE.test(rank))
      throw new Error(`mergeFENs: theirFEN rank "${rank}" contains invalid characters`);
    const sq = expandRank(rank);
    if (sq !== 8)
      throw new Error(`mergeFENs: theirFEN rank "${rank}" expands to ${sq} squares, expected 8`);
  }
  let ranks;
  if (playerColor === 'white') {
    ranks = [their[0], their[1], '8', '8', '8', '8', my[6], my[7]];
  } else {
    ranks = [my[0], my[1], '8', '8', '8', '8', their[6], their[7]];
  }
  return ranks.join('/') + ' w - - 0 1';
}
