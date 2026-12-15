"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  LayoutDashboard,
  Navigation,
  Settings,
  Share2,
  Shield,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tracking", label: "Live Tracking", icon: Navigation },
  { href: "/history", label: "Journey History", icon: Clock },
  { href: "/analytics", label: "Travel Analytics", icon: BarChart3 },
  { href: "/assistant", label: "Smart Journey Assistant", icon: Bot },
  { href: "/sharing", label: "Journey Sharing", icon: Share2 },
  { href: "/agents", label: "AI Agent Network", icon: Activity },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/privacy", label: "Privacy and Security", icon: Shield },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function Sidebar({ collapsed, onToggle, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 dark:border-slate-800 dark:bg-navy-900 lg:static ${
          collapsed ? "w-20" : "w-64"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-azure-500 to-indigo-600 text-white shadow-md shadow-azure-500/25">
              <Compass className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="leading-tight">
                <div className="text-sm font-bold tracking-tight">GeoTrack AI</div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Spatial Intelligence
                </div>
              </div>
            )}
          </Link>
          <button
            onClick={onToggle}
            className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-navy-800 lg:inline-flex"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-azure-500/12 text-azure-500 dark:bg-azure-500/20 dark:text-blue-400"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-navy-800 dark:hover:text-white"
                }`}
                title={collapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="m-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-navy-950">
            <div className="font-semibold text-slate-700 dark:text-slate-200">Open Agentic Web</div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              MVP Profile 0.3 enabled · 6 local agents + federated peer runtime.
            </p>
          </div>
        )}
      </aside>
    </>
  );
}
