import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { ArrowLeft, Bell, Eye, EyeOff, Home, Settings } from "lucide-react"
import { UserProfileMenu } from "./UserProfileMenu"
import { InstallAppButton } from "@/components/pwa/InstallAppButton"
import { siteConfig } from "@/config/site"
import { useGetMyProfileQuery } from "@/Redex/service/users/UsersApi"
import { useGetUnreadCountQuery } from "@/Redex/service/notifications/NotificationsApi"
import { cn } from "@/lib/utils"

function maskHealthId(id: string) {
  if (id.length <= 4) return "••••"
  return `${"•".repeat(Math.min(10, id.length - 4))}${id.slice(-4)}`
}

interface DashboardHeaderProps {
  title?: string
  subtitle?: string
  userName?: string
  userRole?: string
  userEmail?: string
  userImage?: string
  activeTab?: string
  section?: string
  onTabChange?: (tab: string) => void
}

export function DashboardHeader({
  title = "Dashboard",
  userName = "User",
  userRole = "USER",
  userEmail = "",
  userImage = "",
  section = "dashboard",
}: DashboardHeaderProps) {
  const navigate = useNavigate()
  const { data: profile } = useGetMyProfileQuery()
  const { data: unreadData } = useGetUnreadCountQuery()
  const healthId = profile?.healthId || null
  const [healthIdVisible, setHealthIdVisible] = useState(false)
  const unreadCount = unreadData?.unreadCount ?? 0
  const showBack = section !== "dashboard" && section !== "home"

  return (
    <header className="sticky top-0 z-40 w-full border-b border-blue-100/60 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-3 sm:h-16 sm:px-5 md:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          {showBack ? (
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-200/70 transition hover:text-primary"
              aria-label="Back to dashboard"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="flex min-w-0 shrink items-center gap-2 rounded-xl transition hover:opacity-90"
            aria-label="Dashboard home"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-brand-dark text-white shadow-md shadow-primary/30">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="currentColor"
                aria-hidden
              >
                <path d="M13 2L4.5 13.5H11L10 22L19 10H12.5L13 2Z" />
              </svg>
            </span>
            <span className="hidden min-w-0 sm:block">
              <span className="block truncate text-sm font-bold tracking-tight text-brand-dark">
                {siteConfig.appName}
              </span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {title}
              </span>
            </span>
          </button>
          <span className="truncate font-heading text-base font-bold text-brand-dark sm:hidden">
            {title}
          </span>
          {healthId ? (
            <span
              className="hidden items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wide text-primary sm:inline-flex md:text-[11px]"
              title="Permanent Daryeel Patient / Health ID"
            >
              Patient ID ·{" "}
              {healthIdVisible ? healthId : maskHealthId(healthId)}
              <button
                type="button"
                className="rounded p-0.5 text-primary/70 hover:text-primary"
                aria-label={
                  healthIdVisible ? "Hide Health ID" : "Show Health ID"
                }
                onClick={() => setHealthIdVisible((v) => !v)}
              >
                {healthIdVisible ? (
                  <EyeOff className="h-3 w-3" />
                ) : (
                  <Eye className="h-3 w-3" />
                )}
              </button>
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <InstallAppButton variant="compact" />
          <button
            type="button"
            onClick={() => navigate("/")}
            className="hidden h-9 w-9 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-200/70 transition hover:text-primary md:flex"
            aria-label="Public home"
          >
            <Home className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => navigate("/dashboard?section=notifications")}
            className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-200/70 transition hover:text-primary"
            aria-label={
              unreadCount > 0
                ? `${unreadCount} unread notifications`
                : "Notifications"
            }
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 ? (
              <span
                className={cn(
                  "absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-white"
                )}
              >
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => navigate("/dashboard/UserProfile")}
            className="hidden h-9 w-9 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-200/70 transition hover:text-primary sm:flex"
            aria-label="Settings"
          >
            <Settings className="h-4 w-4" />
          </button>

          <UserProfileMenu
            userName={userName}
            userEmail={userEmail}
            userImage={userImage}
            userRole={userRole}
          />
        </div>
      </div>
    </header>
  )
}
