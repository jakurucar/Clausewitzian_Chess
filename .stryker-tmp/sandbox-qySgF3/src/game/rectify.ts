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
import { squareToGridIndex, gridIndexToSquare } from './fog';
declare const console: {
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
};
type DiagonalDirection = 'ul' | 'ur' | 'dr' | 'dl';
interface GameAdapter {
  get(square: string): {
    type: string;
    color: string;
  } | null | undefined;
  move(moveSpec: {
    from: string;
    to: string;
    promotion?: string;
  }): unknown | null;
}
type MoveObject = {
  from: string;
  to: string;
  [key: string]: unknown;
};
export function relaxIllegalPawnMove(source: string, target: string, game: GameAdapter, executeMove: (move: MoveObject) => void): boolean {
  if (stryMutAct_9fa48("0")) {
    {}
  } else {
    stryCov_9fa48("0");
    const sourceIdx = squareToGridIndex(source);
    const targetIdx = squareToGridIndex(target);
    const newTRowIdx = (stryMutAct_9fa48("4") ? targetIdx[0] <= sourceIdx[0] : stryMutAct_9fa48("3") ? targetIdx[0] >= sourceIdx[0] : stryMutAct_9fa48("2") ? false : stryMutAct_9fa48("1") ? true : (stryCov_9fa48("1", "2", "3", "4"), targetIdx[0] > sourceIdx[0])) ? stryMutAct_9fa48("5") ? sourceIdx[0] - 1 : (stryCov_9fa48("5"), sourceIdx[0] + 1) : stryMutAct_9fa48("6") ? sourceIdx[0] + 1 : (stryCov_9fa48("6"), sourceIdx[0] - 1);
    const newTarget = gridIndexToSquare(newTRowIdx, sourceIdx[1]);
    const rank = newTarget[1];
    const moveSpec = (stryMutAct_9fa48("9") ? rank === '1' && rank === '8' : stryMutAct_9fa48("8") ? false : stryMutAct_9fa48("7") ? true : (stryCov_9fa48("7", "8", "9"), (stryMutAct_9fa48("11") ? rank !== '1' : stryMutAct_9fa48("10") ? false : (stryCov_9fa48("10", "11"), rank === (stryMutAct_9fa48("12") ? "" : (stryCov_9fa48("12"), '1')))) || (stryMutAct_9fa48("14") ? rank !== '8' : stryMutAct_9fa48("13") ? false : (stryCov_9fa48("13", "14"), rank === (stryMutAct_9fa48("15") ? "" : (stryCov_9fa48("15"), '8')))))) ? stryMutAct_9fa48("16") ? {} : (stryCov_9fa48("16"), {
      from: source,
      to: newTarget,
      promotion: stryMutAct_9fa48("17") ? "" : (stryCov_9fa48("17"), 'q')
    }) : stryMutAct_9fa48("18") ? {} : (stryCov_9fa48("18"), {
      from: source,
      to: newTarget
    });
    const move = game.move(moveSpec);
    if (stryMutAct_9fa48("20") ? false : stryMutAct_9fa48("19") ? true : (stryCov_9fa48("19", "20"), move)) {
      if (stryMutAct_9fa48("21")) {
        {}
      } else {
        stryCov_9fa48("21");
        executeMove(move as MoveObject);
        return stryMutAct_9fa48("22") ? true : (stryCov_9fa48("22"), false);
      }
    }
    return stryMutAct_9fa48("23") ? false : (stryCov_9fa48("23"), true);
  }
}
export function relaxIllegalHorizontalMove(source: string, target: string, game: GameAdapter, executeMove: (move: MoveObject) => void): boolean {
  if (stryMutAct_9fa48("24")) {
    {}
  } else {
    stryCov_9fa48("24");
    const sourceIdx = squareToGridIndex(source);
    const targetIdx = squareToGridIndex(target);
    const step = (stryMutAct_9fa48("28") ? targetIdx[1] <= sourceIdx[1] : stryMutAct_9fa48("27") ? targetIdx[1] >= sourceIdx[1] : stryMutAct_9fa48("26") ? false : stryMutAct_9fa48("25") ? true : (stryCov_9fa48("25", "26", "27", "28"), targetIdx[1] > sourceIdx[1])) ? 1 : stryMutAct_9fa48("29") ? +1 : (stryCov_9fa48("29"), -1);
    const colRange = (stryMutAct_9fa48("33") ? step <= 0 : stryMutAct_9fa48("32") ? step >= 0 : stryMutAct_9fa48("31") ? false : stryMutAct_9fa48("30") ? true : (stryCov_9fa48("30", "31", "32", "33"), step > 0)) ? Array.from(stryMutAct_9fa48("34") ? {} : (stryCov_9fa48("34"), {
      length: stryMutAct_9fa48("35") ? 7 + sourceIdx[1] : (stryCov_9fa48("35"), 7 - sourceIdx[1])
    }), stryMutAct_9fa48("36") ? () => undefined : (stryCov_9fa48("36"), (_, i) => stryMutAct_9fa48("37") ? sourceIdx[1] + 1 - i : (stryCov_9fa48("37"), (stryMutAct_9fa48("38") ? sourceIdx[1] - 1 : (stryCov_9fa48("38"), sourceIdx[1] + 1)) + i))) : Array.from(stryMutAct_9fa48("39") ? {} : (stryCov_9fa48("39"), {
      length: sourceIdx[1]
    }), stryMutAct_9fa48("40") ? () => undefined : (stryCov_9fa48("40"), (_, i) => stryMutAct_9fa48("41") ? sourceIdx[1] - 1 + i : (stryCov_9fa48("41"), (stryMutAct_9fa48("42") ? sourceIdx[1] + 1 : (stryCov_9fa48("42"), sourceIdx[1] - 1)) - i)));
    for (const col of colRange) {
      if (stryMutAct_9fa48("43")) {
        {}
      } else {
        stryCov_9fa48("43");
        const sq = gridIndexToSquare(sourceIdx[0], col);
        if (stryMutAct_9fa48("46") ? sq !== target : stryMutAct_9fa48("45") ? false : stryMutAct_9fa48("44") ? true : (stryCov_9fa48("44", "45", "46"), sq === target)) break;
        const piece = game.get(sq);
        if (stryMutAct_9fa48("49") ? piece !== null || piece !== undefined : stryMutAct_9fa48("48") ? false : stryMutAct_9fa48("47") ? true : (stryCov_9fa48("47", "48", "49"), (stryMutAct_9fa48("51") ? piece === null : stryMutAct_9fa48("50") ? true : (stryCov_9fa48("50", "51"), piece !== null)) && (stryMutAct_9fa48("53") ? piece === undefined : stryMutAct_9fa48("52") ? true : (stryCov_9fa48("52", "53"), piece !== undefined)))) {
          if (stryMutAct_9fa48("54")) {
            {}
          } else {
            stryCov_9fa48("54");
            const backCol = stryMutAct_9fa48("55") ? col + step : (stryCov_9fa48("55"), col - step);
            const backSq = gridIndexToSquare(sourceIdx[0], backCol);
            if (stryMutAct_9fa48("58") ? backSq !== source : stryMutAct_9fa48("57") ? false : stryMutAct_9fa48("56") ? true : (stryCov_9fa48("56", "57", "58"), backSq === source)) return stryMutAct_9fa48("59") ? false : (stryCov_9fa48("59"), true);
            const move = game.move(stryMutAct_9fa48("60") ? {} : (stryCov_9fa48("60"), {
              from: source,
              to: backSq
            }));
            if (stryMutAct_9fa48("62") ? false : stryMutAct_9fa48("61") ? true : (stryCov_9fa48("61", "62"), move)) {
              if (stryMutAct_9fa48("63")) {
                {}
              } else {
                stryCov_9fa48("63");
                executeMove(move as MoveObject);
                return stryMutAct_9fa48("64") ? true : (stryCov_9fa48("64"), false);
              }
            }
            return stryMutAct_9fa48("65") ? false : (stryCov_9fa48("65"), true);
          }
        }
      }
    }
    return stryMutAct_9fa48("66") ? false : (stryCov_9fa48("66"), true);
  }
}
export function relaxIllegalVerticalMove(source: string, target: string, game: GameAdapter, executeMove: (move: MoveObject) => void): boolean {
  if (stryMutAct_9fa48("67")) {
    {}
  } else {
    stryCov_9fa48("67");
    const sourceIdx = squareToGridIndex(source);
    const targetIdx = squareToGridIndex(target);
    const step = (stryMutAct_9fa48("71") ? targetIdx[0] <= sourceIdx[0] : stryMutAct_9fa48("70") ? targetIdx[0] >= sourceIdx[0] : stryMutAct_9fa48("69") ? false : stryMutAct_9fa48("68") ? true : (stryCov_9fa48("68", "69", "70", "71"), targetIdx[0] > sourceIdx[0])) ? 1 : stryMutAct_9fa48("72") ? +1 : (stryCov_9fa48("72"), -1);
    const rowRange = (stryMutAct_9fa48("76") ? step <= 0 : stryMutAct_9fa48("75") ? step >= 0 : stryMutAct_9fa48("74") ? false : stryMutAct_9fa48("73") ? true : (stryCov_9fa48("73", "74", "75", "76"), step > 0)) ? Array.from(stryMutAct_9fa48("77") ? {} : (stryCov_9fa48("77"), {
      length: stryMutAct_9fa48("78") ? 7 + sourceIdx[0] : (stryCov_9fa48("78"), 7 - sourceIdx[0])
    }), stryMutAct_9fa48("79") ? () => undefined : (stryCov_9fa48("79"), (_, i) => stryMutAct_9fa48("80") ? sourceIdx[0] + 1 - i : (stryCov_9fa48("80"), (stryMutAct_9fa48("81") ? sourceIdx[0] - 1 : (stryCov_9fa48("81"), sourceIdx[0] + 1)) + i))) : Array.from(stryMutAct_9fa48("82") ? {} : (stryCov_9fa48("82"), {
      length: sourceIdx[0]
    }), stryMutAct_9fa48("83") ? () => undefined : (stryCov_9fa48("83"), (_, i) => stryMutAct_9fa48("84") ? sourceIdx[0] - 1 + i : (stryCov_9fa48("84"), (stryMutAct_9fa48("85") ? sourceIdx[0] + 1 : (stryCov_9fa48("85"), sourceIdx[0] - 1)) - i)));
    for (const row of rowRange) {
      if (stryMutAct_9fa48("86")) {
        {}
      } else {
        stryCov_9fa48("86");
        const sq = gridIndexToSquare(row, sourceIdx[1]);
        if (stryMutAct_9fa48("89") ? sq !== target : stryMutAct_9fa48("88") ? false : stryMutAct_9fa48("87") ? true : (stryCov_9fa48("87", "88", "89"), sq === target)) break;
        const piece = game.get(sq);
        if (stryMutAct_9fa48("92") ? piece !== null || piece !== undefined : stryMutAct_9fa48("91") ? false : stryMutAct_9fa48("90") ? true : (stryCov_9fa48("90", "91", "92"), (stryMutAct_9fa48("94") ? piece === null : stryMutAct_9fa48("93") ? true : (stryCov_9fa48("93", "94"), piece !== null)) && (stryMutAct_9fa48("96") ? piece === undefined : stryMutAct_9fa48("95") ? true : (stryCov_9fa48("95", "96"), piece !== undefined)))) {
          if (stryMutAct_9fa48("97")) {
            {}
          } else {
            stryCov_9fa48("97");
            const backRow = stryMutAct_9fa48("98") ? row + step : (stryCov_9fa48("98"), row - step);
            const backSq = gridIndexToSquare(backRow, sourceIdx[1]);
            if (stryMutAct_9fa48("101") ? backSq !== source : stryMutAct_9fa48("100") ? false : stryMutAct_9fa48("99") ? true : (stryCov_9fa48("99", "100", "101"), backSq === source)) return stryMutAct_9fa48("102") ? false : (stryCov_9fa48("102"), true);
            const move = game.move(stryMutAct_9fa48("103") ? {} : (stryCov_9fa48("103"), {
              from: source,
              to: backSq
            }));
            if (stryMutAct_9fa48("105") ? false : stryMutAct_9fa48("104") ? true : (stryCov_9fa48("104", "105"), move)) {
              if (stryMutAct_9fa48("106")) {
                {}
              } else {
                stryCov_9fa48("106");
                executeMove(move as MoveObject);
                return stryMutAct_9fa48("107") ? true : (stryCov_9fa48("107"), false);
              }
            }
            return stryMutAct_9fa48("108") ? false : (stryCov_9fa48("108"), true);
          }
        }
      }
    }
    return stryMutAct_9fa48("109") ? false : (stryCov_9fa48("109"), true);
  }
}
export function relaxIllegalDiagonalMove(source: string, target: string, direction: DiagonalDirection, game: GameAdapter, executeMove: (move: MoveObject) => void): boolean {
  if (stryMutAct_9fa48("110")) {
    {}
  } else {
    stryCov_9fa48("110");
    const dirDeltas: Record<DiagonalDirection, [number, number]> = stryMutAct_9fa48("111") ? {} : (stryCov_9fa48("111"), {
      ul: stryMutAct_9fa48("112") ? [] : (stryCov_9fa48("112"), [stryMutAct_9fa48("113") ? +1 : (stryCov_9fa48("113"), -1), stryMutAct_9fa48("114") ? +1 : (stryCov_9fa48("114"), -1)]),
      ur: stryMutAct_9fa48("115") ? [] : (stryCov_9fa48("115"), [stryMutAct_9fa48("116") ? +1 : (stryCov_9fa48("116"), -1), stryMutAct_9fa48("117") ? -1 : (stryCov_9fa48("117"), +1)]),
      dr: stryMutAct_9fa48("118") ? [] : (stryCov_9fa48("118"), [stryMutAct_9fa48("119") ? -1 : (stryCov_9fa48("119"), +1), stryMutAct_9fa48("120") ? -1 : (stryCov_9fa48("120"), +1)]),
      dl: stryMutAct_9fa48("121") ? [] : (stryCov_9fa48("121"), [stryMutAct_9fa48("122") ? -1 : (stryCov_9fa48("122"), +1), stryMutAct_9fa48("123") ? +1 : (stryCov_9fa48("123"), -1)])
    });
    const [rowStep, colStep] = dirDeltas[direction];
    const sourceIdx = squareToGridIndex(source);
    const rowsToEdge = (stryMutAct_9fa48("127") ? rowStep <= 0 : stryMutAct_9fa48("126") ? rowStep >= 0 : stryMutAct_9fa48("125") ? false : stryMutAct_9fa48("124") ? true : (stryCov_9fa48("124", "125", "126", "127"), rowStep > 0)) ? stryMutAct_9fa48("128") ? 7 + sourceIdx[0] : (stryCov_9fa48("128"), 7 - sourceIdx[0]) : sourceIdx[0];
    const colsToEdge = (stryMutAct_9fa48("132") ? colStep <= 0 : stryMutAct_9fa48("131") ? colStep >= 0 : stryMutAct_9fa48("130") ? false : stryMutAct_9fa48("129") ? true : (stryCov_9fa48("129", "130", "131", "132"), colStep > 0)) ? stryMutAct_9fa48("133") ? 7 + sourceIdx[1] : (stryCov_9fa48("133"), 7 - sourceIdx[1]) : sourceIdx[1];
    const steps = stryMutAct_9fa48("134") ? Math.max(rowsToEdge, colsToEdge) : (stryCov_9fa48("134"), Math.min(rowsToEdge, colsToEdge));
    const range = Array.from(stryMutAct_9fa48("135") ? {} : (stryCov_9fa48("135"), {
      length: steps
    }), stryMutAct_9fa48("136") ? () => undefined : (stryCov_9fa48("136"), (_, i) => stryMutAct_9fa48("137") ? i - 1 : (stryCov_9fa48("137"), i + 1)));
    for (const i of range) {
      if (stryMutAct_9fa48("138")) {
        {}
      } else {
        stryCov_9fa48("138");
        const row = stryMutAct_9fa48("139") ? sourceIdx[0] - rowStep * i : (stryCov_9fa48("139"), sourceIdx[0] + (stryMutAct_9fa48("140") ? rowStep / i : (stryCov_9fa48("140"), rowStep * i)));
        const col = stryMutAct_9fa48("141") ? sourceIdx[1] - colStep * i : (stryCov_9fa48("141"), sourceIdx[1] + (stryMutAct_9fa48("142") ? colStep / i : (stryCov_9fa48("142"), colStep * i)));
        const sq = gridIndexToSquare(row, col);
        if (stryMutAct_9fa48("145") ? sq !== target : stryMutAct_9fa48("144") ? false : stryMutAct_9fa48("143") ? true : (stryCov_9fa48("143", "144", "145"), sq === target)) break;
        const piece = game.get(sq);
        if (stryMutAct_9fa48("148") ? piece !== null || piece !== undefined : stryMutAct_9fa48("147") ? false : stryMutAct_9fa48("146") ? true : (stryCov_9fa48("146", "147", "148"), (stryMutAct_9fa48("150") ? piece === null : stryMutAct_9fa48("149") ? true : (stryCov_9fa48("149", "150"), piece !== null)) && (stryMutAct_9fa48("152") ? piece === undefined : stryMutAct_9fa48("151") ? true : (stryCov_9fa48("151", "152"), piece !== undefined)))) {
          if (stryMutAct_9fa48("153")) {
            {}
          } else {
            stryCov_9fa48("153");
            const backRow = stryMutAct_9fa48("154") ? row + rowStep : (stryCov_9fa48("154"), row - rowStep);
            const backCol = stryMutAct_9fa48("155") ? col + colStep : (stryCov_9fa48("155"), col - colStep);
            const backSq = gridIndexToSquare(backRow, backCol);
            if (stryMutAct_9fa48("158") ? backSq !== source : stryMutAct_9fa48("157") ? false : stryMutAct_9fa48("156") ? true : (stryCov_9fa48("156", "157", "158"), backSq === source)) return stryMutAct_9fa48("159") ? false : (stryCov_9fa48("159"), true);
            const move = game.move(stryMutAct_9fa48("160") ? {} : (stryCov_9fa48("160"), {
              from: source,
              to: backSq
            }));
            if (stryMutAct_9fa48("162") ? false : stryMutAct_9fa48("161") ? true : (stryCov_9fa48("161", "162"), move)) {
              if (stryMutAct_9fa48("163")) {
                {}
              } else {
                stryCov_9fa48("163");
                executeMove(move as MoveObject);
                return stryMutAct_9fa48("164") ? true : (stryCov_9fa48("164"), false);
              }
            }
            return stryMutAct_9fa48("165") ? false : (stryCov_9fa48("165"), true);
          }
        }
      }
    }
    return stryMutAct_9fa48("166") ? false : (stryCov_9fa48("166"), true);
  }
}
export function rectifyIllegalMoves(source: string, target: string, pieceType: string, game: GameAdapter, executeMove: (move: MoveObject) => void): boolean {
  if (stryMutAct_9fa48("167")) {
    {}
  } else {
    stryCov_9fa48("167");
    const pt = stryMutAct_9fa48("168") ? pieceType.toUpperCase() : (stryCov_9fa48("168"), pieceType.toLowerCase());
    if (stryMutAct_9fa48("171") ? pt === 'k' && pt === 'n' : stryMutAct_9fa48("170") ? false : stryMutAct_9fa48("169") ? true : (stryCov_9fa48("169", "170", "171"), (stryMutAct_9fa48("173") ? pt !== 'k' : stryMutAct_9fa48("172") ? false : (stryCov_9fa48("172", "173"), pt === (stryMutAct_9fa48("174") ? "" : (stryCov_9fa48("174"), 'k')))) || (stryMutAct_9fa48("176") ? pt !== 'n' : stryMutAct_9fa48("175") ? false : (stryCov_9fa48("175", "176"), pt === (stryMutAct_9fa48("177") ? "" : (stryCov_9fa48("177"), 'n')))))) {
      if (stryMutAct_9fa48("178")) {
        {}
      } else {
        stryCov_9fa48("178");
        // Stryker equivalent: string literal mutation (warn message → '') does not affect return value.
        /* Stryker disable next-line StringLiteral -- message content irrelevant to return value */
        console.warn(`rectifyIllegalMoves: anomalous piece type '${pieceType}' at ${source}`);
        return stryMutAct_9fa48("180") ? false : (stryCov_9fa48("180"), true);
      }
    }
    if (stryMutAct_9fa48("183") ? pt !== 'p' : stryMutAct_9fa48("182") ? false : stryMutAct_9fa48("181") ? true : (stryCov_9fa48("181", "182", "183"), pt === (stryMutAct_9fa48("184") ? "" : (stryCov_9fa48("184"), 'p')))) {
      if (stryMutAct_9fa48("185")) {
        {}
      } else {
        stryCov_9fa48("185");
        return relaxIllegalPawnMove(source, target, game, executeMove);
      }
    }
    const sourceIdx = squareToGridIndex(source);
    const targetIdx = squareToGridIndex(target);
    const rowDiff = stryMutAct_9fa48("186") ? targetIdx[0] + sourceIdx[0] : (stryCov_9fa48("186"), targetIdx[0] - sourceIdx[0]);
    const colDiff = stryMutAct_9fa48("187") ? targetIdx[1] + sourceIdx[1] : (stryCov_9fa48("187"), targetIdx[1] - sourceIdx[1]);
    if (stryMutAct_9fa48("190") ? pt !== 'r' : stryMutAct_9fa48("189") ? false : stryMutAct_9fa48("188") ? true : (stryCov_9fa48("188", "189", "190"), pt === (stryMutAct_9fa48("191") ? "" : (stryCov_9fa48("191"), 'r')))) {
      if (stryMutAct_9fa48("192")) {
        {}
      } else {
        stryCov_9fa48("192");
        if (stryMutAct_9fa48("195") ? rowDiff !== 0 : stryMutAct_9fa48("194") ? false : stryMutAct_9fa48("193") ? true : (stryCov_9fa48("193", "194", "195"), rowDiff === 0)) {
          if (stryMutAct_9fa48("196")) {
            {}
          } else {
            stryCov_9fa48("196");
            return relaxIllegalHorizontalMove(source, target, game, executeMove);
          }
        }
        if (stryMutAct_9fa48("199") ? colDiff !== 0 : stryMutAct_9fa48("198") ? false : stryMutAct_9fa48("197") ? true : (stryCov_9fa48("197", "198", "199"), colDiff === 0)) {
          if (stryMutAct_9fa48("200")) {
            {}
          } else {
            stryCov_9fa48("200");
            return relaxIllegalVerticalMove(source, target, game, executeMove);
          }
        }
        // Stryker equivalent: string literal mutation (error message → '') does not affect return value.
        /* Stryker disable next-line StringLiteral -- message content irrelevant to return value */
        console.error(`rectifyIllegalMoves: rook move ${source}→${target} is neither horizontal nor vertical`);
        return stryMutAct_9fa48("202") ? false : (stryCov_9fa48("202"), true);
      }
    }
    if (stryMutAct_9fa48("205") ? pt !== 'b' : stryMutAct_9fa48("204") ? false : stryMutAct_9fa48("203") ? true : (stryCov_9fa48("203", "204", "205"), pt === (stryMutAct_9fa48("206") ? "" : (stryCov_9fa48("206"), 'b')))) {
      if (stryMutAct_9fa48("207")) {
        {}
      } else {
        stryCov_9fa48("207");
        const direction = diagonalDirection(rowDiff, colDiff);
        return relaxIllegalDiagonalMove(source, target, direction, game, executeMove);
      }
    }
    if (stryMutAct_9fa48("210") ? pt !== 'q' : stryMutAct_9fa48("209") ? false : stryMutAct_9fa48("208") ? true : (stryCov_9fa48("208", "209", "210"), pt === (stryMutAct_9fa48("211") ? "" : (stryCov_9fa48("211"), 'q')))) {
      if (stryMutAct_9fa48("212")) {
        {}
      } else {
        stryCov_9fa48("212");
        if (stryMutAct_9fa48("215") ? rowDiff !== 0 : stryMutAct_9fa48("214") ? false : stryMutAct_9fa48("213") ? true : (stryCov_9fa48("213", "214", "215"), rowDiff === 0)) {
          if (stryMutAct_9fa48("216")) {
            {}
          } else {
            stryCov_9fa48("216");
            return relaxIllegalHorizontalMove(source, target, game, executeMove);
          }
        }
        if (stryMutAct_9fa48("219") ? colDiff !== 0 : stryMutAct_9fa48("218") ? false : stryMutAct_9fa48("217") ? true : (stryCov_9fa48("217", "218", "219"), colDiff === 0)) {
          if (stryMutAct_9fa48("220")) {
            {}
          } else {
            stryCov_9fa48("220");
            return relaxIllegalVerticalMove(source, target, game, executeMove);
          }
        }
        const direction = diagonalDirection(rowDiff, colDiff);
        return relaxIllegalDiagonalMove(source, target, direction, game, executeMove);
      }
    }

    // Stryker equivalent: string literal mutation (warn message → '') does not affect return value.
    /* Stryker disable next-line StringLiteral -- message content irrelevant to return value */
    console.warn(`rectifyIllegalMoves: unhandled piece type '${pieceType}'`);
    return stryMutAct_9fa48("222") ? false : (stryCov_9fa48("222"), true);
  }
}
function diagonalDirection(rowDiff: number, colDiff: number): DiagonalDirection {
  if (stryMutAct_9fa48("223")) {
    {}
  } else {
    stryCov_9fa48("223");
    if (stryMutAct_9fa48("226") ? rowDiff < 0 || colDiff < 0 : stryMutAct_9fa48("225") ? false : stryMutAct_9fa48("224") ? true : (stryCov_9fa48("224", "225", "226"), (stryMutAct_9fa48("229") ? rowDiff >= 0 : stryMutAct_9fa48("228") ? rowDiff <= 0 : stryMutAct_9fa48("227") ? true : (stryCov_9fa48("227", "228", "229"), rowDiff < 0)) && (stryMutAct_9fa48("232") ? colDiff >= 0 : stryMutAct_9fa48("231") ? colDiff <= 0 : stryMutAct_9fa48("230") ? true : (stryCov_9fa48("230", "231", "232"), colDiff < 0)))) return stryMutAct_9fa48("233") ? "" : (stryCov_9fa48("233"), 'ul');
    if (stryMutAct_9fa48("236") ? rowDiff < 0 || colDiff > 0 : stryMutAct_9fa48("235") ? false : stryMutAct_9fa48("234") ? true : (stryCov_9fa48("234", "235", "236"), (stryMutAct_9fa48("239") ? rowDiff >= 0 : stryMutAct_9fa48("238") ? rowDiff <= 0 : stryMutAct_9fa48("237") ? true : (stryCov_9fa48("237", "238", "239"), rowDiff < 0)) && (stryMutAct_9fa48("242") ? colDiff <= 0 : stryMutAct_9fa48("241") ? colDiff >= 0 : stryMutAct_9fa48("240") ? true : (stryCov_9fa48("240", "241", "242"), colDiff > 0)))) return stryMutAct_9fa48("243") ? "" : (stryCov_9fa48("243"), 'ur');
    if (stryMutAct_9fa48("246") ? rowDiff > 0 || colDiff > 0 : stryMutAct_9fa48("245") ? false : stryMutAct_9fa48("244") ? true : (stryCov_9fa48("244", "245", "246"), (stryMutAct_9fa48("249") ? rowDiff <= 0 : stryMutAct_9fa48("248") ? rowDiff >= 0 : stryMutAct_9fa48("247") ? true : (stryCov_9fa48("247", "248", "249"), rowDiff > 0)) && (stryMutAct_9fa48("252") ? colDiff <= 0 : stryMutAct_9fa48("251") ? colDiff >= 0 : stryMutAct_9fa48("250") ? true : (stryCov_9fa48("250", "251", "252"), colDiff > 0)))) return stryMutAct_9fa48("253") ? "" : (stryCov_9fa48("253"), 'dr');
    return stryMutAct_9fa48("254") ? "" : (stryCov_9fa48("254"), 'dl');
  }
}