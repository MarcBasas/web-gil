// Worker de la web de Gil. Los archivos de docs/ los sirve Cloudflare; aquí solo llega lo que no es un archivo.
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    // ponytail: /api/ping solo demuestra que la función corre en el mismo origen que la web; la fase 1 lo sustituye.
    if (pathname === '/api/ping') return Response.json({ ok: true });
    if (pathname.startsWith('/api/')) return new Response('No encontrado', { status: 404 });
    return env.ASSETS.fetch(request);
  },
};
