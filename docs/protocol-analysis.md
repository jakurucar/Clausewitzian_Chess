# Protocol Analysis: Clausewitzian Chess

## TL;DR Recommendation

**Keep Socket.io/WebSockets. The Red Team arguments are real but they target the wrong threat model.** Clausewitzian Chess is not a high-throughput trading system or an IoT sensor network — it is a fog-of-war chess variant where players push events in human time, the server tracks secret game state, and both directions of communication are load-bearing (client submits moves, server pushes state updates only visible to that player). Every serious open-source chess platform — lichess, virtually every chess GitHub project — converges on WebSockets without exception. The strongest case _against_ Socket.io is not that WebSockets is wrong, but that Socket.io's abstraction layer adds needless overhead and lock-in on top of perfectly adequate raw WS. For this project specifically, that overhead is acceptable because the teaching context benefits from Socket.io's event naming conventions, reconnection logic, and Node.js integration — all of which reduce cognitive load for students. The upgrade path (Socket.io 1.x → 4.x) is the real risk, not the protocol itself.

---

## What We're Evaluating

Clausewitzian Chess is a fog-of-war chess variant where each player sees only the squares and pieces they can legally observe. The game runs multiplayer and real-time in the browser; all game logic and the authoritative game state live on the server. The current stack is Node 20 / Express / Socket.io / MongoDB.

**Why protocol matters here more than in most apps:** because fog-of-war requires the server to send _different board states to different clients_ — what White sees is not what Black sees, and neither player should be able to derive the other's hidden state by inspecting network traffic. This is not a broadcast problem. It is a targeted, player-specific push problem. The protocol must support server-initiated, player-addressed messages without polling. That constraint eliminates most REST/polling architectures immediately and is not satisfied by naïve SSE (which typically streams to a channel, not a specific user).

**Teaching context:** This is an MIT/DARPA research prototype being modernized. Readability, debuggability, and Node.js ecosystem fit matter as much as raw performance.

---

## Red Team — Against Socket.io/WebSockets

### 1. WebSockets are overkill for a turn-based game

Chess is not a first-person shooter. A typical correspondence-speed game produces perhaps 40–80 moves over 20–60 minutes. Even blitz chess at 3+0 produces maybe 1–2 moves per second at peak. Maintaining a persistent full-duplex TCP connection for a game where the median inter-move interval is 30–90 seconds is wasteful. HTTP/2 Server-Sent Events with POST for moves would serve identical functional requirements with simpler infrastructure: no upgrade handshake, no custom framing, no stateful connection management, automatic reconnection baked into the browser, and full HTTP/2 multiplexing over a single connection per client.

**Verdict:** This attack has merit for correspondence-speed chess, but weakens significantly for blitz and bullet time controls, and for a teaching project the connection-state overhead is genuinely low.

### 2. Socket.io specifically is the wrong library

