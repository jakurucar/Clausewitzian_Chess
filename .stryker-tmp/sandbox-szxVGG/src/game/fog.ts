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
import { Chess, Move } from 'chess.js';
import { PieceCapabilities, getPieceCaps } from './piece-config';
export type { PieceCapabilities };
export { getPieceCaps };
export function fenToGrid(fen: string): string[][] {
  if (stryMutAct_9fa48("0")) {
    {}
  } else {
    stryCov_9fa48("0");
    const fenLines = fen.split(stryMutAct_9fa48("1") ? "" : (stryCov_9fa48("1"), ' '))[0].split(stryMutAct_9fa48("2") ? "" : (stryCov_9fa48("2"), '/'));
    if (stryMutAct_9fa48("5") ? fenLines.length === 8 : stryMutAct_9fa48("4") ? false : stryMutAct_9fa48("3") ? true : (stryCov_9fa48("3", "4", "5"), fenLines.length !== 8)) {
      if (stryMutAct_9fa48("6")) {
        {}
      } else {
        stryCov_9fa48("6");
        throw new Error(stryMutAct_9fa48("7") ? "" : (stryCov_9fa48("7"), 'Problem parsing FEN, not enough lines found.'));
      }
    }
    return fenLines.map(rank => {
      if (stryMutAct_9fa48("8")) {
        {}
      } else {
        stryCov_9fa48("8");
        const squares: string[] = stryMutAct_9fa48("9") ? ["Stryker was here"] : (stryCov_9fa48("9"), []);
        for (const ch of rank) {
          if (stryMutAct_9fa48("10")) {
            {}
          } else {
            stryCov_9fa48("10");
            const n = parseInt(ch, 10);
            if (stryMutAct_9fa48("12") ? false : stryMutAct_9fa48("11") ? true : (stryCov_9fa48("11", "12"), isNaN(n))) {
              if (stryMutAct_9fa48("13")) {
                {}
              } else {
                stryCov_9fa48("13");
                squares.push(ch);
              }
            } else {
              if (stryMutAct_9fa48("14")) {
                {}
              } else {
                stryCov_9fa48("14");
                for (let k = 0; stryMutAct_9fa48("17") ? k >= n : stryMutAct_9fa48("16") ? k <= n : stryMutAct_9fa48("15") ? false : (stryCov_9fa48("15", "16", "17"), k < n); stryMutAct_9fa48("18") ? k-- : (stryCov_9fa48("18"), k++)) squares.push(stryMutAct_9fa48("19") ? "" : (stryCov_9fa48("19"), '-'));
              }
            }
          }
        }
        if (stryMutAct_9fa48("22") ? squares.length === 8 : stryMutAct_9fa48("21") ? false : stryMutAct_9fa48("20") ? true : (stryCov_9fa48("20", "21", "22"), squares.length !== 8)) {
          if (stryMutAct_9fa48("23")) {
            {}
          } else {
            stryCov_9fa48("23");
            throw new Error(stryMutAct_9fa48("24") ? "" : (stryCov_9fa48("24"), 'Problem parsing FEN, failed to translate numbers correctly.'));
          }
        }
        return squares;
      }
    });
  }
}
export function gridToFenPos(grid: string[][]): string {
  if (stryMutAct_9fa48("25")) {
    {}
  } else {
    stryCov_9fa48("25");
    if (stryMutAct_9fa48("28") ? grid.length !== 8 && grid[0].length !== 8 : stryMutAct_9fa48("27") ? false : stryMutAct_9fa48("26") ? true : (stryCov_9fa48("26", "27", "28"), (stryMutAct_9fa48("30") ? grid.length === 8 : stryMutAct_9fa48("29") ? false : (stryCov_9fa48("29", "30"), grid.length !== 8)) || (stryMutAct_9fa48("32") ? grid[0].length === 8 : stryMutAct_9fa48("31") ? false : (stryCov_9fa48("31", "32"), grid[0].length !== 8)))) {
      if (stryMutAct_9fa48("33")) {
        {}
      } else {
        stryCov_9fa48("33");
        throw new Error(stryMutAct_9fa48("34") ? "" : (stryCov_9fa48("34"), 'Problem converting grid to fen, initial dim check on pos failed.'));
      }
    }
    return grid.map(rank => {
      if (stryMutAct_9fa48("35")) {
        {}
      } else {
        stryCov_9fa48("35");
        let result = stryMutAct_9fa48("36") ? "Stryker was here!" : (stryCov_9fa48("36"), '');
        let empty = 0;
        for (const sq of rank) {
          if (stryMutAct_9fa48("37")) {
            {}
          } else {
            stryCov_9fa48("37");
            if (stryMutAct_9fa48("40") ? sq !== '-' : stryMutAct_9fa48("39") ? false : stryMutAct_9fa48("38") ? true : (stryCov_9fa48("38", "39", "40"), sq === (stryMutAct_9fa48("41") ? "" : (stryCov_9fa48("41"), '-')))) {
              if (stryMutAct_9fa48("42")) {
                {}
              } else {
                stryCov_9fa48("42");
                stryMutAct_9fa48("43") ? empty-- : (stryCov_9fa48("43"), empty++);
              }
            } else {
              if (stryMutAct_9fa48("44")) {
                {}
              } else {
                stryCov_9fa48("44");
                if (stryMutAct_9fa48("48") ? empty <= 0 : stryMutAct_9fa48("47") ? empty >= 0 : stryMutAct_9fa48("46") ? false : stryMutAct_9fa48("45") ? true : (stryCov_9fa48("45", "46", "47", "48"), empty > 0)) {
                  if (stryMutAct_9fa48("49")) {
                    {}
                  } else {
                    stryCov_9fa48("49");
                    stryMutAct_9fa48("50") ? result -= empty.toString() : (stryCov_9fa48("50"), result += empty.toString());
                    empty = 0;
                  }
                }
                stryMutAct_9fa48("51") ? result -= sq : (stryCov_9fa48("51"), result += sq);
              }
            }
          }
        }
        if (stryMutAct_9fa48("55") ? empty <= 0 : stryMutAct_9fa48("54") ? empty >= 0 : stryMutAct_9fa48("53") ? false : stryMutAct_9fa48("52") ? true : (stryCov_9fa48("52", "53", "54", "55"), empty > 0)) stryMutAct_9fa48("56") ? result -= empty.toString() : (stryCov_9fa48("56"), result += empty.toString());
        return result;
      }
    }).join(stryMutAct_9fa48("57") ? "" : (stryCov_9fa48("57"), '/'));
  }
}
export function updateFenPos(pos: string, originalFEN: string): string {
  if (stryMutAct_9fa48("58")) {
    {}
  } else {
    stryCov_9fa48("58");
    const fields = originalFEN.split(stryMutAct_9fa48("59") ? "" : (stryCov_9fa48("59"), ' '));
    fields[0] = pos;
    return fields.join(stryMutAct_9fa48("60") ? "" : (stryCov_9fa48("60"), ' '));
  }
}
export function gridIndexToSquare(i: number, j: number): string {
  if (stryMutAct_9fa48("61")) {
    {}
  } else {
    stryCov_9fa48("61");
    const indMap: Record<number, string> = stryMutAct_9fa48("62") ? {} : (stryCov_9fa48("62"), {
      1: stryMutAct_9fa48("63") ? "" : (stryCov_9fa48("63"), 'a'),
      2: stryMutAct_9fa48("64") ? "" : (stryCov_9fa48("64"), 'b'),
      3: stryMutAct_9fa48("65") ? "" : (stryCov_9fa48("65"), 'c'),
      4: stryMutAct_9fa48("66") ? "" : (stryCov_9fa48("66"), 'd'),
      5: stryMutAct_9fa48("67") ? "" : (stryCov_9fa48("67"), 'e'),
      6: stryMutAct_9fa48("68") ? "" : (stryCov_9fa48("68"), 'f'),
      7: stryMutAct_9fa48("69") ? "" : (stryCov_9fa48("69"), 'g'),
      8: stryMutAct_9fa48("70") ? "" : (stryCov_9fa48("70"), 'h')
    });
    const rank = (stryMutAct_9fa48("71") ? 8 + i : (stryCov_9fa48("71"), 8 - i)).toString();
    const file = indMap[stryMutAct_9fa48("72") ? j - 1 : (stryCov_9fa48("72"), j + 1)];
    return stryMutAct_9fa48("73") ? file - rank : (stryCov_9fa48("73"), file + rank);
  }
}
export function squareToGridIndex(sq: string): [number, number] {
  if (stryMutAct_9fa48("74")) {
    {}
  } else {
    stryCov_9fa48("74");
    const fileMap: Record<string, number> = stryMutAct_9fa48("75") ? {} : (stryCov_9fa48("75"), {
      a: 1,
      b: 2,
      c: 3,
      d: 4,
      e: 5,
      f: 6,
      g: 7,
      h: 8
    });
    const col = stryMutAct_9fa48("76") ? fileMap[sq[0]] + 1 : (stryCov_9fa48("76"), fileMap[sq[0]] - 1);
    const row = stryMutAct_9fa48("77") ? 8 + parseInt(sq[1]) : (stryCov_9fa48("77"), 8 - parseInt(sq[1]));
    return stryMutAct_9fa48("78") ? [] : (stryCov_9fa48("78"), [row, col]);
  }
}
export function getMoves(fen: string, color: 'w' | 'b'): InstanceType<typeof Move>[] {
  if (stryMutAct_9fa48("79")) {
    {}
  } else {
    stryCov_9fa48("79");
    const fields = fen.split(stryMutAct_9fa48("80") ? "" : (stryCov_9fa48("80"), ' '));
    fields[1] = color;
    // castling disabled — custom setup means no guaranteed starting positions for king/rook
    fields[2] = stryMutAct_9fa48("81") ? "" : (stryCov_9fa48("81"), '-');
    fields[3] = stryMutAct_9fa48("82") ? "" : (stryCov_9fa48("82"), '-');
    fields[4] = stryMutAct_9fa48("83") ? "" : (stryCov_9fa48("83"), '0');
    const modifiedFen = fields.join(stryMutAct_9fa48("84") ? "" : (stryCov_9fa48("84"), ' '));
    try {
      if (stryMutAct_9fa48("85")) {
        {}
      } else {
        stryCov_9fa48("85");
        const tempGame = new Chess(modifiedFen);
        const rawMoves: unknown[] = (tempGame as any)._moves(stryMutAct_9fa48("86") ? {} : (stryCov_9fa48("86"), {
          legal: stryMutAct_9fa48("87") ? true : (stryCov_9fa48("87"), false)
        }));
        return rawMoves.map(stryMutAct_9fa48("88") ? () => undefined : (stryCov_9fa48("88"), raw => new Move(tempGame, raw as any)));
      }
    } catch {
      if (stryMutAct_9fa48("89")) {
        {}
      } else {
        stryCov_9fa48("89");
        return stryMutAct_9fa48("90") ? ["Stryker was here"] : (stryCov_9fa48("90"), []);
      }
    }
  }
}
export function runRangeTest(grid: string[][], row: number, col: number, playerColor: 'white' | 'black', pieceCapabilities: PieceCapabilities): [boolean, number] {
  if (stryMutAct_9fa48("91")) {
    {}
  } else {
    stryCov_9fa48("91");
    let inRange = stryMutAct_9fa48("92") ? true : (stryCov_9fa48("92"), false);
    let maxJamming = 0;
    for (let x = 0; stryMutAct_9fa48("95") ? x >= 8 : stryMutAct_9fa48("94") ? x <= 8 : stryMutAct_9fa48("93") ? false : (stryCov_9fa48("93", "94", "95"), x < 8); stryMutAct_9fa48("96") ? x-- : (stryCov_9fa48("96"), x++)) {
      if (stryMutAct_9fa48("97")) {
        {}
      } else {
        stryCov_9fa48("97");
        for (let y = 0; stryMutAct_9fa48("100") ? y >= 8 : stryMutAct_9fa48("99") ? y <= 8 : stryMutAct_9fa48("98") ? false : (stryCov_9fa48("98", "99", "100"), y < 8); stryMutAct_9fa48("101") ? y-- : (stryCov_9fa48("101"), y++)) {
          if (stryMutAct_9fa48("102")) {
            {}
          } else {
            stryCov_9fa48("102");
            if (stryMutAct_9fa48("105") ? grid[x][y] !== '-' : stryMutAct_9fa48("104") ? false : stryMutAct_9fa48("103") ? true : (stryCov_9fa48("103", "104", "105"), grid[x][y] === (stryMutAct_9fa48("106") ? "" : (stryCov_9fa48("106"), '-')))) continue;
            const isFriendly = (stryMutAct_9fa48("109") ? playerColor !== 'white' : stryMutAct_9fa48("108") ? false : stryMutAct_9fa48("107") ? true : (stryCov_9fa48("107", "108", "109"), playerColor === (stryMutAct_9fa48("110") ? "" : (stryCov_9fa48("110"), 'white')))) ? stryMutAct_9fa48("113") ? grid[x][y] !== grid[x][y].toUpperCase() : stryMutAct_9fa48("112") ? false : stryMutAct_9fa48("111") ? true : (stryCov_9fa48("111", "112", "113"), grid[x][y] === (stryMutAct_9fa48("114") ? grid[x][y].toLowerCase() : (stryCov_9fa48("114"), grid[x][y].toUpperCase()))) : stryMutAct_9fa48("117") ? grid[x][y] !== grid[x][y].toLowerCase() : stryMutAct_9fa48("116") ? false : stryMutAct_9fa48("115") ? true : (stryCov_9fa48("115", "116", "117"), grid[x][y] === (stryMutAct_9fa48("118") ? grid[x][y].toUpperCase() : (stryCov_9fa48("118"), grid[x][y].toLowerCase())));
            if (stryMutAct_9fa48("121") ? false : stryMutAct_9fa48("120") ? true : stryMutAct_9fa48("119") ? isFriendly : (stryCov_9fa48("119", "120", "121"), !isFriendly)) continue;
            const xDist = Math.abs(stryMutAct_9fa48("122") ? x + row : (stryCov_9fa48("122"), x - row));
            const yDist = Math.abs(stryMutAct_9fa48("123") ? y + col : (stryCov_9fa48("123"), y - col));
            const caps = getPieceCaps(grid[x][y], pieceCapabilities);

            // Chebyshev distance — square visibility, not circular
            if (stryMutAct_9fa48("126") ? xDist <= caps.viewRange || yDist <= caps.viewRange : stryMutAct_9fa48("125") ? false : stryMutAct_9fa48("124") ? true : (stryCov_9fa48("124", "125", "126"), (stryMutAct_9fa48("129") ? xDist > caps.viewRange : stryMutAct_9fa48("128") ? xDist < caps.viewRange : stryMutAct_9fa48("127") ? true : (stryCov_9fa48("127", "128", "129"), xDist <= caps.viewRange)) && (stryMutAct_9fa48("132") ? yDist > caps.viewRange : stryMutAct_9fa48("131") ? yDist < caps.viewRange : stryMutAct_9fa48("130") ? true : (stryCov_9fa48("130", "131", "132"), yDist <= caps.viewRange)))) {
              if (stryMutAct_9fa48("133")) {
                {}
              } else {
                stryCov_9fa48("133");
                inRange = stryMutAct_9fa48("134") ? false : (stryCov_9fa48("134"), true);
                // Stryker equivalent: equal jammingValues produce same maxJamming either way
                if (stryMutAct_9fa48("138") ? caps.jammingValue <= maxJamming : stryMutAct_9fa48("137") ? caps.jammingValue >= maxJamming : stryMutAct_9fa48("136") ? false : stryMutAct_9fa48("135") ? true : (stryCov_9fa48("135", "136", "137", "138"), caps.jammingValue > maxJamming)) maxJamming = caps.jammingValue;
              }
            }
          }
        }
      }
    }
    return stryMutAct_9fa48("139") ? [] : (stryCov_9fa48("139"), [inRange, maxJamming]);
  }
}

