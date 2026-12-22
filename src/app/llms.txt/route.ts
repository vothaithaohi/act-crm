import { NextRequest } from 'next/server';
import { isPublicHost } from '@/lib/dienvienvn/hosts';
import { llmsSummary } from '@/lib/seo/llms';

// /llms.txt cho các mô hình AI (chỉ trên dienvienvn.com). CDN giữ bản sao 6 giờ.
export async function GET(req: NextRequest) {
  if (!isPublicHost(req.headers)) return new Response('Not found', { status: 404 });
  return new Response(await llmsSummary(), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400' }
  });
}
