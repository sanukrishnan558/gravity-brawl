# HTTP Matchmaking & Room Resolution Contract: Gravity Brawl

**Feature**: `001-gravity-brawl-arena` | **Date**: 2026-11-30

Exposed by `apps/game-server` over HTTP/JSON for room discovery and Colyseus seat reservations.
All requests/responses are validated with Zod schemas in `packages/shared`.

---

## Endpoints

### 1. `GET /health`
- **Purpose**: Server liveness & lightweight observability check.
- **Response `200 OK`**:
  ```json
  {
    "status": "ok",
    "activeRooms": 3,
    "activeHumans": 11,
    "uptimeSec": 420
  }
  ```

### 2. `POST /api/matchmaking/public`
- **Purpose**: Finds an open public room in `waiting` phase (`humanCount < 8`) or creates a new public room and reserves a seat.
- **Request Body**: `{ "displayName": "Nova" }`
- **Response `200 OK`**: `{ "reservation": <ColyseusSeatReservation>, "roomId": "..." }`
- **Errors**: `400 INVALID_DISPLAY_NAME`, `429 RATE_LIMITED`.

### 3. `POST /api/rooms/private`
- **Purpose**: Creates a new private room with a unique 4-character uppercase code and reserves slot `0` (host).
- **Request Body**: `{ "displayName": "Nova" }`
- **Response `201 Created`**: `{ "roomCode": "K7QM", "reservation": <ColyseusSeatReservation> }`
- **Errors**: `400 INVALID_DISPLAY_NAME`, `429 RATE_LIMITED`.

### 4. `POST /api/rooms/private/join`
- **Purpose**: Resolves a 4-character room code (case-insensitive normalized) and reserves a seat if eligible.
- **Request Body**: `{ "roomCode": "k7qm", "displayName": "Orbit" }`
- **Response `200 OK`**: `{ "roomCode": "K7QM", "reservation": <ColyseusSeatReservation> }`
- **Errors**:
  - `400 INVALID_ROOM_CODE`: Code is not 4 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
  - `404 ROOM_NOT_FOUND`: Unknown or expired code.
  - `409 ROOM_FULL`: All 8 human slots already occupied.
  - `409 MATCH_IN_PROGRESS`: Room already transitioned out of `waiting`.
  - `429 RATE_LIMITED`: Excessive failed code-lookup attempts from client IP.
