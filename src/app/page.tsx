'use client'
import React from 'react'
import AdminSidebar from '@/app/components/AdminSidebar'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <AdminSidebar />

      {/* Content area shifted by sidebar width */}
      <div
        className="min-h-screen"
        style={{ marginLeft: 'var(--sidebar-w)' }}
      >
        {/* Optional top spacer for consistent padding */}
        <div className="p-4 md:p-6">
          {children}
        </div>
      </div>
    </div>
  )
}

