"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, LogOut, Menu, Moon, Sun, User as UserIcon } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useTheme } from "./ThemeProvider";
import VoiceSearchBar from "./VoiceSearchBar";
import { ParsedVoiceCommand } from "@/lib/voiceParser";

interface TopBarProps {
  onOpenMobileMenu: () => void;
  unreadNotifications?: number;
}

export default function TopBar({ onOpenMobileMenu, unreadNotifications = 0 }: TopBarProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();

  const handleGlobalVoiceCommand = async (parsed: ParsedVoiceCommand) => {
    if (parsed.intent === "sharing_sensitive") {
      router.push("/sharing");
      return;
    }
    if (parsed.intent === "journey_query") {
      router.push(`/assistant?q=${encodeURIComponent(parsed.rawText)}`);
      return;
    }
    router.push(`/dashboard?search=${encodeURIComponent(parsed.targetQuery)}&intent=${parsed.intent}`);
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/85 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-navy-900/85 lg:px-6">
      <div className="flex flex-1 items-center gap-3">
        <button
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-800 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="hidden w-full max-w-xl md:block">
          <VoiceSearchBar compact onExecuteCommand={handleGlobalVoiceCommand} />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={toggleTheme}
          className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-navy-800"
          title="Toggle light/dark mode"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <Link
          href="/notifications"
          className="relative rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-navy-800"
          title="Notifications"
        >
          <Bell className="h-4 w-4" />
          {unreadNotifications > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
              {unreadNotifications}
            </span>
          )}
        </Link>

        <div className="hidden items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 sm:flex dark:border-slate-700">
          <UserIcon className="h-4 w-4 text-azure-500" />
          <div className="text-xs leading-tight">
            <div className="font-semibold">{user?.full_name || "Traveler"}</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">@{user?.username}</div>
          </div>
        </div>

        <button
          onClick={logout}
          className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-rose-500/10 hover:text-rose-500 dark:border-slate-700 dark:text-slate-300"
          title="Log out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