Socket.io is not WebSockets. It is a custom protocol _on top of_ WebSockets that is **incompatible with the standard WebSocket API** ([Ably, 2024](https://ably.com/topic/socketio-vs-websocket)). A standard WebSocket client cannot connect to a Socket.io server. The library:

- Wraps every message in its own event-framing structure, adding serialization overhead
- Provides automatic fallback to long-polling (useful in 2014, a liability in 2024 — it hides connection failures that should be surfaced)
- Has a JavaScript-first ecosystem with limited support outside Node.js
- Has historically lagged behind its own changelog: v1.x (which this project used) had documented protocol incompatibilities with v2.x and v4.x, and the client/server must match major versions exactly

The project was running Socket.io 1.3.5 on the server and 1.2.0 on the client — _already mismatched_ — and the upgrade to v4.x is a breaking protocol change. That is a real migration cost Socket.io imposed through its custom protocol layer, not a WebSocket problem.

**Verdict:** This is the strongest Red Team argument. Socket.io's protocol lock-in and version coupling created exactly the debt this modernization project is paying off. Raw WebSockets or a lighter wrapper (e.g., `ws` on Node) would not have imposed this.

### 3. No message delivery guarantees

WebSockets (and by extension Socket.io) provide at-most-once delivery — there is no built-in acknowledgment, ordering guarantee, or replay buffer. Lichess documents this explicitly: Redis Pub/Sub between its services offers "at-most-once delivery" ([David Reis, 2024](https://www.davidreis.me/2024/what-happens-when-you-make-a-move-in-lichess)). For a game where a dropped move means the player is stuck in an undefined state, this is a real correctness risk. MQTT with QoS 1 or 2 gives you at-least-once or exactly-once delivery semantics by design.

**Verdict:** Valid concern. The current codebase handles it via the `ack` event pattern (client sends move, server sends ack). That's DIY delivery acknowledgment — re-implementing what MQTT gives you for free. For an educational project this is actually instructive; it forces students to think about delivery semantics.

### 4. Stateful connections complicate horizontal scaling

WebSocket connections are sticky — a client is attached to one server process. When you want to scale horizontally (multiple server instances), you need a message broker (Redis Pub/Sub, NATS) to fan out events across nodes. Lichess's production setup confirms this: they run a separate `lila-ws` service behind Redis specifically to decouple WebSocket handling from game logic ([lila-ws README](https://github.com/lichess-org/lila-ws)). REST over HTTP is stateless and trivially load-balanced. For a single-server educational project this doesn't matter, but it is dead weight complexity at the architectural level.

**Verdict:** True at scale, irrelevant for this project's current scope. Noted as future tech debt if the system ever needs to scale horizontally.

### 5. Cross-Site WebSocket Hijacking (CSWSH)

WebSockets do not enforce Same-Origin Policy by default. Without explicit Origin header validation on the server, any page can open a WebSocket connection to the game server and inject events. This is a real attack surface that REST (which gets CORS enforcement for free from the browser) does not have in the same form ([germano.dev](https://germano.dev/sse-websockets/)).

**Verdict:** Legitimate security concern, but it's a fixable implementation gap (validate `Origin` on handshake), not a protocol-level disqualification.

---

## Blue Team — Defense

### 1. Fog-of-war requires server-push; REST polling fails the core requirement

The defining constraint of Clausewitzian Chess is that the server must push state _to a specific player_ the moment something changes that is visible to them — without that player polling. REST polling introduces latency proportional to poll interval, wastes bandwidth on empty polls, and creates a disclosure risk: if you poll a shared channel, you can observe timing metadata even if payload is encrypted. Server-initiated push over a persistent connection is the architecturally correct solution.

### 2. Chess.com and lichess both chose WebSockets — independently

These are the two largest production chess platforms in the world. Chess.com migrated _from_ long-polling _to_ WebSockets and explicitly documented the improvement ([chess.com forum, 2021](https://www.chess.com/forum/view/suggestions/new-live-chess-connection-type-websocket)). Lichess runs a dedicated WebSocket service (`lila-ws`) written in Scala with Akka, isolated from its main application specifically for reliability and scalability. Nearly every open-source chess project on GitHub — [gochess](https://github.com/jonpchin/gochess), [socket-chess](https://github.com/M0r13n/socket-chess), [websocket-chess](https://github.com/stefanocudini/websocket-chess), [wschess](https://github.com/xaviripo/wschess) — uses WebSockets. This is not a coincidence; it is convergent engineering.

### 3. SSE + REST is the closest viable alternative — but breaks on move delivery

SSE would handle server-to-client push adequately. The gap is client-to-server: with SSE, moves must be submitted via HTTP POST. That creates a two-channel architecture (SSE stream + REST API), which is more complex to reason about than a single WebSocket channel, and introduces ordering ambiguity (can a POST arrive _before_ a queued SSE message completes processing?). For a teaching project, explaining one bidirectional protocol is simpler than explaining the composition of two unidirectional ones.

### 4. Socket.io specifically is defensible for Node.js teaching

Socket.io's event model (`socket.on('move', handler)` / `socket.emit('move', data)`) maps naturally to how students think about event-driven programming. The named-event API is more readable than raw WebSocket message parsing, where every `onmessage` handler must manually dispatch on message type. The reconnection logic, which Socket.io provides out of the box, is non-trivial to implement correctly with raw WS and would distract from the game logic. For a systems engineering course, the tradeoff (Socket.io abstraction overhead vs. raw WS implementation complexity) favors Socket.io.

### 5. The WebSocket.org decision guide confirms the choice

The protocol decision guide at websocket.org identifies four key questions ([websocket.org](https://websocket.org/comparisons/decision-guide/)): bidirectional? Yes. Under 50ms latency required? No (chess tolerates ~200ms easily). Firewall traversal needed? Potentially (students use university networks). Browser compatibility critical? Yes. WebSockets score well on all four.

---

## Alternatives Considered

### REST Polling

| Factor         | Assessment                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------------- |
| Bidirectional  | No — client polls for updates                                                                      |
| Latency        | Bounded by poll interval (500ms–5s typical); noticeable for blitz chess                            |
| Fog-of-war fit | Poor — each player would poll their personalized state endpoint; workable but wasteful             |
| Teaching value | High — students know HTTP; easy to debug with browser DevTools                                     |
| Complexity     | Low server complexity; high traffic overhead                                                       |
| Verdict        | Functional but wrong: produces visibly sluggish updates in blitz, wastes connections on idle polls |

### Server-Sent Events (SSE) + REST POST for moves

| Factor            | Assessment                                                                                                                                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bidirectional     | No — SSE is server-to-client only; moves go via HTTP POST                                                                                                                                                                                |
| Latency           | Good for server push; move submission latency adds one HTTP round-trip                                                                                                                                                                   |
| Fog-of-war fit    | Good — SSE can target specific users via `/events?userId=...`                                                                                                                                                                            |
| Teaching value    | Medium — two separate protocols to learn and debug                                                                                                                                                                                       |
| Complexity        | Medium — SSE reconnection is automatic; POST handling is familiar; but two-channel coordination is subtle                                                                                                                                |
| Proxy/CDN support | Good — SSE rides standard HTTP; better proxy compatibility than WebSockets                                                                                                                                                               |
| Verdict           | Viable and underrated. A legitimate alternative for correspondence-speed chess. For blitz it is marginally worse. For teaching it is arguably worse because two-channel composition is harder to explain than one bidirectional channel. |

### Raw WebSockets (no Socket.io)

| Factor         | Assessment                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Performance    | Better than Socket.io — no custom framing overhead                                                                                            |
| Compatibility  | RFC 6455 — any WS client works                                                                                                                |
| Teaching value | Lower — students must implement their own message dispatch, reconnection, room management                                                     |
| Library fit    | `ws` package on Node is simple and well-maintained                                                                                            |
| Migration path | From Socket.io 4.x, not a trivial swap — all event names become manual message type strings                                                   |
| Verdict        | The ideal long-term target, but the migration cost from Socket.io is non-zero. More appropriate if this project grows beyond educational use. |

### WebRTC

| Factor         | Assessment                                                                                                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Latency        | Excellent (sub-50ms peer-to-peer)                                                                                                                                                                                                             |
| Server role    | Reduced — data channels are peer-to-peer; server only signals                                                                                                                                                                                 |
| Fog-of-war fit | **Broken** — fog-of-war requires the server to be the authoritative game state holder and to send different views to different clients. Peer-to-peer data channels bypass the server, which would let players collude by exchanging raw state |
| Complexity     | Very high — requires STUN/TURN server setup, ICE negotiation, signaling protocol                                                                                                                                                              |
| Teaching value | Very low — WebRTC setup dwarfs the game logic in cognitive load                                                                                                                                                                               |
| Verdict        | Wrong protocol for this use case. Fog-of-war is structurally incompatible with peer-to-peer data channels.                                                                                                                                    |

### gRPC

| Factor          | Assessment                                                                                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Performance     | Excellent — binary protobuf over HTTP/2, multiplexed                                                                                                     |
| Browser support | Requires grpc-web + Envoy/proxy; not native browser support                                                                                              |
| Teaching value  | Low — protobuf IDL and generated code add a whole build step before students can read a message                                                          |
| Ecosystem       | Poor Node.js fit for browser-facing apps; strong for microservices                                                                                       |
| Verdict         | Wrong layer. gRPC is a microservice protocol, not a browser-game protocol. The grpc-web shim introduces the same proxy complexity that WebSockets avoid. |

### MQTT

| Factor              | Assessment                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Delivery guarantees | QoS 0/1/2 — best-in-class among options evaluated                                                                               |
| Browser support     | Requires MQTT-over-WebSockets; no native browser MQTT                                                                           |
| Teaching value      | Low — MQTT is an IoT protocol; teaching it in a chess game context is misleading                                                |
| Pub/sub model       | Topic-based pub/sub is not well-matched to player-to-player game sessions                                                       |
| Verdict             | Interesting for delivery semantics but the wrong abstraction. MQTT topics don't map cleanly to game sessions with secret state. |

---

## Protocol Comparison Table

| Protocol            | Bidirectional | Server Push           | Fog-of-War Fit                             | Latency                       | Browser Native       | Node.js Fit     | Teaching Clarity         | Verdict                    |
| ------------------- | ------------- | --------------------- | ------------------------------------------ | ----------------------------- | -------------------- | --------------- | ------------------------ | -------------------------- |
| Socket.io (current) | Yes           | Yes                   | Good                                       | ~10–50ms overhead             | Via library          | Excellent       | High (event API)         | Keep, upgrade to v4        |
| Raw WebSockets      | Yes           | Yes                   | Good                                       | Minimal overhead              | Yes (RFC 6455)       | Good (`ws` pkg) | Medium (manual dispatch) | Best long-term             |
| SSE + REST POST     | Asymmetric    | Yes                   | Good                                       | Good (+ 1 HTTP RTT for moves) | Yes                  | Good            | Medium (two channels)    | Viable alternative         |
| REST Polling        | No            | No (client-initiated) | Poor                                       | Interval-bounded              | Yes                  | Excellent       | High (familiar HTTP)     | Insufficient for real-time |
| WebRTC              | Peer-to-peer  | No server push        | **Broken** (P2P bypasses server authority) | Excellent                     | Yes (with signaling) | Complex         | Low                      | Wrong protocol             |
| gRPC                | Yes           | Yes (streaming)       | Good                                       | Excellent                     | No (needs proxy)     | Moderate        | Low (IDL overhead)       | Wrong layer                |
| MQTT                | Pub/Sub       | Yes                   | Medium (topic model mismatch)              | Good                          | No (needs WS bridge) | Moderate        | Low (IoT abstraction)    | Wrong abstraction          |

---

## Recommendation

**Upgrade Socket.io to v4.x. Keep WebSockets as the transport. Consider extracting a raw WebSocket option later.**

### What to do now

The current Socket.io 1.x → 4.x upgrade is the right move. Socket.io 4.x:

- Fixes the server/client version mismatch that accumulated as tech debt
- Improves compression, binary support, and connection reliability
- Maintains backward-compatible event API (same `socket.on` / `socket.emit` semantics students will read)
- Adds proper CORS and Origin validation hooks to address the CSWSH risk

The event-naming convention the existing code uses (`login`, `lobby`, `invite`, `move`, `gameover`, etc.) is already Socket.io's paradigm. Ripping it out for raw WS would require rewriting the dispatch layer and implementing reconnection logic — cost with no proportional benefit for a teaching project.

### What the Red Team got right

The Red Team's strongest point stands: **Socket.io's custom protocol created upgrade debt.** That is a real architectural tax paid every time a major version ships a breaking protocol change. For a production system with long operational life, raw WebSockets plus a thin application-level envelope would be cheaper to maintain. Document this in tech debt.

### Why SSE is the closest serious contender

SSE + REST POST is a legitimate alternative that deserves acknowledgment rather than dismissal. For a correspondence-speed (days-per-move) chess variant, it would be strictly preferable: simpler server, standard HTTP, better proxy/CDN support, no WebSocket upgrade complexity. For blitz (3+0) it becomes marginal. For Clausewitzian Chess's likely use pattern (real-time play between co-located students in a classroom setting), WebSockets is the correct choice — but architects should know SSE is not an absurd alternative.

### Protocol choice is not the highest risk

The actual risks in this project's stack are:

1. The Socket.io version mismatch (server 1.3.5 / client 1.2.0) — must be resolved before any new frontend work
2. In-memory game state lost on server restart — a known limitation with no current fix path
3. No tests — any protocol refactor has no safety net

Fix these before debating protocol philosophy.

---

## Sources

- [What happens when you make a move in lichess.org? — David Reis (2024)](https://www.davidreis.me/2024/what-happens-when-you-make-a-move-in-lichess)
- [lichess-org/lila-ws — Lichess WebSocket server (GitHub)](https://github.com/lichess-org/lila-ws)
- [lichess-org/lila — Main lichess server (GitHub)](https://github.com/lichess-org/lila)
- [chess.com forum: New Live Chess Connection Type: websocket!](https://www.chess.com/forum/view/suggestions/new-live-chess-connection-type-websocket)
- [WebSocket vs Socket.IO: Performance & Use Case Guide — Ably (2024)](https://ably.com/topic/socketio-vs-websocket)
- [Socket.IO alternatives: Top 5 competitors — Ably (2024)](https://ably.com/topic/socketio-alternatives)
- [SSE vs WebSockets: Comparing Real-Time Communication Protocols — SoftwareMill](https://softwaremill.com/sse-vs-websockets-comparing-real-time-communication-protocols/)
- [Server-Sent Events: the alternative to WebSockets you should be using — germano.dev](https://germano.dev/sse-websockets/)
- [WebSockets vs SSE — Ably](https://ably.com/blog/websockets-vs-sse)
- [HTTP, WebSocket, gRPC, or WebRTC — Which protocol is best? — GetStream](https://getstream.io/blog/communication-protocols/)
- [Real-Time Protocol Decision Guide — WebSocket.org](https://websocket.org/comparisons/decision-guide/)
- [WebSocket vs REST API — WebSocket.org](https://websocket.org/comparisons/rest/)
- [WebSocket vs SSE — WebSocket.org](https://websocket.org/comparisons/sse/)
- [WebSocket vs Server-Sent Events: In-Depth Comparison — System Design School](https://systemdesignschool.io/blog/server-sent-events-vs-websocket)
- [Scalable WebSocket Architecture — Hathora Blog](https://blog.hathora.dev/scalable-websocket-architecture/)
- [gochess: Online real time chess web server using websockets (GitHub)](https://github.com/jonpchin/gochess)
- [socket-chess: Chess game based on Spring using Websockets (GitHub)](https://github.com/M0r13n/socket-chess)
- [websocket-chess (GitHub)](https://github.com/stefanocudini/websocket-chess)
- [wschess: WebSocket-based chess server and client (GitHub)](https://github.com/xaviripo/wschess)
- [Turn-Based Web Socket: simple turn-based game using Node.js and socket.io (GitHub)](https://github.com/elpsk/Turn-Based-Web-Socket)
- [WebRTC vs gRPC comparison — VideoSDK](https://www.videosdk.live/developer-hub/webrtc/webrtc-vs-grpc-comparison)
