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
declare const console: {
  warn: (...args: unknown[]) => void;
};
export interface ScoreState {
  vcKing: boolean;
  vcChecks: number;
  vcMaterial: number;
  vcPieces: number;
}
export interface OppScores {
  KINGCAPTURE: boolean;
  THREECHECK: number;
  MATERIAL: number;
  PIECES: number;
  Condition: VictoryCondition;
}
export type VictoryCondition = 'King Capture' | 'Three Check' | 'Most Material' | 'Most Pieces';
export interface VictoryResult {
  myOutcome: 'TOTAL VICTORY!!!' | 'VICTORY!' | 'NO Victory!';
  theirOutcome: 'TOTAL VICTORY!!!' | 'VICTORY!' | 'NO Victory!';
}
export function checkScores(move: {
  captured?: string;
  color: 'w' | 'b';
}, scores: ScoreState, game: {
  inCheck(): boolean;
}, pieceCapabilities: PieceCapabilities, dualKingCapture: boolean, onForceEnd: () => void): void {
  if (stryMutAct_9fa48("0")) {
    {}
  } else {
    stryCov_9fa48("0");
    if (stryMutAct_9fa48("2") ? false : stryMutAct_9fa48("1") ? true : (stryCov_9fa48("1", "2"), move.captured)) {
      if (stryMutAct_9fa48("3")) {
        {}
      } else {
        stryCov_9fa48("3");
        // chess.js always provides captured piece type in lowercase regardless of color.
        // White captures a black piece → lowercase key (e.g. 'r'). Black captures a white piece
        // → uppercase key (e.g. 'R'). This correctly maps to the pieceCapabilities key convention.
        const cPiece = (stryMutAct_9fa48("6") ? move.color !== 'w' : stryMutAct_9fa48("5") ? false : stryMutAct_9fa48("4") ? true : (stryCov_9fa48("4", "5", "6"), move.color === (stryMutAct_9fa48("7") ? "" : (stryCov_9fa48("7"), 'w')))) ? stryMutAct_9fa48("8") ? move.captured.toUpperCase() : (stryCov_9fa48("8"), move.captured.toLowerCase()) : stryMutAct_9fa48("9") ? move.captured.toLowerCase() : (stryCov_9fa48("9"), move.captured.toUpperCase());
        stryMutAct_9fa48("10") ? scores.vcPieces -= 1 : (stryCov_9fa48("10"), scores.vcPieces += 1);
        if (stryMutAct_9fa48("13") ? false : stryMutAct_9fa48("12") ? true : stryMutAct_9fa48("11") ? pieceCapabilities[cPiece] : (stryCov_9fa48("11", "12", "13"), !pieceCapabilities[cPiece])) {
          if (stryMutAct_9fa48("14")) {
            {}
          } else {
            stryCov_9fa48("14");
            console.warn(stryMutAct_9fa48("15") ? `` : (stryCov_9fa48("15"), `checkScores: no capability entry for captured piece '${cPiece}' — skipping material update`));
          }
        } else {
          if (stryMutAct_9fa48("16")) {
            {}
          } else {
            stryCov_9fa48("16");
            stryMutAct_9fa48("17") ? scores.vcMaterial -= pieceCapabilities[cPiece].value : (stryCov_9fa48("17"), scores.vcMaterial += pieceCapabilities[cPiece].value);
          }
        }
        if (stryMutAct_9fa48("20") ? move.captured.toLowerCase() !== 'k' : stryMutAct_9fa48("19") ? false : stryMutAct_9fa48("18") ? true : (stryCov_9fa48("18", "19", "20"), (stryMutAct_9fa48("21") ? move.captured.toUpperCase() : (stryCov_9fa48("21"), move.captured.toLowerCase())) === (stryMutAct_9fa48("22") ? "" : (stryCov_9fa48("22"), 'k')))) {
          if (stryMutAct_9fa48("23")) {
            {}
          } else {
            stryCov_9fa48("23");
            scores.vcKing = stryMutAct_9fa48("24") ? false : (stryCov_9fa48("24"), true);
            if (stryMutAct_9fa48("26") ? false : stryMutAct_9fa48("25") ? true : (stryCov_9fa48("25", "26"), dualKingCapture)) {
              if (stryMutAct_9fa48("27")) {
                {}
              } else {
                stryCov_9fa48("27");
                onForceEnd();
              }
            }
          }
        }
      }
    }
    if (stryMutAct_9fa48("29") ? false : stryMutAct_9fa48("28") ? true : (stryCov_9fa48("28", "29"), game.inCheck())) {
      if (stryMutAct_9fa48("30")) {
        {}
      } else {
        stryCov_9fa48("30");
        stryMutAct_9fa48("31") ? scores.vcChecks -= 1 : (stryCov_9fa48("31"), scores.vcChecks += 1);
      }
    }
  }
}
export function checkScoresPass(scores: ScoreState, game: {
  inCheck(): boolean;
}): void {
  if (stryMutAct_9fa48("32")) {
    {}
  } else {
    stryCov_9fa48("32");
    if (stryMutAct_9fa48("34") ? false : stryMutAct_9fa48("33") ? true : (stryCov_9fa48("33", "34"), game.inCheck())) {
      if (stryMutAct_9fa48("35")) {
        {}
      } else {
        stryCov_9fa48("35");
        stryMutAct_9fa48("36") ? scores.vcChecks -= 1 : (stryCov_9fa48("36"), scores.vcChecks += 1);
      }
    }
  }
}
export function showVictories(myScores: ScoreState, oppScores: OppScores, myVC: VictoryCondition): VictoryResult {
  if (stryMutAct_9fa48("37")) {
    {}
  } else {
    stryCov_9fa48("37");
    let myOutcome: 'TOTAL VICTORY!!!' | 'VICTORY!' | 'NO Victory!';
    switch (myVC) {
      case stryMutAct_9fa48("39") ? "" : (stryCov_9fa48("39"), 'King Capture'):
        if (stryMutAct_9fa48("38")) {} else {
          stryCov_9fa48("38");
          myOutcome = myScores.vcKing ? stryMutAct_9fa48("40") ? "" : (stryCov_9fa48("40"), 'TOTAL VICTORY!!!') : stryMutAct_9fa48("41") ? "" : (stryCov_9fa48("41"), 'NO Victory!');
          break;
        }
      case stryMutAct_9fa48("43") ? "" : (stryCov_9fa48("43"), 'Three Check'):
        if (stryMutAct_9fa48("42")) {} else {
          stryCov_9fa48("42");
          myOutcome = (stryMutAct_9fa48("47") ? myScores.vcChecks < 3 : stryMutAct_9fa48("46") ? myScores.vcChecks > 3 : stryMutAct_9fa48("45") ? false : stryMutAct_9fa48("44") ? true : (stryCov_9fa48("44", "45", "46", "47"), myScores.vcChecks >= 3)) ? stryMutAct_9fa48("48") ? "" : (stryCov_9fa48("48"), 'VICTORY!') : stryMutAct_9fa48("49") ? "" : (stryCov_9fa48("49"), 'NO Victory!');
          break;
        }
      case stryMutAct_9fa48("51") ? "" : (stryCov_9fa48("51"), 'Most Material'):
        if (stryMutAct_9fa48("50")) {} else {
          stryCov_9fa48("50");
          // strict > intentional: ties give neither player victory
          myOutcome = (stryMutAct_9fa48("55") ? myScores.vcMaterial <= oppScores.MATERIAL : stryMutAct_9fa48("54") ? myScores.vcMaterial >= oppScores.MATERIAL : stryMutAct_9fa48("53") ? false : stryMutAct_9fa48("52") ? true : (stryCov_9fa48("52", "53", "54", "55"), myScores.vcMaterial > oppScores.MATERIAL)) ? stryMutAct_9fa48("56") ? "" : (stryCov_9fa48("56"), 'VICTORY!') : stryMutAct_9fa48("57") ? "" : (stryCov_9fa48("57"), 'NO Victory!');
          break;
        }
      case stryMutAct_9fa48("59") ? "" : (stryCov_9fa48("59"), 'Most Pieces'):
        if (stryMutAct_9fa48("58")) {} else {
          stryCov_9fa48("58");
          myOutcome = (stryMutAct_9fa48("63") ? myScores.vcPieces <= oppScores.PIECES : stryMutAct_9fa48("62") ? myScores.vcPieces >= oppScores.PIECES : stryMutAct_9fa48("61") ? false : stryMutAct_9fa48("60") ? true : (stryCov_9fa48("60", "61", "62", "63"), myScores.vcPieces > oppScores.PIECES)) ? stryMutAct_9fa48("64") ? "" : (stryCov_9fa48("64"), 'VICTORY!') : stryMutAct_9fa48("65") ? "" : (stryCov_9fa48("65"), 'NO Victory!');
          break;
        }
      default:
        if (stryMutAct_9fa48("66")) {} else {
          stryCov_9fa48("66");
          {
            if (stryMutAct_9fa48("67")) {
              {}
            } else {
              stryCov_9fa48("67");
              const _exhaustive: never = myVC;
              void _exhaustive;
              myOutcome = stryMutAct_9fa48("68") ? "" : (stryCov_9fa48("68"), 'NO Victory!');
            }
          }
        }
    }
    let theirOutcome: 'TOTAL VICTORY!!!' | 'VICTORY!' | 'NO Victory!';
    switch (oppScores.Condition) {
      case stryMutAct_9fa48("70") ? "" : (stryCov_9fa48("70"), 'King Capture'):
        if (stryMutAct_9fa48("69")) {} else {
          stryCov_9fa48("69");
          theirOutcome = oppScores.KINGCAPTURE ? stryMutAct_9fa48("71") ? "" : (stryCov_9fa48("71"), 'TOTAL VICTORY!!!') : stryMutAct_9fa48("72") ? "" : (stryCov_9fa48("72"), 'NO Victory!');
          break;
        }
      case stryMutAct_9fa48("74") ? "" : (stryCov_9fa48("74"), 'Three Check'):
        if (stryMutAct_9fa48("73")) {} else {
          stryCov_9fa48("73");
          theirOutcome = (stryMutAct_9fa48("78") ? oppScores.THREECHECK < 3 : stryMutAct_9fa48("77") ? oppScores.THREECHECK > 3 : stryMutAct_9fa48("76") ? false : stryMutAct_9fa48("75") ? true : (stryCov_9fa48("75", "76", "77", "78"), oppScores.THREECHECK >= 3)) ? stryMutAct_9fa48("79") ? "" : (stryCov_9fa48("79"), 'VICTORY!') : stryMutAct_9fa48("80") ? "" : (stryCov_9fa48("80"), 'NO Victory!');
          break;
        }
      case stryMutAct_9fa48("82") ? "" : (stryCov_9fa48("82"), 'Most Material'):
        if (stryMutAct_9fa48("81")) {} else {
          stryCov_9fa48("81");
          theirOutcome = (stryMutAct_9fa48("86") ? oppScores.MATERIAL <= myScores.vcMaterial : stryMutAct_9fa48("85") ? oppScores.MATERIAL >= myScores.vcMaterial : stryMutAct_9fa48("84") ? false : stryMutAct_9fa48("83") ? true : (stryCov_9fa48("83", "84", "85", "86"), oppScores.MATERIAL > myScores.vcMaterial)) ? stryMutAct_9fa48("87") ? "" : (stryCov_9fa48("87"), 'VICTORY!') : stryMutAct_9fa48("88") ? "" : (stryCov_9fa48("88"), 'NO Victory!');
          break;
        }
      case stryMutAct_9fa48("90") ? "" : (stryCov_9fa48("90"), 'Most Pieces'):
        if (stryMutAct_9fa48("89")) {} else {
          stryCov_9fa48("89");
          theirOutcome = (stryMutAct_9fa48("94") ? oppScores.PIECES <= myScores.vcPieces : stryMutAct_9fa48("93") ? oppScores.PIECES >= myScores.vcPieces : stryMutAct_9fa48("92") ? false : stryMutAct_9fa48("91") ? true : (stryCov_9fa48("91", "92", "93", "94"), oppScores.PIECES > myScores.vcPieces)) ? stryMutAct_9fa48("95") ? "" : (stryCov_9fa48("95"), 'VICTORY!') : stryMutAct_9fa48("96") ? "" : (stryCov_9fa48("96"), 'NO Victory!');
          break;
        }
      default:
        if (stryMutAct_9fa48("97")) {} else {
          stryCov_9fa48("97");
          {
            if (stryMutAct_9fa48("98")) {
              {}
            } else {
              stryCov_9fa48("98");
              const _exhaustive: never = oppScores.Condition;
              void _exhaustive;
              theirOutcome = stryMutAct_9fa48("99") ? "" : (stryCov_9fa48("99"), 'NO Victory!');
            }
          }
        }
    }
    return stryMutAct_9fa48("100") ? {} : (stryCov_9fa48("100"), {
      myOutcome,
      theirOutcome
    });
  }
}