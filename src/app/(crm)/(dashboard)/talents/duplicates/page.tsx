'use client';

import React from 'react';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { TalentDuplicates } from '@/components/talents/talent-duplicates';

export default function TalentDuplicatesPage() {
  return (
    <PermissionGuard
      permission="talents:write"
      customTitle="Hồ Sơ Trùng"
      customMessage="Bạn không có quyền gộp hồ sơ diễn viên."
    >
      <TalentDuplicates />
    </PermissionGuard>
  );
}
