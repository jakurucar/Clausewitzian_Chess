// @ts-nocheck
function stryNS_9fa48() {
  var g = typeof globalThis === 'object' && globalThis && globalThis.Math === Math && globalThis || new Function("return this")();
  var ns = g.__stryker__ || (g.__stryker__ = {});
  if (ns.activeMutant === undefined && g.process && g.process.env && g.process.env.__STRYKER_ACTIVE_MUTANT__) {
    ns.activeMutant = g.process.env.__STRYKER_ACTIVE_MUTANT__;
  }
  function retrieveNS() {
    return ns;
  }
  stryNS_9fa48 = retrieveNS;
  return retrieveNS();
}
stryNS_9fa48();
function stryCov_9fa48() {
  var ns = stryNS_9fa48();
  var cov = ns.mutantCoverage || (ns.mutantCoverage = {
    static: {},
    perTest: {}
  });
  function cover() {
    var c = cov.static;
    if (ns.currentTestId) {
      c = cov.perTest[ns.currentTestId] = cov.perTest[ns.currentTestId] || {};
    }
    var a = arguments;
    for (var i = 0; i < a.length; i++) {
      c[a[i]] = (c[a[i]] || 0) + 1;
    }
  }
  stryCov_9fa48 = cover;
  cover.apply(null, arguments);
}
function stryMutAct_9fa48(id) {
  var ns = stryNS_9fa48();
  function isActive(id) {
    if (ns.activeMutant === id) {
      if (ns.hitCount !== void 0 && ++ns.hitCount > ns.hitLimit) {
        throw new Error('Stryker: Hit count limit reached (' + ns.hitCount + ')');
      }
      return true;
    }
    return false;
  }
  stryMutAct_9fa48 = isActive;
  return isActive(id);
}
import { PieceCapabilities } from './piece-config';
export type FrictionPieceValue = 'Pawn' | 'Rook' | 'Bishop' | 'Knight' | 'Queen' | 'King';
const chessPieces: Record<string, FrictionPieceValue> = stryMutAct_9fa48("0") ? {} : (stryCov_9fa48("0"), {
  p: stryMutAct_9fa48("1") ? "" : (stryCov_9fa48("1"), 'Pawn'),
  r: stryMutAct_9fa48("2") ? "" : (stryCov_9fa48("2"), 'Rook'),
  b: stryMutAct_9fa48("3") ? "" : (stryCov_9fa48("3"), 'Bishop'),
  n: stryMutAct_9fa48("4") ? "" : (stryCov_9fa48("4"), 'Knight'),
  q: stryMutAct_9fa48("5") ? "" : (stryCov_9fa48("5"), 'Queen'),
  k: stryMutAct_9fa48("6") ? "" : (stryCov_9fa48("6"), 'King')
});

// _frictionRandom: overrideable RNG. Use setFrictionRandom() in tests (namespace imports
// are read-only under strict ESM — direct reassignment of the `let` binding fails).
export let _frictionRandom: () => number = Math.random;
export function setFrictionRandom(fn: () => number): void {
  if (stryMutAct_9fa48("7")) {
    {}
  } else {
    stryCov_9fa48("7");
    _frictionRandom = fn;
  }
}
export function resetFrictionRandom(): void {
  if (stryMutAct_9fa48("8")) {
    {}
  } else {
    stryCov_9fa48("8");
    _frictionRandom = Math.random;
  }
}
export function getNextFP(): FrictionPieceValue {
  if (stryMutAct_9fa48("9")) {
    {}
  } else {
    stryCov_9fa48("9");
    const fpArray = Object.keys(chessPieces);
    const raw = Math.floor(stryMutAct_9fa48("10") ? _frictionRandom() / 6 : (stryCov_9fa48("10"), _frictionRandom() * 6));
    // Clamp: Math.floor(1.0 * 6) === 6 is out-of-range.
    const index = (stryMutAct_9fa48("14") ? raw < 6 : stryMutAct_9fa48("13") ? raw > 6 : stryMutAct_9fa48("12") ? false : stryMutAct_9fa48("11") ? true : (stryCov_9fa48("11", "12", "13", "14"), raw >= 6)) ? 5 : raw;
    return chessPieces[fpArray[index]];
  }
}
export function getFrictionPieceByVal(val: FrictionPieceValue): string {
  if (stryMutAct_9fa48("15")) {
    {}
  } else {
    stryCov_9fa48("15");
    return Object.keys(chessPieces).find(stryMutAct_9fa48("16") ? () => undefined : (stryCov_9fa48("16"), key => stryMutAct_9fa48("19") ? chessPieces[key] !== val : stryMutAct_9fa48("18") ? false : stryMutAct_9fa48("17") ? true : (stryCov_9fa48("17", "18", "19"), chessPieces[key] === val)))!;
  }
}

