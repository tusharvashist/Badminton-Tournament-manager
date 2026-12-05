import React from 'react';
import OrganizerAuthGuard from '@/components/OrganizerAuthGuard';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <OrganizerAuthGuard>{children}</OrganizerAuthGuard>;
}
