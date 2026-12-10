'use client';


import { emailTypoFix } from '@/lib/talents/duplicates';
import { ExtraSelftapes, SelftapeRequestsInput } from './selftape-requests';
import { LinkKind, normalizeLink } from '@/lib/dienvienvn/social-link';
import type { SelftapeRequest } from '@/lib/projects/types';
import { useTx } from './i18n';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { EXTERNAL_PROGRAM_LABELS, ExternalProgramType } from '@/lib/types/crm';
import {
  ACCENT_OPTIONS,
  ACT_LEVEL_OPTIONS,
  CITY_OPTIONS,
  CastingDraft,
  DANCE_OPTIONS,
  ENROLLMENT_STATUS_OPTIONS,
  ExperienceEntry,
  ExperienceKind,
  FILM_ROLE_OPTIONS,
  INSTRUMENT_OPTIONS,
  LANGUAGE_OPTIONS,
  MARTIAL_ARTS_OPTIONS,
  ROLE_WILLINGNESS_OPTIONS,
  SPORT_OPTIONS,
  CUSTOM_SKILL_MAX_LENGTH,
  SKILL_GROUP_MAX,
  normalizeSkills,
  StepErrors,
  TATTOO_OPTIONS,
  MAX_GALLERY,
  PIERCING_OPTIONS,
  isPiercing,
  TrainingEntry,
  ageFromDob,
  newId,
  isValidEmail,
  emailTypoMessage,
  phoneTooLong,
  phoneProblem
} from '@/lib/dienvienvn/casting-form';
import { ACT_ACADEMY_SCHOOL, ART_SCHOOLS, OTHER_SCHOOL, SCHOOL_REGION_LABELS, SchoolRegion } from '@/lib/dienvienvn/schools';
import { ABROAD, ALL_PROVINCES, VN_CITIES, VN_PROVINCES, provinceLabel } from '@/lib/dienvienvn/provinces';
import { CheckOption, ChipGroup, Field, PhotoUpload, SectionTitle, SelectInput, TextInput } from './form-fields';

/** Danh sách 34 tỉnh/thành, nhóm theo thành phố trực thuộc trung ương / tỉnh. */
function ProvinceOptions({ exclude = [] }: { exclude?: string[] }) {
  const tx = useTx();
  return (
    <>
      <optgroup label="Thành phố trực thuộc trung ương">
        {VN_CITIES.filter(p => !exclude.includes(p.value)).map(p => (
          <option key={p.value} value={p.value}>
            {tx(p.label)}
          </option>
        ))}
      </optgroup>
      <optgroup label="Tỉnh">
        {VN_PROVINCES.filter(p => !exclude.includes(p.value)).map(p => (
          <option key={p.value} value={p.value}>
            {tx(p.label)}
          </option>
        ))}
      </optgroup>
    </>
  );
}

export interface ApplicationTarget {
  projectName: string;
  roleName: string;
  selftapeRequired: boolean;
  selftapeBrief?: string | null;
  /** Yêu cầu self-tape riêng của vai */
  selftapeRequests?: SelftapeRequest[];
}

export interface StepProps {
  draft: CastingDraft;
  update: (patch: Partial<CastingDraft>) => void;
  errors: StepErrors;
  /** Dự án & vai đang ứng tuyển (khi vào form từ trang dự án). */
  application?: ApplicationTarget | null;
  /** Đang chỉnh sửa hồ sơ của tài khoản: email là email đăng nhập, không cho đổi. */
  emailLocked?: boolean;
  /** Tên mẫu trong ô Họ và tên (đổi luân phiên mỗi lần mở form). */
  namePlaceholder?: string;
}

const Divider = () => <div className="h-px bg-[#e8e8ed]" />;

