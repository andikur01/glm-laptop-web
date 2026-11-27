import { io, type Socket } from 'socket.io-client'

let socket: Socket | null = null

/**
 * Server-side singleton socket.io client that talks directly to the local
 * realtime service (127.0.0.1:3003). Events emitted here are broadcast to
 * every dashboard client connected through the gateway.
 */
export function emitRealtime(event: string, payload: unknown) {
  try {
    if (!socket || socket.disconnected) {
      socket = io('http://127.0.0.1:3003', {
        path: '/',
        transports: ['websocket'],
        reconnectionAttempts: 3,
        timeout: 2000,
      })
      socket.on('connect_error', () => {
        socket?.disconnect()
        socket = null
      })
    }
    socket.emit(event, payload)
  } catch {
    // realtime offline: dashboards still get initial data via REST
  }
}
