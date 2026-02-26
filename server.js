const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});
const fs = require('fs');
const path = require('path');

// Serve static files
app.use(express.static(__dirname));

// Store active users and their rooms
const activeUsers = new Map();

// Function to load chat history
function loadChatHistory(room) {
    try {
        const data = fs.readFileSync('data.json', 'utf8');
        const chatData = JSON.parse(data);
        return chatData[room] || [];
    } catch (error) {
        return [];
    }
}

// Function to save chat history
function saveChatHistory(room, message) {
    let chatData = {};
    try {
        const data = fs.readFileSync('data.json', 'utf8');
        chatData = JSON.parse(data);
    } catch (error) {
        // If file doesn't exist or is invalid, start with empty object
    }

    if (!chatData[room]) {
        chatData[room] = [];
    }

    chatData[room].push(message);
    fs.writeFileSync('data.json', JSON.stringify(chatData, null, 2));
}

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log('A user connected');

    socket.on('join', ({ username, room }) => {
        // Store user data
        activeUsers.set(socket.id, { username, room });
        
        // Join the room
        socket.join(room);

        // Load and send chat history to the new user
        const chatHistory = loadChatHistory(room);
        socket.emit('chatHistory', chatHistory);

        // Notify others in the room
        socket.to(room).emit('userJoined', { username });
    });

    socket.on('chatMessage', ({ message, username, room }) => {
        const messageData = {
            username,
            message,
            timestamp: new Date().toISOString()
        };

        // Save message to history
        saveChatHistory(room, messageData);

        // Broadcast message to room
        io.to(room).emit('message', messageData);
    });

    socket.on('typing', ({ username, room }) => {
        socket.to(room).emit('typing', { username });
    });

    socket.on('stopTyping', ({ username, room }) => {
        socket.to(room).emit('stopTyping', { username });
    });

    socket.on('disconnect', () => {
        const user = activeUsers.get(socket.id);
        if (user) {
            io.to(user.room).emit('userLeft', { username: user.username });
            activeUsers.delete(socket.id);
        }
        console.log('User disconnected');
    });
});

// Start server
const PORT = process.env.PORT || 8000;
http.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
}); 