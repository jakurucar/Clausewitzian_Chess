// @ts-nocheck
// Chess.js private API access — pinned to 1.4.0.
// If chess.js is upgraded, verify these APIs still exist before bumping the version:
// _moves, _makeMove, _epSquare, _halfMoves, _turn.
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
import { Chess, Color, Move, PieceSymbol, Square } from 'chess.js';
const DEFAULT_MAX_MOVES = 20;
// 'Inf' maps to 300 per behavior-specs.md §Group 1 — a practical ceiling for game purposes
const INF_MOVES = 300;
interface KingState {
  w: Square | null;
  b: Square | null;
}
export class ClausewitzianRules {
  private chess: Chess;
  private moveNumber: number;
  private maxMoveNumber: number;
  private kings: KingState;
  private _passUndoStack: Color[] = stryMutAct_9fa48("0") ? ["Stryker was here"] : (stryCov_9fa48("0"), []);
  constructor(fen?: string) {
    if (stryMutAct_9fa48("1")) {
      {}
    } else {
      stryCov_9fa48("1");
      this.chess = fen ? new Chess(fen) : new Chess();
      this.moveNumber = this.chess.moveNumber();
      this.maxMoveNumber = DEFAULT_MAX_MOVES;
      this.kings = this._scanKings();
    }
  }

  // --- Custom Clausewitzian APIs ---

  game_over(): boolean {
    if (stryMutAct_9fa48("2")) {
      {}
    } else {
      stryCov_9fa48("2");
      return stryMutAct_9fa48("6") ? this.moveNumber <= this.maxMoveNumber : stryMutAct_9fa48("5") ? this.moveNumber >= this.maxMoveNumber : stryMutAct_9fa48("4") ? false : stryMutAct_9fa48("3") ? true : (stryCov_9fa48("3", "4", "5", "6"), this.moveNumber > this.maxMoveNumber);
    }
  }
  forceEnd(): void {
    if (stryMutAct_9fa48("7")) {
      {}
    } else {
      stryCov_9fa48("7");
      this.maxMoveNumber = stryMutAct_9fa48("8") ? this.moveNumber + 1 : (stryCov_9fa48("8"), this.moveNumber - 1);
    }
  }
  set_max_move_number(max_num: number | 'Inf'): void {
    if (stryMutAct_9fa48("9")) {
      {}
    } else {
      stryCov_9fa48("9");
      this.maxMoveNumber = (stryMutAct_9fa48("12") ? max_num !== 'Inf' : stryMutAct_9fa48("11") ? false : stryMutAct_9fa48("10") ? true : (stryCov_9fa48("10", "11", "12"), max_num === (stryMutAct_9fa48("13") ? "" : (stryCov_9fa48("13"), 'Inf')))) ? INF_MOVES : max_num;
    }
  }
  get_move_number(): number {
    if (stryMutAct_9fa48("14")) {
      {}
    } else {
      stryCov_9fa48("14");
      return this.moveNumber;
    }
  }

