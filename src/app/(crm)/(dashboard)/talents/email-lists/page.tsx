'use client';

import React from 'react';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { EmailLists } from '@/components/talents/email-lists';

export default function EmailListsPage() {
  return (
    <PermissionGuard permission="talents:export" customTitle="Danh Sách Email" customMessage="Bạn không có quyền xuất danh sách email diễn viên.">
      <EmailLists />
    </PermissionGuard>
  );
}
