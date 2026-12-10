'use client';

import React, { useEffect, useState } from 'react';
import { 
  Users, 
  Kanban, 
  Table as TableIcon, 
  Plus, 
  Search, 
  Filter, 
  Sparkles, 
  Download,
  CheckCircle2,
  Clock,
  UserCheck
} from 'lucide-react';
import { useCRM } from '@/lib/store/crm-context';
import { LeadKanban } from '@/components/leads/lead-kanban';
import { LeadTable } from '@/components/leads/lead-table';
import { LeadDialog } from '@/components/leads/lead-dialog';
import { LeadDetailModal } from '@/components/leads/lead-detail-modal';
import { Lead } from '@/lib/types/crm';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { AIReportModal } from '@/components/ai/ai-report-modal';
import { Bot, DollarSign, TrendingUp, FileUp } from 'lucide-react';
import { ImportStudentsDialog } from '@/components/leads/import-students-dialog';
import { OldStudentsTable } from '@/components/leads/old-students-table';
import { pipelineLeads } from '@/lib/leads/old-students';

export default function LeadsPage() {
  const { leads: allLeads, realRole, viewAsRole } = useCRM();
  // Phễu tuyển sinh và Học viên cũ ACT (nhập từ file) xem riêng, số liệu chỉ tính lead tuyển sinh
  const leads = pipelineLeads(allLeads);
  const oldCount = allLeads.length - leads.length;
  const [group, setGroup] = useState<'pipeline' | 'old'>('pipeline');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [searchFilter, setSearchFilter] = useState('');
  // Mở từ ô Tìm kiếm nhanh: /leads?q=...
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const q = sp.get('q');
    if (q) setSearchFilter(q);
    if (sp.get('nhom') === 'hv-cu') setGroup('old');
  }, []);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [leadToEdit, setLeadToEdit] = useState<Lead | null>(null);
  const [selectedLeadForDetail, setSelectedLeadForDetail] = useState<Lead | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isAiReportOpen, setIsAiReportOpen] = useState(false);
  const [aiReportType, setAiReportType] = useState<'ads_optimization' | 'finance'>('ads_optimization');

  const openAiReport = (type: 'ads_optimization' | 'finance') => {
    setAiReportType(type);
    setIsAiReportOpen(true);
  };

  const handleEditLead = (lead: Lead) => {
    setLeadToEdit(lead);
    setIsDialogOpen(true);
  };

  const handleSelectLead = (lead: Lead) => {
    setSelectedLeadForDetail(lead);
    setIsDetailOpen(true);
  };

  const handleCreateNew = () => {
    setLeadToEdit(null);
    setIsDialogOpen(true);
  };

  // Quick stats matching 7 pipeline stages
  const totalLeads = leads.length;
  const newIntakeLeads = leads.filter(l => l.status === 'intake').length;
  const trialAuditionLeads = leads.filter(l => l.status === 'trial_in_person').length;
  const convertedLeads = leads.filter(l => l.status === 'converted').length;

  return (
    <PermissionGuard
      permission="leads:read"
      customTitle="Phân Hệ Tuyển Sinh & Bán Hàng"
      customMessage="Bạn không có quyền truy cập vào phễu dữ liệu tuyển sinh và danh sách Lead của ACT Academy."
    >
      <div className="space-y-6">
        {/* Top Banner & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Users className="w-6 h-6 text-brand-600" />
            <span>Quản trị Tuyển sinh & Bán hàng</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Quản lý phễu Lead pipeline, tiếp nhận webhook Meta Ads tự động và chuyển đổi học viên thành Talent
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Claude AI Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => openAiReport('ads_optimization')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg act-gold-bg text-black text-xs font-bold shadow-xs transition-all hover:scale-[1.02]"
              title="Phân tích hiệu quả Meta Ads bằng Claude 3.5"
            >
              <Bot className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Claude: Tối ưu Ads</span>
              <span className="sm:hidden">Ads AI</span>
            </button>

            <button
              onClick={() => openAiReport('finance')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-muted text-foreground border text-xs font-bold shadow-xs transition-all hover:scale-[1.02]"
              title="Báo cáo tài chính & doanh thu học phí bằng Claude 3.5"
            >
              <DollarSign className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Claude: Tài chính Lead</span>
              <span className="sm:hidden">Finance AI</span>
            </button>
          </div>

          {/* Switch View Mode */}
          {group === 'pipeline' && (
          <div className="flex items-center bg-muted p-1 rounded-lg border">
            <button
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                viewMode === 'kanban' 
                  ? 'bg-card text-foreground shadow-xs' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Pipeline Kanban</span>
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                viewMode === 'table' 
                  ? 'bg-card text-foreground shadow-xs' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Bảng Dữ Liệu</span>
            </button>
          </div>
          )}

          {realRole === 'super_admin' && !viewAsRole && (
            <button
              onClick={() => setIsImportOpen(true)}
              className="flex items-center gap-2 bg-card hover:bg-muted border text-foreground text-xs font-semibold px-4 py-2 rounded-lg shadow-xs"
            >
              <FileUp className="w-4 h-4" />
              <span>Nhập từ file</span>
            </button>
          )}

          <button
            onClick={handleCreateNew}
            className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm shadow-brand-500/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Lead Mới</span>
          </button>
        </div>
      </div>

      {/* Lead tuyển sinh | Học viên cũ ACT */}
      <div className="inline-flex items-center bg-muted p-1 rounded-lg border">
          <button
            onClick={() => setGroup('pipeline')}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${group === 'pipeline' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Lead tuyển sinh ({leads.length})
          </button>
          <button
            onClick={() => setGroup('old')}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${group === 'old' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Học viên cũ ACT ({oldCount})
          </button>
      </div>

      {/* KPI Stats Summary Cards */}
      {group === 'pipeline' && (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-card rounded-xl border shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs text-muted-foreground font-medium">Tổng Lead Tiếp Nhận</div>
            <div className="text-2xl font-bold text-foreground mt-0.5">{totalLeads}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-card rounded-xl border shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs text-muted-foreground font-medium">Tiếp Nhận Ban Đầu</div>
            <div className="text-2xl font-bold text-blue-600 mt-0.5">{newIntakeLeads}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-card rounded-xl border shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs text-muted-foreground font-medium">Học Thử / Test Casting</div>
            <div className="text-2xl font-bold text-purple-600 mt-0.5">{trialAuditionLeads}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-card rounded-xl border shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs text-muted-foreground font-medium">Đã Nhập Học</div>
            <div className="text-2xl font-bold text-rose-600 mt-0.5">{convertedLeads}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>
      </div>
      )}

      {/* Filter and Search Bar */}
      <div className="p-4 bg-card rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder={group === 'old' ? 'Tìm tên, SĐT, mã lớp (ACT2-38B), ghi chú...' : 'Tìm theo họ tên, số điện thoại, khóa học, ghi chú...'}
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border bg-background focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none transition-all"
          />
        </div>

        {group === 'pipeline' && (
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Filter className="w-3.5 h-3.5" />
            <span>Nguồn:</span>
          </div>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="text-xs font-medium px-3 py-1.5 rounded-lg border bg-background focus:border-brand-500 outline-none cursor-pointer"
          >
            <option value="all">Tất cả nguồn ({leads.length})</option>
            <option value="meta_ads">Meta Ads (Facebook Lead Gen)</option>
            <option value="manual">Thủ công / Hotline</option>
            <option value="website_form">Form Website</option>
            <option value="referral">Giới thiệu</option>
          </select>
        </div>
        )}
      </div>

      {/* Main Content: Kanban or Table */}
      {group === 'old' ? (
        <OldStudentsTable search={searchFilter} onSelectLead={handleSelectLead} />
      ) : viewMode === 'kanban' ? (
        <LeadKanban
          onEditLead={handleEditLead}
          onSelectLead={handleSelectLead}
          searchFilter={searchFilter}
          sourceFilter={sourceFilter}
        />
      ) : (
        <LeadTable
          onEditLead={handleEditLead}
          onSelectLead={handleSelectLead}
          searchFilter={searchFilter}
          sourceFilter={sourceFilter}
        />
      )}

      {/* Lead Create/Edit Dialog */}
      <LeadDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        leadToEdit={leadToEdit}
      />

      {/* Standalone Lead Detail View (Independent from Talent Profile) */}
      <LeadDetailModal
        lead={selectedLeadForDetail}
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
      />

      {/* Claude AI Report Modal */}
      {isImportOpen && <ImportStudentsDialog onClose={() => setIsImportOpen(false)} />}

      <AIReportModal
        isOpen={isAiReportOpen}
        onClose={() => setIsAiReportOpen(false)}
        initialType={aiReportType}
      />
    </div>
    </PermissionGuard>
  );
}