  // Explicitly set the move counter — used when reconstructing a ClausewitzianRules
  // instance from FEN mid-game to re-sync the counter with the store's authoritative value.
  // chess.js's moveNumber() counts full moves from the FEN; it diverges from the
  // Clausewitzian counter (which only increments on black's move) after promotions,
  // en passant, and other edge cases that alter the FEN's full-move field.
  set_move_number(n: number): void {
    if (stryMutAct_9fa48("15")) {
      {}
    } else {
      stryCov_9fa48("15");
      this.moveNumber = n;
    }
  }
  move(moveSpec: string | {
    from: string;
    to: string;
    promotion?: string;
  }): Move | 'passed' | null {
    if (stryMutAct_9fa48("16")) {
      {}
    } else {
      stryCov_9fa48("16");
      if (stryMutAct_9fa48("19") ? moveSpec !== 'pass' : stryMutAct_9fa48("18") ? false : stryMutAct_9fa48("17") ? true : (stryCov_9fa48("17", "18", "19"), moveSpec === (stryMutAct_9fa48("20") ? "" : (stryCov_9fa48("20"), 'pass')))) {
        if (stryMutAct_9fa48("21")) {
          {}
        } else {
          stryCov_9fa48("21");
          const color = this.chess.turn();
          const internal = this.chess as unknown as {
            _epSquare: number;
            _halfMoves: number;
            _turn: Color;
          };
          const savedEp = internal._epSquare;
          const savedHalf = internal._halfMoves;
          try {
            if (stryMutAct_9fa48("22")) {
              {}
            } else {
              stryCov_9fa48("22");
              // chess.js '--' null-move: works when king is not in check.
              // Save/restore ep_square and half_moves — spec §move("pass") forbids mutating them.
              this.chess.move(stryMutAct_9fa48("23") ? "" : (stryCov_9fa48("23"), '--'));
              internal._epSquare = savedEp;
              internal._halfMoves = savedHalf;
            }
          } catch {
            if (stryMutAct_9fa48("24")) {
              {}
            } else {
              stryCov_9fa48("24");
              // King is in pseudo-check — chess.js rejects the null move.
              // Save the pre-pass color so our undo() override can reverse this flip.
              this._passUndoStack.push(color);
              internal._turn = (color === 'w' ? 'b' : 'w') as Color;
              internal._epSquare = savedEp;
              internal._halfMoves = savedHalf;
            }
          }
          if (stryMutAct_9fa48("27") ? color !== 'b' : stryMutAct_9fa48("26") ? false : stryMutAct_9fa48("25") ? true : (stryCov_9fa48("25", "26", "27"), color === (stryMutAct_9fa48("28") ? "" : (stryCov_9fa48("28"), 'b')))) stryMutAct_9fa48("29") ? this.moveNumber-- : (stryCov_9fa48("29"), this.moveNumber++);
          return stryMutAct_9fa48("30") ? "" : (stryCov_9fa48("30"), 'passed');
        }
      }

      // Execute via pseudo-legal move list so king captures and other pseudo-legal
      // moves work — chess.js public move() only accepts legal moves.
      const internal = this.chess as unknown as {
        _moves(opts: {
          legal: boolean;
        }): unknown[];
        _makeMove(m: unknown): void;
      };
      const rawMoves = internal._moves(stryMutAct_9fa48("31") ? {} : (stryCov_9fa48("31"), {
        legal: stryMutAct_9fa48("32") ? true : (stryCov_9fa48("32"), false)
      }));
      const prettyMoves = rawMoves.map(stryMutAct_9fa48("33") ? () => undefined : (stryCov_9fa48("33"), m => new Move(this.chess, m as ConstructorParameters<typeof Move>[1])));
      let matchedRaw: unknown | null = null;
      let matchedPretty: Move | null = null;
      if (stryMutAct_9fa48("36") ? typeof moveSpec !== 'string' : stryMutAct_9fa48("35") ? false : stryMutAct_9fa48("34") ? true : (stryCov_9fa48("34", "35", "36"), typeof moveSpec === (stryMutAct_9fa48("37") ? "" : (stryCov_9fa48("37"), 'string')))) {
        if (stryMutAct_9fa48("38")) {
          {}
        } else {
          stryCov_9fa48("38");
          for (let i = 0; stryMutAct_9fa48("41") ? i >= prettyMoves.length : stryMutAct_9fa48("40") ? i <= prettyMoves.length : stryMutAct_9fa48("39") ? false : (stryCov_9fa48("39", "40", "41"), i < prettyMoves.length); stryMutAct_9fa48("42") ? i-- : (stryCov_9fa48("42"), i++)) {
            if (stryMutAct_9fa48("43")) {
              {}
            } else {
              stryCov_9fa48("43");
              if (stryMutAct_9fa48("46") ? prettyMoves[i].san !== moveSpec : stryMutAct_9fa48("45") ? false : stryMutAct_9fa48("44") ? true : (stryCov_9fa48("44", "45", "46"), prettyMoves[i].san === moveSpec)) {
                if (stryMutAct_9fa48("47")) {
                  {}
                } else {
                  stryCov_9fa48("47");
                  matchedRaw = rawMoves[i];
                  matchedPretty = prettyMoves[i];
                  break;
                }
              }
            }
          }
        }
      } else {
        if (stryMutAct_9fa48("48")) {
          {}
        } else {
          stryCov_9fa48("48");
          for (let i = 0; stryMutAct_9fa48("51") ? i >= prettyMoves.length : stryMutAct_9fa48("50") ? i <= prettyMoves.length : stryMutAct_9fa48("49") ? false : (stryCov_9fa48("49", "50", "51"), i < prettyMoves.length); stryMutAct_9fa48("52") ? i-- : (stryCov_9fa48("52"), i++)) {
            if (stryMutAct_9fa48("53")) {
              {}
            } else {
              stryCov_9fa48("53");
              const m = prettyMoves[i];
              if (stryMutAct_9fa48("56") ? m.from === moveSpec.from || m.to === moveSpec.to : stryMutAct_9fa48("55") ? false : stryMutAct_9fa48("54") ? true : (stryCov_9fa48("54", "55", "56"), (stryMutAct_9fa48("58") ? m.from !== moveSpec.from : stryMutAct_9fa48("57") ? true : (stryCov_9fa48("57", "58"), m.from === moveSpec.from)) && (stryMutAct_9fa48("60") ? m.to !== moveSpec.to : stryMutAct_9fa48("59") ? true : (stryCov_9fa48("59", "60"), m.to === moveSpec.to)))) {
                if (stryMutAct_9fa48("61")) {
                  {}
                } else {
                  stryCov_9fa48("61");
                  if (stryMutAct_9fa48("64") ? !moveSpec.promotion && m.promotion === moveSpec.promotion : stryMutAct_9fa48("63") ? false : stryMutAct_9fa48("62") ? true : (stryCov_9fa48("62", "63", "64"), (stryMutAct_9fa48("65") ? moveSpec.promotion : (stryCov_9fa48("65"), !moveSpec.promotion)) || (stryMutAct_9fa48("67") ? m.promotion !== moveSpec.promotion : stryMutAct_9fa48("66") ? false : (stryCov_9fa48("66", "67"), m.promotion === moveSpec.promotion)))) {
                    if (stryMutAct_9fa48("68")) {
                      {}
                    } else {
                      stryCov_9fa48("68");
                      matchedRaw = rawMoves[i];
                      matchedPretty = prettyMoves[i];
                      break;
                    }
                  }
                }
              }
            }
          }
        }
      }
      if (stryMutAct_9fa48("71") ? matchedRaw === null && matchedPretty === null : stryMutAct_9fa48("70") ? false : stryMutAct_9fa48("69") ? true : (stryCov_9fa48("69", "70", "71"), (stryMutAct_9fa48("73") ? matchedRaw !== null : stryMutAct_9fa48("72") ? false : (stryCov_9fa48("72", "73"), matchedRaw === null)) || (stryMutAct_9fa48("75") ? matchedPretty !== null : stryMutAct_9fa48("74") ? false : (stryCov_9fa48("74", "75"), matchedPretty === null)))) return null;
      const color = this.chess.turn();
      internal._makeMove(matchedRaw);
      if (stryMutAct_9fa48("78") ? color !== 'b' : stryMutAct_9fa48("77") ? false : stryMutAct_9fa48("76") ? true : (stryCov_9fa48("76", "77", "78"), color === (stryMutAct_9fa48("79") ? "" : (stryCov_9fa48("79"), 'b')))) stryMutAct_9fa48("80") ? this.moveNumber-- : (stryCov_9fa48("80"), this.moveNumber++);
      this._updateKingsAfterMove(matchedPretty);
      return matchedPretty;
    }
  }
  undo(): Move | 'passed' | null {
    if (stryMutAct_9fa48("81")) {
      {}
    } else {
      stryCov_9fa48("81");
      // Check for a pending catch-path pass undo first.
      // These have no chess.js history entry, so chess.js undo() cannot reverse them.
      if (stryMutAct_9fa48("85") ? this._passUndoStack.length <= 0 : stryMutAct_9fa48("84") ? this._passUndoStack.length >= 0 : stryMutAct_9fa48("83") ? false : stryMutAct_9fa48("82") ? true : (stryCov_9fa48("82", "83", "84", "85"), this._passUndoStack.length > 0)) {
        if (stryMutAct_9fa48("86")) {
          {}
        } else {
          stryCov_9fa48("86");
          const prePassColor = this._passUndoStack.pop()!;
          const internal = this.chess as unknown as {
            _turn: Color;
          };
          // Re-flip turn back to the color that passed
          internal._turn = prePassColor;
          // Reverse the moveNumber increment that happened if black was the passer
          if (stryMutAct_9fa48("89") ? prePassColor !== 'b' : stryMutAct_9fa48("88") ? false : stryMutAct_9fa48("87") ? true : (stryCov_9fa48("87", "88", "89"), prePassColor === (stryMutAct_9fa48("90") ? "" : (stryCov_9fa48("90"), 'b')))) stryMutAct_9fa48("91") ? this.moveNumber++ : (stryCov_9fa48("91"), this.moveNumber--);
          // Board is unchanged by a pass — no king rescan needed
          return stryMutAct_9fa48("92") ? "" : (stryCov_9fa48("92"), 'passed');
        }
      }
      const undone = this.chess.undo();
      if (stryMutAct_9fa48("95") ? undone !== null : stryMutAct_9fa48("94") ? false : stryMutAct_9fa48("93") ? true : (stryCov_9fa48("93", "94", "95"), undone === null)) return null;
      // Decrement moveNumber for any move (chess or pass) that black made
      if (stryMutAct_9fa48("98") ? undone.color !== 'b' : stryMutAct_9fa48("97") ? false : stryMutAct_9fa48("96") ? true : (stryCov_9fa48("96", "97", "98"), undone.color === (stryMutAct_9fa48("99") ? "" : (stryCov_9fa48("99"), 'b')))) stryMutAct_9fa48("100") ? this.moveNumber++ : (stryCov_9fa48("100"), this.moveNumber--);
      if (stryMutAct_9fa48("103") ? undone.san !== '--' : stryMutAct_9fa48("102") ? false : stryMutAct_9fa48("101") ? true : (stryCov_9fa48("101", "102", "103"), undone.san === (stryMutAct_9fa48("104") ? "" : (stryCov_9fa48("104"), '--')))) {
        if (stryMutAct_9fa48("105")) {
          {}
        } else {
          stryCov_9fa48("105");
          // Successful pass (try path) — board is unchanged, no king rescan needed
          return stryMutAct_9fa48("106") ? "" : (stryCov_9fa48("106"), 'passed');
        }
      }
      this.kings = this._scanKings();
      return undone;
    }
  }

