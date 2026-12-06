// Punto de entrada del Worker de Cloudflare.
// TODO(Etapa 5): añadir API de salas, Durable Objects y WebSockets.

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/health') {
      return Response.json({ status: 'ok', service: 'escoba-online' });
    }

    return new Response('Not Found', { status: 404 });
  },
} satisfies ExportedHandler;
