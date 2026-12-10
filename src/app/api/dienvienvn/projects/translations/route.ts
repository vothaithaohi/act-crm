import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getServiceDb } from '@/lib/projects/server';
import { CastingProject, toPublicProject } from '@/lib/projects/types';
import { translateContent } from '@/lib/dienvienvn/content-translate';

// Trang tiếng Anh: bản dịch mô tả dự án + mô tả vai của các dự án đang hiển thị.
// Chỉ dịch nội dung công khai của dự án có thật (không nhận chữ tuỳ ý từ người gọi).
export const maxDuration = 60;
const Body = z.object({ ids: z.array(z.string().uuid()).min(1).max(60) });

export async function POST(req: NextRequest) {
  const { mode, db } = getServiceDb();
  if (mode === 'demo' || !db) return NextResponse.json({ translations: {} });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ translations: {} });
  const { data, error } = await db.from('casting_projects').select('*').in('id', parsed.data.ids).neq('status', 'draft');
  if (error || !data) return NextResponse.json({ translations: {} });
  const texts = (data as CastingProject[]).flatMap(p => {
    const pub = toPublicProject(p);
    return [pub.description || '', ...pub.roles.map(r => r.description || '')];
  });
  return NextResponse.json({ translations: await translateContent(db, texts) });
}
