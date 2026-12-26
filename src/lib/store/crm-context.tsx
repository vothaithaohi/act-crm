'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  Lead, 
  TalentProfile, 
  LeadStatus, 
  normalizeLeadStatus,
  AcademicProfile,
  CastingFilterCriteria, 
  Profile, 
  UserRole, 
  Permission, 
  WebhookLog,
  TalentReviewStatus,
  hasPermission, 
  getReviewStatus,
  ROLE_DETAILS,
  ROLE_PERMISSIONS
} from '@/lib/types/crm';
import seedData from '@/data/seed_data.json';
import { calculateAge } from '@/lib/utils';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { authedFetch } from '@/lib/supabase/authed-fetch';
import { sendActivationEmail } from '@/lib/talents/activation-email';
import { matchesPerson } from '@/lib/person-search';
import { readViewAs, writeViewAs } from '@/lib/supabase/preview-lock';

export const INITIAL_TEAM_MEMBERS: Profile[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    role: 'super_admin',
    full_name: 'Ban Giám Đốc ACT',
    email: 'admin@act.edu.vn',
    phone: '0901234567',
    department: 'Ban Giám Đốc',
    password: 'admin',
    status: 'active',
    last_login: '2025-01-01T00:00:00Z',
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2025-01-01T00:00:00Z'
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    role: 'sales',
    full_name: 'Trần Thảo My (Tư Vấn)',
    email: 'sales@act.edu.vn',
    phone: '0912345678',
    department: 'Phòng Tuyển Sinh',
    password: 'sales',
    status: 'active',
    last_login: '2025-01-01T00:00:00Z',
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2025-01-01T00:00:00Z'
  },
  {
    id: '00000000-0000-0000-0000-000000000003',
    role: 'marketing',
    full_name: 'Nguyễn Hoàng Long (Ads)',
    email: 'mkt@act.edu.vn',
    phone: '0987654321',
    department: 'Phòng Marketing',
    password: 'mkt',
    status: 'active',
    last_login: '2025-01-01T00:00:00Z',
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2025-01-01T00:00:00Z'
  },
  {
    id: '00000000-0000-0000-0000-000000000004',
    role: 'casting',
    full_name: 'Lê Hải Đăng (Casting Lead)',
    email: 'casting@act.edu.vn',
    phone: '0934567890',
    department: 'Bộ Phận Tuyển Vai',
    password: 'casting',
    status: 'active',
    last_login: '2025-01-01T00:00:00Z',
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2025-01-01T00:00:00Z'
  },
  {
    id: '00000000-0000-0000-0000-000000000005',
    role: 'developer',
    full_name: 'Võ Thái Thao (Kỹ Thuật)',
    email: 'dev@act.edu.vn',
    phone: '0967890123',
    department: 'Phòng Kỹ Thuật IT',
    password: 'dev',
    status: 'active',
    last_login: '2025-01-01T00:00:00Z',
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2025-01-01T00:00:00Z'
  }
];

export const INITIAL_WEBHOOK_LOGS: WebhookLog[] = [
  {
    id: 'log-001',
    event: 'leadgen.received',
    source: 'meta_ads',
    status: 'success',
    ip: '31.13.115.12',
    created_at: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
    payload: {
      leadgen_id: '109283746501234',
      form_id: '492817263541',
      form_name: 'ACT_Casting_KhoaDienXuat_MuaHe_2025',
      campaign_name: 'ACT_Growth_ChieuSinh_Q3',
      adset_name: 'Target_HocVien_GenZ_HCM',
      ad_name: 'Video_Interview_HocVien_KhoaTruoc',
      full_name: 'Nguyễn Văn Minh',
      phone: '0918882233',
      email: 'minh.nguyen99@gmail.com',
      course_interest: 'Diễn xuất Điện ảnh Chuyên nghiệp (ACT Pro)'
    }
  },
  {
    id: 'log-002',
    event: 'leadgen.received',
    source: 'meta_ads',
    status: 'success',
    ip: '31.13.115.8',
    created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    payload: {
      leadgen_id: '109283746501235',
      form_id: '492817263541',
      form_name: 'ACT_Casting_KhoaDienXuat_MuaHe_2025',
      campaign_name: 'ACT_Growth_ChieuSinh_Q3',
      adset_name: 'Target_HocVien_GenZ_HCM',
      ad_name: 'Poster_KhoaHoc_ACT_Pro',
      full_name: 'Phạm Thuỳ Dung',
      phone: '0937654321',
      email: 'dung.pham@gmail.com',
      course_interest: 'Khóa Kỹ thuật Giải phóng Hình thể & Giọng nói'
    }
  },
  {
    id: 'log-003',
    event: 'webhook.verify_token',
    source: 'meta_ads',
    status: 'success',
    ip: '31.13.115.1',
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    payload: {
      hub_mode: 'subscribe',
      hub_challenge: '1158204918',
      result: 'challenge_returned_200_ok'
    }
  }
];

interface CRMContextType {
  leads: Lead[];
  talents: TalentProfile[];
  teamMembers: Profile[];
  webhookLogs: WebhookLog[];
  currentUser: Profile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isSupabaseConnected: boolean;
  login: (email: string, password?: string) => Promise<boolean>;
  logout: () => void;
  addLead: (lead: Omit<Lead, 'id' | 'created_at' | 'updated_at'>) => Promise<void>;
  updateLeadStatus: (leadId: string, status: LeadStatus) => Promise<void>;
  updateLead: (lead: Lead) => Promise<void>;
  deleteLead: (leadId: string) => Promise<void>;
  updateLeadAcademicProfile: (leadId: string, profile: AcademicProfile) => Promise<void>;
  convertToTalent: (leadId: string) => Promise<string>;
  getTalentById: (id: string) => TalentProfile | undefined;
  saveTalent: (talent: TalentProfile) => Promise<void>;
  deleteTalent: (id: string) => Promise<void>;
  addTeamMember: (member: Omit<Profile, 'id' | 'created_at' | 'updated_at'>) => Promise<boolean>;
  updateTeamMember: (member: Profile) => Promise<boolean>;
  deleteTeamMember: (id: string) => Promise<void>;
  switchRole: (role: UserRole) => void;
  can: (permission: Permission) => boolean;
  /** Vai trò thật của tài khoản đang đăng nhập */
  realRole: UserRole | null;
  /** Super Admin đang xem giao diện với vai trò khác (null = không xem thử) */
  viewAsRole: UserRole | null;
  setViewAsRole: (role: UserRole | null) => void;
  filterCriteria: CastingFilterCriteria;
  setFilterCriteria: React.Dispatch<React.SetStateAction<CastingFilterCriteria>>;
  resetFilters: () => void;
  filteredTalents: TalentProfile[];
  resetAllData: () => void;
  refreshTalents: () => Promise<void>;
  reviewTalent: (id: string, status: TalentReviewStatus, notes?: string) => Promise<void>;
  pendingSubmissionsCount: number;
}

