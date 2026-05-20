// @ts-nocheck
// Chess.js private API access — pinned to 1.4.0.
// If chess.js is upgraded, verify these APIs still exist before bumping the version:
// _moves, _makeMove, _epSquare, _halfMoves, _turn.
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
  private _passUndoStack: Color[] = [];

  constructor(fen?: string) {
    this.chess = fen ? new Chess(fen) : new Chess();
    this.moveNumber = this.chess.moveNumber();
    this.maxMoveNumber = DEFAULT_MAX_MOVES;
    this.kings = this._scanKings();
  }

  // --- Custom Clausewitzian APIs ---

  game_over(): boolean {
    return this.moveNumber > this.maxMoveNumber;
  }

  forceEnd(): void {
    this.maxMoveNumber = this.moveNumber - 1;
  }

  set_max_move_number(max_num: number | 'Inf'): void {
    this.maxMoveNumber = max_num === 'Inf' ? INF_MOVES : max_num;
  }

  get_move_number(): number {
    return this.moveNumber;
  }

  // Explicitly set the move counter — used when reconstructing a ClausewitzianRules
  // instance from FEN mid-game to re-sync the counter with the store's authoritative value.
  // chess.js's moveNumber() counts full moves from the FEN; it diverges from the
  // Clausewitzian counter (which only increments on black's move) after promotions,
  // en passant, and other edge cases that alter the FEN's full-move field.
  set_move_number(n: number): void {
    this.moveNumber = n;
  }

  move(moveSpec: string | { from: string; to: string; promotion?: string }): Move | 'passed' | null {
    if (moveSpec === 'pass') {
      const color = this.chess.turn();
      const internal = this.chess as unknown as {
        _epSquare: number; _halfMoves: number; _turn: Color;
      };
      const savedEp = internal._epSquare;
      const savedHalf = internal._halfMoves;
      try {
        // chess.js '--' null-move: works when king is not in check.
        // Save/restore ep_square and half_moves — spec §move("pass") forbids mutating them.
        this.chess.move('--');
        internal._epSquare = savedEp;
        internal._halfMoves = savedHalf;
      } catch {
        // King is in pseudo-check — chess.js rejects the null move.
        // Save the pre-pass color so our undo() override can reverse this flip.
        this._passUndoStack.push(color);
        internal._turn = (color === 'w' ? 'b' : 'w') as Color;
        internal._epSquare = savedEp;
        internal._halfMoves = savedHalf;
      }
      if (color === 'b') this.moveNumber++;
      return 'passed';
    }

    // Execute via pseudo-legal move list so king captures and other pseudo-legal
    // moves work — chess.js public move() only accepts legal moves.
    const internal = this.chess as unknown as {
      _moves(opts: { legal: boolean }): unknown[];
      _makeMove(m: unknown): void;
    };
    const rawMoves = internal._moves({ legal: false });
    const prettyMoves = rawMoves.map((m) => new Move(this.chess, m as ConstructorParameters<typeof Move>[1]));

    let matchedRaw: unknown | null = null;
    let matchedPretty: Move | null = null;

    if (typeof moveSpec === 'string') {
      for (let i = 0; i < prettyMoves.length; i++) {
        if (prettyMoves[i].san === moveSpec) {
          matchedRaw = rawMoves[i];
          matchedPretty = prettyMoves[i];
          break;
        }
      }
    } else {
      for (let i = 0; i < prettyMoves.length; i++) {
        const m = prettyMoves[i];
        if (m.from === moveSpec.from && m.to === moveSpec.to) {
          if (!moveSpec.promotion || m.promotion === moveSpec.promotion) {
            matchedRaw = rawMoves[i];
            matchedPretty = prettyMoves[i];
            break;
          }
        }
      }
    }

    if (matchedRaw === null || matchedPretty === null) return null;

    const color = this.chess.turn();
    internal._makeMove(matchedRaw);
    if (color === 'b') this.moveNumber++;
    this._updateKingsAfterMove(matchedPretty);
    return matchedPretty;
  }

  undo(): Move | 'passed' | null {
    // Check for a pending catch-path pass undo first.
    // These have no chess.js history entry, so chess.js undo() cannot reverse them.
    if (this._passUndoStack.length > 0) {
      const prePassColor = this._passUndoStack.pop()!;
      const internal = this.chess as unknown as { _turn: Color };
      // Re-flip turn back to the color that passed
      internal._turn = prePassColor;
      // Reverse the moveNumber increment that happened if black was the passer
      if (prePassColor === 'b') this.moveNumber--;
      // Board is unchanged by a pass — no king rescan needed
      return 'passed';
    }
    const undone = this.chess.undo();
    if (undone === null) return null;
    // Decrement moveNumber for any move (chess or pass) that black made
    if (undone.color === 'b') this.moveNumber--;
    if (undone.san === '--') {
      // Successful pass (try path) — board is unchanged, no king rescan needed
      return 'passed';
    }
    this.kings = this._scanKings();
    return undone;
  }

  // --- Pseudo-legal move generation ---

  moves(options?: { verbose: true; square?: Square }): Move[];
  moves(options?: { verbose?: false; square?: Square }): string[];
  moves(options?: { verbose?: boolean; square?: Square }): string[] | Move[] {
    // Access private _moves() for pseudo-legal moves — check/checkmate intentionally not enforced
    const raw: unknown[] = (this.chess as unknown as {
      _moves(opts: { legal: boolean; square?: Square }): unknown[];
    })._moves({ legal: false, square: options?.square });
    const verbose = raw.map((m) => new Move(this.chess, m as ConstructorParameters<typeof Move>[1]));
    return options?.verbose ? verbose : verbose.map((m) => m.san);
  }

  // --- Standard chess.js proxy methods ---

  fen(): string { return this.chess.fen(); }
  turn(): Color { return this.chess.turn(); }
  board(): ({ square: Square; type: PieceSymbol; color: Color } | null)[][] { return this.chess.board(); }
  inCheck(): boolean { return this.chess.inCheck(); }
  pgn(): string { return this.chess.pgn(); }
  history(): string[] { return this.chess.history(); }
  get(square: Square) { return this.chess.get(square); }
  put(piece: { type: PieceSymbol; color: Color }, square: Square): boolean {
    const result = this.chess.put(piece, square);
    if (result) this.kings = this._scanKings();
    return result;
  }
  remove(square: Square) {
    const result = this.chess.remove(square);
    this.kings = this._scanKings();
    return result;
  }

  /**
   * @remarks Callers reconstructing a mid-game position MUST call `set_move_number()`
   * immediately after `load()`. `chess.js moveNumber()` counts full moves from the FEN
   * and diverges from the Clausewitzian counter (which only increments on black's move)
   * after promotions, en passant, and other edge cases. Omitting the follow-up call
   * silently desyncs turn accounting.
   */
  load(fen: string): void {
    this.chess.load(fen);
    this.moveNumber = this.chess.moveNumber();
    this.kings = this._scanKings();
    this._passUndoStack = [];
  }

  reset(): void {
    this.chess.reset();
    this.moveNumber = 1;
    this.maxMoveNumber = DEFAULT_MAX_MOVES;
    this.kings = this._scanKings();
    this._passUndoStack = [];
  }

  // --- King capture state (for fog/victory modules) ---

  getKings(): KingState { return { ...this.kings }; }

  // --- Private helpers ---

  private _scanKings(): KingState {
    const kings: KingState = { w: null, b: null };
    for (const row of this.chess.board()) {
      for (const cell of row) {
        if (cell !== null && cell.type === 'k') {
          kings[cell.color] = cell.square;
        }
      }
    }
    return kings;
  }

  private _updateKingsAfterMove(move: Move): void {
    if (move.captured === 'k') {
      // Capture target color from the move record (color is the MOVER, opposite is captured)
      const capturedColor: Color = move.color === 'w' ? 'b' : 'w';
      this.kings[capturedColor] = null;
    }
    if (move.piece === 'k') {
      this.kings[move.color] = move.to as Square;
    }
  }
}
