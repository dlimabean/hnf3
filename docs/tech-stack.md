# Tech Stack Plan

## Recommended MVP Stack

Use one TypeScript-based web stack end to end:

- Frontend: `Next.js` + `React` + `TypeScript`
- Backend: `Node.js` + `TypeScript`
- Realtime: `Socket.IO`
- Database: `PostgreSQL`
- ORM and schema tools: `Prisma`
- Styling: `Tailwind CSS`
- Hosting: DigitalOcean App Platform
- Database hosting: DigitalOcean Managed PostgreSQL or PostgreSQL on a Droplet for a lower-cost start

This is the most practical stack for the Hand and Foot MVP because it keeps the app simple, modern, and well-suited to browser multiplayer.

## Why This Stack Fits This Game

This game is:

- turn-based
- browser-based
- multiplayer
- rules-heavy
- reconnect-sensitive

That means we want:

- a strong web UI
- a server that owns game rules
- a persistent database
- a simple real-time channel for turn updates and reconnects
- one main language across the project

This stack gives us all of that without adding unnecessary complexity.

## Frontend

### Use `React` in `Next.js`

Recommended choice:

- `Next.js`
- `React`
- `TypeScript`

Why:

- Great for a browser game UI
- Easy to build lobby, room, scoreboard, and table screens
- Good ecosystem and hosting support
- Lets us keep UI, API routes, and server code close together early on

For MVP, the frontend should handle:

- lobby screens
- join/create room flow
- game table rendering
- card selection
- action buttons
- reconnect messaging
- round-end and match-end screens

## Backend

### Use `Node.js` with `TypeScript`

Recommended choice:

- `Node.js`
- `TypeScript`

Why:

- Fits naturally with `Next.js`
- Easy to share types between client and server
- Good support for WebSockets
- Strong choice for turn-based multiplayer logic

The backend should be the source of truth.

The backend is responsible for:

- creating rooms
- assigning players
- enforcing turn order
- validating legal moves
- applying Hand and Foot rules
- calculating scores
- storing game state
- handling reconnects

The browser should never be trusted to decide whether a move is legal.

## Realtime Layer

### Use `Socket.IO`

Recommended choice:

- `Socket.IO`

Why:

- Easier room handling than raw WebSockets
- Helpful reconnection support
- Good fit for two-player live updates
- Lower friction for MVP development

Typical events:

- `room:joined`
- `game:started`
- `turn:changed`
- `cards:drawn`
- `meld:played`
- `discard:played`
- `round:ended`
- `player:disconnected`
- `player:reconnected`

You can switch to plain WebSockets later if you need to, but `Socket.IO` is a better MVP choice.

## Database

### Yes, use a real backend database

Recommended choice:

- `PostgreSQL`

Why:

- Reliable and well understood
- Strong fit for structured game data
- Good support on DigitalOcean
- Easy to inspect and back up

The database should store:

- rooms
- players
- matches
- rounds
- scores
- turn state
- draw pile state
- discard pile state
- hand and foot state
- melds
- reconnect/session metadata

For MVP, we do not need to store everything in the client or only in memory. A proper database makes reconnects and recovery much safer.

## What Prisma Does

`Prisma` is the layer between your TypeScript code and your PostgreSQL database.

In plain English, Prisma helps you:

- define your database tables in one schema file
- generate TypeScript types from that schema
- read and write database records using code instead of raw SQL most of the time
- manage database migrations as the project evolves

Without Prisma, you would write more SQL by hand and manage more database plumbing yourself.

With Prisma, you can do things like:

- create a room
- find a player by id
- save a round result
- load a game and its related scores and melds

Example idea:

Instead of writing raw SQL like:

```sql
SELECT * FROM "Match" WHERE id = 'abc123';
```

you can write application code like:

```ts
const match = await prisma.match.findUnique({
  where: { id: "abc123" },
});
```

That is easier to read and safer to refactor.

Prisma is especially helpful because:

- we will have many related entities
- game state will evolve over time
- TypeScript type safety reduces mistakes
- migrations matter once we start changing the schema

## Suggested Project Shape

For MVP, keep it simple in one app:

- `app/` or `src/app/` for Next.js pages
- `src/components/` for UI components
- `src/lib/` for shared helpers
- `src/server/` for backend-only code
- `src/server/game/` for rules engine logic
- `src/server/realtime/` for Socket.IO handling
- `prisma/` for database schema and migrations
- `docs/` for planning and specs

## Suggested Architecture

Use a server-authoritative architecture:

- React renders the game
- the client sends player intents
- the server validates those intents
- the server updates the database
- the server broadcasts the new game state

Simple flow:

1. Player joins room in browser.
2. Browser connects to server over Socket.IO.
3. Player chooses an action like draw, play meld, or discard.
4. Browser sends the action to the server.
5. Server validates it against Hand and Foot rules.
6. Server writes the updated state to PostgreSQL.
7. Server broadcasts the updated state to both players.

## DigitalOcean Deployment

### Best first deployment

Recommended:

- Next.js app on DigitalOcean App Platform
- PostgreSQL on DigitalOcean Managed Database if budget allows

Why:

- Easiest production path
- Less infrastructure work
- Good for an MVP

### Lower-cost alternative

- One Ubuntu Droplet
- Docker or plain Node.js app process
- PostgreSQL on the same machine or a managed database

Why:

- More control
- Often cheaper early on
- More operations work

If you want the easiest start, choose App Platform.
If you want the cheapest and are comfortable managing servers, choose a Droplet.

## What I Recommend We Actually Build

If we started implementation next, I would choose:

- `Next.js`
- `React`
- `TypeScript`
- `Tailwind CSS`
- `Node.js`
- `Socket.IO`
- `PostgreSQL`
- `Prisma`
- DigitalOcean App Platform

## What I Do Not Recommend For MVP

- Unity or Unreal
- a purely frontend app with no server-side rule validation
- Firebase as the primary game-state authority
- multiple backend services on day one
- a microservices setup

## Good Next Steps

- Finalize this stack choice
- Write a machine-readable rules spec
- Define the database entities
- Define Socket.IO event contracts
- Scaffold the app
