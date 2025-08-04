const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const SOCKET_EVENTS = require('./constants/socket-events');

const app = express();
const server = http.createServer(app);
// Configure allowed origins based on environment
const allowedOrigins = process.env.ALLOWED_ORIGINS 
  ? process.env.ALLOWED_ORIGINS.split(',') 
  : ["http://localhost:4200"];

const io = socketIo(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// In-memory storage (in production, use a database)
const rooms = new Map();
const users = new Map();

// Default poker deck
const DEFAULT_DECK = {
  name: 'Fibonacci',
  cards: ['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89', '?', '☕']
};

// Socket connection handling
io.on(SOCKET_EVENTS.CONNECT, (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Handle room joining
  socket.on(SOCKET_EVENTS.JOIN_ROOM, ({ roomCode, userName, role = 'player' }) => {
    try {
      console.log(`User ${userName} attempting to join room ${roomCode} as ${role}`);
      
      // Create user
      const user = {
        id: socket.id,
        name: userName,
        role: role,
        isConnected: true
      };
      
      users.set(socket.id, user);
      
      // Find or create room
      let room = Array.from(rooms.values()).find(r => r.code === roomCode);
      
      if (!room) {
        // Create new room
        room = {
          id: uuidv4(),
          code: roomCode,
          name: `Room ${roomCode}`,
          moderatorId: role === 'moderator' ? socket.id : null,
          participants: [],
          deck: DEFAULT_DECK,
          votingPhase: 'waiting',
          createdAt: new Date(),
          settings: {
            autoReveal: false,
            allowObservers: true,
            timerEnabled: false,
            timerDuration: 300
          },
          currentVotes: [],
          currentStory: null
        };
        rooms.set(room.id, room);
        console.log(`Created new room: ${room.id}`);
      }
      
      // Add user to room
      room.participants.push(user);
      socket.join(roomCode);
      
      // If no moderator and user is joining as moderator, set them as moderator
      if (!room.moderatorId && role === 'moderator') {
        room.moderatorId = socket.id;
      }
      
      // Emit room joined event
      socket.emit(SOCKET_EVENTS.ROOM_JOINED, { room, user });
      
      // Notify others in the room
      socket.to(roomCode).emit(SOCKET_EVENTS.USER_JOINED, user);
      socket.to(roomCode).emit(SOCKET_EVENTS.ROOM_UPDATED, room);
      
      console.log(`User ${userName} joined room ${roomCode}`);
      
    } catch (error) {
      console.error('Error joining room:', error);
      socket.emit(SOCKET_EVENTS.ERROR, 'Failed to join room');
    }
  });

  // Handle leaving room
  socket.on(SOCKET_EVENTS.LEAVE_ROOM, () => {
    handleUserLeaving(socket);
  });

  // Handle voting
  socket.on(SOCKET_EVENTS.SUBMIT_VOTE, ({ vote, storyId }) => {
    try {
      const user = users.get(socket.id);
      const room = findRoomByUserId(socket.id);
      
      if (!user || !room) {
        socket.emit(SOCKET_EVENTS.ERROR, 'User or room not found');
        return;
      }
      
      // Create vote object
      const voteObj = {
        userId: user.id,
        userName: user.name,
        value: vote,
        storyId: storyId || 'current',
        timestamp: new Date()
      };
      
      // Remove existing vote from this user for this story
      room.currentVotes = room.currentVotes.filter(v => 
        v.userId !== user.id || v.storyId !== voteObj.storyId
      );
      
      // Add new vote
      room.currentVotes.push(voteObj);
      
      // Emit vote submitted (without revealing the value)
      const anonymousVotes = room.currentVotes.map(v => ({
        userId: v.userId,
        userName: v.userName,
        value: '?', // Hide vote value until reveal
        storyId: v.storyId,
        timestamp: v.timestamp
      }));
      
      io.to(room.code).emit(SOCKET_EVENTS.VOTE_SUBMITTED, anonymousVotes);
      
      console.log(`Vote submitted by ${user.name}: ${vote}`);
      
    } catch (error) {
      console.error('Error submitting vote:', error);
      socket.emit(SOCKET_EVENTS.ERROR, 'Failed to submit vote');
    }
  });

  // Handle revealing votes
  socket.on(SOCKET_EVENTS.REVEAL_VOTES, () => {
    try {
      const user = users.get(socket.id);
      const room = findRoomByUserId(socket.id);
      
      if (!user || !room) {
        socket.emit(SOCKET_EVENTS.ERROR, 'User or room not found');
        return;
      }
      
      // Only moderator can reveal votes
      if (room.moderatorId !== socket.id) {
        socket.emit(SOCKET_EVENTS.ERROR, 'Only moderator can reveal votes');
        return;
      }
      
      // Calculate results
      const numericVotes = room.currentVotes
        .map(v => parseFloat(v.value))
        .filter(v => !isNaN(v));
      
      const average = numericVotes.length > 0 
        ? numericVotes.reduce((sum, val) => sum + val, 0) / numericVotes.length 
        : 0;
      
      const sortedVotes = [...numericVotes].sort((a, b) => a - b);
      const median = sortedVotes.length > 0 
        ? sortedVotes.length % 2 === 0 
          ? ((sortedVotes[sortedVotes.length / 2 - 1] + sortedVotes[sortedVotes.length / 2]) / 2).toString()
          : sortedVotes[Math.floor(sortedVotes.length / 2)].toString()
        : '0';
      
      const consensus = room.currentVotes.length > 1 
        ? room.currentVotes.every(v => v.value === room.currentVotes[0].value)
        : false;
      
      const results = {
        votes: room.currentVotes,
        average: Math.round(average * 100) / 100,
        median,
        consensus,
        storyId: 'current'
      };
      
      // Update room phase
      room.votingPhase = 'revealed';
      
      // Emit results to all room participants
      io.to(room.code).emit(SOCKET_EVENTS.VOTES_REVEALED, results);
      io.to(room.code).emit(SOCKET_EVENTS.ROOM_UPDATED, room);
      
      console.log(`Votes revealed for room ${room.code}`);
      
    } catch (error) {
      console.error('Error revealing votes:', error);
      socket.emit(SOCKET_EVENTS.ERROR, 'Failed to reveal votes');
    }
  });

  // Handle voting started (without story)
  socket.on(SOCKET_EVENTS.VOTING_STARTED, ({ roomId }) => {
    try {
      const user = users.get(socket.id);
      const room = findRoomByUserId(socket.id);
      
      if (!user || !room) {
        socket.emit(SOCKET_EVENTS.ERROR, 'User or room not found');
        return;
      }
      
      // Only moderator can start voting
      if (room.moderatorId !== socket.id) {
        socket.emit(SOCKET_EVENTS.ERROR, 'Only moderator can start voting');
        return;
      }
      
      // Update room phase and clear votes
      room.votingPhase = 'voting';
      room.currentVotes = [];
      
      // Emit voting started to all participants
      io.to(room.code).emit(SOCKET_EVENTS.VOTING_STARTED, { roomId: room.id });
      io.to(room.code).emit(SOCKET_EVENTS.ROOM_UPDATED, room);
      
      console.log(`Voting started in room ${room.code}`);
      
    } catch (error) {
      console.error('Error starting voting:', error);
      socket.emit(SOCKET_EVENTS.ERROR, 'Failed to start voting');
    }
  });

  // Handle story updates
  socket.on(SOCKET_EVENTS.STORY_UPDATED, (story) => {
    try {
      const user = users.get(socket.id);
      const room = findRoomByUserId(socket.id);
      
      if (!user || !room) {
        socket.emit(SOCKET_EVENTS.ERROR, 'User or room not found');
        return;
      }
      
      // Only moderator can update story
      if (room.moderatorId !== socket.id) {
        socket.emit(SOCKET_EVENTS.ERROR, 'Only moderator can update story');
        return;
      }
      
      room.currentStory = story;
      room.votingPhase = 'voting';
      room.currentVotes = []; // Clear previous votes
      
      io.to(room.code).emit(SOCKET_EVENTS.VOTING_STARTED, story);
      io.to(room.code).emit(SOCKET_EVENTS.ROOM_UPDATED, room);
      
      console.log(`Story updated in room ${room.code}: ${story.title}`);
      
    } catch (error) {
      console.error('Error updating story:', error);
      socket.emit(SOCKET_EVENTS.ERROR, 'Failed to update story');
    }
  });

  // Handle disconnection
  socket.on(SOCKET_EVENTS.DISCONNECT, () => {
    console.log(`User disconnected: ${socket.id}`);
    handleUserLeaving(socket);
  });
});

// Helper functions
function findRoomByUserId(userId) {
  for (const room of rooms.values()) {
    if (room.participants.some(p => p.id === userId)) {
      return room;
    }
  }
  return null;
}

function handleUserLeaving(socket) {
  const user = users.get(socket.id);
  const room = findRoomByUserId(socket.id);
  
  if (user && room) {
    // Remove user from room
    room.participants = room.participants.filter(p => p.id !== socket.id);
    
    // If moderator left, assign new moderator or close room
    if (room.moderatorId === socket.id) {
      const nextModerator = room.participants.find(p => p.role === 'player');
      if (nextModerator) {
        room.moderatorId = nextModerator.id;
        nextModerator.role = 'moderator';
      } else {
        // No participants left, remove room
        rooms.delete(room.id);
        console.log(`Room ${room.code} closed - no participants left`);
        return;
      }
    }
    
    // Notify others
    socket.to(room.code).emit(SOCKET_EVENTS.USER_LEFT, user);
    socket.to(room.code).emit(SOCKET_EVENTS.ROOM_UPDATED, room);
    
    console.log(`User ${user.name} left room ${room.code}`);
  }
  
  users.delete(socket.id);
}

// Basic health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', rooms: rooms.size, users: users.size });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`PokerSync backend server running on port ${PORT}`);
});