const initialFilterCriteria: CastingFilterCriteria = {
  searchQuery: '',
  gender: 'all',
  minAge: undefined,
  maxAge: undefined,
  minHeight: undefined,
  maxHeight: undefined,
  minWeight: undefined,
  maxWeight: undefined,
  accents: [],
  languages: [],
  instruments: [],
  martialArts: [],
  danceStyles: [],
  sports: [],
  singingStyles: [],
  roleWillingness: [],
  cities: [],
  genres: [],
  actLevels: [],
  tattoos: 'all',
  reviewStatus: 'all',
  source: 'all',
  trainingSchools: [],
  submittedWithin: 'all',
  submittedFrom: undefined,
  submittedTo: undefined
};

const CRMContext = createContext<CRMContextType | undefined>(undefined);

/** Key do trang nộp hồ sơ dienvienvn.com ghi khi chạy chế độ demo (chưa cấu hình Supabase). */
const LOCAL_SUBMISSIONS_KEY = 'dvvn_local_submissions';

function readLocalSubmissions(): TalentProfile[] {
  try {
    const raw = localStorage.getItem(LOCAL_SUBMISSIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Gộp hồ sơ tự nộp (chế độ demo) vào danh sách, bỏ trùng theo id. */
function mergeLocalSubmissions(list: TalentProfile[]): TalentProfile[] {
  const local = readLocalSubmissions();
  if (local.length === 0) return list;
  const ids = new Set(list.map(t => t.id));
  const fresh = local.filter(t => t && t.id && !ids.has(t.id));
  return fresh.length ? [...fresh, ...list] : list;
}

/** Sắp xếp: hồ sơ mới nộp / mới tạo lên đầu. */
/** Lọc theo thời gian nộp hồ sơ (giờ máy người dùng; nộp = submitted_at, không có thì created_at). */
function submittedInRange(t: TalentProfile, f: CastingFilterCriteria): boolean {
  const time = Date.parse(t.submitted_at || t.created_at || '');
  if (!time) return false;
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOfDay(new Date());
  const DAY = 86400000;
  if (f.submittedWithin === 'today') return time >= today;
  if (f.submittedWithin === '7d') return time >= today - 6 * DAY;
  if (f.submittedWithin === '30d') return time >= today - 29 * DAY;
  if (f.submittedWithin === 'range') {
    const from = f.submittedFrom ? startOfDay(new Date(`${f.submittedFrom}T00:00:00`)) : null;
    const to = f.submittedTo ? startOfDay(new Date(`${f.submittedTo}T00:00:00`)) + DAY : null;
    if (from !== null && time < from) return false;
    if (to !== null && time >= to) return false;
  }
  return true;
}

function sortByNewest(list: TalentProfile[]): TalentProfile[] {
  const time = (t: TalentProfile) => Date.parse(t.submitted_at || t.created_at || '') || 0;
  return [...list].sort((a, b) => time(b) - time(a));
}

export function CRMProvider({ children }: { children: React.ReactNode }) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [talents, setTalents] = useState<TalentProfile[]>([]);
  const [teamMembers, setTeamMembers] = useState<Profile[]>(INITIAL_TEAM_MEMBERS);
  const [webhookLogs, setWebhookLogs] = useState<WebhookLog[]>(INITIAL_WEBHOOK_LOGS);
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSupabaseConnected, setIsSupabaseConnected] = useState(false);
  const [filterCriteria, setFilterCriteria] = useState<CastingFilterCriteria>(initialFilterCriteria);

  const isAuthenticated = currentUser !== null;
  // Super Admin "Xem với vai trò…" (lưu theo tab trình duyệt; chặn ghi dữ liệu trong lúc xem thử)
  const [viewAsState, setViewAsState] = useState<UserRole | null>(null);
  useEffect(() => {
    const saved = readViewAs();
    if (saved && saved in ROLE_PERMISSIONS) setViewAsState(saved as UserRole);
  }, []);
  const realRole = currentUser?.role || null;
  const viewAsRole = realRole === 'super_admin' && viewAsState && viewAsState !== 'super_admin' ? viewAsState : null;
  // Tài khoản không phải Super Admin thì không bao giờ ở chế độ xem thử
  useEffect(() => {
    if (currentUser && currentUser.role !== 'super_admin' && readViewAs()) writeViewAs(null);
  }, [currentUser]);
  const setViewAsRole = (role: UserRole | null) => {
    if (realRole !== 'super_admin') return;
    const next = role && role !== 'super_admin' ? role : null;
    writeViewAs(next);
    setViewAsState(next);
    if (next) toast.success(`Đang xem với vai trò: ${ROLE_DETAILS[next]?.label || next}`, { description: 'Chỉ xem giao diện — thao tác tạo / sửa / xoá không được lưu.' });
    else toast.success('Đã thoát chế độ xem thử');
  };

  /** Tìm hồ sơ nhân sự đang hoạt động theo email đăng nhập. */
  async function fetchStaffProfile(supabase: NonNullable<ReturnType<typeof createClient>>, email: string): Promise<Profile | null> {
    const { data, error } = await supabase.from('profiles').select('*').ilike('email', email).limit(1);
    if (error || !data || data.length === 0) return null;
    const profile = data[0] as Profile;
    return profile.status === 'active' ? profile : null;
  }

  /** Đọc hết bảng theo trang 1000 dòng (Supabase chỉ trả tối đa 1000 dòng mỗi lần). */
  async function selectAll(supabase: NonNullable<ReturnType<typeof createClient>>, table: 'leads' | 'talent_profiles') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select('*').order('created_at', { ascending: false }).order('id').range(from, from + 999);
      if (error) return { data: null, error };
      rows.push(...(data || []));
      if (!data || data.length < 1000) return { data: rows, error: null };
    }
  }

  /** Tải toàn bộ dữ liệu CRM từ Supabase (sau khi đã đăng nhập). */
  async function loadSupabaseData(supabase: NonNullable<ReturnType<typeof createClient>>) {
    const [leadsRes, talentsRes, profilesRes, logsRes] = await Promise.all([
      selectAll(supabase, 'leads'),
      selectAll(supabase, 'talent_profiles'),
      supabase.from('profiles').select('*').order('created_at', { ascending: true }),
      supabase.from('webhook_logs').select('*').order('created_at', { ascending: false })
    ]);
    if (!leadsRes.error) setLeads((leadsRes.data || []).map(l => ({ ...l, status: normalizeLeadStatus(l.status) })) as Lead[]);
    if (!talentsRes.error) setTalents(sortByNewest(((talentsRes.data || []) as TalentProfile[]).filter(t => !t.merged_into)));
    if (!profilesRes.error && profilesRes.data && profilesRes.data.length > 0) setTeamMembers(profilesRes.data as Profile[]);
    if (!logsRes.error) setWebhookLogs((logsRes.data || []) as WebhookLog[]);
    setIsSupabaseConnected(!leadsRes.error && !talentsRes.error);
    const firstError = leadsRes.error || talentsRes.error;
    if (firstError) {
      toast.error('Không tải được dữ liệu từ Supabase', { description: firstError.message });
    }
  }

  // Initialize from Supabase or fallback to localStorage / Excel seed data
  useEffect(() => {
    async function initData() {
      const supabase = createClient();

      if (supabase) {
        // Chế độ Supabase: chỉ tải dữ liệu khi có phiên đăng nhập của nhân sự (RLS chặn mọi truy cập khác)
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const email = session?.user?.email;
          const staff = email ? await fetchStaffProfile(supabase, email) : null;
          if (staff) {
            setCurrentUser(staff);
            await loadSupabaseData(supabase);
          } else {
            if (session) await supabase.auth.signOut({ scope: 'local' });
            setCurrentUser(null);
          }
        } catch (err) {
          console.error('Không kiểm tra được phiên đăng nhập Supabase:', err);
          setCurrentUser(null);
        }
        setIsLoading(false);
        return;
      }

      loadLocalSeed();
      loadLocalTeamMembers();

      // Check existing authenticated session
      checkSession();

      setIsLoading(false);
    }

    function checkSession() {
      try {
        // ALWAYS purge legacy auto-login keys
        localStorage.removeItem('act_crm_current_user');
        localStorage.removeItem('act_crm_session');

        const storedSession = localStorage.getItem('act_crm_auth_session_v3');
        if (storedSession) {
          const session = JSON.parse(storedSession);
          if (session && session.email && session.id && session.role) {
            setCurrentUser(session);
            return;
          }
        }
      } catch (e) {
        console.error('Failed to parse current user session:', e);
      }
      setCurrentUser(null);
    }

    function loadLocalSeed() {
      try {
        const rawLeads = (seedData.leads as unknown as Lead[]) || [];
        const rawTalents = (seedData.talents as unknown as TalentProfile[]) || [];

        // Purge legacy cache keys
        localStorage.removeItem('act_crm_leads_v5');
        localStorage.removeItem('act_crm_talents_v5');

        const storedLeads = localStorage.getItem('act_crm_leads_v6');
        if (storedLeads) {
          const parsedLeads = JSON.parse(storedLeads);
          if (Array.isArray(parsedLeads) && parsedLeads.length >= rawLeads.length) {
            setLeads(parsedLeads.map(l => ({ ...l, status: normalizeLeadStatus(l.status) })));
          } else {
            setLeads(rawLeads.map(l => ({ ...l, status: normalizeLeadStatus(l.status) })));
            localStorage.setItem('act_crm_leads_v6', JSON.stringify(rawLeads));
          }
        } else {
          setLeads(rawLeads.map(l => ({ ...l, status: normalizeLeadStatus(l.status) })));
          localStorage.setItem('act_crm_leads_v6', JSON.stringify(rawLeads));
        }

        const storedTalents = localStorage.getItem('act_crm_talents_v6');
        if (storedTalents) {
          const parsed = JSON.parse(storedTalents);
          if (Array.isArray(parsed) && parsed.length >= rawTalents.length) {
            setTalents(sortByNewest(mergeLocalSubmissions(parsed)));
          } else {
            setTalents(sortByNewest(mergeLocalSubmissions(rawTalents)));
            localStorage.setItem('act_crm_talents_v6', JSON.stringify(rawTalents));
          }
        } else {
          setTalents(sortByNewest(mergeLocalSubmissions(rawTalents)));
          localStorage.setItem('act_crm_talents_v6', JSON.stringify(rawTalents));
        }
      } catch (e) {
        console.error('Failed to load local CRM data:', e);
        const rawLeads = (seedData.leads as unknown as Lead[]) || [];
        setLeads(rawLeads.map(l => ({ ...l, status: normalizeLeadStatus(l.status) })));
        setTalents((seedData.talents as unknown as TalentProfile[]) || []);
      }
    }

    function loadLocalTeamMembers() {
      try {
        const storedMembers = localStorage.getItem('act_crm_team_members');
        if (storedMembers) {
          const parsed = JSON.parse(storedMembers);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const merged = parsed.map(m => {
              const init = INITIAL_TEAM_MEMBERS.find(i => i.email.toLowerCase() === m.email.toLowerCase());
              return {
                ...m,
                password: m.password || init?.password || 'Act@2025'
              };
            });
            setTeamMembers(merged);
            return;
          }
        }
      } catch (e) {
        console.error('Failed to load local team members:', e);
      }
      setTeamMembers(INITIAL_TEAM_MEMBERS);
    }

    initData();
  }, []);

  // Realtime: nhận ngay hồ sơ mới nộp từ dienvienvn.com (cần bật Realtime cho bảng talent_profiles)
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    const channel = supabase
      .channel(`talent_profiles_changes_${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'talent_profiles' }, payload => {
        const incoming = payload.new as TalentProfile;
        if (!incoming?.id) return;
        setTalents(prev => (prev.some(t => t.id === incoming.id) ? prev : [incoming, ...prev]));
        if (incoming.submission_source === 'dienvienvn') {
          toast.info('Có hồ sơ casting mới từ dienvienvn.com', { description: incoming.full_name });
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'talent_profiles' }, payload => {
        const incoming = payload.new as TalentProfile;
        if (!incoming?.id) return;
        setTalents(prev => prev.map(t => (t.id === incoming.id ? { ...t, ...incoming } : t)));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'talent_profiles' }, payload => {
        const oldId = (payload.old as { id?: string })?.id;
        if (oldId) setTalents(prev => prev.filter(t => t.id !== oldId));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Chế độ demo: cập nhật khi tab dienvienvn (cùng trình duyệt) vừa nộp hồ sơ
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_SUBMISSIONS_KEY) {
        setTalents(prev => sortByNewest(mergeLocalSubmissions(prev)));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = async (email: string, password?: string): Promise<boolean> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = (password || '').trim();

    if (!cleanPassword) {
      toast.error('Vui lòng nhập mật khẩu', {
        description: 'Mật khẩu là bắt buộc để đăng nhập vào hệ thống.'
      });
      return false;
    }

    // Chế độ Supabase: xác thực thật bằng Supabase Auth + kiểm tra quyền trong bảng profiles
    const supabase = createClient();
    if (supabase) {
      const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password: cleanPassword });
      if (error) {
        toast.error('Đăng nhập không thành công', {
          description: /not confirmed/i.test(error.message)
            ? 'Tài khoản chưa xác nhận email. Nhờ Ban Giám Đốc bấm Sửa nhân sự này và đặt lại mật khẩu để kích hoạt.'
            : 'Email hoặc mật khẩu không đúng.'
        });
        return false;
      }
      const staff = await fetchStaffProfile(supabase, cleanEmail);
      if (!staff) {
        await supabase.auth.signOut({ scope: 'local' });
        toast.error('Tài khoản chưa được cấp quyền CRM', {
          description: 'Liên hệ Ban Giám Đốc để thêm email này vào danh sách nhân sự (bảng profiles).'
        });
        return false;
      }
      setCurrentUser(staff);
      await loadSupabaseData(supabase);
      supabase.from('profiles').update({ last_login: new Date().toISOString() }).eq('id', staff.id).then(() => undefined);
      toast.success('Đăng nhập thành công!', {
        description: `Xin chào ${staff.full_name} (${ROLE_DETAILS[staff.role]?.label || staff.role})`
      });
      return true;
    }

    const member = teamMembers.find(m => m.email.toLowerCase() === cleanEmail);

    if (!member) {
      toast.error('Tài khoản không tồn tại', {
        description: `Không tìm thấy tài khoản với email ${email}. Vui lòng kiểm tra lại.`
      });
      return false;
    }

    // Verify password
    const validPasswords = [member.password, 'Act@2025', '123456', member.role].filter(Boolean);
    if (!validPasswords.includes(cleanPassword)) {
      toast.error('Mật khẩu không chính xác', {
        description: 'Vui lòng kiểm tra lại mật khẩu đăng nhập của bạn.'
      });
      return false;
    }

    if (member.status === 'inactive') {
      toast.error('Tài khoản đã bị tạm khóa', {
        description: 'Vui lòng liên hệ Ban Giám Đốc để mở lại quyền truy cập.'
      });
      return false;
    }

    const updatedUser: Profile = {
      ...member,
      last_login: new Date().toISOString()
    };

    setCurrentUser(updatedUser);
    try {
      localStorage.setItem('act_crm_auth_session_v3', JSON.stringify(updatedUser));
      localStorage.removeItem('act_crm_current_user');
    } catch (e) {
      console.error(e);
    }

    toast.success('Đăng nhập thành công!', {
      description: `Xin chào ${member.full_name} (${ROLE_DETAILS[member.role]?.label || member.role})`
    });

    return true;
  };

  const logout = () => {
    writeViewAs(null);
    setViewAsState(null);
    setCurrentUser(null);
    const supabase = createClient();
    if (supabase) {
      // Chỉ thoát trên thiết bị này, không làm mất đăng nhập ở các máy khác
      supabase.auth.signOut({ scope: 'local' });
      setLeads([]);
      setTalents([]);
    }
    try {
      localStorage.removeItem('act_crm_auth_session_v3');
      localStorage.removeItem('act_crm_current_user');
      localStorage.removeItem('act_crm_session');
    } catch (e) {
      console.error(e);
    }
    toast.info('Đã đăng xuất khỏi hệ thống');
  };

  const syncLeadsLocal = (newLeads: Lead[]) => {
    setLeads(newLeads);
    try {
      localStorage.setItem('act_crm_leads_v6', JSON.stringify(newLeads));
    } catch (e) {
      console.error(e);
    }
  };

  const syncTalentsLocal = (newTalents: TalentProfile[]) => {
    setTalents(newTalents);
    try {
      localStorage.setItem('act_crm_talents_v6', JSON.stringify(newTalents));
    } catch (e) {
      console.error(e);
    }
  };

  const syncTeamMembersLocal = (newMembers: Profile[]) => {
    setTeamMembers(newMembers);
    try {
      localStorage.setItem('act_crm_team_members', JSON.stringify(newMembers));
    } catch (e) {
      console.error(e);
    }
  };

  const addLead = async (leadData: Omit<Lead, 'id' | 'created_at' | 'updated_at'>) => {
    const newLead: Lead = {
      ...leadData,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const updated = [newLead, ...leads];
    syncLeadsLocal(updated);
    toast.success('Đã thêm lead thành công!', {
      description: `${newLead.full_name} - ${newLead.phone}`
    });

    const supabase = createClient();
    if (supabase) {
      try {
        await supabase.from('leads').insert(newLead);
      } catch (err) {
        console.error('Failed to sync new lead to Supabase:', err);
      }
    }
  };

  const updateLeadStatus = async (leadId: string, status: LeadStatus) => {
    const updated = leads.map(l => 
      l.id === leadId ? { ...l, status, updated_at: new Date().toISOString() } : l
    );
    syncLeadsLocal(updated);

    const supabase = createClient();
    if (supabase) {
      try {
        await supabase.from('leads').update({ status, updated_at: new Date().toISOString() }).eq('id', leadId);
      } catch (err) {
        console.error('Failed to sync status to Supabase:', err);
      }
    }
  };

  const updateLead = async (lead: Lead) => {
    const updated = leads.map(l => l.id === lead.id ? { ...lead, updated_at: new Date().toISOString() } : l);
    syncLeadsLocal(updated);
    toast.success('Đã cập nhật thông tin lead');

    const supabase = createClient();
    if (supabase) {
      try {
        await supabase.from('leads').update(lead).eq('id', lead.id);
      } catch (err) {
        console.error('Failed to sync lead update to Supabase:', err);
      }
    }
  };

  const deleteLead = async (leadId: string) => {
    const updated = leads.filter(l => l.id !== leadId);
    syncLeadsLocal(updated);
    toast.info('Đã xóa lead khỏi hệ thống');

    const supabase = createClient();
    if (supabase) {
      try {
        await supabase.from('leads').delete().eq('id', leadId);
      } catch (err) {
        console.error('Failed to delete lead from Supabase:', err);
      }
    }
  };

  const updateLeadAcademicProfile = async (leadId: string, profile: AcademicProfile) => {
    const updated = leads.map(l => 
      l.id === leadId ? { ...l, academic_profile: profile, updated_at: new Date().toISOString() } : l
    );
    syncLeadsLocal(updated);
    toast.success('Đã cập nhật lộ trình đào tạo ACT của học viên');

    const supabase = createClient();
    if (supabase) {
      try {
        await supabase.from('leads').update({ academic_profile: profile, updated_at: new Date().toISOString() }).eq('id', leadId);
      } catch (err) {
        console.error('Failed to sync academic profile to Supabase:', err);
      }
    }
  };

  const convertToTalent = async (leadId: string): Promise<string> => {
    const lead = leads.find(l => l.id === leadId);
    if (!lead) throw new Error('Lead không tồn tại');

    const existing = talents.find(t => t.lead_id === leadId);
    if (existing) {
      toast.info('Học viên này đã có hồ sơ diễn viên');
      return existing.id;
    }

    const newTalentId = crypto.randomUUID();
    const newTalent: TalentProfile = {
      id: newTalentId,
      user_id: null,
      lead_id: lead.id,
      full_name: lead.full_name,
      email: lead.email || `${lead.phone}@act.edu.vn`,
      phone: lead.phone,
      home_phone: '',
      gender: 'male',
      parent_guardian_name: null,
      address: '',
      city: 'TP.HCM',
      province: 'TP.HCM',
      dob: '2000-01-01',
      height_cm: 172,
      weight_kg: 65,
      shoe_size: '41',
      chest_cm: 90,
      waist_cm: 75,
      hip_cm: 92,
      acting_experience: {
        feature_films: [],
        short_films: [],
        tv_shows: [],
        web_dramas: [],
        commercials: [],
        music_videos: []
      },
      willing_work_cities: ['TP.HCM'],
      preferred_project_types: ['feature_film', 'web_drama'],
      preferred_role_types: ['leading', 'supporting'],
      acting_genres: ['drama', 'comedy'],
      role_willingness: ['kissing_scene'],
      social_links: {
        facebook: '',
        instagram: '',
        tiktok: '',
        showreel_url: ''
      },
      languages: [{ language: 'Tiếng Việt', level: 'Bản ngữ' }],
      vietnamese_accents: [{ accent: 'Nam', level: 'Bản ngữ' }],
      instruments: [],
      sports: [{ name: 'Gym / Fitness', level: 'Cơ bản' }],
      dancing: [],
      singing: { genres: ['Pop'], vocal_range: ['Tenor'], level: 'Cơ bản' },
      martial_arts: [],
      transportation: ['motorbike'],
      tattoos_piercings: ['none'],
      headshot_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=800',
      fullbody_url: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=800',
      compcard_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=800',
      academic_profile: lead.academic_profile || {
        highest_act_level: 'ACT1',
        highest_class_code: 'ACT1-Mới',
        highest_level_status: 'studying',
        enrollments: [
          {
            id: crypto.randomUUID(),
            level: 'ACT1',
            class_code: 'ACT1-Mới',
            term_name: 'Khóa ACT 1 (Mới nhập học)',
            start_date: new Date().toISOString().slice(0, 10),
            status: 'studying',
            instructor: 'Giảng viên ACT Academy',
            evaluation: 'Học viên mới gia nhập từ phễu tuyển sinh.',
            grade: 'Đang theo học',
            certificate_issued: false
          }
        ],
        total_courses_count: 1,
        specialization_notes: 'Học viên chuyển đổi từ tư vấn tuyển sinh'
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await updateLeadStatus(leadId, 'converted');
    syncTalentsLocal([newTalent, ...talents]);
    toast.success('Chuyển đổi thành công!', {
      description: `Đã tạo hồ sơ Talent cho ${lead.full_name}`
    });

    const supabase = createClient();
    if (supabase) {
      try {
        await supabase.from('talent_profiles').insert(newTalent);
      } catch (err) {
        console.error('Failed to sync new talent to Supabase:', err);
      }
    }

    return newTalentId;
  };

  const getTalentById = (id: string): TalentProfile | undefined => {
    return talents.find(t => t.id === id);
  };

  const saveTalent = async (talent: TalentProfile) => {
    const exists = talents.some(t => t.id === talent.id);
    let updated: TalentProfile[];
    const now = new Date().toISOString();
    const preparedTalent = {
      ...talent,
      updated_at: now,
      created_at: talent.created_at || now
    };

    if (exists) {
      updated = talents.map(t => t.id === talent.id ? preparedTalent : t);
      toast.success('Đã lưu thông tin hồ sơ diễn viên');
    } else {
      updated = [preparedTalent, ...talents];
      toast.success('Đã tạo hồ sơ diễn viên mới');
    }
    syncTalentsLocal(updated);

    const supabase = createClient();
    if (supabase) {
      try {
        const { error } = await supabase.from('talent_profiles').upsert(preparedTalent);
        if (error) throw error;
        // Hồ sơ mới tạo trong CRM có email → gửi email kích hoạt tài khoản cho diễn viên
        if (!exists && (preparedTalent.email || '').trim()) {
          const r = await sendActivationEmail(preparedTalent.id);
          if (r.ok) toast.success(r.message);
          else toast.warning('Chưa gửi được email kích hoạt cho diễn viên', { description: `${r.message} Có thể gửi lại ở trang chi tiết hồ sơ.` });
        }
      } catch (err) {
        console.error('Failed to sync talent to Supabase:', err);
      }
    }
  };

  const refreshTalents = async () => {
    const supabase = createClient();
    if (supabase) {
      const { data, error } = await selectAll(supabase, 'talent_profiles');
      if (!error && data) {
        setTalents(sortByNewest((data as TalentProfile[]).filter(t => !t.merged_into)));
        setIsSupabaseConnected(true);
        return;
      }
      if (error) {
        toast.error('Không tải lại được danh sách hồ sơ', { description: error.message });
      }
    }
    setTalents(prev => sortByNewest(mergeLocalSubmissions(prev)));
  };

  // Quay lại tab CRM: tải lại hồ sơ (tối đa 1 lần/phút) để thấy ngay hồ sơ mới nộp / ứng tuyển,
  // phòng khi Realtime không gửi được sự kiện.
  const lastTalentRefresh = useRef(Date.now());
  useEffect(() => {
    if (!currentUser || !createClient()) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastTalentRefresh.current < 60_000) return;
      lastTalentRefresh.current = Date.now();
      refreshTalents();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  const reviewTalent = async (id: string, status: TalentReviewStatus, notes?: string) => {
    const now = new Date().toISOString();
    const patch: Partial<TalentProfile> = { review_status: status, updated_at: now };
    if (notes !== undefined) patch.review_notes = notes;

    const updated = talents.map(t => (t.id === id ? { ...t, ...patch } : t));
    syncTalentsLocal(updated);

    // Đồng bộ bản ghi demo nếu hồ sơ nằm trong kho tạm
    try {
      const local = readLocalSubmissions();
      if (local.some(t => t.id === id)) {
        localStorage.setItem(LOCAL_SUBMISSIONS_KEY, JSON.stringify(local.map(t => (t.id === id ? { ...t, ...patch } : t))));
      }
    } catch (e) {
      console.error(e);
    }

    const labels: Record<TalentReviewStatus, string> = { pending: 'Đã chuyển về Chờ duyệt', approved: 'Đã duyệt hồ sơ', rejected: 'Đã từ chối hồ sơ' };
    toast.success(labels[status]);

    const supabase = createClient();
    if (supabase) {
      const { error } = await supabase.from('talent_profiles').update(patch).eq('id', id);
      if (error) {
        console.error('Failed to sync review status to Supabase:', error);
        toast.error('Chưa lưu được trạng thái duyệt lên Supabase', {
          description: 'Hãy chạy migration 20261012_dienvienvn_submissions.sql rồi thử lại.'
        });
      }
    }
  };

  const deleteTalent = async (id: string) => {
    // Xoá qua máy chủ: báo lỗi thật (trước đây lỗi bị bỏ qua → hồ sơ vẫn còn, nộp lại email bị báo trùng)
    // và xoá luôn tài khoản đăng nhập bị bỏ lại của email đó.
    const supabase = createClient();
    if (supabase) {
      try {
        const res = await authedFetch(`/api/admin/talents/${encodeURIComponent(id)}`, { method: 'DELETE' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(body.error || 'Không xoá được hồ sơ diễn viên.');
          return;
        }
      } catch (err) {
        console.error('Failed to delete talent:', err);
        toast.error('Mất kết nối mạng — chưa xoá được hồ sơ.');
        return;
      }
    }
    syncTalentsLocal(talents.filter(t => t.id !== id));
    try {
      const local = readLocalSubmissions();
      if (local.some(t => t.id === id)) {
        localStorage.setItem(LOCAL_SUBMISSIONS_KEY, JSON.stringify(local.filter(t => t.id !== id)));
      }
    } catch (e) {
      console.error(e);
    }
    toast.info('Đã xóa hồ sơ diễn viên');
  };

  // RBAC Team Management
  const addTeamMember = async (memberData: Omit<Profile, 'id' | 'created_at' | 'updated_at'>) => {
    const supabase = createClient();
    if (supabase) {
      // Tạo tài khoản đăng nhập thật qua máy chủ (Supabase Auth + bảng profiles)
      try {
        const res = await authedFetch('/api/admin/staff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(memberData)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.profile) {
          toast.error('Không tạo được nhân sự', { description: body.error || 'Vui lòng thử lại.' });
          return false;
        }
        setTeamMembers(prev => (prev.some(m => m.id === body.profile.id) ? prev : [body.profile as Profile, ...prev]));
        if (body.existingAccount) {
          toast.warning('Đã tạo nhân sự từ tài khoản DienVienVN có sẵn', {
            duration: 15000,
            description: `Email này đã có tài khoản trên DienVienVN (VD: hồ sơ diễn viên). Mật khẩu đã được đổi thành mật khẩu vừa đặt, dùng chung cho CRM và DienVienVN. Hãy báo cho ${body.profile.full_name}.`
          });
        } else {
          toast.success('Đã tạo tài khoản nhân sự', { description: `${body.profile.full_name} đăng nhập bằng email và mật khẩu vừa đặt.` });
        }
        return true;
      } catch {
        toast.error('Mất kết nối mạng. Vui lòng thử lại.');
        return false;
      }
    }

    const newMember: Profile = {
      ...memberData,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    syncTeamMembersLocal([newMember, ...teamMembers]);
    toast.success('Đã thêm nhân sự mới thành công!', {
      description: `${newMember.full_name} (${ROLE_DETAILS[newMember.role]?.label || newMember.role})`
    });
    return true;
  };

  const updateTeamMember = async (member: Profile) => {
    const supabase = createClient();
    let saved: Profile = { ...member, updated_at: new Date().toISOString() };
    if (supabase) {
      try {
        const res = await authedFetch(`/api/admin/staff/${member.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: member.full_name,
            phone: member.phone || '',
            department: member.department || '',
            role: member.role,
            status: member.status,
            password: member.password || ''
          })
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.profile) {
          toast.error('Không lưu được nhân sự', { description: body.error || 'Vui lòng thử lại.' });
          return false;
        }
        saved = body.profile as Profile;
      } catch {
        toast.error('Mất kết nối mạng. Vui lòng thử lại.');
        return false;
      }
      setTeamMembers(prev => prev.map(m => (m.id === saved.id ? saved : m)));
    } else {
      // Chế độ demo: để trống mật khẩu = giữ mật khẩu cũ
      const previous = teamMembers.find(m => m.id === member.id);
      saved = { ...saved, password: member.password || previous?.password };
      syncTeamMembersLocal(teamMembers.map(m => (m.id === member.id ? saved : m)));
    }

    if (currentUser && currentUser.id === member.id) {
      setCurrentUser(saved);
      try {
        localStorage.setItem('act_crm_current_user', JSON.stringify(saved));
      } catch (e) {
        console.error(e);
      }
    }
    toast.success(member.password && supabase ? 'Đã cập nhật nhân sự và đổi mật khẩu' : 'Đã cập nhật thông tin nhân sự');
    return true;
  };

  const deleteTeamMember = async (id: string) => {
    if (currentUser && currentUser.id === id) {
      toast.error('Không thể xóa tài khoản bạn đang đăng nhập');
      return;
    }
    // Xoá qua máy chủ: xoá nhân sự + tài khoản đăng nhập (nếu email không còn dùng ở đâu khác), báo lỗi thật
    const supabase = createClient();
    if (supabase) {
      try {
        const res = await authedFetch(`/api/admin/staff/${encodeURIComponent(id)}`, { method: 'DELETE' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(body.error || 'Không xoá được nhân sự.');
          return;
        }
      } catch (err) {
        console.error('Failed to delete member:', err);
        toast.error('Mất kết nối mạng — chưa xoá được nhân sự.');
        return;
      }
    }
    syncTeamMembersLocal(teamMembers.filter(m => m.id !== id));
    toast.info('Đã xóa nhân sự khỏi hệ thống');
  };

  const switchRole = (role: UserRole) => {
    const memberWithRole = teamMembers.find(m => m.role === role);
    let nextUser: Profile;

    if (memberWithRole) {
      nextUser = memberWithRole;
    } else {
      nextUser = {
        ...(currentUser || INITIAL_TEAM_MEMBERS[0]),
        role
      };
    }

    setCurrentUser(nextUser);
    try {
      localStorage.setItem('act_crm_current_user', JSON.stringify(nextUser));
    } catch (e) {
      console.error(e);
    }

    toast.success(`Đã chuyển vai trò: ${ROLE_DETAILS[role]?.label || role}`, {
      description: ROLE_DETAILS[role]?.desc || ''
    });
  };

  const can = (permission: Permission): boolean => {
    if (!currentUser) return false;
    return hasPermission(viewAsRole || currentUser.role, permission);
  };

  const resetFilters = () => {
    setFilterCriteria(initialFilterCriteria);
  };

  const resetAllData = () => {
    const rawLeads = (seedData.leads as Lead[]) || [];
    const rawTalents = (seedData.talents as TalentProfile[]) || [];
    syncLeadsLocal(rawLeads);
    syncTalentsLocal(rawTalents);
    setTalents(sortByNewest(mergeLocalSubmissions(rawTalents)));
    syncTeamMembersLocal(INITIAL_TEAM_MEMBERS);
    resetFilters();
    toast.success('Đã khôi phục dữ liệu ban đầu từ file Excel & danh sách nhân sự mẫu!');
  };

  const pendingSubmissionsCount = talents.filter(t => getReviewStatus(t) === 'pending').length;

  // Dynamic filter for Casting Matching
  const filteredTalents = talents.filter(talent => {
    if (filterCriteria.reviewStatus && filterCriteria.reviewStatus !== 'all') {
      if (getReviewStatus(talent) !== filterCriteria.reviewStatus) return false;
    }

    if (filterCriteria.source && filterCriteria.source !== 'all') {
      if ((talent.submission_source || 'crm') !== filterCriteria.source) return false;
    }

    if (filterCriteria.referral && filterCriteria.referral !== 'all') {
      const code = talent.referral_code || '';
      const has = !!(code || talent.referral_note);
      if (filterCriteria.referral === '__any' ? !has : filterCriteria.referral === '__none' ? has : code !== filterCriteria.referral) return false;
    }

    if (filterCriteria.trainingSchools && filterCriteria.trainingSchools.length > 0) {
      const schools = new Set<string>([
        ...((talent.academic_profile?.enrollments || []).length > 0 ? ['ACT Academy'] : []),
        ...(talent.academic_profile?.external_trainings || []).map(e => e.school_name)
      ]);
      if (!filterCriteria.trainingSchools.some(s => schools.has(s))) return false;
    }

    if (filterCriteria.submittedWithin && filterCriteria.submittedWithin !== 'all') {
      if (!submittedInRange(talent, filterCriteria)) return false;
    }

    if (filterCriteria.searchQuery.trim() && !matchesPerson(talent, filterCriteria.searchQuery)) return false;

    if (filterCriteria.gender !== 'all') {
      if (talent.gender !== filterCriteria.gender) return false;
    }

    const age = calculateAge(talent.dob);
    if (age !== null) {
      if (filterCriteria.minAge !== undefined && age < filterCriteria.minAge) return false;
      if (filterCriteria.maxAge !== undefined && age > filterCriteria.maxAge) return false;
    }

    if (talent.height_cm) {
      if (filterCriteria.minHeight !== undefined && talent.height_cm < filterCriteria.minHeight) return false;
      if (filterCriteria.maxHeight !== undefined && talent.height_cm > filterCriteria.maxHeight) return false;
    }

    if (talent.weight_kg) {
      if (filterCriteria.minWeight !== undefined && talent.weight_kg < filterCriteria.minWeight) return false;
      if (filterCriteria.maxWeight !== undefined && talent.weight_kg > filterCriteria.maxWeight) return false;
    }

    if (filterCriteria.accents.length > 0) {
      const talentAccents = (talent.vietnamese_accents || []).map(a => a.accent.toLowerCase());
      const hasAccent = filterCriteria.accents.some(fa => talentAccents.includes(fa.toLowerCase()));
      if (!hasAccent) return false;
    }

    if (filterCriteria.languages.length > 0) {
      const talentLangs = (talent.languages || []).map(l => l.language.toLowerCase());
      const hasLang = filterCriteria.languages.some(fl => talentLangs.includes(fl.toLowerCase()));
      if (!hasLang) return false;
    }

    if (filterCriteria.instruments.length > 0) {
      const tInst = (talent.instruments || []).map(i => (i.name || i.style || '').toLowerCase());
      const hasInst = filterCriteria.instruments.some(fi => tInst.some(ti => ti.includes(fi.toLowerCase())));
      if (!hasInst) return false;
    }

    if (filterCriteria.martialArts.length > 0) {
      const tArts = (talent.martial_arts || []).map(m => (m.style || m.name || '').toLowerCase());
      const hasArt = filterCriteria.martialArts.some(fa => tArts.some(ta => ta.includes(fa.toLowerCase())));
      if (!hasArt) return false;
    }

    if (filterCriteria.danceStyles && filterCriteria.danceStyles.length > 0) {
      const tDance = (talent.dancing || []).map(d => (d.style || d.name || '').toLowerCase());
      const hasDance = filterCriteria.danceStyles.some(fd => tDance.some(td => td.includes(fd.toLowerCase())));
      if (!hasDance) return false;
    }

    if (filterCriteria.sports && filterCriteria.sports.length > 0) {
      const tSports = (talent.sports || []).map(s => (s.name || s.style || '').toLowerCase());
      const hasSport = filterCriteria.sports.some(fs => tSports.some(ts => ts.includes(fs.toLowerCase())));
      if (!hasSport) return false;
    }

    if (filterCriteria.singingStyles && filterCriteria.singingStyles.length > 0) {
      const tSinging = (talent.singing?.genres || []).map(g => g.toLowerCase());
      const hasSinging = filterCriteria.singingStyles.some(fs => tSinging.some(ts => ts.includes(fs.toLowerCase())));
      if (!hasSinging) return false;
    }

    if (filterCriteria.tattoos && filterCriteria.tattoos !== 'all') {
      const tTattoos = talent.tattoos_piercings || ['none'];
      const hasTattoo = !tTattoos.includes('none') && tTattoos.length > 0;
      if (filterCriteria.tattoos === 'none' && hasTattoo) return false;
      if (filterCriteria.tattoos === 'has_tattoo' && !hasTattoo) return false;
    }

    if (filterCriteria.roleWillingness.length > 0) {
      const tWill = talent.role_willingness || [];
      const hasAllWill = filterCriteria.roleWillingness.every(rw => tWill.includes(rw));
      if (!hasAllWill) return false;
    }

    if (filterCriteria.cities.length > 0) {
      const tCities = talent.willing_work_cities || [];
      const hasCity = filterCriteria.cities.some(fc => tCities.includes(fc));
      if (!hasCity) return false;
    }

    if (filterCriteria.actLevels && filterCriteria.actLevels.length > 0) {
      const highest = talent.academic_profile?.highest_act_level;
      const hasLevel = filterCriteria.actLevels.some(lvl => {
        if (lvl === 'unassigned') {
          return !highest;
        }
        return highest === lvl || (talent.academic_profile?.enrollments || []).some(e => e.level === lvl);
      });
      if (!hasLevel) return false;
    }

    return true;
  });

  return (
    <CRMContext.Provider
      value={{
        leads,
        talents,
        teamMembers,
        webhookLogs,
        currentUser,
        isAuthenticated,
        isLoading,
        isSupabaseConnected,
        login,
        logout,
        addLead,
        updateLeadStatus,
        updateLead,
        deleteLead,
        updateLeadAcademicProfile,
        convertToTalent,
        getTalentById,
        saveTalent,
        deleteTalent,
        addTeamMember,
        updateTeamMember,
        deleteTeamMember,
        switchRole,
        can,
        realRole,
        viewAsRole,
        setViewAsRole,
        filterCriteria,
        setFilterCriteria,
        resetFilters,
        filteredTalents,
        resetAllData,
        refreshTalents,
        reviewTalent,
        pendingSubmissionsCount,
      }}
    >
      {children}
    </CRMContext.Provider>
  );
}

export function useCRM() {
  const context = useContext(CRMContext);
  if (!context) {
    throw new Error('useCRM must be used within a CRMProvider');
  }
  return context;
}