// isThreatening: returns true if the opponent piece at currSquare has a capture move whose
// TARGET (a friendly piece) has showThreatening=true — i.e., the friendly piece opts in to
// revealing its attacker. The attacker is made visible because of the target's capability, not its own.
export function isThreatening(theirMoves: InstanceType<typeof Move>[], currSquare: string, pieceCapabilities: PieceCapabilities, game: {
  get(sq: string): {
    type: string;
    color: string;
  } | null | undefined;
}): boolean {
  if (stryMutAct_9fa48("140")) {
    {}
  } else {
    stryCov_9fa48("140");
    for (const m of theirMoves) {
      if (stryMutAct_9fa48("141")) {
        {}
      } else {
        stryCov_9fa48("141");
        // Stryker equivalent: non-capture moves target empty squares; game.get(m.to) returns null,
        // so the attackedPiece guard makes the if(true) mutation produce identical results
        if (stryMutAct_9fa48("144") ? m.flags.includes('c') && m.flags.includes('e') : stryMutAct_9fa48("143") ? false : stryMutAct_9fa48("142") ? true : (stryCov_9fa48("142", "143", "144"), m.flags.includes(stryMutAct_9fa48("145") ? "" : (stryCov_9fa48("145"), 'c')) || m.flags.includes(stryMutAct_9fa48("146") ? "" : (stryCov_9fa48("146"), 'e')))) {
          if (stryMutAct_9fa48("147")) {
            {}
          } else {
            stryCov_9fa48("147");
            if (stryMutAct_9fa48("150") ? m.from !== currSquare : stryMutAct_9fa48("149") ? false : stryMutAct_9fa48("148") ? true : (stryCov_9fa48("148", "149", "150"), m.from === currSquare)) {
              if (stryMutAct_9fa48("151")) {
                {}
              } else {
                stryCov_9fa48("151");
                const attackedPiece = game.get(m.to);
                if (stryMutAct_9fa48("153") ? false : stryMutAct_9fa48("152") ? true : (stryCov_9fa48("152", "153"), attackedPiece)) {
                  if (stryMutAct_9fa48("154")) {
                    {}
                  } else {
                    stryCov_9fa48("154");
                    const apKey = (stryMutAct_9fa48("157") ? attackedPiece.color !== 'w' : stryMutAct_9fa48("156") ? false : stryMutAct_9fa48("155") ? true : (stryCov_9fa48("155", "156", "157"), attackedPiece.color === (stryMutAct_9fa48("158") ? "" : (stryCov_9fa48("158"), 'w')))) ? stryMutAct_9fa48("159") ? attackedPiece.type.toLowerCase() : (stryCov_9fa48("159"), attackedPiece.type.toUpperCase()) : stryMutAct_9fa48("160") ? attackedPiece.type.toUpperCase() : (stryCov_9fa48("160"), attackedPiece.type.toLowerCase());
                    const apCaps = getPieceCaps(apKey, pieceCapabilities);
                    if (stryMutAct_9fa48("162") ? false : stryMutAct_9fa48("161") ? true : (stryCov_9fa48("161", "162"), apCaps.showThreatening)) return stryMutAct_9fa48("163") ? false : (stryCov_9fa48("163"), true);
                  }
                }
              }
            }
          }
        }
      }
    }
    return stryMutAct_9fa48("164") ? true : (stryCov_9fa48("164"), false);
  }
}
export function isThreatened(myMoves: InstanceType<typeof Move>[], currSquare: string, pieceCapabilities: PieceCapabilities, game: {
  get(sq: string): {
    type: string;
    color: string;
  } | null | undefined;
}): boolean {
  if (stryMutAct_9fa48("165")) {
    {}
  } else {
    stryCov_9fa48("165");
    for (const m of myMoves) {
      if (stryMutAct_9fa48("166")) {
        {}
      } else {
        stryCov_9fa48("166");
        // Stryker equivalent: non-capture moves target empty squares; game.get(m.from) returns a
        // friendly piece but m.to would not match currSquare (an occupied opponent square) for quiet moves
        if (stryMutAct_9fa48("169") ? m.flags.includes('c') && m.flags.includes('e') : stryMutAct_9fa48("168") ? false : stryMutAct_9fa48("167") ? true : (stryCov_9fa48("167", "168", "169"), m.flags.includes(stryMutAct_9fa48("170") ? "" : (stryCov_9fa48("170"), 'c')) || m.flags.includes(stryMutAct_9fa48("171") ? "" : (stryCov_9fa48("171"), 'e')))) {
          if (stryMutAct_9fa48("172")) {
            {}
          } else {
            stryCov_9fa48("172");
            if (stryMutAct_9fa48("175") ? m.to !== currSquare : stryMutAct_9fa48("174") ? false : stryMutAct_9fa48("173") ? true : (stryCov_9fa48("173", "174", "175"), m.to === currSquare)) {
              if (stryMutAct_9fa48("176")) {
                {}
              } else {
                stryCov_9fa48("176");
                const attackingPiece = game.get(m.from);
                if (stryMutAct_9fa48("178") ? false : stryMutAct_9fa48("177") ? true : (stryCov_9fa48("177", "178"), attackingPiece)) {
                  if (stryMutAct_9fa48("179")) {
                    {}
                  } else {
                    stryCov_9fa48("179");
                    const agKey = (stryMutAct_9fa48("182") ? attackingPiece.color !== 'w' : stryMutAct_9fa48("181") ? false : stryMutAct_9fa48("180") ? true : (stryCov_9fa48("180", "181", "182"), attackingPiece.color === (stryMutAct_9fa48("183") ? "" : (stryCov_9fa48("183"), 'w')))) ? stryMutAct_9fa48("184") ? attackingPiece.type.toLowerCase() : (stryCov_9fa48("184"), attackingPiece.type.toUpperCase()) : stryMutAct_9fa48("185") ? attackingPiece.type.toUpperCase() : (stryCov_9fa48("185"), attackingPiece.type.toLowerCase());
                    const agCaps = getPieceCaps(agKey, pieceCapabilities);
                    if (stryMutAct_9fa48("187") ? false : stryMutAct_9fa48("186") ? true : (stryCov_9fa48("186", "187"), agCaps.showThreatened)) return stryMutAct_9fa48("188") ? false : (stryCov_9fa48("188"), true);
                  }
                }
              }
            }
          }
        }
      }
    }
    return stryMutAct_9fa48("189") ? true : (stryCov_9fa48("189"), false);
  }
}
export function getVisibleGrid(grid: string[][], playerColor: 'white' | 'black', pieceCapabilities: PieceCapabilities, fen: string): string[][] {
  if (stryMutAct_9fa48("190")) {
    {}
  } else {
    stryCov_9fa48("190");
    const vGrid: string[][] = grid.map(stryMutAct_9fa48("191") ? () => undefined : (stryCov_9fa48("191"), rank => stryMutAct_9fa48("192") ? [] : (stryCov_9fa48("192"), [...rank])));
    const myColor = playerColor[0].toLowerCase() as 'w' | 'b';
    const theirColor = (stryMutAct_9fa48("195") ? myColor !== 'w' : stryMutAct_9fa48("194") ? false : stryMutAct_9fa48("193") ? true : (stryCov_9fa48("193", "194", "195"), myColor === (stryMutAct_9fa48("196") ? "" : (stryCov_9fa48("196"), 'w')))) ? stryMutAct_9fa48("197") ? "" : (stryCov_9fa48("197"), 'b') : stryMutAct_9fa48("198") ? "" : (stryCov_9fa48("198"), 'w');
    const allMyMoves = getMoves(fen, myColor);
    const allTheirMoves = getMoves(fen, theirColor);
    let tempGame: {
      get(sq: string): {
        type: string;
        color: string;
      } | null | undefined;
    };
    try {
      if (stryMutAct_9fa48("199")) {
        {}
      } else {
        stryCov_9fa48("199");
        tempGame = new Chess(fen);
      }
    } catch {
      if (stryMutAct_9fa48("200")) {
        {}
      } else {
        stryCov_9fa48("200");
        /* v8 ignore next */
        tempGame = stryMutAct_9fa48("201") ? {} : (stryCov_9fa48("201"), {
          get: () => undefined
        });
      }
    }
    for (let i = 0; stryMutAct_9fa48("204") ? i >= 8 : stryMutAct_9fa48("203") ? i <= 8 : stryMutAct_9fa48("202") ? false : (stryCov_9fa48("202", "203", "204"), i < 8); stryMutAct_9fa48("205") ? i-- : (stryCov_9fa48("205"), i++)) {
      if (stryMutAct_9fa48("206")) {
        {}
      } else {
        stryCov_9fa48("206");
        for (let j = 0; stryMutAct_9fa48("209") ? j >= 8 : stryMutAct_9fa48("208") ? j <= 8 : stryMutAct_9fa48("207") ? false : (stryCov_9fa48("207", "208", "209"), j < 8); stryMutAct_9fa48("210") ? j-- : (stryCov_9fa48("210"), j++)) {
          if (stryMutAct_9fa48("211")) {
            {}
          } else {
            stryCov_9fa48("211");
            if (stryMutAct_9fa48("214") ? grid[i][j] !== '-' : stryMutAct_9fa48("213") ? false : stryMutAct_9fa48("212") ? true : (stryCov_9fa48("212", "213", "214"), grid[i][j] === (stryMutAct_9fa48("215") ? "" : (stryCov_9fa48("215"), '-')))) continue;
            const isOwn = (stryMutAct_9fa48("218") ? playerColor !== 'white' : stryMutAct_9fa48("217") ? false : stryMutAct_9fa48("216") ? true : (stryCov_9fa48("216", "217", "218"), playerColor === (stryMutAct_9fa48("219") ? "" : (stryCov_9fa48("219"), 'white')))) ? stryMutAct_9fa48("222") ? grid[i][j] !== grid[i][j].toUpperCase() : stryMutAct_9fa48("221") ? false : stryMutAct_9fa48("220") ? true : (stryCov_9fa48("220", "221", "222"), grid[i][j] === (stryMutAct_9fa48("223") ? grid[i][j].toLowerCase() : (stryCov_9fa48("223"), grid[i][j].toUpperCase()))) : stryMutAct_9fa48("226") ? grid[i][j] !== grid[i][j].toLowerCase() : stryMutAct_9fa48("225") ? false : stryMutAct_9fa48("224") ? true : (stryCov_9fa48("224", "225", "226"), grid[i][j] === (stryMutAct_9fa48("227") ? grid[i][j].toUpperCase() : (stryCov_9fa48("227"), grid[i][j].toLowerCase())));
            if (stryMutAct_9fa48("229") ? false : stryMutAct_9fa48("228") ? true : (stryCov_9fa48("228", "229"), isOwn)) continue;
            const pCaps = getPieceCaps(grid[i][j], pieceCapabilities);
            const [inRange, maxJamming] = runRangeTest(grid, i, j, playerColor, pieceCapabilities);
            if (stryMutAct_9fa48("232") ? inRange || pCaps.sightStrength >= maxJamming : stryMutAct_9fa48("231") ? false : stryMutAct_9fa48("230") ? true : (stryCov_9fa48("230", "231", "232"), inRange && (stryMutAct_9fa48("235") ? pCaps.sightStrength < maxJamming : stryMutAct_9fa48("234") ? pCaps.sightStrength > maxJamming : stryMutAct_9fa48("233") ? true : (stryCov_9fa48("233", "234", "235"), pCaps.sightStrength >= maxJamming)))) continue;
            const currSquare = gridIndexToSquare(i, j);
            if (stryMutAct_9fa48("237") ? false : stryMutAct_9fa48("236") ? true : (stryCov_9fa48("236", "237"), isThreatening(allTheirMoves, currSquare, pieceCapabilities, tempGame))) continue;
            if (stryMutAct_9fa48("239") ? false : stryMutAct_9fa48("238") ? true : (stryCov_9fa48("238", "239"), isThreatened(allMyMoves, currSquare, pieceCapabilities, tempGame))) continue;
            vGrid[i][j] = stryMutAct_9fa48("240") ? "" : (stryCov_9fa48("240"), '-');
          }
        }
      }
    }
    return vGrid;
  }
}
export function getVisibleFEN(actualFEN: string, playerColor: 'white' | 'black', pieceCapabilities: PieceCapabilities): string {
  if (stryMutAct_9fa48("241")) {
    {}
  } else {
    stryCov_9fa48("241");
    const grid = fenToGrid(actualFEN);
    const vGrid = getVisibleGrid(grid, playerColor, pieceCapabilities, actualFEN);
    const visibleFENPos = gridToFenPos(vGrid);
    return updateFenPos(visibleFENPos, actualFEN);
  }
}