/* ---------------- Bước 1 ---------------- */
export function StepPersonal({ draft, update, errors, emailLocked, namePlaceholder = 'Võ Thái Thảo' }: StepProps) {
  const tx = useTx();
  const [emailTouched, setEmailTouched] = useState(false);
  // Email gõ sai đuôi (gmail.con, gmai.com…): gợi ý sửa — chỉ khi nộp mới (sửa hồ sơ thì email đăng nhập bị khoá)
  const emailFix = !emailLocked ? emailTypoFix(draft.email) : null;
  const age = ageFromDob(draft.dob);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Họ và tên / Nghệ danh" required error={errors.full_name} htmlFor="full_name">
          <TextInput
            id="full_name"
            autoComplete="name"
            placeholder={tx(`VD: ${namePlaceholder}`)}
            value={draft.full_name}
            invalid={!!errors.full_name}
            maxLength={120} onChange={e => update({ full_name: e.target.value })}
          />
        </Field>
        <Field label="Giới tính" required htmlFor="gender">
          <SelectInput id="gender" value={draft.gender} onChange={e => update({ gender: e.target.value as CastingDraft['gender'] })}>
            <option value="female">{tx("Nữ")}</option>
            <option value="male">{tx("Nam")}</option>
            <option value="other">{tx("Khác")}</option>
          </SelectInput>
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field
          label="Ngày tháng năm sinh"
          required
          htmlFor="dob"
          error={errors.dob}
          hint={age !== null && age >= 0 ? `Độ tuổi hiện tại: ${age} tuổi` : undefined}
        >
          <TextInput
            id="dob"
            type="date"
            max={today}
            min="1930-01-01"
            value={draft.dob}
            invalid={!!errors.dob}
            onChange={e => update({ dob: e.target.value })}
          />
        </Field>
        <Field label="Tỉnh / Thành phố hiện tại" required htmlFor="city" error={errors.city}>
          <SelectInput
            id="city"
            autoComplete="address-level1"
            value={draft.city}
            invalid={!!errors.city}
            onChange={e => update({ city: e.target.value })}
            className={draft.city ? '' : 'text-[#a1a1a6]'}
          >
            <option value="" disabled>
              {tx("Chọn tỉnh / thành phố")}
            </option>
            {draft.city && draft.city !== ABROAD && !ALL_PROVINCES.some(p => p.value === draft.city) && (
              <option value={draft.city}>{tx(draft.city)}</option>
            )}
            <ProvinceOptions />
            <option value={ABROAD}>{tx(ABROAD)}</option>
          </SelectInput>
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field
          label="Số điện thoại di động"
          required
          htmlFor="phone"
          error={errors.phone || (phoneTooLong(draft.phone) ? phoneProblem(draft.phone) || undefined : undefined)}
          hint="Số Việt Nam (0912 345 678) hoặc số nước ngoài có mã quốc gia (+61 412 345 678)"
        >
          <TextInput
            id="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="0912 345 678"
            value={draft.phone}
            invalid={!!errors.phone || phoneTooLong(draft.phone)}
            maxLength={20} onChange={e => update({ phone: e.target.value })}
          />
        </Field>
        <Field
          label="Email"
          required
          htmlFor="email"
          error={
            errors.email ||
            (emailTouched && emailFix ? emailTypoMessage(emailFix) : undefined) ||
            (emailTouched && draft.email.trim() && !isValidEmail(draft.email) ? 'Email không đúng định dạng (VD: ten@gmail.com)' : undefined)
          }
          hint={emailLocked ? 'Email đăng nhập — không thể thay đổi.' : 'Đội ngũ casting sẽ liên hệ qua email này.'}
        >
          <TextInput
            id="email"
            disabled={emailLocked}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={tx("ban@email.com")}
            value={draft.email}
            invalid={!!errors.email || (emailTouched && (!!emailFix || (!!draft.email.trim() && !isValidEmail(draft.email))))}
            onBlur={() => setEmailTouched(true)}
            maxLength={160} onChange={e => update({ email: e.target.value })}
          />
          {emailFix && (
            <button type="button" onClick={() => update({ email: emailFix })} className="mt-2 text-[14px] font-semibold text-[var(--dv-link,#0066cc)] underline underline-offset-2">
              {tx(`Sửa thành ${emailFix}`)}
            </button>
          )}
        </Field>
      </div>

      <Field label="Địa chỉ thường trú / tạm trú" htmlFor="address">
        <TextInput
          id="address"
          autoComplete="street-address"
          placeholder={tx("Số nhà, đường…")}
          value={draft.address}
          maxLength={300} onChange={e => update({ address: e.target.value })}
        />
      </Field>

      {age !== null && age < 18 && (
        <div className="rounded-[14px] bg-[#fff8e6] p-4">
          <Field
            label="Phụ huynh / Người giám hộ (diễn viên dưới 18 tuổi)"
            required
            htmlFor="guardian"
            error={errors.parent_guardian_name}
          >
            <TextInput
              id="guardian"
              placeholder={tx("Họ tên phụ huynh – Số điện thoại")}
              value={draft.parent_guardian_name}
              invalid={!!errors.parent_guardian_name}
              maxLength={200} onChange={e => update({ parent_guardian_name: e.target.value })}
            />
          </Field>
        </div>
      )}
    </div>
  );
}

/* ---------------- Bước 2 ---------------- */
function NumberField({
  id,
  label,
  unit,
  required,
  value,
  error,
  placeholder,
  onChange
}: {
  id: string;
  label: string;
  unit?: string;
  required?: boolean;
  value: string;
  error?: string;
  placeholder: string;
  onChange: (v: string) => void;
}) {
  const tx = useTx();
  return (
    <Field label={label} required={required} htmlFor={id} error={error}>
      <div className="relative">
        <TextInput
          id={id}
          type="text"
          inputMode="decimal"
          placeholder={tx(placeholder)}
          value={value}
          invalid={!!error}
          onChange={e => onChange(e.target.value.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 5))}
          className={unit ? 'pr-12' : ''}
        />
        {unit && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] text-[var(--dv-text-secondary)]">{tx(unit)}</span>}
      </div>
    </Field>
  );
}

