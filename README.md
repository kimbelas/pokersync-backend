# PokerSync Backend

WebSocket server for the PokerSync Planning Poker application.

## Features

- Real-time WebSocket communication using Socket.io
- Room management (create, join, leave)
- User management with roles (moderator, player, observer)
- Voting system with reveal functionality
- Story management
- Automatic moderator reassignment

## Installation

```bash
npm install
```

## Development

```bash
npm run dev
```

## Production

```bash
npm start
```

## API Endpoints

- `GET /health` - Health check endpoint

## Socket Events

### Client to Server
- `join-room` - Join a room with user details
- `leave-room` - Leave current room
- `submit-vote` - Submit a vote for current story
- `reveal-votes` - Reveal all votes (moderator only)
- `story-updated` - Update current story (moderator only)

### Server to Client
- `room-joined` - Successful room join
- `room-updated` - Room state changed
- `user-joined` - New user joined room
- `user-left` - User left room
- `vote-submitted` - Vote was submitted (anonymous)
- `votes-revealed` - All votes revealed with results
- `voting-started` - New story voting started
- `error` - Error message

## Environment Variables

- `PORT` - Server port (default: 3001)

## Architecture

- **In-memory storage** - Rooms and users stored in Maps (use database for production)
- **Automatic cleanup** - Rooms deleted when empty
- **Role management** - Automatic moderator reassignment
- **CORS enabled** - Configured for frontend on localhost:4200