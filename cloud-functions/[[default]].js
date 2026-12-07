// EdgeOne Pages · Node.js 云函数入口（Catch-all）
//
// 这个仓库原本是 Cloudflare Worker（src/_worker.js 导出 { fetch(request, env, ctx) }）。
// EdgeOne Pages 不认 Worker 形态，只认 cloud-functions/** 下导出 onRequest 的函数，
// 否则构建期会判定为「纯静态项目」并生成空的 routes.json（见 exit 18 的构建日志）。
//
// 这里做的事：把 EdgeOne 的 EventContext 适配成 Worker 期望的 (request, env, ctx)，
// 并补齐两处 Cloudflare 专有信息：
//   - cf-connecting-ip 请求头（EdgeOne 用 context.clientIp）
//   - request.cf 的 country / city / asOrganization（EdgeOne 用 context.geo）
// worker 内部对这两项都有降级默认值，取不到也只是显示 "XX" / "Unknown City"。
import worker from '../src/_worker.js';

export default async function onRequest(context) {
  const req = context.request;
  const headers = new Headers(req.headers);

  if (!headers.has('cf-connecting-ip')) {
    const ip =
      context.clientIp ||
      (headers.get('eo-connecting-ip') || '').trim() ||
      (headers.get('x-forwarded-for') || '').split(',')[0].trim();
    if (ip) headers.set('cf-connecting-ip', ip);
  }

  const method = req.method.toUpperCase();
  const adapted = new Request(req.url, {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' ? undefined : req.body,
    redirect: 'manual',
  });

  const geo = context.geo || {};
  Object.defineProperty(adapted, 'cf', {
    value: {
      country: geo.countryCodeAlpha2 || geo.country || undefined,
      city: geo.city || undefined,
      asOrganization: geo.asnOrganization || geo.organization || undefined,
    },
    configurable: true,
  });

  return worker.fetch(adapted, context.env || {}, {
    waitUntil() {},
    passThroughOnException() {},
  });
}