  // --- Pseudo-legal move generation ---

  moves(options?: {
    verbose: true;
    square?: Square;
  }): Move[];
  moves(options?: {
    verbose?: false;
    square?: Square;
  }): string[];
  moves(options?: {
    verbose?: boolean;
    square?: Square;
  }): string[] | Move[] {
    if (stryMutAct_9fa48("107")) {
      {}
    } else {
      stryCov_9fa48("107");
      // Access private _moves() for pseudo-legal moves — check/checkmate intentionally not enforced
      const raw: unknown[] = (this.chess as unknown as {
        _moves(opts: {
          legal: boolean;
          square?: Square;
        }): unknown[];
      })._moves(stryMutAct_9fa48("108") ? {} : (stryCov_9fa48("108"), {
        legal: stryMutAct_9fa48("109") ? true : (stryCov_9fa48("109"), false),
        square: stryMutAct_9fa48("110") ? options.square : (stryCov_9fa48("110"), options?.square)
      }));
      const verbose = raw.map(stryMutAct_9fa48("111") ? () => undefined : (stryCov_9fa48("111"), m => new Move(this.chess, m as ConstructorParameters<typeof Move>[1])));
      return (stryMutAct_9fa48("112") ? options.verbose : (stryCov_9fa48("112"), options?.verbose)) ? verbose : verbose.map(stryMutAct_9fa48("113") ? () => undefined : (stryCov_9fa48("113"), m => m.san));
    }
  }