// FrictionState encapsulates per-game friction state so that multiple game instances
// in the same JS context do not share globals (ADV-D2 fix).
// Use createFrictionState() in tests and wherever game isolation is needed.
export class FrictionState {
  private currentPiece: FrictionPieceValue = stryMutAct_9fa48("20") ? "" : (stryCov_9fa48("20"), 'Pawn');
  private nextPiece: FrictionPieceValue = stryMutAct_9fa48("21") ? "" : (stryCov_9fa48("21"), 'Pawn');
  setCurrentFrictionPiece(fp?: FrictionPieceValue | null): void {
    if (stryMutAct_9fa48("22")) {
      {}
    } else {
      stryCov_9fa48("22");
      this.currentPiece = (stryMutAct_9fa48("25") ? fp == null : stryMutAct_9fa48("24") ? false : stryMutAct_9fa48("23") ? true : (stryCov_9fa48("23", "24", "25"), fp != null)) ? fp : getNextFP();
    }
  }
  setNextFrictionPiece(fp?: FrictionPieceValue | null): void {
    if (stryMutAct_9fa48("26")) {
      {}
    } else {
      stryCov_9fa48("26");
      this.nextPiece = (stryMutAct_9fa48("29") ? fp == null : stryMutAct_9fa48("28") ? false : stryMutAct_9fa48("27") ? true : (stryCov_9fa48("27", "28", "29"), fp != null)) ? fp : getNextFP();
    }
  }
  getCurrentFrictionPiece(): FrictionPieceValue {
    if (stryMutAct_9fa48("30")) {
      {}
    } else {
      stryCov_9fa48("30");
      return this.currentPiece;
    }
  }
  getNextFrictionPiece(): FrictionPieceValue {
    if (stryMutAct_9fa48("31")) {
      {}
    } else {
      stryCov_9fa48("31");
      return this.nextPiece;
    }
  }
  resetFriction(): void {
    if (stryMutAct_9fa48("32")) {
      {}
    } else {
      stryCov_9fa48("32");
      this.currentPiece = stryMutAct_9fa48("33") ? "" : (stryCov_9fa48("33"), 'Pawn');
      this.nextPiece = stryMutAct_9fa48("34") ? "" : (stryCov_9fa48("34"), 'Pawn');
    }
  }
  isFrictionBlocked(source: string, playerColor: 'white' | 'black', pieceCapabilities: PieceCapabilities, game: {
    get(sq: string): {
      type: string;
      color: string;
    } | null | undefined;
  }): boolean {
    if (stryMutAct_9fa48("35")) {
      {}
    } else {
      stryCov_9fa48("35");
      const piece = game.get(source);
      if (stryMutAct_9fa48("38") ? false : stryMutAct_9fa48("37") ? true : stryMutAct_9fa48("36") ? piece : (stryCov_9fa48("36", "37", "38"), !piece)) return stryMutAct_9fa48("39") ? true : (stryCov_9fa48("39"), false);
      const sourceType = (stryMutAct_9fa48("42") ? playerColor !== 'white' : stryMutAct_9fa48("41") ? false : stryMutAct_9fa48("40") ? true : (stryCov_9fa48("40", "41", "42"), playerColor === (stryMutAct_9fa48("43") ? "" : (stryCov_9fa48("43"), 'white')))) ? stryMutAct_9fa48("44") ? piece.type.toLowerCase() : (stryCov_9fa48("44"), piece.type.toUpperCase()) : stryMutAct_9fa48("45") ? piece.type.toUpperCase() : (stryCov_9fa48("45"), piece.type.toLowerCase());
      const frictionKey = getFrictionPieceByVal(this.currentPiece);
      if (stryMutAct_9fa48("48") ? sourceType.toLowerCase() !== frictionKey : stryMutAct_9fa48("47") ? false : stryMutAct_9fa48("46") ? true : (stryCov_9fa48("46", "47", "48"), (stryMutAct_9fa48("49") ? sourceType.toUpperCase() : (stryCov_9fa48("49"), sourceType.toLowerCase())) === frictionKey)) {
        if (stryMutAct_9fa48("50")) {
          {}
        } else {
          stryCov_9fa48("50");
          const fpCap = pieceCapabilities[sourceType];
          if (stryMutAct_9fa48("53") ? false : stryMutAct_9fa48("52") ? true : stryMutAct_9fa48("51") ? fpCap : (stryCov_9fa48("51", "52", "53"), !fpCap)) return stryMutAct_9fa48("54") ? true : (stryCov_9fa48("54"), false);
          return fpCap.friction;
        }
      }
      return stryMutAct_9fa48("55") ? true : (stryCov_9fa48("55"), false);
    }
  }
}

// Factory for isolated instances — use in tests and future multi-game support.
export function createFrictionState(): FrictionState {
  if (stryMutAct_9fa48("56")) {
    {}
  } else {
    stryCov_9fa48("56");
    return new FrictionState();
  }
}

// Module-level default instance. All existing callers (Play.jsx, useGameEvents.js,
// GameOverModal.jsx) use these forwarding exports unchanged.
const _default = new FrictionState();
export function setCurrentFrictionPiece(fp?: FrictionPieceValue | null): void {
  if (stryMutAct_9fa48("57")) {
    {}
  } else {
    stryCov_9fa48("57");
    _default.setCurrentFrictionPiece(fp);
  }
}
export function setNextFrictionPiece(fp?: FrictionPieceValue | null): void {
  if (stryMutAct_9fa48("58")) {
    {}
  } else {
    stryCov_9fa48("58");
    _default.setNextFrictionPiece(fp);
  }
}
export function getCurrentFrictionPiece(): FrictionPieceValue {
  if (stryMutAct_9fa48("59")) {
    {}
  } else {
    stryCov_9fa48("59");
    return _default.getCurrentFrictionPiece();
  }
}
export function getNextFrictionPiece(): FrictionPieceValue {
  if (stryMutAct_9fa48("60")) {
    {}
  } else {
    stryCov_9fa48("60");
    return _default.getNextFrictionPiece();
  }
}
export function resetFriction(): void {
  if (stryMutAct_9fa48("61")) {
    {}
  } else {
    stryCov_9fa48("61");
    _default.resetFriction();
  }
}
export function isFrictionBlocked(source: string, playerColor: 'white' | 'black', pieceCapabilities: PieceCapabilities, game: {
  get(sq: string): {
    type: string;
    color: string;
  } | null | undefined;
}): boolean {
  if (stryMutAct_9fa48("62")) {
    {}
  } else {
    stryCov_9fa48("62");
    return _default.isFrictionBlocked(source, playerColor, pieceCapabilities, game);
  }
}