import { GameRoom } from './gameRoom.js';

export { GameRoom };

const ROOM_CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...corsHeaders(),
    },
  });
}

function generateRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I, O
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

function normalizeRoomCode(value) {
  return String(value || '').trim().toUpperCase();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (request.method === 'POST' && url.pathname === '/api/rooms') {
      const roomCode = generateRoomCode();
      const id = env.GAME_ROOM.idFromName(roomCode);
      const stub = env.GAME_ROOM.get(id);
      await stub.fetch('https://do.internal/init', {
        method: 'POST',
        body: JSON.stringify({ roomCode }),
        headers: { 'content-type': 'application/json' },
      });
      return json({ roomCode });
    }

    const roomStatusMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z]{4})$/);
    if (request.method === 'GET' && roomStatusMatch) {
      const roomCode = normalizeRoomCode(roomStatusMatch[1]);
      if (!ROOM_CODE_RE.test(roomCode)) return json({ error: 'Código de sala inválido' }, 400);
      const id = env.GAME_ROOM.idFromName(roomCode);
      const stub = env.GAME_ROOM.get(id);
      const res = await stub.fetch('https://do.internal/status');
      const data = await res.json();
      return json(data, res.status);
    }

    const wsMatch = url.pathname.match(/^\/ws\/([A-Za-z]{4})$/);
    if (wsMatch) {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected websocket', { status: 426, headers: corsHeaders() });
      }
      const roomCode = normalizeRoomCode(wsMatch[1]);
      if (!ROOM_CODE_RE.test(roomCode)) {
        return new Response('Invalid room code', { status: 400, headers: corsHeaders() });
      }
      const id = env.GAME_ROOM.idFromName(roomCode);
      const stub = env.GAME_ROOM.get(id);
      return stub.fetch(request);
    }

    if (url.pathname === '/' || url.pathname === '/health') {
      return json({ ok: true, service: 'escoba-online' });
    }

    return json({ error: 'Not found' }, 404);
  },
};

