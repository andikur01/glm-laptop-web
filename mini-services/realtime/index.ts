import { Server } from 'socket.io'

const io = new Server({
  // DO NOT change the path, it is used by Caddy to forward the request
  path: '/',
  cors: { origin: '*', methods: ['GET', 'POST'] },
  pingTimeout: 60000,
  pingInterval: 25000,
})

io.on('connection', (socket) => {
  socket.on('glm:hello', () => socket.emit('glm:hello-ok', { at: Date.now() }))
})

const PORT = 3003
io.listen(PORT)
console.log(`GLM realtime service on :${PORT}`)

process.on('SIGTERM', () => process.exit(0))
process.on('SIGINT', () => process.exit(0))