export function StepBody({ draft, update, errors }: StepProps) {
  const tx = useTx();
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5">
        <NumberField id="height" label="Chiều cao" unit="cm" required placeholder="170" value={draft.height_cm} error={errors.height_cm} onChange={v => update({ height_cm: v })} />
        <NumberField id="weight" label="Cân nặng" unit="kg" required placeholder="55" value={draft.weight_kg} error={errors.weight_kg} onChange={v => update({ weight_kg: v })} />
        <NumberField id="shoe" label="Size giày" placeholder="38" value={draft.shoe_size} onChange={v => update({ shoe_size: v })} />
      </div>
      <div className="grid grid-cols-3 gap-3 sm:gap-5">
        <NumberField id="chest" label="Vòng 1 · Ngực" unit="cm" placeholder="84" value={draft.chest_cm} error={errors.chest_cm} onChange={v => update({ chest_cm: v })} />
        <NumberField id="waist" label="Vòng 2 · Eo" unit="cm" placeholder="64" value={draft.waist_cm} error={errors.waist_cm} onChange={v => update({ waist_cm: v })} />
        <NumberField id="hip" label="Vòng 3 · Hông" unit="cm" placeholder="90" value={draft.hip_cm} error={errors.hip_cm} onChange={v => update({ hip_cm: v })} />
      </div>
      <Divider />
      <div>
        <p className="dv-field-label">{tx("Hình xăm")}</p>
        <ChipGroup
          label="Vị trí hình xăm"
          options={TATTOO_OPTIONS}
          exclusive="none"
          value={draft.tattoos_piercings.filter(v => !isPiercing(v))}
          onChange={v => update({ tattoos_piercings: [...v, ...draft.tattoos_piercings.filter(isPiercing)] })}
        />
        <p className="dv-field-label mt-5">{tx("Xỏ khuyên")}</p>
        <ChipGroup
          label="Vị trí xỏ khuyên"
          options={PIERCING_OPTIONS}
          exclusive="pierce_none"
          value={draft.tattoos_piercings.filter(isPiercing)}
          onChange={v => update({ tattoos_piercings: [...draft.tattoos_piercings.filter(x => !isPiercing(x)), ...v] })}
        />
      </div>
    </div>
  );
}

/* ---------------- Bước 3 ---------------- */
/** Giới hạn ký tự ô tên phim / thương hiệu / nhân vật (khớp máy chủ). */
const EXPERIENCE_TEXT_MAX = 200;

/** Bộ đếm ký tự nhỏ, chỉ hiện khi gần chạm giới hạn. */
function CharCount({ value, max }: { value: string; max: number }) {
  const tx = useTx();
  if (value.length < max * 0.75) return null;
  return (
    <p className={`mt-1 text-right text-[12px] ${value.length >= max ? 'text-[var(--dv-red)]' : 'text-[var(--dv-text-tertiary)]'}`}>
      {tx(value.length)}/{tx(max)}
      {tx(value.length > max ? ` · vượt ${value.length - max} ký tự, vui lòng rút gọn` : value.length === max ? ' · đã đủ giới hạn' : '')}
    </p>
  );
}
const EXPERIENCE_SECTIONS: { kind: ExperienceKind; title: string; titleLabel: string; titlePh: string; extraLabel: string; extraPh: string }[] = [
  { kind: 'feature_films', title: 'Phim điện ảnh', titleLabel: 'Tên phim', titlePh: 'VD: Mai, Lật Mặt 7…', extraLabel: 'Tên nhân vật', extraPh: 'VD: Sâu' },
  { kind: 'web_dramas', title: 'Web drama & phim ngắn', titleLabel: 'Tên dự án', titlePh: 'Tên web drama / phim ngắn', extraLabel: 'Tên nhân vật', extraPh: 'Nhân vật' },
  { kind: 'tv_shows', title: 'Phim truyền hình', titleLabel: 'Tên phim', titlePh: 'Tên phim truyền hình', extraLabel: 'Tên nhân vật', extraPh: 'Nhân vật' },
  { kind: 'commercials', title: 'Quảng cáo (TVC)', titleLabel: 'Thương hiệu', titlePh: 'VD: Vinamilk (mỗi nhãn hàng 1 dòng)', extraLabel: 'Ghi chú', extraPh: 'Chiến dịch / vai trò' },
  { kind: 'music_videos', title: 'MV ca nhạc', titleLabel: 'Tên bài hát', titlePh: 'Tên MV', extraLabel: 'Ca sĩ', extraPh: 'Tên ca sĩ' }
];