  // --- Standard chess.js proxy methods ---

  fen(): string {
    if (stryMutAct_9fa48("114")) {
      {}
    } else {
      stryCov_9fa48("114");
      return this.chess.fen();
    }
  }
  turn(): Color {
    if (stryMutAct_9fa48("115")) {
      {}
    } else {
      stryCov_9fa48("115");
      return this.chess.turn();
    }
  }
  board(): ({
    square: Square;
    type: PieceSymbol;
    color: Color;
  } | null)[][] {
    if (stryMutAct_9fa48("116")) {
      {}
    } else {
      stryCov_9fa48("116");
      return this.chess.board();
    }
  }
  inCheck(): boolean {
    if (stryMutAct_9fa48("117")) {
      {}
    } else {
      stryCov_9fa48("117");
      return this.chess.inCheck();
    }
  }
  pgn(): string {
    if (stryMutAct_9fa48("118")) {
      {}
    } else {
      stryCov_9fa48("118");
      return this.chess.pgn();
    }
  }
  history(): string[] {
    if (stryMutAct_9fa48("119")) {
      {}
    } else {
      stryCov_9fa48("119");
      return this.chess.history();
    }
  }
  get(square: Square) {
    if (stryMutAct_9fa48("120")) {
      {}
    } else {
      stryCov_9fa48("120");
      return this.chess.get(square);
    }
  }
  put(piece: {
    type: PieceSymbol;
    color: Color;
  }, square: Square): boolean {
    if (stryMutAct_9fa48("121")) {
      {}
    } else {
      stryCov_9fa48("121");
      const result = this.chess.put(piece, square);
      if (stryMutAct_9fa48("123") ? false : stryMutAct_9fa48("122") ? true : (stryCov_9fa48("122", "123"), result)) this.kings = this._scanKings();
      return result;
    }
  }
  remove(square: Square) {
    if (stryMutAct_9fa48("124")) {
      {}
    } else {
      stryCov_9fa48("124");
      const result = this.chess.remove(square);
      this.kings = this._scanKings();
      return result;
    }
  }

