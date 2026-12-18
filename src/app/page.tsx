"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Send,
  Search,
  Heart,
  Flag,
  Shield,
  Lock,
  Eye,
  EyeOff,
  Trash2,
  Check,
  Download,
  LogOut,
  Sun,
  Moon,
  MessageSquareHeart,
  X,
  AlertTriangle,
  Sparkles,
  Clock,
  User,
} from "lucide-react";

type PublicFeedback = {
  id: string;
  recipient: string;
  content: string;
  date: string; // YYYY-MM-DD only
  reactions: Record<string, number>;
};

type AdminFeedback = {
  id: string;
  senderName: string;
  recipient: string;
  content: string;
  status: string;
  reported: boolean;
  reportCount: number;
  createdAt: string;
  reactions: Record<string, number>;
};

const EMOJIS = ["❤️", "👍", "😂", "😮", "😢", "🔥", "👏", "🙏"] as const;

function formatDateOnly(isoDate: string) {
  // isoDate is YYYY-MM-DD from API
  try {
    const d = new Date(isoDate + "T12:00:00");
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return isoDate;
  }
}

function formatExact(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function Home() {
  // Theme — automatic from prefers-color-scheme, with manual override stored
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [themeMode, setThemeMode] = useState<"auto" | "light" | "dark">("auto");

  useEffect(() => {
    const stored = localStorage.getItem("whisper-theme") as "light" | "dark" | null;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      if (stored) {
        setTheme(stored);
        setThemeMode(stored);
        document.documentElement.classList.toggle("dark", stored === "dark");
      } else {
        const isDark = mq.matches;
        setTheme(isDark ? "dark" : "light");
        setThemeMode("auto");
        document.documentElement.classList.toggle("dark", isDark);
      }
    };
    apply();
    mq.addEventListener("change", () => {
      if (!localStorage.getItem("whisper-theme")) apply();
    });
    return () => mq.removeEventListener("change", apply);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setThemeMode(next);
    localStorage.setItem("whisper-theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  // Form state
  const [senderName, setSenderName] = useState("");
  const [recipient, setRecipient] = useState("");
  const [content, setContent] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [pendingMsg, setPendingMsg] = useState(false);

  // Feed
  const [feed, setFeed] = useState<PublicFeedback[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());
  const [reactingId, setReactingId] = useState<string | null>(null);

  // Admin
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminFeed, setAdminFeed] = useState<AdminFeedback[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [requireApproval, setRequireApproval] = useState(false);
  const [adminFilter, setAdminFilter] = useState<"all" | "pending" | "reported" | "hidden">("all");

  // Hidden admin trigger: exactly 20 clicks on ⋮
  const dotsCountRef = useRef(0);
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [adminPassword, setAdminPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const handleDotsClick = useCallback(() => {
    dotsCountRef.current += 1;
    if (dotsCountRef.current === 20) {
      dotsCountRef.current = 0;
      setShowPasswordDialog(true);
      setLoginError("");
      setAdminPassword("");
    }
    // Intentionally: no visual feedback, no animation, no message, no hover effect.
  }, []);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const loadPublicFeed = useCallback(async (q: string) => {
    setLoadingFeed(true);
    try {
      const url = q ? `/api/feedback?q=${encodeURIComponent(q)}` : "/api/feedback";
      const res = await fetch(url, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setFeed(data.feedback || []);
      }
    } catch {}
    setLoadingFeed(false);
  }, []);

  const loadAdminFeed = useCallback(async () => {
    setAdminLoading(true);
    try {
      const res = await fetch("/api/admin/feedback", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setAdminFeed(data.feedback || []);
      } else if (res.status === 401) {
        setIsAdmin(false);
      }
    } catch {}
    setAdminLoading(false);
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings", { credentials: "include" });
      if (res.ok) {
        const d = await res.json();
        setRequireApproval(!!d.requireApproval);
      }
    } catch {}
  }, []);

  const checkAdmin = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/me", { credentials: "include" });
      if (res.ok) {
        setIsAdmin(true);
        loadAdminFeed();
        loadSettings();
      }
    } catch {}
  }, [loadAdminFeed, loadSettings]);

  useEffect(() => {
    loadPublicFeed(debouncedSearch);
  }, [debouncedSearch, loadPublicFeed]);

  useEffect(() => {
    checkAdmin();
  }, [checkAdmin]);

  // Auto-hide success after 6s
  useEffect(() => {
    if (!successMsg) return;
    const t = setTimeout(() => setSuccessMsg(""), 6000);
    return () => clearTimeout(t);
  }, [successMsg]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setSuccessMsg("");
    setPendingMsg(false);

    if (!senderName.trim()) return setFormError("Your name is required.");
    if (senderName.length > 50) return setFormError("Your name must be 50 characters or less.");
    if (!recipient.trim()) return setFormError("Who is this feedback for? This is required.");
    if (recipient.length > 60) return setFormError("Recipient must be 60 characters or less.");
    if (!content.trim()) return setFormError("Feedback content is required.");
    if (content.length > 1500) return setFormError("Feedback must be 1500 characters or less.");

    setSending(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ senderName, recipient, content, website: honeypot }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "Something went wrong. Please try again.");
      } else {
        setSuccessMsg(data.message || "Feedback sent successfully. Thank you for sharing.");
        setPendingMsg(data.status === "pending");
        setSenderName("");
        setRecipient("");
        setContent("");
        setHoneypot("");
        // Refresh feed (if approved, it will appear)
        setTimeout(() => loadPublicFeed(debouncedSearch), 400);
      }
    } catch {
      setFormError("Network error. Please check your connection and try again.");
    }
    setSending(false);
  };

  const handleReact = async (id: string, emoji: string) => {
    if (reactingId) return;
    setReactingId(id);
    // Optimistic
    setFeed((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, reactions: { ...f.reactions, [emoji]: (f.reactions[emoji] || 0) + 1 } } : f
      )
    );
    try {
      const res = await fetch(`/api/feedback/${id}/react`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ emoji }),
      });
      if (res.ok) {
        const data = await res.json();
        setFeed((prev) => prev.map((f) => (f.id === id ? { ...f, reactions: data.reactions } : f)));
      } else {
        loadPublicFeed(debouncedSearch);
      }
    } catch {
      loadPublicFeed(debouncedSearch);
    }
    setReactingId(null);
  };

  const handleReport = async (id: string) => {
    if (reportedIds.has(id)) return;
    try {
      const res = await fetch(`/api/feedback/${id}/report`, {
        method: "POST",
        credentials: "include",
      });
      if (res.ok) {
        setReportedIds((prev) => new Set(prev).add(id));
      }
    } catch {}
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password: adminPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError(data.error || "Invalid password");
      } else {
        setShowPasswordDialog(false);
        setAdminPassword("");
        setIsAdmin(true);
        loadAdminFeed();
        loadSettings();
      }
    } catch {
      setLoginError("Network error. Please try again.");
    }
    setLoginLoading(false);
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/logout", { method: "POST", credentials: "include" });
    } catch {}
    setIsAdmin(false);
    setAdminFeed([]);
  };

  const adminAction = async (id: string, action: "approve" | "hide" | "delete") => {
    if (action === "delete") {
      if (!confirm("Delete this feedback permanently?")) return;
      await fetch(`/api/admin/feedback/${id}`, { method: "DELETE", credentials: "include" });
      setAdminFeed((prev) => prev.filter((f) => f.id !== id));
      loadPublicFeed(debouncedSearch);
      return;
    }
    const status = action === "approve" ? "approved" : "hidden";
    await fetch(`/api/admin/feedback/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ status }),
    });
    setAdminFeed((prev) => prev.map((f) => (f.id === id ? { ...f, status } : f)));
    loadPublicFeed(debouncedSearch);
  };

  const toggleApprovalSetting = async () => {
    const next = !requireApproval;
    setRequireApproval(next);
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ requireApproval: next }),
    });
  };

  const handleExport = () => {
    window.open("/api/admin/export", "_blank");
  };

  const filteredAdmin = useMemo(() => {
    if (adminFilter === "pending") return adminFeed.filter((f) => f.status === "pending");
    if (adminFilter === "reported") return adminFeed.filter((f) => f.reported);
    if (adminFilter === "hidden") return adminFeed.filter((f) => f.status === "hidden");
    return adminFeed;
  }, [adminFeed, adminFilter]);

  const stats = useMemo(
    () => ({
      total: adminFeed.length,
      pending: adminFeed.filter((f) => f.status === "pending").length,
      reported: adminFeed.filter((f) => f.reported).length,
      approved: adminFeed.filter((f) => f.status === "approved").length,
    }),
    [adminFeed]
  );

  const isDark = theme === "dark";

  return (
    <div className="paper-bg min-h-screen">
      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-stone-200/70 bg-[#faf7f2]/85 backdrop-blur-md dark:border-stone-800 dark:bg-[#121110]/85">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-900 text-amber-50 dark:bg-amber-400 dark:text-stone-900">
              <MessageSquareHeart className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[15px] font-bold leading-tight tracking-tight">Whisper</p>
              <p className="text-[11px] leading-tight text-stone-500 dark:text-stone-400">Anonymous feedback wall</p>
            </div>
            {isAdmin && (
              <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-800 ring-1 ring-amber-300 dark:bg-amber-400/15 dark:text-amber-300 dark:ring-amber-400/30">
                <Shield className="h-3 w-3" /> Admin mode
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {isAdmin && (
              <button
                onClick={handleLogout}
                className="mr-1 inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800"
              >
                <LogOut className="h-3.5 w-3.5" /> Logout
              </button>
            )}
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-full text-stone-600 hover:bg-stone-200/70 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            {/* Hidden admin trigger — exactly 20 clicks opens password dialog. No hover/animation/message. */}
            <button
              onClick={handleDotsClick}
              aria-label="More options"
              className="dots-btn flex h-9 w-9 items-center justify-center rounded-full text-lg leading-none text-stone-600 dark:text-stone-300"
              style={{ transition: "none", animation: "none" }}
            >
              ⋮
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        {/* Hero */}
        <section className="pt-10 pb-8 sm:pt-14 sm:pb-10">
          <div className="max-w-2xl">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-stone-300/80 bg-white/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-600 dark:border-stone-700 dark:bg-stone-900/60 dark:text-stone-300">
              <Sparkles className="h-3 w-3 text-amber-600 dark:text-amber-400" />
              {themeMode === "auto" ? "Auto light / dark" : themeMode === "dark" ? "Dark mode" : "Light mode"} · Private by design
            </p>
            <h1 className="text-[clamp(2rem,5vw,3.4rem)] font-extrabold leading-[1.02] tracking-tight">
              Say it honestly.
              <br />
              <span className="text-stone-500 dark:text-stone-400">Stay anonymous.</span>
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-stone-600 dark:text-stone-400 sm:text-base">
              Share feedback for someone — your name is encrypted on the server and never appears in the public feed.
              Only the admin can see who sent what, and only after unlocking admin mode.
            </p>
            <div className="mt-5 flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-medium ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-800">
                <Lock className="h-3.5 w-3.5 text-emerald-600" /> AES-256-GCM encrypted sender names
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-medium ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-800">
                <Shield className="h-3.5 w-3.5 text-amber-600" /> Date only — no exact time publicly
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-medium ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-800">
                <Clock className="h-3.5 w-3.5 text-sky-600" /> 5 submissions / 10 min per IP
              </span>
            </div>
          </div>
        </section>

        <div className="grid gap-8 lg:grid-cols-[420px_1fr] lg:gap-10">
          {/* Form */}
          <section className="fade-up">
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-[0_8px_30px_rgba(0,0,0,0.04)] dark:border-stone-800 dark:bg-stone-900 sm:p-6">
              <h2 className="text-lg font-bold tracking-tight">Send anonymous feedback</h2>
              <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
                Your name stays private. It&apos;s encrypted before storage.
              </p>

              {successMsg && (
                <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <Check className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}
              {pendingMsg && (
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                  ⏳ This will appear publicly after an admin approves it.
                </p>
              )}
              {formError && (
                <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="senderName" className="mb-1.5 block text-sm font-semibold">
                    Your name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="senderName"
                    type="text"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    maxLength={50}
                    required
                    placeholder="e.g. Alex"
                    autoComplete="name"
                    className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 dark:border-stone-700 dark:bg-stone-800 dark:focus:bg-stone-900"
                  />
                  <p className="mt-1 text-right text-[11px] text-stone-400">{senderName.length}/50</p>
                </div>

                <div>
                  <label htmlFor="recipient" className="mb-1.5 block text-sm font-semibold">
                    Who is this feedback for? <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="recipient"
                    type="text"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    maxLength={60}
                    required
                    placeholder="e.g. Ms. Rivera, Team Lead"
                    className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 dark:border-stone-700 dark:bg-stone-800 dark:focus:bg-stone-900"
                  />
                  <p className="mt-1 text-right text-[11px] text-stone-400">{recipient.length}/60</p>
                </div>

                <div>
                  <label htmlFor="content" className="mb-1.5 block text-sm font-semibold">
                    Feedback <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="content"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    maxLength={1500}
                    required
                    rows={5}
                    placeholder="Be kind, be specific, be honest…"
                    className="w-full resize-none rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm leading-relaxed outline-none transition focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 dark:border-stone-700 dark:bg-stone-800 dark:focus:bg-stone-900"
                  />
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-[11px] text-stone-400">No links, no profanity — kept respectful.</span>
                    <span className={`text-[11px] font-medium ${content.length > 1350 ? "text-amber-600" : "text-stone-400"}`}>
                      {content.length}/1500
                    </span>
                  </div>
                  {/* Character counter bar */}
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
                    <div
                      className={`h-full rounded-full transition-all ${content.length > 1350 ? "bg-amber-500" : "bg-emerald-500"}`}
                      style={{ width: `${Math.min(100, (content.length / 1500) * 100)}%` }}
                    />
                  </div>
                </div>

                {/* Honeypot — invisible to humans */}
                <div className="hp-field" aria-hidden="true">
                  <label>
                    Website
                    <input type="text" name="website" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={sending}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-stone-800 disabled:opacity-60 dark:bg-amber-400 dark:text-stone-900 dark:hover:bg-amber-300"
                >
                  {sending ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> Sending…
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" /> Send feedback
                    </>
                  )}
                </button>
                <p className="text-center text-[11px] leading-relaxed text-stone-400">
                  By sending, you agree to keep it respectful. Your name is encrypted and never shown publicly.
                </p>
              </form>
            </div>

            <div className="mt-4 rounded-2xl border border-stone-200 bg-white/70 p-4 text-xs leading-relaxed text-stone-500 dark:border-stone-800 dark:bg-stone-900/70 dark:text-stone-400">
              <p className="font-semibold text-stone-700 dark:text-stone-200">How anonymity works</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>Sender name → AES-256-GCM encrypted on server, key from env only.</li>
                <li>Public API never returns sender names — not in page source either.</li>
                <li>Public cards show date only, never exact time.</li>
                <li>IPs are hashed for rate-limiting, never logged with feedback.</li>
              </ul>
            </div>
          </section>

          {/* Feed */}
          <section>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-lg font-bold tracking-tight">
                Feedback wall{" "}
                <span className="ml-1 rounded-full bg-stone-200 px-2 py-0.5 text-xs font-semibold text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                  {feed.length}
                </span>
              </h2>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by recipient…"
                  className="w-full rounded-full border border-stone-300 bg-white py-2.5 pl-9 pr-4 text-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 dark:border-stone-700 dark:bg-stone-900 sm:w-64"
                />
              </div>
            </div>

            {debouncedSearch && (
              <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
                Showing feedback for “<span className="font-semibold text-stone-700 dark:text-stone-200">{debouncedSearch}</span>” —{" "}
                <button onClick={() => setSearch("")} className="font-semibold text-amber-700 underline dark:text-amber-400">
                  clear
                </button>
              </p>
            )}

            <div className="mt-5 space-y-4">
              {loadingFeed ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="animate-pulse rounded-3xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
                      <div className="h-4 w-32 rounded bg-stone-200 dark:bg-stone-800" />
                      <div className="mt-3 h-3 w-full rounded bg-stone-200 dark:bg-stone-800" />
                      <div className="mt-2 h-3 w-2/3 rounded bg-stone-200 dark:bg-stone-800" />
                    </div>
                  ))}
                </div>
              ) : feed.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-stone-300 bg-white/60 p-10 text-center dark:border-stone-700 dark:bg-stone-900/60">
                  <MessageSquareHeart className="mx-auto h-10 w-10 text-stone-300 dark:text-stone-600" />
                  <p className="mt-3 font-semibold">No feedback yet</p>
                  <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
                    {debouncedSearch ? "Try a different recipient name, or be the first to share." : "Be the first to share honest feedback."}
                  </p>
                </div>
              ) : (
                feed.map((item, idx) => (
                  <article
                    key={item.id}
                    className="fade-up rounded-3xl border border-stone-200 bg-white p-5 shadow-[0_4px_20px_rgba(0,0,0,0.03)] dark:border-stone-800 dark:bg-stone-900"
                    style={{ animationDelay: `${Math.min(idx * 40, 240)}ms` }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm">
                        <span className="font-bold">For: </span>
                        <span className="font-semibold text-amber-800 dark:text-amber-300">{item.recipient}</span>
                      </p>
                      <time className="shrink-0 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-medium text-stone-500 dark:bg-stone-800 dark:text-stone-400">
                        {formatDateOnly(item.date)}
                      </time>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-stone-700 dark:text-stone-200">
                      {item.content}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-3 dark:border-stone-800">
                      {EMOJIS.map((emoji) => {
                        const count = item.reactions[emoji] || 0;
                        return (
                          <button
                            key={emoji}
                            onClick={() => handleReact(item.id, emoji)}
                            disabled={reactingId === item.id}
                            aria-label={`React ${emoji}`}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm transition hover:scale-105 ${
                              count > 0
                                ? "border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/40"
                                : "border-stone-200 bg-stone-50 dark:border-stone-700 dark:bg-stone-800"
                            }`}
                          >
                            <span>{emoji}</span>
                            {count > 0 && <span className="text-xs font-bold text-stone-700 dark:text-stone-200">{count}</span>}
                          </button>
                        );
                      })}
                      <button
                        onClick={() => handleReport(item.id)}
                        disabled={reportedIds.has(item.id)}
                        className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                          reportedIds.has(item.id)
                            ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-300"
                            : "text-stone-400 hover:bg-stone-100 hover:text-stone-600 dark:hover:bg-stone-800 dark:hover:text-stone-300"
                        }`}
                      >
                        <Flag className="h-3.5 w-3.5" />
                        {reportedIds.has(item.id) ? "Reported" : "Report"}
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Admin Panel */}
        {isAdmin && (
          <section className="mt-14 rounded-3xl border-2 border-amber-300 bg-amber-50/60 p-5 dark:border-amber-700 dark:bg-amber-950/20 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-stone-900">
                  <Shield className="h-3.5 w-3.5" /> Admin mode
                </span>
                <h2 className="text-lg font-bold tracking-tight">Admin panel</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-stone-800 dark:bg-amber-400 dark:text-stone-900 dark:hover:bg-amber-300"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </button>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:hover:bg-stone-800"
                >
                  <LogOut className="h-3.5 w-3.5" /> Logout
                </button>
              </div>
            </div>

            {/* Stats */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Total", value: stats.total },
                { label: "Approved", value: stats.approved },
                { label: "Pending", value: stats.pending },
                { label: "Reported", value: stats.reported },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl bg-white p-4 ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-800">
                  <p className="text-2xl font-extrabold">{s.value}</p>
                  <p className="text-xs font-medium text-stone-500 dark:text-stone-400">{s.label}</p>
                </div>
              ))}
            </div>

            {/* Settings */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-800">
              <div>
                <p className="text-sm font-bold">Require admin approval before public</p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  When on, new feedback stays hidden until you approve it.
                </p>
              </div>
              <button
                onClick={toggleApprovalSetting}
                className={`relative h-7 w-12 rounded-full transition ${requireApproval ? "bg-emerald-500" : "bg-stone-300 dark:bg-stone-700"}`}
                aria-label="Toggle approval requirement"
              >
                <span
                  className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${requireApproval ? "left-[22px]" : "left-0.5"}`}
                />
              </button>
            </div>

            {/* Filter */}
            <div className="mt-5 flex flex-wrap gap-2">
              {(["all", "pending", "reported", "hidden"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setAdminFilter(f)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize transition ${
                    adminFilter === f
                      ? "bg-stone-900 text-white dark:bg-amber-400 dark:text-stone-900"
                      : "bg-white ring-1 ring-stone-200 hover:bg-stone-100 dark:bg-stone-900 dark:ring-stone-800 dark:hover:bg-stone-800"
                  }`}
                >
                  {f}
                </button>
              ))}
              <span className="ml-auto text-xs text-stone-500 dark:text-stone-400">
                {adminLoading ? "Loading…" : `${filteredAdmin.length} shown`}
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {filteredAdmin.length === 0 ? (
                <p className="rounded-2xl bg-white p-6 text-center text-sm text-stone-500 ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-800">
                  No feedback in this view.
                </p>
              ) : (
                filteredAdmin.map((item) => (
                  <div key={item.id} className="rounded-2xl bg-white p-4 ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-2.5 py-1 text-xs font-bold text-white dark:bg-amber-400 dark:text-stone-900">
                        <User className="h-3 w-3" /> {item.senderName}
                      </span>
                      <span className="text-sm">
                        <span className="font-semibold">For:</span> {item.recipient}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                          item.status === "approved"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                            : item.status === "pending"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                              : "bg-stone-200 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.reported && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-900/40 dark:text-red-300">
                          <Flag className="h-3 w-3" /> Reported ×{item.reportCount}
                        </span>
                      )}
                      <time className="ml-auto text-[11px] text-stone-400">{formatExact(item.createdAt)}</time>
                    </div>
                    <p className="mt-2.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-stone-700 dark:text-stone-200">
                      {item.content}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 dark:border-stone-800">
                      <span className="text-xs text-stone-400">
                        {Object.entries(item.reactions)
                          .map(([e, c]) => `${e} ${c}`)
                          .join("  ") || "No reactions"}
                      </span>
                      <div className="ml-auto flex gap-2">
                        {item.status !== "approved" && (
                          <button
                            onClick={() => adminAction(item.id, "approve")}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                        )}
                        {item.status !== "hidden" ? (
                          <button
                            onClick={() => adminAction(item.id, "hide")}
                            className="inline-flex items-center gap-1 rounded-full bg-stone-200 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-300 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700"
                          >
                            <EyeOff className="h-3.5 w-3.5" /> Hide
                          </button>
                        ) : (
                          <button
                            onClick={() => adminAction(item.id, "approve")}
                            className="inline-flex items-center gap-1 rounded-full bg-stone-200 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-300 dark:bg-stone-800 dark:text-stone-200"
                          >
                            <Eye className="h-3.5 w-3.5" /> Unhide
                          </button>
                        )}
                        <button
                          onClick={() => adminAction(item.id, "delete")}
                          className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        <footer className="mt-14 border-t border-stone-200 pt-6 text-center text-xs leading-relaxed text-stone-400 dark:border-stone-800">
          <p>Whisper — anonymous feedback. Sender names are encrypted (AES-256-GCM) and never shown publicly.</p>
          <p className="mt-1">Rate-limited · Honeypot protected · HTTPS + security headers · IPs hashed, never logged with feedback.</p>
        </footer>
      </main>

      {/* Password Dialog — custom modal, not alert/prompt */}
      {showPasswordDialog && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center" onClick={() => setShowPasswordDialog(false)}>
          <div
            className="modal-in w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-stone-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
                <Lock className="h-5 w-5" />
              </div>
              <button
                onClick={() => setShowPasswordDialog(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="mt-4 text-lg font-bold tracking-tight">Admin access</h3>
            <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
              Enter the admin password to view decrypted sender names. Session lasts 30 minutes.
            </p>

            {loginError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleAdminLogin} className="mt-4 space-y-3">
              <input
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Admin password"
                autoFocus
                required
                className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 dark:border-stone-700 dark:bg-stone-800"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordDialog(false)}
                  className="flex-1 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loginLoading}
                  className="flex-1 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-stone-800 disabled:opacity-60 dark:bg-amber-400 dark:text-stone-900 dark:hover:bg-amber-300"
                >
                  {loginLoading ? "Verifying…" : "Unlock"}
                </button>
              </div>
            </form>
            <p className="mt-3 text-center text-[11px] text-stone-400">
              5 failed attempts → 15 minute lockout.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
