import React, { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  Activity,
  BookOpen,
  Database,
  Hand,
  History,
  Info,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  ShieldCheck,
  Sparkles,
  Type,
  User,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export function BrandLogo({ dark = false }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 group">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-sm group-hover:shadow-md transition">
        <Hand className="h-5 w-5" />
      </div>
      <div className="leading-tight">
        <span className={`font-display text-lg font-extrabold tracking-tight ${dark ? "text-white" : "text-slate-900"}`}>
          Sign<span className="text-teal-600">Connect</span>
        </span>
      </div>
    </Link>
  );
}

export function PublicLayout({ children }) {
  const { isAuthenticated, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo />
          <nav className="hidden md:flex items-center gap-6">
            <NavLink
              to="/"
              className={({ isActive }) =>
                `text-sm font-medium transition ${isActive ? "text-teal-700" : "text-slate-600 hover:text-slate-900"}`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/about"
              className={({ isActive }) =>
                `text-sm font-medium transition ${isActive ? "text-teal-700" : "text-slate-600 hover:text-slate-900"}`
              }
            >
              About Project
            </NavLink>
            {isAuthenticated ? (
              <>
                <Link to={isAdmin ? "/admin" : "/dashboard"} className="btn-primary py-2">
                  Go to Dashboard
                </Link>
              </>
            ) : (
              <div className="flex items-center gap-3">
                <Link to="/login" className="btn-secondary py-2">
                  Login
                </Link>
                <Link to="/register" className="btn-primary py-2">
                  Get Started
                </Link>
              </div>
            )}
          </nav>
          <button
            className="md:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            onClick={() => setOpen((v) => !v)}
            aria-label="Toggle menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 flex flex-col gap-3">
            <Link to="/" onClick={() => setOpen(false)} className="text-sm font-medium text-slate-700">Home</Link>
            <Link to="/about" onClick={() => setOpen(false)} className="text-sm font-medium text-slate-700">About Project</Link>
            {isAuthenticated ? (
              <Link to={isAdmin ? "/admin" : "/dashboard"} onClick={() => setOpen(false)} className="btn-primary w-full">
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" onClick={() => setOpen(false)} className="btn-secondary w-full">Login</Link>
                <Link to="/register" onClick={() => setOpen(false)} className="btn-primary w-full">Get Started</Link>
              </>
            )}
          </div>
        )}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo />
            <span className="text-xs text-slate-500 hidden sm:inline">Communication Without Barriers.</span>
          </div>
          <p className="text-xs text-slate-500">
            Multilingual Indian Sign Language Recognition &amp; Speech Conversion System
          </p>
        </div>
      </footer>
    </div>
  );
}

const USER_NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/recognize/alphabet", label: "Alphabet Recognition", icon: Type },
  { to: "/recognize/words", label: "ISL Word Recognition", icon: Hand },
  { to: "/sentence-builder", label: "Sentence Builder", icon: Sparkles },
  { to: "/translate-speech", label: "Translation & Speech", icon: Languages },
  { to: "/history", label: "History", icon: History },
  { to: "/feedback", label: "Feedback", icon: MessageSquarePlus },
  { to: "/profile", label: "User Profile", icon: User },
];

const ADMIN_NAV = [
  { to: "/admin", label: "Admin Dashboard", icon: ShieldCheck, end: true },
  { to: "/admin/datasets/alphabet", label: "Alphabet Dataset", icon: Database },
  { to: "/admin/datasets/words", label: "Word Dataset (50+)", icon: BookOpen },
  { to: "/admin/training", label: "Training & Reports", icon: Activity },
];

export function AppLayout({ children, title, subtitle }) {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
      isActive
        ? "bg-teal-50 text-teal-800 shadow-xs ring-1 ring-teal-200/70"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200/80">
        <BrandLogo />
        <button className="lg:hidden p-1 text-slate-500" onClick={() => setSidebarOpen(false)}>
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Communication
          </p>
          <nav className="space-y-1">
            {USER_NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={navLinkClass} onClick={() => setSidebarOpen(false)}>
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {isAdmin && (
          <div>
            <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-teal-700">
              Administrator
            </p>
            <nav className="space-y-1">
              {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={navLinkClass} onClick={() => setSidebarOpen(false)}>
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        )}

        <div>
          <nav className="space-y-1">
            <NavLink to="/about" className={navLinkClass} onClick={() => setSidebarOpen(false)}>
              <Info className="h-4 w-4 shrink-0" />
              <span>About Project</span>
            </NavLink>
          </nav>
        </div>
      </div>

      <div className="border-t border-slate-200/80 p-3">
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5 mb-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-700 text-white font-bold text-sm uppercase shrink-0">
            {(user?.full_name || user?.username || "U")[0]}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              {user?.full_name || user?.username}
            </p>
            <p className="text-xs text-slate-500 capitalize">
              {isAdmin ? "Administrator" : "User"}
            </p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200/80 bg-white z-30">
        {SidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl z-10">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 backdrop-blur-md px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              {title && <h1 className="truncate text-lg sm:text-xl font-bold text-slate-900">{title}</h1>}
              {subtitle && <p className="truncate text-xs text-slate-500 hidden sm:block">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link to="/recognize/alphabet" className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition">
              <Type className="h-3.5 w-3.5" /> A–Z
            </Link>
            <Link to="/recognize/words" className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 transition">
              <Hand className="h-3.5 w-3.5" /> Words
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