  /**
   * @remarks Callers reconstructing a mid-game position MUST call `set_move_number()`
   * immediately after `load()`. `chess.js moveNumber()` counts full moves from the FEN
   * and diverges from the Clausewitzian counter (which only increments on black's move)
   * after promotions, en passant, and other edge cases. Omitting the follow-up call
   * silently desyncs turn accounting.
   */
  load(fen: string): void {
    if (stryMutAct_9fa48("125")) {
      {}
    } else {
      stryCov_9fa48("125");
      this.chess.load(fen);
      this.moveNumber = this.chess.moveNumber();
      this.kings = this._scanKings();
      this._passUndoStack = stryMutAct_9fa48("126") ? ["Stryker was here"] : (stryCov_9fa48("126"), []);
    }
  }
  reset(): void {
    if (stryMutAct_9fa48("127")) {
      {}
    } else {
      stryCov_9fa48("127");
      this.chess.reset();
      this.moveNumber = 1;
      this.maxMoveNumber = DEFAULT_MAX_MOVES;
      this.kings = this._scanKings();
      this._passUndoStack = stryMutAct_9fa48("128") ? ["Stryker was here"] : (stryCov_9fa48("128"), []);
    }
  }

  // --- King capture state (for fog/victory modules) ---

  getKings(): KingState {
    if (stryMutAct_9fa48("129")) {
      {}
    } else {
      stryCov_9fa48("129");
      return stryMutAct_9fa48("130") ? {} : (stryCov_9fa48("130"), {
        ...this.kings
      });
    }
  }

