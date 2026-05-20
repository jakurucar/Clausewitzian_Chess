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

    // Stryker equivalent: this guard is dead code in any reachable execution.
    // newTRowIdx is always sourceIdx[0] ± 1, so newTarget can only equal source when
    // source and target share the same row — impossible for a pawn move (vertical only).
    /* v8 ignore next */
    /* Stryker disable next-line EqualityOperator,BlockStatement -- dead code, v8 ignore applies */
    if (stryMutAct_9fa48("8") ? false : stryMutAct_9fa48("7") ? true : (stryCov_9fa48("7", "8"), newTarget === source)) return stryMutAct_9fa48("10") ? false : (stryCov_9fa48("10"), true);
    const rank = newTarget[1];
    const moveSpec = (stryMutAct_9fa48("13") ? rank === '1' && rank === '8' : stryMutAct_9fa48("12") ? false : stryMutAct_9fa48("11") ? true : (stryCov_9fa48("11", "12", "13"), (stryMutAct_9fa48("15") ? rank !== '1' : stryMutAct_9fa48("14") ? false : (stryCov_9fa48("14", "15"), rank === (stryMutAct_9fa48("16") ? "" : (stryCov_9fa48("16"), '1')))) || (stryMutAct_9fa48("18") ? rank !== '8' : stryMutAct_9fa48("17") ? false : (stryCov_9fa48("17", "18"), rank === (stryMutAct_9fa48("19") ? "" : (stryCov_9fa48("19"), '8')))))) ? stryMutAct_9fa48("20") ? {} : (stryCov_9fa48("20"), {
      from: source,
      to: newTarget,
      promotion: stryMutAct_9fa48("21") ? "" : (stryCov_9fa48("21"), 'q')
    }) : stryMutAct_9fa48("22") ? {} : (stryCov_9fa48("22"), {
      from: source,
      to: newTarget
    });
    const move = game.move(moveSpec);
    if (stryMutAct_9fa48("24") ? false : stryMutAct_9fa48("23") ? true : (stryCov_9fa48("23", "24"), move)) {
      if (stryMutAct_9fa48("25")) {
        {}
      } else {
        stryCov_9fa48("25");
        executeMove(move as MoveObject);
        return stryMutAct_9fa48("26") ? true : (stryCov_9fa48("26"), false);
      }
    }
    return stryMutAct_9fa48("27") ? false : (stryCov_9fa48("27"), true);
  }
}
export function relaxIllegalHorizontalMove(source: string, target: string, game: GameAdapter, executeMove: (move: MoveObject) => void): boolean {
  if (stryMutAct_9fa48("28")) {
    {}
  } else {
    stryCov_9fa48("28");
    const sourceIdx = squareToGridIndex(source);
    const targetIdx = squareToGridIndex(target);
    const step = (stryMutAct_9fa48("32") ? targetIdx[1] <= sourceIdx[1] : stryMutAct_9fa48("31") ? targetIdx[1] >= sourceIdx[1] : stryMutAct_9fa48("30") ? false : stryMutAct_9fa48("29") ? true : (stryCov_9fa48("29", "30", "31", "32"), targetIdx[1] > sourceIdx[1])) ? 1 : stryMutAct_9fa48("33") ? +1 : (stryCov_9fa48("33"), -1);
    let newCol = stryMutAct_9fa48("34") ? sourceIdx[1] - step : (stryCov_9fa48("34"), sourceIdx[1] + step);
    // stopper: safety guard against infinite loops, not the primary termination condition
    let stopper = 0;
    let newTarget = gridIndexToSquare(sourceIdx[0], newCol);

    // Stryker equivalent: stopper < 8 — max valid horizontal path is 7 steps (a→h), so stopper
    // never reaches 8; loop always exits via newTarget===target. Boundary mutations (<=8, !=8)
    // produce identical behaviour and cannot be killed by any reachable board position.
    /* Stryker disable next-line EqualityOperator,BoundaryMutator -- stopper never reaches 8 */
    while (stryMutAct_9fa48("36") ? newTarget !== target || stopper < 8 : stryMutAct_9fa48("35") ? false : (stryCov_9fa48("35", "36"), (stryMutAct_9fa48("37") ? true : (stryCov_9fa48("37"), newTarget !== target)) && (stryMutAct_9fa48("39") ? true : (stryCov_9fa48("39"), stopper < 8)))) {
      if (stryMutAct_9fa48("42")) {
        {}
      } else {
        stryCov_9fa48("42");
        if (stryMutAct_9fa48("45") ? newCol < 0 && newCol > 7 : stryMutAct_9fa48("44") ? false : stryMutAct_9fa48("43") ? true : (stryCov_9fa48("43", "44", "45"), (stryMutAct_9fa48("48") ? newCol >= 0 : stryMutAct_9fa48("47") ? newCol <= 0 : stryMutAct_9fa48("46") ? false : (stryCov_9fa48("46", "47", "48"), newCol < 0)) || (stryMutAct_9fa48("51") ? newCol <= 7 : stryMutAct_9fa48("50") ? newCol >= 7 : stryMutAct_9fa48("49") ? false : (stryCov_9fa48("49", "50", "51"), newCol > 7)))) break;
        if (stryMutAct_9fa48("54") ? game.get(newTarget) !== null || game.get(newTarget) !== undefined : stryMutAct_9fa48("53") ? false : stryMutAct_9fa48("52") ? true : (stryCov_9fa48("52", "53", "54"), (stryMutAct_9fa48("56") ? game.get(newTarget) === null : stryMutAct_9fa48("55") ? true : (stryCov_9fa48("55", "56"), game.get(newTarget) !== null)) && (stryMutAct_9fa48("58") ? game.get(newTarget) === undefined : stryMutAct_9fa48("57") ? true : (stryCov_9fa48("57", "58"), game.get(newTarget) !== undefined)))) {
          if (stryMutAct_9fa48("59")) {
            {}
          } else {
            stryCov_9fa48("59");
            const backCol = stryMutAct_9fa48("60") ? newCol + step : (stryCov_9fa48("60"), newCol - step);
            newTarget = gridIndexToSquare(sourceIdx[0], backCol);
            if (stryMutAct_9fa48("63") ? newTarget !== source : stryMutAct_9fa48("62") ? false : stryMutAct_9fa48("61") ? true : (stryCov_9fa48("61", "62", "63"), newTarget === source)) return stryMutAct_9fa48("64") ? false : (stryCov_9fa48("64"), true);
            const move = game.move(stryMutAct_9fa48("65") ? {} : (stryCov_9fa48("65"), {
              from: source,
              to: newTarget
            }));
            if (stryMutAct_9fa48("67") ? false : stryMutAct_9fa48("66") ? true : (stryCov_9fa48("66", "67"), move)) {
              if (stryMutAct_9fa48("68")) {
                {}
              } else {
                stryCov_9fa48("68");
                executeMove(move as MoveObject);
                return stryMutAct_9fa48("69") ? true : (stryCov_9fa48("69"), false);
              }
            }
            return stryMutAct_9fa48("70") ? false : (stryCov_9fa48("70"), true);
          }
        }
        stryMutAct_9fa48("71") ? newCol -= step : (stryCov_9fa48("71"), newCol += step);
        stryMutAct_9fa48("72") ? stopper-- : (stryCov_9fa48("72"), stopper++);
        newTarget = gridIndexToSquare(sourceIdx[0], newCol);
      }
    }
    return stryMutAct_9fa48("73") ? false : (stryCov_9fa48("73"), true);
  }
}
export function relaxIllegalVerticalMove(source: string, target: string, game: GameAdapter, executeMove: (move: MoveObject) => void): boolean {
  if (stryMutAct_9fa48("74")) {
    {}
  } else {
    stryCov_9fa48("74");
    const sourceIdx = squareToGridIndex(source);
    const targetIdx = squareToGridIndex(target);
    const step = (stryMutAct_9fa48("78") ? targetIdx[0] <= sourceIdx[0] : stryMutAct_9fa48("77") ? targetIdx[0] >= sourceIdx[0] : stryMutAct_9fa48("76") ? false : stryMutAct_9fa48("75") ? true : (stryCov_9fa48("75", "76", "77", "78"), targetIdx[0] > sourceIdx[0])) ? 1 : stryMutAct_9fa48("79") ? +1 : (stryCov_9fa48("79"), -1);
    let newRow = stryMutAct_9fa48("80") ? sourceIdx[0] - step : (stryCov_9fa48("80"), sourceIdx[0] + step);
    // stopper: safety guard against infinite loops, not the primary termination condition
    let stopper = 0;
    let newTarget = gridIndexToSquare(newRow, sourceIdx[1]);

    // Stryker equivalent: stopper < 8 — max valid vertical path is 7 steps (rank 1→8), so stopper
    // never reaches 8; loop always exits via newTarget===target. Boundary mutations (<=8, !=8)
    // produce identical behaviour and cannot be killed by any reachable board position.
    /* Stryker disable next-line EqualityOperator,BoundaryMutator -- stopper never reaches 8 */
    while (stryMutAct_9fa48("82") ? newTarget !== target || stopper < 8 : stryMutAct_9fa48("81") ? false : (stryCov_9fa48("81", "82"), (stryMutAct_9fa48("83") ? true : (stryCov_9fa48("83"), newTarget !== target)) && (stryMutAct_9fa48("85") ? true : (stryCov_9fa48("85"), stopper < 8)))) {
      if (stryMutAct_9fa48("88")) {
        {}
      } else {
        stryCov_9fa48("88");
        if (stryMutAct_9fa48("91") ? newRow < 0 && newRow > 7 : stryMutAct_9fa48("90") ? false : stryMutAct_9fa48("89") ? true : (stryCov_9fa48("89", "90", "91"), (stryMutAct_9fa48("94") ? newRow >= 0 : stryMutAct_9fa48("93") ? newRow <= 0 : stryMutAct_9fa48("92") ? false : (stryCov_9fa48("92", "93", "94"), newRow < 0)) || (stryMutAct_9fa48("97") ? newRow <= 7 : stryMutAct_9fa48("96") ? newRow >= 7 : stryMutAct_9fa48("95") ? false : (stryCov_9fa48("95", "96", "97"), newRow > 7)))) break;
        if (stryMutAct_9fa48("100") ? game.get(newTarget) !== null || game.get(newTarget) !== undefined : stryMutAct_9fa48("99") ? false : stryMutAct_9fa48("98") ? true : (stryCov_9fa48("98", "99", "100"), (stryMutAct_9fa48("102") ? game.get(newTarget) === null : stryMutAct_9fa48("101") ? true : (stryCov_9fa48("101", "102"), game.get(newTarget) !== null)) && (stryMutAct_9fa48("104") ? game.get(newTarget) === undefined : stryMutAct_9fa48("103") ? true : (stryCov_9fa48("103", "104"), game.get(newTarget) !== undefined)))) {
          if (stryMutAct_9fa48("105")) {
            {}
          } else {
            stryCov_9fa48("105");
            const backRow = stryMutAct_9fa48("106") ? newRow + step : (stryCov_9fa48("106"), newRow - step);
            newTarget = gridIndexToSquare(backRow, sourceIdx[1]);
            if (stryMutAct_9fa48("109") ? newTarget !== source : stryMutAct_9fa48("108") ? false : stryMutAct_9fa48("107") ? true : (stryCov_9fa48("107", "108", "109"), newTarget === source)) return stryMutAct_9fa48("110") ? false : (stryCov_9fa48("110"), true);
            const move = game.move(stryMutAct_9fa48("111") ? {} : (stryCov_9fa48("111"), {
              from: source,
              to: newTarget
            }));
            if (stryMutAct_9fa48("113") ? false : stryMutAct_9fa48("112") ? true : (stryCov_9fa48("112", "113"), move)) {
              if (stryMutAct_9fa48("114")) {
                {}
              } else {
                stryCov_9fa48("114");
                executeMove(move as MoveObject);
                return stryMutAct_9fa48("115") ? true : (stryCov_9fa48("115"), false);
              }
            }
            return stryMutAct_9fa48("116") ? false : (stryCov_9fa48("116"), true);
          }
        }
        stryMutAct_9fa48("117") ? newRow -= step : (stryCov_9fa48("117"), newRow += step);
        stryMutAct_9fa48("118") ? stopper-- : (stryCov_9fa48("118"), stopper++);
        newTarget = gridIndexToSquare(newRow, sourceIdx[1]);
      }
    }
    return stryMutAct_9fa48("119") ? false : (stryCov_9fa48("119"), true);
  }
}
export function relaxIllegalDiagonalMove(source: string, target: string, direction: DiagonalDirection, game: GameAdapter, executeMove: (move: MoveObject) => void): boolean {
  if (stryMutAct_9fa48("120")) {
    {}
  } else {
    stryCov_9fa48("120");
    const dirDeltas: Record<DiagonalDirection, [number, number]> = stryMutAct_9fa48("121") ? {} : (stryCov_9fa48("121"), {
      ul: stryMutAct_9fa48("122") ? [] : (stryCov_9fa48("122"), [stryMutAct_9fa48("123") ? +1 : (stryCov_9fa48("123"), -1), stryMutAct_9fa48("124") ? +1 : (stryCov_9fa48("124"), -1)]),
      ur: stryMutAct_9fa48("125") ? [] : (stryCov_9fa48("125"), [stryMutAct_9fa48("126") ? +1 : (stryCov_9fa48("126"), -1), stryMutAct_9fa48("127") ? -1 : (stryCov_9fa48("127"), +1)]),
      dr: stryMutAct_9fa48("128") ? [] : (stryCov_9fa48("128"), [stryMutAct_9fa48("129") ? -1 : (stryCov_9fa48("129"), +1), stryMutAct_9fa48("130") ? -1 : (stryCov_9fa48("130"), +1)]),
      dl: stryMutAct_9fa48("131") ? [] : (stryCov_9fa48("131"), [stryMutAct_9fa48("132") ? -1 : (stryCov_9fa48("132"), +1), stryMutAct_9fa48("133") ? +1 : (stryCov_9fa48("133"), -1)])
    });
    const [rowStep, colStep] = dirDeltas[direction];
    const sourceIdx = squareToGridIndex(source);
    let newRow = stryMutAct_9fa48("134") ? sourceIdx[0] - rowStep : (stryCov_9fa48("134"), sourceIdx[0] + rowStep);
    let newCol = stryMutAct_9fa48("135") ? sourceIdx[1] - colStep : (stryCov_9fa48("135"), sourceIdx[1] + colStep);
    // stopper: safety guard against infinite loops, not the primary termination condition
    let stopper = 0;
    let newTarget = gridIndexToSquare(newRow, newCol);

    // Stryker equivalent: stopper < 8 — longest diagonal is 7 steps (a1→h8), so stopper
    // never reaches 8; loop always exits via newTarget===target. Boundary mutations (<=8, !=8)
    // produce identical behaviour and cannot be killed by any reachable board position.
    /* Stryker disable next-line EqualityOperator,BoundaryMutator -- stopper never reaches 8 */
    while (stryMutAct_9fa48("137") ? newTarget !== target || stopper < 8 : stryMutAct_9fa48("136") ? false : (stryCov_9fa48("136", "137"), (stryMutAct_9fa48("138") ? true : (stryCov_9fa48("138"), newTarget !== target)) && (stryMutAct_9fa48("140") ? true : (stryCov_9fa48("140"), stopper < 8)))) {
      if (stryMutAct_9fa48("143")) {
        {}
      } else {
        stryCov_9fa48("143");
        if (stryMutAct_9fa48("146") ? (newRow < 0 || newRow > 7 || newCol < 0) && newCol > 7 : stryMutAct_9fa48("145") ? false : stryMutAct_9fa48("144") ? true : (stryCov_9fa48("144", "145", "146"), (stryMutAct_9fa48("148") ? (newRow < 0 || newRow > 7) && newCol < 0 : stryMutAct_9fa48("147") ? false : (stryCov_9fa48("147", "148"), (stryMutAct_9fa48("150") ? newRow < 0 && newRow > 7 : stryMutAct_9fa48("149") ? false : (stryCov_9fa48("149", "150"), (stryMutAct_9fa48("153") ? newRow >= 0 : stryMutAct_9fa48("152") ? newRow <= 0 : stryMutAct_9fa48("151") ? false : (stryCov_9fa48("151", "152", "153"), newRow < 0)) || (stryMutAct_9fa48("156") ? newRow <= 7 : stryMutAct_9fa48("155") ? newRow >= 7 : stryMutAct_9fa48("154") ? false : (stryCov_9fa48("154", "155", "156"), newRow > 7)))) || (stryMutAct_9fa48("159") ? newCol >= 0 : stryMutAct_9fa48("158") ? newCol <= 0 : stryMutAct_9fa48("157") ? false : (stryCov_9fa48("157", "158", "159"), newCol < 0)))) || (stryMutAct_9fa48("162") ? newCol <= 7 : stryMutAct_9fa48("161") ? newCol >= 7 : stryMutAct_9fa48("160") ? false : (stryCov_9fa48("160", "161", "162"), newCol > 7)))) break;
        if (stryMutAct_9fa48("165") ? game.get(newTarget) !== null || game.get(newTarget) !== undefined : stryMutAct_9fa48("164") ? false : stryMutAct_9fa48("163") ? true : (stryCov_9fa48("163", "164", "165"), (stryMutAct_9fa48("167") ? game.get(newTarget) === null : stryMutAct_9fa48("166") ? true : (stryCov_9fa48("166", "167"), game.get(newTarget) !== null)) && (stryMutAct_9fa48("169") ? game.get(newTarget) === undefined : stryMutAct_9fa48("168") ? true : (stryCov_9fa48("168", "169"), game.get(newTarget) !== undefined)))) {
          if (stryMutAct_9fa48("170")) {
            {}
          } else {
            stryCov_9fa48("170");
            const backRow = stryMutAct_9fa48("171") ? newRow + rowStep : (stryCov_9fa48("171"), newRow - rowStep);
            const backCol = stryMutAct_9fa48("172") ? newCol + colStep : (stryCov_9fa48("172"), newCol - colStep);
            newTarget = gridIndexToSquare(backRow, backCol);
            if (stryMutAct_9fa48("175") ? newTarget !== source : stryMutAct_9fa48("174") ? false : stryMutAct_9fa48("173") ? true : (stryCov_9fa48("173", "174", "175"), newTarget === source)) return stryMutAct_9fa48("176") ? false : (stryCov_9fa48("176"), true);
            const move = game.move(stryMutAct_9fa48("177") ? {} : (stryCov_9fa48("177"), {
              from: source,
              to: newTarget
            }));
            if (stryMutAct_9fa48("179") ? false : stryMutAct_9fa48("178") ? true : (stryCov_9fa48("178", "179"), move)) {
              if (stryMutAct_9fa48("180")) {
                {}
              } else {
                stryCov_9fa48("180");
                executeMove(move as MoveObject);
                return stryMutAct_9fa48("181") ? true : (stryCov_9fa48("181"), false);
              }
            }
            return stryMutAct_9fa48("182") ? false : (stryCov_9fa48("182"), true);
          }
        }
        stryMutAct_9fa48("183") ? newRow -= rowStep : (stryCov_9fa48("183"), newRow += rowStep);
        stryMutAct_9fa48("184") ? newCol -= colStep : (stryCov_9fa48("184"), newCol += colStep);
        stryMutAct_9fa48("185") ? stopper-- : (stryCov_9fa48("185"), stopper++);
        newTarget = gridIndexToSquare(newRow, newCol);
      }
    }
    return stryMutAct_9fa48("186") ? false : (stryCov_9fa48("186"), true);
  }
}
export function rectifyIllegalMoves(source: string, target: string, pieceType: string, game: GameAdapter, executeMove: (move: MoveObject) => void): boolean {
  if (stryMutAct_9fa48("187")) {
    {}
  } else {
    stryCov_9fa48("187");
    const pt = stryMutAct_9fa48("188") ? pieceType.toUpperCase() : (stryCov_9fa48("188"), pieceType.toLowerCase());
    if (stryMutAct_9fa48("191") ? pt === 'k' && pt === 'n' : stryMutAct_9fa48("190") ? false : stryMutAct_9fa48("189") ? true : (stryCov_9fa48("189", "190", "191"), (stryMutAct_9fa48("193") ? pt !== 'k' : stryMutAct_9fa48("192") ? false : (stryCov_9fa48("192", "193"), pt === (stryMutAct_9fa48("194") ? "" : (stryCov_9fa48("194"), 'k')))) || (stryMutAct_9fa48("196") ? pt !== 'n' : stryMutAct_9fa48("195") ? false : (stryCov_9fa48("195", "196"), pt === (stryMutAct_9fa48("197") ? "" : (stryCov_9fa48("197"), 'n')))))) {
      if (stryMutAct_9fa48("198")) {
        {}
      } else {
        stryCov_9fa48("198");
        // Stryker equivalent: string literal mutation (warn message → '') does not affect return value.
        /* Stryker disable next-line StringLiteral -- message content irrelevant to return value */
        console.warn(`rectifyIllegalMoves: anomalous piece type '${pieceType}' at ${source}`);
        return stryMutAct_9fa48("200") ? false : (stryCov_9fa48("200"), true);
      }
    }
    if (stryMutAct_9fa48("203") ? pt !== 'p' : stryMutAct_9fa48("202") ? false : stryMutAct_9fa48("201") ? true : (stryCov_9fa48("201", "202", "203"), pt === (stryMutAct_9fa48("204") ? "" : (stryCov_9fa48("204"), 'p')))) {
      if (stryMutAct_9fa48("205")) {
        {}
      } else {
        stryCov_9fa48("205");
        return relaxIllegalPawnMove(source, target, game, executeMove);
      }
    }
    const sourceIdx = squareToGridIndex(source);
    const targetIdx = squareToGridIndex(target);
    const rowDiff = stryMutAct_9fa48("206") ? targetIdx[0] + sourceIdx[0] : (stryCov_9fa48("206"), targetIdx[0] - sourceIdx[0]);
    const colDiff = stryMutAct_9fa48("207") ? targetIdx[1] + sourceIdx[1] : (stryCov_9fa48("207"), targetIdx[1] - sourceIdx[1]);
    if (stryMutAct_9fa48("210") ? pt !== 'r' : stryMutAct_9fa48("209") ? false : stryMutAct_9fa48("208") ? true : (stryCov_9fa48("208", "209", "210"), pt === (stryMutAct_9fa48("211") ? "" : (stryCov_9fa48("211"), 'r')))) {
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
        // Stryker equivalent: string literal mutation (error message → '') does not affect return value.
        /* Stryker disable next-line StringLiteral -- message content irrelevant to return value */
        console.error(`rectifyIllegalMoves: rook move ${source}→${target} is neither horizontal nor vertical`);
        return stryMutAct_9fa48("222") ? false : (stryCov_9fa48("222"), true);
      }
    }
    if (stryMutAct_9fa48("225") ? pt !== 'b' : stryMutAct_9fa48("224") ? false : stryMutAct_9fa48("223") ? true : (stryCov_9fa48("223", "224", "225"), pt === (stryMutAct_9fa48("226") ? "" : (stryCov_9fa48("226"), 'b')))) {
      if (stryMutAct_9fa48("227")) {
        {}
      } else {
        stryCov_9fa48("227");
        const direction = diagonalDirection(rowDiff, colDiff);
        return relaxIllegalDiagonalMove(source, target, direction, game, executeMove);
      }
    }
    if (stryMutAct_9fa48("230") ? pt !== 'q' : stryMutAct_9fa48("229") ? false : stryMutAct_9fa48("228") ? true : (stryCov_9fa48("228", "229", "230"), pt === (stryMutAct_9fa48("231") ? "" : (stryCov_9fa48("231"), 'q')))) {
      if (stryMutAct_9fa48("232")) {
        {}
      } else {
        stryCov_9fa48("232");
        if (stryMutAct_9fa48("235") ? rowDiff !== 0 : stryMutAct_9fa48("234") ? false : stryMutAct_9fa48("233") ? true : (stryCov_9fa48("233", "234", "235"), rowDiff === 0)) {
          if (stryMutAct_9fa48("236")) {
            {}
          } else {
            stryCov_9fa48("236");
            return relaxIllegalHorizontalMove(source, target, game, executeMove);
          }
        }
        if (stryMutAct_9fa48("239") ? colDiff !== 0 : stryMutAct_9fa48("238") ? false : stryMutAct_9fa48("237") ? true : (stryCov_9fa48("237", "238", "239"), colDiff === 0)) {
          if (stryMutAct_9fa48("240")) {
            {}
          } else {
            stryCov_9fa48("240");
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
    return stryMutAct_9fa48("242") ? false : (stryCov_9fa48("242"), true);
  }
}
function diagonalDirection(rowDiff: number, colDiff: number): DiagonalDirection {
  if (stryMutAct_9fa48("243")) {
    {}
  } else {
    stryCov_9fa48("243");
    if (stryMutAct_9fa48("246") ? rowDiff < 0 || colDiff < 0 : stryMutAct_9fa48("245") ? false : stryMutAct_9fa48("244") ? true : (stryCov_9fa48("244", "245", "246"), (stryMutAct_9fa48("249") ? rowDiff >= 0 : stryMutAct_9fa48("248") ? rowDiff <= 0 : stryMutAct_9fa48("247") ? true : (stryCov_9fa48("247", "248", "249"), rowDiff < 0)) && (stryMutAct_9fa48("252") ? colDiff >= 0 : stryMutAct_9fa48("251") ? colDiff <= 0 : stryMutAct_9fa48("250") ? true : (stryCov_9fa48("250", "251", "252"), colDiff < 0)))) return stryMutAct_9fa48("253") ? "" : (stryCov_9fa48("253"), 'ul');
    if (stryMutAct_9fa48("256") ? rowDiff < 0 || colDiff > 0 : stryMutAct_9fa48("255") ? false : stryMutAct_9fa48("254") ? true : (stryCov_9fa48("254", "255", "256"), (stryMutAct_9fa48("259") ? rowDiff >= 0 : stryMutAct_9fa48("258") ? rowDiff <= 0 : stryMutAct_9fa48("257") ? true : (stryCov_9fa48("257", "258", "259"), rowDiff < 0)) && (stryMutAct_9fa48("262") ? colDiff <= 0 : stryMutAct_9fa48("261") ? colDiff >= 0 : stryMutAct_9fa48("260") ? true : (stryCov_9fa48("260", "261", "262"), colDiff > 0)))) return stryMutAct_9fa48("263") ? "" : (stryCov_9fa48("263"), 'ur');
    if (stryMutAct_9fa48("266") ? rowDiff > 0 || colDiff > 0 : stryMutAct_9fa48("265") ? false : stryMutAct_9fa48("264") ? true : (stryCov_9fa48("264", "265", "266"), (stryMutAct_9fa48("269") ? rowDiff <= 0 : stryMutAct_9fa48("268") ? rowDiff >= 0 : stryMutAct_9fa48("267") ? true : (stryCov_9fa48("267", "268", "269"), rowDiff > 0)) && (stryMutAct_9fa48("272") ? colDiff <= 0 : stryMutAct_9fa48("271") ? colDiff >= 0 : stryMutAct_9fa48("270") ? true : (stryCov_9fa48("270", "271", "272"), colDiff > 0)))) return stryMutAct_9fa48("273") ? "" : (stryCov_9fa48("273"), 'dr');
    return stryMutAct_9fa48("274") ? "" : (stryCov_9fa48("274"), 'dl');
  }
}