"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  BarChart3,
  ClipboardCheck,
  ExternalLink,
  FilePlus2,
  FileBarChart,
  Inbox,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  QrCode,
  Search,
  Settings,
  Sun,
  UserRound,
} from "lucide-react";
import { useAuth } from "./Auth";
import { CatalogProvider } from "./catalog";
import { useOutside } from "./ui";
import { cases } from "@/lib/api";
import { initials } from "@/lib/format";
import type { Notifications } from "@/lib/types";

function useTheme(): [string, () => void] {
  const [theme, setTheme] = useState("dark");
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  }, []);
  const toggle = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("complaints-theme", next);
    } catch {
      // ignore
    }
    setTheme(next);
  }, [theme]);
  return [theme, toggle];
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { user, label, canManage, canAdmin, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [theme, toggleTheme] = useTheme();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<Notifications | null>(null);
  const [bell, setBell] = useState(false);
  const [q, setQ] = useState("");
  const bellRef = useOutside<HTMLDivElement>(() => setBell(false));

  useEffect(() => {
    let alive = true;
    const load = () => cases.notifications().then((n) => alive && setNote(n)).catch(() => undefined);
    void load();
    const id = window.setInterval(load, 45_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [pathname]);

  useEffect(() => setOpen(false), [pathname]);

  const alerts = note ? note.new_unassigned + note.overdue + note.worker_replied : 0;
  const is = (href: string) => (href === "/staff" ? pathname === "/staff" : pathname.startsWith(href));

  const groups: { title: string; items: { href: string; label: string; icon: typeof Inbox; badge?: number; hot?: boolean; show?: boolean }[] }[] = [
    {
      title: "Workspace",
      items: [
        { href: "/staff", label: "Overview", icon: LayoutDashboard },
        { href: "/staff/cases", label: "Cases", icon: Inbox, badge: note?.new_unassigned, hot: true },
        { href: "/staff/board", label: "Board", icon: KanbanSquare },
        { href: "/staff/actions", label: "Corrective actions", icon: ClipboardCheck },
      ],
    },
    {
      title: "Analyse",
      items: [
        { href: "/staff/insights", label: "Insights", icon: BarChart3 },
        { href: "/staff/reports", label: "Reports", icon: FileBarChart, show: canAdmin },
      ],
    },
    {
      title: "Tools",
      items: [
        { href: "/staff/new", label: "Record a complaint", icon: FilePlus2, show: canManage },
        { href: "/staff/qr", label: "QR codes & posters", icon: QrCode },
        { href: "/staff/activity", label: "Activity log", icon: Activity, show: canAdmin },
        { href: "/staff/settings", label: "Settings", icon: Settings },
      ],
    },
  ];

  return (
    <CatalogProvider>
      <div className="shell">
        <aside className={`sidebar no-print ${open ? "open" : ""}`}>
          <div className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/novarise-white.png" alt="NOVARISE" />
          </div>
          <div className="brand-sub">Complaint management</div>
          {groups.map((group) => (
            <div key={group.title}>
              <div className="nav-group">{group.title}</div>
              <nav className="nav">
                {group.items
                  .filter((item) => item.show !== false)
                  .map(({ href, label: text, icon: Icon, badge, hot }) => (
                    <Link key={href} href={href} className={is(href) ? "active" : ""}>
                      <Icon size={18} />
                      {text}
                      {badge ? <span className={`n ${hot ? "hot" : ""}`}>{badge}</span> : null}
                    </Link>
                  ))}
              </nav>
            </div>
          ))}
          <div style={{ marginTop: 14 }}>
            <a href="https://novarisesa.com/complain" target="_blank" rel="noopener noreferrer" className="nav" style={{ display: "block" }}>
              <span style={{ display: "flex", gap: 12, padding: "10px 12px", color: "#8da1c9", alignItems: "center" }}>
                <ExternalLink size={16} /> Public complaint form
              </span>
            </a>
          </div>
          <div className="foot">
            <span className="avatar">{initials(user.full_name)}</span>
            <span className="who">
              <b>{user.full_name}</b>
              <small>{label}</small>
            </span>
            <button onClick={signOut} title="Sign out" aria-label="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        </aside>

        <div className="content">
          <header className="topbar no-print">
            <button className="icon-btn menu-btn" onClick={() => setOpen((v) => !v)} aria-label="Menu">
              <Menu size={18} />
            </button>
            <form
              className="search"
              onSubmit={(e) => {
                e.preventDefault();
                if (q.trim()) router.push(`/staff/cases?view=all&q=${encodeURIComponent(q.trim())}`);
              }}
            >
              <Search size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cases, NC-00012, names, sites…" aria-label="Search cases" />
            </form>
            <div className="spacer" />
            {canManage && (
              <Link href="/staff/new" className="btn primary sm">
                <FilePlus2 size={15} /> New case
              </Link>
            )}
            <div style={{ position: "relative" }} ref={bellRef}>
              <button className="icon-btn" onClick={() => setBell((v) => !v)} aria-label="Notifications">
                <Bell size={18} />
                {alerts > 0 && <span className="dot">{alerts > 99 ? "99+" : alerts}</span>}
              </button>
              {bell && note && (
                <div className="popover" style={{ right: 0, top: 46 }}>
                  {(
                    [
                      ["New and unassigned", note.new_unassigned, "/staff/cases?view=unassigned"],
                      ["Overdue", note.overdue, "/staff/cases?view=overdue"],
                      ["Worker replied", note.worker_replied, "/staff/cases?view=replied"],
                      ["Assigned to me", note.mine, "/staff/cases?view=open&assigned=me"],
                      ["Escalated", note.escalated, "/staff/cases?view=escalated"],
                      ["Critical open", note.critical, "/staff/cases?view=open&priority=critical"],
                    ] as [string, number, string][]
                  ).map(([text, n, href]) => (
                    <Link key={text} href={href} className="item" onClick={() => setBell(false)}>
                      {text}
                      <span className="n" style={{ color: n > 0 && text !== "Assigned to me" ? "var(--red)" : undefined }}>{n}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <span className="chip gold" title={user.email}>
              <UserRound size={13} /> {label}
            </span>
          </header>
          <main className="main">{children}</main>
        </div>
      </div>
    </CatalogProvider>
  );
}