  // --- Private helpers ---

  private _scanKings(): KingState {
    if (stryMutAct_9fa48("131")) {
      {}
    } else {
      stryCov_9fa48("131");
      const kings: KingState = stryMutAct_9fa48("132") ? {} : (stryCov_9fa48("132"), {
        w: null,
        b: null
      });
      for (const row of this.chess.board()) {
        if (stryMutAct_9fa48("133")) {
          {}
        } else {
          stryCov_9fa48("133");
          for (const cell of row) {
            if (stryMutAct_9fa48("134")) {
              {}
            } else {
              stryCov_9fa48("134");
              if (stryMutAct_9fa48("137") ? cell !== null || cell.type === 'k' : stryMutAct_9fa48("136") ? false : stryMutAct_9fa48("135") ? true : (stryCov_9fa48("135", "136", "137"), (stryMutAct_9fa48("139") ? cell === null : stryMutAct_9fa48("138") ? true : (stryCov_9fa48("138", "139"), cell !== null)) && (stryMutAct_9fa48("141") ? cell.type !== 'k' : stryMutAct_9fa48("140") ? true : (stryCov_9fa48("140", "141"), cell.type === (stryMutAct_9fa48("142") ? "" : (stryCov_9fa48("142"), 'k')))))) {
                if (stryMutAct_9fa48("143")) {
                  {}
                } else {
                  stryCov_9fa48("143");
                  kings[cell.color] = cell.square;
                }
              }
            }
          }
        }
      }
      return kings;
    }
  }
  private _updateKingsAfterMove(move: Move): void {
    if (stryMutAct_9fa48("144")) {
      {}
    } else {
      stryCov_9fa48("144");
      if (stryMutAct_9fa48("147") ? move.captured !== 'k' : stryMutAct_9fa48("146") ? false : stryMutAct_9fa48("145") ? true : (stryCov_9fa48("145", "146", "147"), move.captured === (stryMutAct_9fa48("148") ? "" : (stryCov_9fa48("148"), 'k')))) {
        if (stryMutAct_9fa48("149")) {
          {}
        } else {
          stryCov_9fa48("149");
          // Capture target color from the move record (color is the MOVER, opposite is captured)
          const capturedColor: Color = (stryMutAct_9fa48("152") ? move.color !== 'w' : stryMutAct_9fa48("151") ? false : stryMutAct_9fa48("150") ? true : (stryCov_9fa48("150", "151", "152"), move.color === (stryMutAct_9fa48("153") ? "" : (stryCov_9fa48("153"), 'w')))) ? stryMutAct_9fa48("154") ? "" : (stryCov_9fa48("154"), 'b') : stryMutAct_9fa48("155") ? "" : (stryCov_9fa48("155"), 'w');
          this.kings[capturedColor] = null;
        }
      }
      if (stryMutAct_9fa48("158") ? move.piece !== 'k' : stryMutAct_9fa48("157") ? false : stryMutAct_9fa48("156") ? true : (stryCov_9fa48("156", "157", "158"), move.piece === (stryMutAct_9fa48("159") ? "" : (stryCov_9fa48("159"), 'k')))) {
        if (stryMutAct_9fa48("160")) {
          {}
        } else {
          stryCov_9fa48("160");
          this.kings[move.color] = move.to as Square;
        }
      }
    }
  }
}