export function StepExperience({ draft, update }: StepProps) {
  const tx = useTx();
  const setList = (kind: ExperienceKind, list: ExperienceEntry[]) => update({ experience: { ...draft.experience, [kind]: list } });
  const total = Object.values(draft.experience).reduce((n, l) => n + l.length, 0);

  return (
    <div className="space-y-6">
      {total === 0 && (
        <p className="rounded-[14px] bg-[var(--dv-bg-alt)] p-4 text-[14px] leading-[1.43] text-[var(--dv-text-secondary)]">
          {tx("Chưa có kinh nghiệm? Không sao — bạn có thể bỏ qua bước này. Nhiều dự án đang tìm gương mặt mới.")}
        </p>
      )}
      {EXPERIENCE_SECTIONS.map((sec, si) => {
        const list = draft.experience[sec.kind];
        return (
          <div key={sec.kind} className="space-y-4">
            {si > 0 && <Divider />}
            <SectionTitle
              title={tx(sec.title)}
              action={
                <button
                  type="button"
                  className="dv-link shrink-0 text-[15px]"
                  onClick={() => setList(sec.kind, [...list, { id: newId(), title: '', role: 'supporting', character: '', year: '' }])}
                >
                  <Plus className="h-4 w-4" /> {tx("Thêm")}
                </button>
              }
            />
            {sec.kind === 'commercials' && list.length > 0 && (
              <p className="-mt-2 text-[13px] text-[var(--dv-text-secondary)]">{tx("Mỗi nhãn hàng để 1 dòng riêng, bấm “+ Thêm” để thêm nhãn hàng khác.")}</p>
            )}
            {list.map((item, idx) => {
              const patch = (p: Partial<ExperienceEntry>) => setList(sec.kind, list.map((x, i) => (i === idx ? { ...x, ...p } : x)));
              return (
                <div key={item.id} className="rounded-[14px] bg-[var(--dv-bg-alt)] p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                    <Field label={sec.titleLabel} htmlFor={`${item.id}-t`}>
                      <TextInput id={`${item.id}-t`} placeholder={tx(sec.titlePh)} value={item.title} maxLength={EXPERIENCE_TEXT_MAX} onChange={e => patch({ title: e.target.value })} />
                      <CharCount value={item.title} max={EXPERIENCE_TEXT_MAX} />
                    </Field>
                    <Field label={sec.extraLabel} htmlFor={`${item.id}-c`}>
                      <TextInput id={`${item.id}-c`} placeholder={tx(sec.extraPh)} value={item.character} maxLength={EXPERIENCE_TEXT_MAX} onChange={e => patch({ character: e.target.value })} />
                      <CharCount value={item.character} max={EXPERIENCE_TEXT_MAX} />
                    </Field>
                  </div>
                  <div className="mt-3 grid grid-cols-[minmax(0,1fr)_96px_auto] items-end gap-3">
                    <Field label="Vai trò" htmlFor={`${item.id}-r`}>
                      <SelectInput id={`${item.id}-r`} value={item.role} onChange={e => patch({ role: e.target.value as ExperienceEntry['role'] })}>
                        {FILM_ROLE_OPTIONS.map(o => (
                          <option key={o.id} value={o.id}>
                            {tx(o.label)}
                          </option>
                        ))}
                      </SelectInput>
                    </Field>
                    <Field label="Năm" htmlFor={`${item.id}-y`}>
                      <TextInput
                        id={`${item.id}-y`}
                        inputMode="numeric"
                        placeholder="2025"
                        value={item.year}
                        onChange={e => patch({ year: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                      />
                    </Field>
                    <button
                      type="button"
                      aria-label={tx("Xoá dòng này")}
                      onClick={() => setList(sec.kind, list.filter((_, i) => i !== idx))}
                      className="flex h-12 w-12 items-center justify-center rounded-[12px] text-[var(--dv-text-secondary)] transition-colors hover:bg-white hover:text-[var(--dv-red)]"
                    >
                      <Trash2 className="h-[18px] w-[18px]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Bước 4 ---------------- */
export function StepSkills({ draft, update }: StepProps) {
  const tx = useTx();
  const groups: { key: keyof CastingDraft; label: string; options: string[]; format?: (s: string) => string; placeholder?: string }[] = [
    { key: 'accents', label: 'Giọng nói vùng miền', options: ACCENT_OPTIONS, format: s => `Giọng ${s}` },
    { key: 'languages', label: 'Ngoại ngữ', options: LANGUAGE_OPTIONS, placeholder: 'VD: Tiếng Indonesia' },
    { key: 'martial_arts', label: 'Võ thuật & Cascadeur', options: MARTIAL_ARTS_OPTIONS, placeholder: 'VD: Bình Định, Sambo' },
    { key: 'instruments', label: 'Nhạc cụ biểu diễn', options: INSTRUMENT_OPTIONS, placeholder: 'VD: Sáo trúc, Đàn tranh' },
    { key: 'dancing', label: 'Vũ đạo', options: DANCE_OPTIONS, placeholder: 'VD: Múa dân gian, Latin' },
    { key: 'sports', label: 'Thể thao', options: SPORT_OPTIONS, placeholder: 'VD: Bóng rổ, Cưỡi ngựa' }
  ];
  return (
    <div className="space-y-6">
      {groups.map((g, i) => (
        <div key={g.key} className="space-y-3">
          {i > 0 && <Divider />}
          <p className="dv-field-label !mb-0 pt-1">{tx(g.label)}</p>
          {g.placeholder ? (
            <SkillChips
              label={g.label}
              options={g.options}
              value={draft[g.key] as string[]}
              placeholder={tx(g.placeholder)}
              onChange={v => update({ [g.key]: v } as Partial<CastingDraft>)}
            />
          ) : (
            <ChipGroup
              label={g.label}
              options={g.options.map(o => ({ id: o, label: g.format ? g.format(o) : o }))}
              value={draft[g.key] as string[]}
              onChange={v => update({ [g.key]: v } as Partial<CastingDraft>)}
            />
          )}
        </div>
      ))}
    </div>
  );
}

/** Chip chọn sẵn + nút "Thêm khác" để tự gõ kỹ năng chưa có trong danh sách. */
function SkillChips({
  label,
  options,
  value,
  placeholder,
  onChange
}: {
  label: string;
  options: string[];
  value: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
}) {
  const tx = useTx();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  // Mục tự thêm hiện thành chip ngay sau danh sách có sẵn; bỏ chọn thì ẩn đi
  const custom = value.filter(v => !options.some(o => o.toLowerCase() === v.toLowerCase()));
  const full = value.length >= SKILL_GROUP_MAX;

  const add = () => {
    const next = normalizeSkills(options, [...value, text]);
    onChange(next);
    setText('');
    setAdding(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ChipGroup label={label} options={[...options, ...custom]} value={value} onChange={onChange} />
      {adding ? (
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <input
            autoFocus
            value={text}
            maxLength={CUSTOM_SKILL_MAX_LENGTH}
            placeholder={tx(placeholder)}
            aria-label={tx(`Thêm ${label.toLowerCase()} khác`)}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (text.trim()) add();
              }
              if (e.key === 'Escape') setAdding(false);
            }}
            className="h-10 min-w-0 flex-1 rounded-full border border-[#d2d2d7] bg-white px-4 text-[14px] tracking-[-0.016em] text-[var(--dv-text)] outline-none transition-colors placeholder:text-[var(--dv-text-tertiary)] focus:border-[var(--dv-accent)] sm:w-[240px] sm:flex-none"
          />
          <button
            type="button"
            onClick={add}
            disabled={!text.trim()}
            className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-[var(--dv-accent)] px-5 text-[14px] font-medium tracking-[-0.016em] text-white transition-opacity hover:bg-[var(--dv-accent-hover)] disabled:cursor-not-allowed disabled:opacity-30"
          >
            {tx("Thêm")}
          </button>
          <button
            type="button"
            onClick={() => {
              setText('');
              setAdding(false);
            }}
            className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3 text-[14px] tracking-[-0.016em] text-[var(--dv-text-secondary)] transition-colors hover:bg-[var(--dv-bg-alt)] hover:text-[var(--dv-text)]"
          >
            {tx("Huỷ")}
          </button>
        </div>
      ) : (
        !full && (
          <button type="button" onClick={() => setAdding(true)} className="dv-chip !gap-1.5 !pr-4 text-[var(--dv-accent)]">
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            <span>{tx("Thêm khác")}</span>
          </button>
        )
      )}
    </div>
  );
}

/* ---------------- Bước 5 ---------------- */
export function StepWillingness({ draft, update }: StepProps) {
  const tx = useTx();
  const cities = draft.willing_work_cities;
  // Chip hiển thị: địa bàn mặc định + các tỉnh/thành người điền đã thêm
  const extraCities = cities.filter(c => !CITY_OPTIONS.includes(c));
  const chipOptions = [...CITY_OPTIONS, ...extraCities].map(c => ({ id: c, label: provinceLabel(c) }));

  const isChecked = (ids: string[]) => ids.every(id => draft.role_willingness.includes(id));
  const toggle = (ids: string[]) =>
    update({
      role_willingness: isChecked(ids)
        ? draft.role_willingness.filter(x => !ids.includes(x))
        : Array.from(new Set([...draft.role_willingness, ...ids]))
    });

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <p className="dv-field-label !mb-0">{tx("Sẵn sàng quay tại")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <ChipGroup
            label="Địa bàn sẵn sàng quay"
            options={chipOptions}
            value={cities}
            onChange={next => {
              // Tỉnh/thành thêm vào mà bị bỏ chọn thì ẩn khỏi danh sách chip
              update({ willing_work_cities: next });
            }}
          />
          <label className="dv-chip relative !gap-1.5 !pr-4 text-[var(--dv-accent)]">
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            <span>{tx("Thêm tỉnh / thành")}</span>
            <select
              aria-label={tx("Thêm tỉnh / thành phố sẵn sàng quay")}
              value=""
              onChange={e => {
                const v = e.target.value;
                if (v && !cities.includes(v)) update({ willing_work_cities: [...cities, v] });
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            >
              <option value="">{tx("Chọn tỉnh / thành phố")}</option>
              <ProvinceOptions exclude={[...CITY_OPTIONS, ...cities]} />
            </select>
          </label>
        </div>
      </div>
      <Divider />
      <div className="space-y-3">
        <div>
          <p className="dv-field-label !mb-1">{tx("Mức độ cởi mở với các phân cảnh đặc biệt")}</p>
          <p className="dv-field-hint !mt-0">{tx("Chỉ chọn những gì bạn thật sự thoải mái. Thông tin này chỉ dùng để ghép vai phù hợp.")}</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ROLE_WILLINGNESS_OPTIONS.map(o => (
            <CheckOption key={o.key} checked={isChecked(o.ids)} onChange={() => toggle(o.ids)}>
              {tx(o.label)}
            </CheckOption>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Bước 6 ---------------- */
export function StepMedia({ draft, update, errors, application }: StepProps) {
  const tx = useTx();
  const socials: { key: keyof CastingDraft['social_links']; kind: LinkKind; label: string; ph: string }[] = [
    { key: 'facebook', kind: 'facebook', label: 'Facebook', ph: 'Link hoặc tên tài khoản' },
    { key: 'instagram', kind: 'instagram', label: 'Instagram', ph: 'Link hoặc @tên tài khoản' },
    { key: 'tiktok', kind: 'tiktok', label: 'TikTok', ph: 'Link hoặc @tên tài khoản' },
    { key: 'showreel_url', kind: 'showreel', label: 'Showreel (YouTube / Drive)', ph: 'Link YouTube / Drive' }
  ];
  const setSocial = (key: keyof CastingDraft['social_links'], value: string) => update({ social_links: { ...draft.social_links, [key]: value } });
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5">
        <PhotoUpload kind="headshot" label="Chân dung / Portrait" hint="Góc thẳng, rõ mặt, không filter" required value={draft.headshot_url} error={errors.headshot_url} onChange={url => update({ headshot_url: url })} />
        <PhotoUpload kind="fullbody" label="Toàn thân / Full-body" hint="Đứng thẳng, thấy rõ dáng người" required value={draft.fullbody_url} error={errors.fullbody_url} onChange={url => update({ fullbody_url: url })} />
        <div className="col-span-2 sm:col-span-1">
          <div className="mx-auto max-w-[50%] sm:max-w-none">
            <PhotoUpload kind="compcard" label="Góc nghiêng / Comp-card" hint="Không bắt buộc" value={draft.compcard_url} onChange={url => update({ compcard_url: url })} />
          </div>
        </div>
      </div>
      <p className="text-[12px] leading-[1.33] text-[var(--dv-text-secondary)]">
        {tx("Ảnh JPG, PNG hoặc ảnh chụp từ điện thoại. Ảnh sẽ được tự động tối ưu dung lượng trước khi tải lên.")}
      </p>
      <GalleryEditor draft={draft} update={update} />
      {application && (
        <>
          <Divider />
          <SectionTitle
            title={tx(`Self-tape · ${application.roleName}`)}
            desc={
              application.selftapeBrief ||
              `Video thử vai cho ${application.projectName}. Tải lên YouTube (không công khai) hoặc Google Drive rồi dán link. Tên kênh / tài khoản không nên chứa SĐT, email.`
            }
          />
          {application.selftapeRequests && application.selftapeRequests.length > 0 ? (
            <>
              <SelftapeRequestsInput
                requests={application.selftapeRequests}
                library={[]}
                value={draft.selftape_items || []}
                onChange={selftape_items => update({ selftape_items })}
                idPrefix="selftape"
                errors={Object.fromEntries(application.selftapeRequests.map(q => [q.id, errors[`selftape_${q.id}`]]).filter(([, v]) => v))}
              />
              <ExtraSelftapes defaultOpen={!!draft.selftape_url}>
                <Field label="Link self-tape khác" htmlFor="selftape" error={errors.selftape_url} hint="Không bắt buộc">
                  <TextInput
                    id="selftape"
                    type="url"
                    inputMode="url"
                    placeholder={tx("https://youtube.com/… hoặc https://drive.google.com/…")}
                    value={draft.selftape_url}
                    invalid={!!errors.selftape_url}
                    onChange={e => update({ selftape_url: e.target.value })}
                  />
                </Field>
              </ExtraSelftapes>
            </>
          ) : (
            <Field
              label="Link self-tape"
              required={application.selftapeRequired}
              htmlFor="selftape"
              error={errors.selftape_url}
              hint={application.selftapeRequired ? undefined : 'Không bắt buộc, nhưng giúp tăng cơ hội được chọn.'}
            >
              <TextInput
                id="selftape"
                type="url"
                inputMode="url"
                placeholder={tx("https://youtube.com/… hoặc https://drive.google.com/…")}
                value={draft.selftape_url}
                invalid={!!errors.selftape_url}
                onChange={e => update({ selftape_url: e.target.value })}
              />
            </Field>
          )}
        </>
      )}
      <Divider />
      <SectionTitle title={tx("Mạng xã hội & Showreel")} desc="Giúp đạo diễn xem thêm hình ảnh và khả năng diễn xuất của bạn." />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {socials.map(s => {
          const v = draft.social_links[s.key];
          // Gõ xong (rời ô): tự thêm https://, đổi @tên thành link, "không sử dụng" → để trống. Không hiểu được thì chỉ nhắc, không chặn.
          const unclear = !!v.trim() && normalizeLink(v, s.kind) === null;
          return (
            <Field key={s.key} label={s.label} htmlFor={`social-${s.key}`} hint={unclear ? 'Chưa nhận ra link này. Không có thì để trống.' : 'Không bắt buộc'}>
              <TextInput
                id={`social-${s.key}`}
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={tx(s.ph)}
                value={v}
                onChange={e => setSocial(s.key, e.target.value)}
                onBlur={() => {
                  const n = normalizeLink(v, s.kind);
                  if (n !== null && n !== v) setSocial(s.key, n);
                }}
              />
            </Field>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Bước 7 ---------------- */
function emptyTraining(school: string): TrainingEntry {
  return {
    id: newId(),
    school,
    custom_school: '',
    act_level: 'ACT1',
    program_type: school === ACT_ACADEMY_SCHOOL ? 'short_course' : 'university',
    major: '',
    class_code: '',
    term_name: '',
    start_date: '',
    end_date: '',
    status: 'completed',
    instructor: '',
    evaluation: ''
  };
}

const REGIONS: SchoolRegion[] = ['north', 'central', 'south'];

function SchoolSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const tx = useTx();
  return (
    <SelectInput id={id} value={value} onChange={e => onChange(e.target.value)}>
      <option value={ACT_ACADEMY_SCHOOL}>{tx("ACT Academy")}</option>
      {REGIONS.map(region => (
        <optgroup key={region} label={SCHOOL_REGION_LABELS[region]}>
          {ART_SCHOOLS.filter(s => s.region === region).map(s => (
            <option key={s.name} value={s.name}>
              {tx(s.name)}
            </option>
          ))}
        </optgroup>
      ))}
      <option value={OTHER_SCHOOL}>{tx(OTHER_SCHOOL)}</option>
    </SelectInput>
  );
}

function TrainingCard({
  item,
  index,
  errors,
  onChange,
  onRemove
}: {
  item: TrainingEntry;
  index: number;
  errors: StepErrors;
  onChange: (p: Partial<TrainingEntry>) => void;
  onRemove: () => void;
}) {
  const tx = useTx();
  const isAct = item.school === ACT_ACADEMY_SCHOOL;
  const isCustom = item.school === OTHER_SCHOOL;
  const school = ART_SCHOOLS.find(s => s.name === item.school);
  const pid = item.id;

  return (
    <div className="rounded-[18px] border border-[#e8e8ed] bg-white p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-[14px] font-semibold text-[var(--dv-text-secondary)]">{tx("Khóa học")} {tx(index + 1)}</span>
        <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 text-[14px] text-[var(--dv-text-secondary)] hover:text-[var(--dv-red)]">
          <Trash2 className="h-4 w-4" /> {tx("Xoá")}
        </button>
      </div>

      <div className="space-y-4">
        <Field label="Nơi đào tạo" required htmlFor={`${pid}-school`} hint={school ? `${school.group} · ${school.city}` : undefined}>
          <SchoolSelect id={`${pid}-school`} value={item.school} onChange={v => onChange({ school: v, program_type: v === ACT_ACADEMY_SCHOOL ? 'short_course' : item.program_type })} />
        </Field>

        {isCustom && (
          <Field label="Tên cơ sở đào tạo" required htmlFor={`${pid}-custom`} error={errors[`training_${index}_school`]}>
            <TextInput
              id={`${pid}-custom`}
              placeholder={tx("Lớp tư nhân, workshop, trường khác…")}
              value={item.custom_school}
              invalid={!!errors[`training_${index}_school`]}
              maxLength={200} onChange={e => onChange({ custom_school: e.target.value })}
            />
          </Field>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {isAct ? (
            <Field label="Cấp độ khóa học" required htmlFor={`${pid}-level`}>
              <SelectInput id={`${pid}-level`} value={item.act_level} onChange={e => onChange({ act_level: e.target.value as TrainingEntry['act_level'] })}>
                {ACT_LEVEL_OPTIONS.map(o => (
                  <option key={o.id} value={o.id}>
                    {tx(o.label)}
                  </option>
                ))}
              </SelectInput>
            </Field>
          ) : (
            <Field label="Hệ đào tạo" required htmlFor={`${pid}-program`}>
              <SelectInput id={`${pid}-program`} value={item.program_type} onChange={e => onChange({ program_type: e.target.value as ExternalProgramType })}>
                {(Object.keys(EXTERNAL_PROGRAM_LABELS) as ExternalProgramType[]).map(k => (
                  <option key={k} value={k}>
                    {tx(EXTERNAL_PROGRAM_LABELS[k])}
                  </option>
                ))}
              </SelectInput>
            </Field>
          )}
          <Field label={isAct ? 'Mã lớp học' : 'Mã lớp / Chuyên ngành'} required={isAct} htmlFor={`${pid}-class`} error={errors[`training_${index}_class`]}>
            <TextInput
              id={`${pid}-class`}
              placeholder={tx(isAct ? 'VD: ACT1-37B, ACT2-38B…' : 'VD: Diễn viên kịch – điện ảnh')}
              value={isAct ? item.class_code : item.major}
              invalid={!!errors[`training_${index}_class`]}
              maxLength={isAct ? 60 : 200} onChange={e => onChange(isAct ? { class_code: e.target.value } : { major: e.target.value })}
            />
          </Field>
          <Field label={isAct ? 'Tên Term / Khóa' : 'Niên khóa / Khóa'} htmlFor={`${pid}-term`}>
            <TextInput
              id={`${pid}-term`}
              placeholder={tx(isAct ? 'VD: Khóa 37B (11/2025)' : 'VD: K42 (2020–2024)')}
              value={item.term_name}
              maxLength={120} onChange={e => onChange({ term_name: e.target.value })}
            />
          </Field>
        </div>

        <div className={`grid grid-cols-2 gap-4 ${isAct ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
          <Field label="Ngày bắt đầu" htmlFor={`${pid}-start`}>
            <TextInput id={`${pid}-start`} type="date" value={item.start_date} onChange={e => onChange({ start_date: e.target.value })} />
          </Field>
          <Field label="Ngày kết thúc" htmlFor={`${pid}-end`}>
            <TextInput id={`${pid}-end`} type="date" min={item.start_date || undefined} value={item.end_date} onChange={e => onChange({ end_date: e.target.value })} />
          </Field>
          <Field label="Trạng thái" htmlFor={`${pid}-status`} className={isAct ? '' : 'col-span-2 sm:col-span-1'}>
            <SelectInput id={`${pid}-status`} value={item.status} onChange={e => onChange({ status: e.target.value as TrainingEntry['status'] })}>
              {ENROLLMENT_STATUS_OPTIONS.map(o => (
                <option key={o.id} value={o.id}>
                  {tx(o.label)}
                </option>
              ))}
            </SelectInput>
          </Field>
          {isAct && (
            <Field label="Giảng viên phụ trách" htmlFor={`${pid}-instructor`}>
              <TextInput id={`${pid}-instructor`} placeholder={tx("VD: Đạo diễn Vũ Trần")} value={item.instructor} maxLength={120} onChange={e => onChange({ instructor: e.target.value })} />
            </Field>
          )}
        </div>

        <Field label={isAct ? 'Đánh giá / Nhận xét chuyên môn của giảng viên' : 'Đánh giá / Thành tích nổi bật'} htmlFor={`${pid}-eval`}>
          <TextInput
            id={`${pid}-eval`}
            placeholder={tx(isAct ? 'VD: Nắm vững kỹ thuật đài từ, biểu cảm tốt trước ống kính…' : 'VD: Tốt nghiệp loại Giỏi, vai chính vở diễn tốt nghiệp…')}
            value={item.evaluation}
            maxLength={1000} onChange={e => onChange({ evaluation: e.target.value })}
          />
        </Field>
      </div>
    </div>
  );
}

export function StepTraining({ draft, update, errors }: StepProps) {
  const tx = useTx();
  const setTrainings = (t: TrainingEntry[]) => update({ trainings: t });
  return (
    <div className="space-y-5">
      <p className="text-[15px] leading-[1.47] text-[var(--dv-text-secondary)]">
        {tx("Khai báo các khóa diễn xuất bạn đã hoặc đang theo học — tại ACT Academy hoặc các trường nghệ thuật khác. Bạn có thể thêm nhiều nơi đào tạo. Nếu chưa từng học, có thể bỏ qua bước này.")}
      </p>

      {draft.trainings.map((t, i) => (
        <TrainingCard
          key={t.id}
          item={t}
          index={i}
          errors={errors}
          onChange={p => setTrainings(draft.trainings.map(x => (x.id === t.id ? { ...x, ...p } : x)))}
          onRemove={() => setTrainings(draft.trainings.filter(x => x.id !== t.id))}
        />
      ))}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setTrainings([...draft.trainings, emptyTraining(ACT_ACADEMY_SCHOOL)])}
          className="flex min-h-[64px] items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#c7c7cc] text-[15px] font-medium text-[var(--dv-accent)] transition-colors hover:border-[var(--dv-accent)] hover:bg-[rgba(29,29,31,0.04)]"
        >
          <Plus className="h-4 w-4" /> {tx("Đã học tại ACT Academy")}
        </button>
        <button
          type="button"
          onClick={() => setTrainings([...draft.trainings, emptyTraining(ART_SCHOOLS[0].name)])}
          className="flex min-h-[64px] items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#c7c7cc] text-[15px] font-medium text-[var(--dv-accent)] transition-colors hover:border-[var(--dv-accent)] hover:bg-[rgba(29,29,31,0.04)]"
        >
          <Plus className="h-4 w-4" /> {tx("Đã học tại trường khác")}
        </button>
      </div>
    </div>
  );
}

/** Ảnh cá nhân thêm (tối đa 6), mỗi ảnh có chú thích — VD: ảnh từ dự án đã tham gia. */
function GalleryEditor({ draft, update }: Pick<StepProps, 'draft' | 'update'>) {
  const tx = useTx();
  const gallery = draft.gallery || [];
  const setAt = (i: number, patch: Partial<{ url: string; caption: string }>) =>
    update({ gallery: gallery.map((g, k) => (k === i ? { ...g, ...patch } : g)) });
  const removeAt = (i: number) => update({ gallery: gallery.filter((_, k) => k !== i) });
  return (
    <div>
      <Divider />
      <SectionTitle
        title={tx("Ảnh cá nhân khác")}
        desc={`Không bắt buộc · tối đa ${MAX_GALLERY} ảnh. Thêm ảnh từ dự án đã tham gia, ảnh hậu trường… kèm chú thích ngắn.`}
      />
      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5">
        {gallery.map((g, i) => (
          <div key={i} className="space-y-2">
            <PhotoUpload
              kind="gallery"
              label={`Ảnh ${i + 1}`}
              hint="Ảnh từ dự án, hậu trường…"
              value={g.url}
              onChange={url => (url ? setAt(i, { url }) : removeAt(i))}
            />
            <TextInput
              value={g.caption}
              onChange={e => setAt(i, { caption: e.target.value.slice(0, 200) })}
              placeholder={tx("Chú thích, VD: Phim Mai (2024) — vai Linh")}
              aria-label={tx(`Chú thích ảnh ${i + 1}`)}
            />
          </div>
        ))}
        {gallery.length < MAX_GALLERY && (
          <button
            type="button"
            onClick={() => update({ gallery: [...gallery, { url: '', caption: '' }] })}
            className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 rounded-[16px] border border-dashed border-[#c7c7cc] bg-[#fbfbfd] text-[15px] font-medium hover:border-[#86868b] sm:mt-[26px]"
          >
            <span className="text-[28px] leading-none">+</span> {tx("Thêm ảnh")}
          </button>
        )}
      </div>
    </div>
  );
}
