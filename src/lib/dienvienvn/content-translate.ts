import 'server-only';
import { createHash } from 'crypto';
import Anthropic from '@anthropic-ai/sdk';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AI_MODEL } from './ai-talent';

// Dịch sang tiếng Anh nội dung người dùng nhập (mô tả dự án, mô tả vai) cho trang /en.
// Bản dịch lưu ở bảng content_translations theo mã băm của câu gốc → mỗi câu chỉ dịch 1 lần,
// sửa mô tả thì câu mới được dịch lại. Lỗi / chưa có ANTHROPIC_API_KEY → trả những gì đã có (trang hiện tiếng Việt).
const VI_CHAR = /[À-ỹđĐ]/;
const hashOf = (s: string) => createHash('sha256').update(s).digest('hex');

const TOOL: Anthropic.Tool = {
  name: 'save_translations',
  description: 'Lưu bản dịch tiếng Anh theo đúng thứ tự các đoạn',
  input_schema: {
    type: 'object',
    properties: { items: { type: 'array', items: { type: 'object', properties: { i: { type: 'integer' }, en: { type: 'string' } }, required: ['i', 'en'] } } },
    required: ['items']
  }
};

async function aiTranslate(texts: string[]): Promise<Map<number, string>> {
  const client = new Anthropic({ timeout: 50_000, maxRetries: 0 });
  const res = await client.messages.create({
    model: AI_MODEL,
    max_tokens: 16000,
    system:
      'Bạn là biên dịch viên Việt – Anh cho DienVienVN, nền tảng casting diễn viên tại Việt Nam. Dịch mô tả dự án / mô tả vai diễn sang tiếng Anh tự nhiên, đúng thuật ngữ casting. ' +
      'Giữ nguyên tên người, tên nhân vật, tên phim, thương hiệu, số, link; giữ xuống dòng và gạch đầu dòng. Không thêm, bớt hay bình luận. Gọi công cụ save_translations đúng 1 lần.',
    tools: [TOOL],
    tool_choice: { type: 'tool', name: 'save_translations' },
    messages: [{ role: 'user', content: texts.map((t, i) => `<doan i="${i}">\n${t}\n</doan>`).join('\n\n') }]
  });
  const call = res.content.find(b => b.type === 'tool_use');
  const out = new Map<number, string>();
  if (!call || call.type !== 'tool_use') return out;
  for (const it of (call.input as { items?: { i: number; en: string }[] }).items || []) {
    if (typeof it?.en === 'string' && it.en.trim() && Number.isInteger(it.i) && it.i >= 0 && it.i < texts.length) out.set(it.i, it.en.trim());
  }
  return out;
}

/** Bản dịch {câu gốc: tiếng Anh} cho các câu tiếng Việt; câu chưa có thì nhờ AI dịch rồi lưu lại. */
export async function translateContent(db: SupabaseClient, input: string[]): Promise<Record<string, string>> {
  const texts = Array.from(new Set(input.filter(t => t && t.trim() && VI_CHAR.test(t))));
  if (!texts.length) return {};
  const byHash = new Map(texts.map(t => [hashOf(t), t]));
  const result: Record<string, string> = {};
  const { data } = await db.from('content_translations').select('hash, en').in('hash', Array.from(byHash.keys()));
  for (const r of data || []) result[byHash.get(r.hash)!] = r.en;

  const missing = texts.filter(t => result[t] === undefined);
  if (!missing.length || !process.env.ANTHROPIC_API_KEY) return result;
  // Mỗi lượt tối đa ~12.000 ký tự
  const batches: string[][] = [];
  let cur: string[] = [];
  let size = 0;
  for (const t of missing) {
    if (cur.length && size + t.length > 12000) {
      batches.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(t.slice(0, 12000));
    size += t.length;
  }
  if (cur.length) batches.push(cur);

  await Promise.all(
    batches.map(async batch => {
      try {
        const got = await aiTranslate(batch);
        const rows = batch.flatMap((vi, i) => (got.has(i) ? [{ hash: hashOf(vi), vi, en: got.get(i)! }] : []));
        rows.forEach(r => (result[r.vi] = r.en));
        if (rows.length) await db.from('content_translations').upsert(rows, { onConflict: 'hash', ignoreDuplicates: true });
      } catch (e) {
        console.error('[content-translate]', e instanceof Error ? e.message : e);
      }
    })
  );
  return result;
}
