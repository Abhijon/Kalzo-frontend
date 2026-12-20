import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  LayoutDashboard,
  Users,
  Palette,
  ScanFace,
  CalendarDays,
  MessageSquare,
  Headset,
  Eye,
  Search,
  RefreshCw,
  ArrowUpRight,
  PanelLeftClose,
  ShieldCheck,
  ShieldAlert,
  CircleCheck,
  Clock,
  Inbox,
  IndianRupee,
  Activity,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  adminData,
  adminSupportHistory,
} from "@/lib/kalzo.functions";
import { api, artistFrom, artistListFrom, getAuthToken, getStoredUser, unwrapData } from "@/lib/api";
import { PatronGate } from "../PatronGate";
import { canPublishArtist } from "../launchRules";
import { awaitingVerification, dailyCounts, inLastDays, paidRevenue, needsRefundReview } from "./metrics";
import "../account.css";
import "./admin.css";
import "../vintage-dropdowns.css";
import { VintageFilterSelect } from "../VintageFilterSelect";
import logoImg from "@/assets/kalzo-logo.png";
import ledger from "@/assets/admin-ledger.png";
import paper from "@/assets/vintage-panel-paper.png.asset.json";

function unwrapAdmin(payload: unknown): any {
  return unwrapData(payload);
}

type Data = Awaited<ReturnType<typeof adminData>>;
type Artist = Data["artists"][number];
type Tab =
  | "Overview"
  | "Artists"
  | "Verification"
  | "Patrons"
  | "Bookings"
  | "Inquiries"
  | "Support"
  | "Visits"
  | "Wallet earnings"
  | "Wallet requests";
const nav = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Artists", icon: Palette },
  { name: "Verification", icon: ScanFace },
  { name: "Patrons", icon: Users },
  { name: "Bookings", icon: CalendarDays },
  { name: "Wallet earnings", icon: IndianRupee },
  { name: "Wallet requests", icon: IndianRupee },
  { name: "Inquiries", icon: MessageSquare },
  { name: "Support", icon: Headset },
  { name: "Visits", icon: Eye },
] as const;
const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const date = (s: string) =>
  new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const human = (s: string) => s.replaceAll("_", " ");
function Status({ value }: { value: string }) {
  return (
    <span
      className={`kd-status ${["approved", "verified", "paid", "completed", "resolved"].includes(value) ? "good" : ["failed", "rejected", "declined"].includes(value) ? "bad" : "wait"}`}
    >
      {human(value)}
    </span>
  );
}
function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="kd-empty">
      <Inbox size={32} />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
function textMessage(v: unknown): { role: string; text: string } {
  if (!v || typeof v !== "object") return { role: "Message", text: "" };
  const m = v as { role?: string; parts?: { type?: string; text?: string }[]; content?: string };
  return {
    role: m.role === "user" ? "Customer" : m.role === "assistant" ? "Kalzo support" : "Message",
    text: Array.isArray(m.parts)
      ? m.parts
          .filter((p) => p.type === "text")
          .map((p) => p.text ?? "")
          .join("\n")
      : (m.content ?? ""),
  };
}
/** Map a backend booking DTO onto the row shape the admin tables use. */
function bookingRowFrom(b: any) {
  const paid = b.paymentStatus === "paid";
  const stage = b.status === "rejected" ? "declined" : String(b.status ?? "");
  return {
    id: b.id as string,
    patron_id: b.customerUserId as string,
    patron_name: (b.customer?.fullName || b.customer?.email || "") as string,
    artist_name: (b.artist?.stageName || "Artist") as string,
    event_date: b.eventDate as string,
    slot: (b.eventTime || "—") as string,
    address: (b.address || "") as string,
    note: (b.note || "") as string,
    amount_inr: Number(b.totalPaidInr || b.customerPaysInr || b.amountInr || 0),
    artist_amount_inr: Number(b.amountInr || 0),
    platform_fee_inr: Number(b.platformFeeInr || 0),
    status: paid ? "paid" : "awaiting_payment",
    workflow_stage: stage,
    payout_status: String(b.payoutStatus ?? "not_applicable"),
    refund_status: String(b.refundStatus ?? "none"),
    refund_razorpay_id: b.refundRazorpayId ?? undefined,
    refund_amount_inr: b.refundAmountInr ?? 0,
    created_at: new Date(b.createdAt).toISOString(),
  };
}
/** Split a booking row into artist amount and Kalzo handling fee. */
function bookingFee(b: { amount_inr: number }) {
  const row = b as { amount_inr: number; artist_amount_inr?: number; platform_fee_inr?: number };
  const fee = Number(row.platform_fee_inr || 0);
  const artist = row.artist_amount_inr ?? Math.max(0, Number(row.amount_inr) - fee);
  return { artist, fee };
}
async function loadAllBookings() {
  const rows: ReturnType<typeof bookingRowFrom>[] = [];
  for (let page = 1; page <= 20; page++) {
    const res = await api.admin.listBookings({ page, limit: 100 });
    if (res.error) break;
    const d = unwrapData(res.data) as any;
    const list = Array.isArray(d?.bookings) ? d.bookings : [];
    rows.push(...list.map(bookingRowFrom));
    if (!d?.pagination?.hasNextPage) break;
  }
  return rows;
}
export function AdminDashboard() {
  const read = useServerFn(adminData),
    history = useServerFn(adminSupportHistory);
  const [signed, setSigned] = useState<boolean | null>(() => {
    if (typeof window === "undefined") return null;
    return !!(getAuthToken() && getStoredUser());
  }),
    [isAdmin, setIsAdmin] = useState<boolean | null>(() => {
      if (typeof window === "undefined") return null;
      const user = getStoredUser();
      const role = (user?.role as string | undefined)?.toUpperCase();
      // Matches backend adminOrArtist — temporary artist access for testing.
      return role === "ADMIN" || role === "ARTIST";
    }),
    [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  /** Per-action busy key, e.g. verify:id · withdraw:id:paid · desk:resolve */
  const [actionKey, setActionKey] = useState<string | null>(null);
  type Toast = { kind: "ok" | "err"; message: string };
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notify = useCallback((kind: "ok" | "err", message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ kind, message });
    toastTimer.current = setTimeout(() => setToast(null), kind === "ok" ? 2800 : 5000);
  }, []);
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );
  const acting = (...keys: string[]) => actionKey != null && keys.includes(actionKey);
  const [tab, setTab] = useState<Tab>("Overview"),
    [collapsed, setCollapsed] = useState(false),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [days, setDays] = useState(7);
  const [artistId, setArtistId] = useState<string | null>(null),
    [thread, setThread] = useState<Data["threads"][number] | null>(null),
    [messages, setMessages] = useState<Awaited<ReturnType<typeof adminSupportHistory>> | null>(
      null,
    ),
    [threadError, setThreadError] = useState("");
  const [bookingId, setBookingId] = useState<string | null>(null);
  const booking = data?.bookings.find(b => b.id === bookingId);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [walletStats, setWalletStats] = useState<{
    totalArtistEarningsInr: number;
    totalPlatformFeeInr: number;
    pendingWithdrawals: { count: number; amountInr: number };
    approvedWithdrawals: { count: number; amountInr: number };
    paidWithdrawals: { count: number; amountInr: number };
  } | null>(null);
  const [walletEarnings, setWalletEarnings] = useState<
    Array<{
      id: string;
      bookingId: string;
      artistName: string | null;
      customerName: string;
      eventDate: string;
      bookingAmountInr: number;
      platformFeeInr: number;
      advanceInr: number;
      balanceInr: number;
      creditedInr: number;
      paymentStatus: string;
      createdAt: string;
    }>
  >([]);
  const [walletRequests, setWalletRequests] = useState<
    Array<{
      id: string;
      artistName: string | null;
      artistEmail: string | null;
      amountInr: number;
      status: string;
      adminRemark: string | null;
      createdAt: string;
      bank: {
        holder: string | null;
        bankName: string | null;
        accountNumber: string | null;
        ifsc: string | null;
      } | null;
    }>
  >([]);
  type DeskTicket = {
    id: string;
    number: string;
    category: string;
    subject: string;
    body: string;
    status: "pending" | "resolved";
    createdAt: string;
    updatedAt: string;
    user?: { id: string; email: string } | null;
    activity?: Array<{
      id: string;
      label: string;
      reason: string | null;
      fromStatus: string | null;
      toStatus: string;
      createdAt: string;
    }>;
  };
  const [deskTickets, setDeskTickets] = useState<DeskTicket[]>([]);
  const [deskTicket, setDeskTicket] = useState<DeskTicket | null>(null);
  const [deskBusy, setDeskBusy] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [deskError, setDeskError] = useState("");
  const loadDeskTickets = useCallback(async (statusFilter?: string) => {
    const res = await api.admin.listSupportTickets({
      page: 1,
      limit: 100,
      status:
        statusFilter === "pending" || statusFilter === "resolved"
          ? statusFilter
          : undefined,
    });
    if (!res.error) {
      const d = unwrapAdmin(res.data);
      setDeskTickets(Array.isArray(d?.tickets) ? d.tickets : []);
    }
  }, []);
  const loadWallet = useCallback(async (statusFilter?: string) => {
    const [statsRes, earnRes, reqRes] = await Promise.all([
      api.admin.walletStats(),
      api.admin.walletEarnings({ page: 1, limit: 100 }),
      api.admin.walletWithdrawals({
        page: 1,
        limit: 100,
        status:
          statusFilter && statusFilter !== "all"
            ? (statusFilter as "pending" | "approved" | "rejected" | "paid")
            : undefined,
      }),
    ]);
    if (!statsRes.error) {
      const s = unwrapAdmin(statsRes.data);
      setWalletStats(s?.stats ?? null);
    }
    if (!earnRes.error) {
      const e = unwrapAdmin(earnRes.data);
      setWalletEarnings(Array.isArray(e?.earnings) ? e.earnings : []);
    }
    if (!reqRes.error) {
      const r = unwrapAdmin(reqRes.data);
      setWalletRequests(Array.isArray(r?.requests) ? r.requests : []);
    }
  }, []);
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    let ok = true;
    try {
      const base = await read();
      const [artistsRes, bookings] = await Promise.all([
        api.admin.listArtists({ page: 1, limit: 100 }),
        loadAllBookings(),
      ]);
      const withBookings = { ...base, bookings } as Data;
      if (artistsRes.error) {
        // Keep dashboard shell data; surface artist-list failure separately.
        setError(artistsRes.error.message);
        setData(withBookings);
        ok = false;
      } else {
        setData({ ...withBookings, artists: artistListFrom(artistsRes.data) as Data["artists"] });
      }
      await loadWallet();
      await loadDeskTickets();
    } catch (e) {
      ok = false;
      setError(e instanceof Error ? e.message : "Unable to load the dashboard.");
    } finally {
      setBusy(false);
    }
    return ok;
  }, [read, loadWallet, loadDeskTickets]);
  useEffect(() => {
    api.auth.getUser().then(({ data }) => {
      const user = data?.user;
      setSigned(!!user);
      const role = (user?.role as string | undefined)?.toUpperCase();
      setIsAdmin(role === "ADMIN" || role === "ARTIST");
    });
    const { data } = api.auth.onAuthStateChange((_e, s) => {
      const user = s?.user;
      setSigned(!!user);
      const role = (user?.role as string | undefined)?.toUpperCase();
      setIsAdmin(role === "ADMIN" || role === "ARTIST");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (signed && isAdmin) void load();
    else if (signed === false || isAdmin === false) setData(null);
  }, [signed, isAdmin, load]);
  const artist = data?.artists.find((a) => a.id === artistId);
  useEffect(() => {
    if (!artistId) return;
    let active = true;
    void (async () => {
      setUrls({});
      const detail = await api.admin.getArtist(artistId);
      if (!active) return;
      let current = data?.artists.find((a) => a.id === artistId);
      if (detail.error) {
        setError(detail.error.message || "Could not load artist details.");
      } else {
        const row = artistFrom(detail.data);
        if (row?.id) {
          current = { ...(current ?? ({} as Artist)), ...row } as Artist;
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  artists: prev.artists.some((a) => a.id === artistId)
                    ? prev.artists.map((a) => (a.id === artistId ? { ...a, ...row } : a))
                    : [...prev.artists, current as Artist],
                }
              : prev,
          );
        }
      }
      if (!current) return;
      const paths = [
        current.photo_path,
        current.art_photo_path,
        current.face_video_path,
        ...(Array.isArray(current.reels)
          ? current.reels.filter((r: unknown): r is string => typeof r === "string")
          : []),
      ].filter(Boolean) as string[];
      const entries = await Promise.all(
        paths.map(async (path) => {
          // Absolute media URLs can be used directly; keys go through /media/url.
          if (/^https?:\/\//i.test(path)) return [path, path] as const;
          const { data: signed } = await api.storage.from("kalzo-media").createSignedUrl(path, 600);
          return [path, signed?.signedUrl ?? ""] as const;
        }),
      );
      if (active) setUrls(Object.fromEntries(entries));
    })();
    return () => {
      active = false;
    };
    // Intentionally keyed on artistId only; list row is a fallback until detail returns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artistId]);
  useEffect(() => {
    if (!thread) return;
    let active = true;
    setMessages(null);
    setThreadError("");
    history({ data: { id: thread.id } })
      .then((m) => {
        if (active) setMessages(m);
      })
      .catch((e) => {
        if (active) setThreadError(e instanceof Error ? e.message : "Could not open conversation.");
      });
    return () => {
      active = false;
    };
  }, [thread, history]);
  const go = (t: Tab) => {
    setTab(t);
    setSearch("");
    setFilter("all");
    if (t === "Support") void loadDeskTickets();
  };
  const match = (...s: (string | null)[]) =>
    s.join(" ").toLowerCase().includes(search.toLowerCase());
  async function openDeskTicket(id: string) {
    setDeskError("");
    setReopenReason("");
    setActionKey(`desk:open:${id}`);
    const res = await api.admin.getSupportTicket(id);
    setActionKey(null);
    if (res.error) {
      const msg = res.error.message || "Could not open note.";
      setDeskError(msg);
      notify("err", msg);
      return;
    }
    const d = unwrapAdmin(res.data);
    if (d?.ticket) setDeskTicket(d.ticket as DeskTicket);
  }
  async function updateDeskStatus(status: "pending" | "resolved") {
    if (!deskTicket) return;
    const key = status === "resolved" ? "desk:resolve" : "desk:reopen";
    setDeskBusy(true);
    setActionKey(key);
    setDeskError("");
    const reason =
      status === "pending" ? reopenReason.trim() : reopenReason.trim() || undefined;
    if (status === "pending" && deskTicket.status === "resolved" && !reason) {
      const msg = "A reason is required to reopen a closed note.";
      setDeskError(msg);
      notify("err", msg);
      setDeskBusy(false);
      setActionKey(null);
      return;
    }
    const res = await api.admin.updateSupportTicketStatus(deskTicket.id, {
      status,
      reason,
    });
    setDeskBusy(false);
    setActionKey(null);
    if (res.error) {
      const msg = res.error.message || "Could not update status.";
      setDeskError(msg);
      notify("err", msg);
      return;
    }
    const number = deskTicket.number || "Note";
    setDeskTicket(null);
    setReopenReason("");
    setDeskError("");
    await loadDeskTickets(filter === "all" ? undefined : filter);
    notify(
      "ok",
      status === "resolved"
        ? `${number} stamped closed.`
        : `${number} reopened to pending.`,
    );
  }
  async function updateWithdraw(
    id: string,
    status: "approved" | "rejected" | "paid",
  ) {
    const key = `withdraw:${id}:${status}`;
    setActionKey(key);
    setError("");
    try {
      let remark: string | undefined;
      if (status === "rejected") {
        remark = window.prompt("Rejection reason (required):")?.trim() ?? "";
        if (!remark) {
          notify("err", "A rejection reason is required.");
          return;
        }
      }
      const res = await api.admin.updateWalletWithdrawal(id, {
        status,
        adminRemark: remark,
      });
      if (res.error) throw new Error(res.error.message);
      await loadWallet(filter);
      notify(
        "ok",
        status === "approved"
          ? "Withdrawal approved."
          : status === "rejected"
            ? "Withdrawal rejected."
            : "Marked as paid.",
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not update withdrawal.";
      setError(msg);
      notify("err", msg);
    } finally {
      setActionKey(null);
    }
  }

  async function decision(a: Artist, action: "verified" | "rejected") {
    const key = `${action}:${a.id}`;
    setActionKey(key);
    setError("");
    const firstName =
      String(a.legal_name || "Artist")
        .trim()
        .split(/\s+/)[0] || "Artist";
    try {
      if (action === "verified") {
        const res = await api.admin.verifyArtist(a.id);
        if (res.error) throw new Error(res.error.message);
        notify("ok", `${firstName} verified successfully.`);
      } else {
        const reason = window.prompt("Rejection comment (required):")?.trim() ?? "";
        if (!reason) {
          notify("err", "A rejection comment is required.");
          return;
        }
        const res = await api.admin.rejectArtist(a.id, reason);
        if (res.error) throw new Error(res.error.message);
        notify("ok", `${firstName}'s profile rejected.`);
      }
      setArtistId(null);
      await load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Review failed.";
      setError(msg);
      notify("err", msg);
    } finally {
      setActionKey(null);
    }
  }
  if (signed === false)
    return (
      <main className="kl-account">
        <div className="kl-inner">
          <Link to="/">← Kalzo</Link>
          <h1>Kalzo administration</h1>
          <PatronGate audience="artist" onBack={() => window.location.assign("/")} />
        </div>
      </main>
    );
  if (signed && isAdmin === false)
    return (
      <main className="kl-account">
        <div className="kl-inner flex flex-col items-center text-center p-8 bg-[#F7EFDC] border border-[#B08D57] rounded my-8 outline outline-1 outline-[#B08D57] -outline-offset-8">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#8A6D3B]/20 border border-[#B08D57] text-[#8A6D3B]">
            <ShieldAlert size={26} />
          </div>
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#8A6D3B] mb-1.5">
            EST. MMXXVI · HOUSE OF KALZO
          </p>
          <h2 className="font-serif text-3xl font-medium mb-3 text-[#2A1D18]">
            Administrative Access Restricted
          </h2>
          <p className="font-serif text-base text-[#6B5246] mb-6 leading-relaxed max-w-[420px]">
            The Kalzo Administrative Desk requires administrator credentials. Your current account does not have access to this portal.
          </p>
          <Link
            to="/"
            className="rounded-full bg-[#E7A042] px-6 py-3 font-mono text-xs font-semibold tracking-wider text-[#2A1D18] border border-[#B08D57] hover:bg-[#deb332]"
          >
            RETURN HOME
          </Link>
        </div>
      </main>
    );
  const queue = data ? awaitingVerification(data.artists) : [];
  const inquiries = data?.threads.filter((t) => t.category === "Booking inquiry") ?? [];
  const pendingDesk = deskTickets.filter((t) => t.status === "pending");
  const selectedDeskTickets = deskTickets.filter(
    (t) =>
      match(t.subject, t.category, t.number, t.user?.email ?? "") &&
      (filter === "all" || t.status === filter),
  );
  const selectedArtists =
    (tab === "Verification"
      ? data?.artists.filter((a) => a.verification_status !== "verified")
      : data?.artists
    )?.filter(
      (a) =>
        match(a.stage_name, a.legal_name, a.discipline, a.base_city) &&
        (filter === "all" || a.verification_status === filter),
    ) ?? [];
  const selectedPatrons =
    data?.patrons.filter(
      (p) =>
        !data.artists.some((a) => a.owner_id === p.id) &&
        match(p.full_name, p.city, p.phone, p.industry, p.reason),
    ) ?? [];
  const patronCount =
    data?.patrons.filter((p) => !data.artists.some((a) => a.owner_id === p.id)).length ?? 0;
  const selectedBookings =
    data?.bookings.filter(
      (b) =>
        match(b.artist_name, b.address, b.event_date, b.id) &&
        (filter === "all" || (filter === "refund_review" ? needsRefundReview(b) : b.status === filter || b.workflow_stage === filter)),
    ) ?? [];
  const selectedThreads = inquiries.filter(
    (t) =>
      match(t.title, t.category, data?.patrons.find((p) => p.id === t.owner_id)?.full_name ?? "") &&
      (filter === "all" || t.status === filter),
  );
  const activity = data
    ? [
        ...data.artists.map((a) => ({
          id: a.id,
          title: `${a.stage_name || "Artist"} joined Kalzo`,
          at: a.created_at,
          tab: "Artists" as Tab,
        })),
        ...deskTickets.slice(0, 5).map((t) => ({
          id: t.id,
          title: `${t.number} · ${t.subject}`,
          at: t.createdAt,
          tab: "Support" as Tab,
        })),
        ...data.bookings.map((b) => ({
          id: b.id,
          title: `Booking · ${b.artist_name}`,
          at: b.created_at,
          tab: "Bookings" as Tab,
        })),
      ]
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 5)
    : [];
  return (
    <main className={`kd ${collapsed ? "kd-collapsed" : ""}`}>
      {toast && typeof document !== "undefined"
        ? createPortal(
            <div
              className={"kd-toast" + (toast.kind === "err" ? " kd-toast-err" : " kd-toast-ok")}
              role="status"
              aria-live="polite"
            >
              <span>{toast.message}</span>
            </div>,
            document.body,
          )
        : null}
      <img className="kd-paper" src={paper.url} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
      <aside className="kd-side">
        <Link to="/" className="kd-brand">
          <img src={logoImg} alt="Kalzo" width={72} height={72} />
          <small>THE ADMINISTRATOR'S DESK</small>
        </Link>
        <nav aria-label="Admin sections">
          {nav.map((n) => (
            <Button
              key={n.name}
              variant="ghost"
              title={n.name}
              className={tab === n.name ? "on" : ""}
              onClick={() => go(n.name)}
            >
              <n.icon size={17} />
              <span>{n.name}</span>
              {n.name === "Verification" && queue.length > 0 && <b>{queue.length}</b>}
              {n.name === "Support" && pendingDesk.length > 0 && <b>{pendingDesk.length}</b>}
            </Button>
          ))}
        </nav>
        <footer>
          <ShieldCheck size={20} />
          <span>Private administration</span>
          <Link to="/">Return to Kalzo ↗</Link>
        </footer>
      </aside>
      <div className="kd-main">
        <header className="kd-top">
          <div>
            <Button
              variant="ghost"
              size="icon"
              title="Toggle sidebar"
              aria-label="Toggle sidebar"
              onClick={() => setCollapsed((v) => !v)}
            >
              <PanelLeftClose size={18} />
            </Button>
            <span>Administration / {tab}</span>
          </div>
          <div>
            <span className="kd-date">{date(new Date().toISOString())}</span>
            <ShieldCheck size={17} />
            <span>Kalzo owner</span>
          </div>
        </header>
        <div className="kd-body">
          <div className="kd-heading">
            <img
              className="kd-ledger"
              src={ledger}
              alt=""
              width={1024}
              height={1024}
              loading="lazy"
            />
            <div>
              <span className="kd-eyebrow">KALZO · PRIVATE DESK</span>
              <h1>
                {tab === "Overview"
                  ? "The house, at a glance"
                  : tab === "Verification"
                    ? "Verification desk"
                    : tab === "Visits"
                      ? "Visitor insights"
                      : tab === "Wallet earnings"
                        ? "Booking earnings"
                        : tab === "Wallet requests"
                          ? "Artist wallet requests"
                          : tab}
              </h1>
              <p>
                {tab === "Overview"
                  ? "Artists, patrons and every mehfil in motion."
                  : tab === "Verification"
                    ? "Profile photographs, live face videos and submitted work."
                    : tab === "Patrons"
                      ? "Registered patrons and their booking details."
                      : tab === "Inquiries"
                        ? "Booking questions from your customers."
                        : tab === "Support"
                          ? "Every saved issue, in one place."
                          : tab === "Artists"
                            ? "The people behind the performances."
                            : tab === "Bookings"
                              ? "Current requests, payments and performance progress."
                              : tab === "Wallet earnings"
                                ? "One row per booking — advance and remaining shares together."
                                : tab === "Wallet requests"
                                  ? "Approve, reject, or mark artist withdrawal requests as paid."
                                  : "Published-site visits and page views."}
              </p>
            </div>
            <div className="kd-tools">
              <Button
                variant="outline"
                size="icon"
                title="Refresh dashboard"
                aria-label="Refresh dashboard"
                disabled={busy}
                onClick={() =>
                  void load().then((ok) =>
                    notify(ok ? "ok" : "err", ok ? "Dashboard refreshed." : "Could not refresh."),
                  )
                }
              >
                <RefreshCw size={16} className={busy ? "kd-spin" : undefined} />
              </Button>
            </div>
          </div>
          {error && (
            <div className="kd-error" role="alert">
              {error}
            </div>
          )}
          {!data ? (
            <div className="kd-loading">{error ? "" : "Opening your private dashboard…"}</div>
          ) : (
            <div key={tab} className="kd-opening">
              {tab === "Overview" && (
                <>
                  <div className="kd-metrics">
                    {[
                      {
                        label: "Artists enrolled",
                        value: data.artists.length,
                        note: `${data.artists.filter((a) => a.verification_status === "verified").length} verified`,
                        icon: Palette,
                        to: "Artists" as Tab,
                      },
                      {
                        label: "Awaiting face review",
                        value: queue.length,
                        note: `${data.artists.filter((a) => a.verification_status === "unverified").length} unverified`,
                        icon: ScanFace,
                        to: "Verification" as Tab,
                      },
                      {
                        label: "Registered patrons",
                        value: patronCount,
                        note: `${data.patrons.length} total accounts`,
                        icon: Users,
                        to: "Patrons" as Tab,
                      },
                      {
                        label: "Open desk notes",
                        value: pendingDesk.length,
                        note: `${deskTickets.length} total notes`,
                        icon: Headset,
                        to: "Support" as Tab,
                      },
                    ].map((m) => (
                      <Button
                        variant="outline"
                        className="kd-metric !h-auto !block !whitespace-normal"
                        key={m.label}
                        onClick={() => go(m.to)}
                      >
                        <header>
                          {m.label}
                          <m.icon size={18} />
                        </header>
                        <strong className="block my-3">{m.value}</strong>
                        <small>{m.note}</small>
                      </Button>
                    ))}
                  </div>
                  <div className="kd-columns">
                    <section className="kd-section">
                      <div className="kd-section-head">
                        <div>
                          <h2>New activity</h2>
                          <small>
                            {inLastDays(data.artists, days)} artist enrollments ·{" "}
                            {inLastDays(data.threads, days)} support issues
                          </small>
                        </div>
                        <label className="kd-tools">
                          <span className="sr-only">Activity period</span>
                          <VintageFilterSelect
                            variant="field"
                            aria-label="Activity period"
                            value={String(days)}
                            options={[
                              { value: "7", label: "Last 7 days" },
                              { value: "30", label: "Last 30 days" },
                            ]}
                            onChange={(e) => setDays(Number(e.target.value))}
                          />
                        </label>
                      </div>
                      <ActivityChart artists={data.artists} threads={data.threads} patrons={data.patrons.filter(p => !data.artists.some(a => a.owner_id === p.id))} bookings={data.bookings} days={days} />
                      <div className="kd-legend">
                        <span>
                          <i />
                          Artists enrolled
                        </span>
                        <span>
                          <i />
                          Support issues
                        </span>
                        <span><i />Patrons registered</span>
                        <span><i />Bookings</span>
                      </div>
                    </section>
                    <section className="kd-section">
                      <div className="kd-section-head">
                        <h2>Needs your attention</h2>
                        <Clock size={18} />
                      </div>
                      <Attention
                        icon={ScanFace}
                        title="Face verification"
                        text={`${queue.length} submitted videos awaiting your review`}
                        onClick={() => { go("Verification"); setFilter("unverified"); }}
                      />
                      <Attention
                        icon={MessageSquare}
                        title="Booking inquiries"
                        text={`${inquiries.filter((t) => t.status === "open").length} open booking questions`}
                        onClick={() => { go("Inquiries"); setFilter("open"); }}
                      />
                      <Attention
                        icon={CalendarDays}
                        title="Refund ledger"
                        text={`${data.bookings.filter(needsRefundReview).length} failed refunds need attention · automated Razorpay`}
                        onClick={() => {
                          go("Bookings");
                          setFilter("refund_review");
                        }}
                      />
                    </section>
                  </div>
                  <div className="kd-columns">
                    <section className="kd-section">
                      <div className="kd-section-head">
                        <h2>Recent artists</h2>
                        <Button variant="ghost" size="sm" onClick={() => go("Artists")}>
                          View all <ArrowUpRight size={14} />
                        </Button>
                      </div>
                      {data.artists.length ? (
                        <ArtistTable
                          artists={data.artists.slice(0, 4)}
                          onOpen={(a) => setArtistId(a.id)}
                        />
                      ) : (
                        <Empty
                          title="The stage is ready"
                          text="Submitted artist profiles will appear here."
                        />
                      )}
                    </section>
                    <section className="kd-section">
                      <div className="kd-section-head">
                        <h2>Recent activity</h2>
                        <Activity size={18} />
                      </div>
                      {activity.length ? (
                        <ul className="kd-activity">
                          {activity.map((a) => (
                            <li key={a.id}>
                              <CircleCheck size={16} />
                              <div>
                                <Button
                                  variant="link"
                                  className="!p-0 !h-auto !text-inherit !text-xs"
                                  onClick={() => go(a.tab)}
                                >
                                  {a.title}
                                </Button>
                                <small>{date(a.at)}</small>
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <Empty
                          title="No activity yet"
                          text="New enrollments, bookings and issues appear here."
                        />
                      )}
                    </section>
                  </div>
                  <div className="kd-columns">
                    <section className="kd-section">
                      <div className="kd-section-head">
                        <h2>Booking ledger</h2>
                        <IndianRupee size={18} />
                      </div>
                      <div className="kd-action-row">
                        <div>
                          <strong>{data.bookings.length} bookings</strong>
                          <p>
                            {data.bookings.filter((b) => b.status === "paid").length}{" "}
                            payment-confirmed bookings
                          </p>
                        </div>
                        <strong>{money(paidRevenue(data.bookings))}</strong>
                      </div>
                      <div className="kd-action-row">
                        <div>
                          <strong>Handling fees collected</strong>
                          <p>Kalzo's fee on payment-confirmed bookings</p>
                        </div>
                        <strong>
                          {money(
                            data.bookings
                              .filter((b) => b.status === "paid" && b.refund_status !== "refunded")
                              .reduce((s, b) => s + bookingFee(b).fee, 0),
                          )}
                        </strong>
                      </div>
                      <small>Total booking payments include the handling fee, shown separately.</small>
                    </section>
                    <section className="kd-section">
                      <div className="kd-section-head">
                        <h2>Visits to Kalzo</h2>
                        <Eye size={18} />
                      </div>
                      <div className="kd-notice">
                        Live visitor totals are not connected to this desk yet.
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => go("Visits")}>
                        Visitor insights <ArrowUpRight size={14} />
                      </Button>
                    </section>
                  </div>
                </>
              )}
              {!["Overview", "Visits"].includes(tab) && (
                <div className="kd-controls">
                  <label className="kd-search">
                    <Search />
                    <span className="sr-only">Search {tab.toLowerCase()}</span>
                    <input
                      aria-label={`Search ${tab.toLowerCase()}`}
                      placeholder={`Search ${tab.toLowerCase()}…`}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  {tab !== "Patrons" && (
                    <VintageFilterSelect
                      variant="field"
                      aria-label="Filter status"
                      value={filter}
                      options={[
                        { value: "all", label: "All statuses" },
                        ...(tab === "Artists" || tab === "Verification"
                          ? ["unverified", "verified", "rejected"]
                          : tab === "Bookings"
                            ? [
                                "paid",
                                "awaiting_payment",
                                "completed",
                                "cancellation_requested",
                                "declined",
                                "refund_review",
                              ]
                            : tab === "Support"
                              ? ["pending", "resolved"]
                              : ["open", "closed"]
                        ).map((v) => ({ value: v, label: human(v) })),
                      ]}
                      onChange={(e) => {
                        setFilter(e.target.value);
                        if (tab === "Support") void loadDeskTickets(e.target.value);
                      }}
                    />
                  )}
                </div>
              )}
              {(tab === "Artists" || tab === "Verification") &&
                (selectedArtists.length ? (
                  <ArtistTable artists={selectedArtists} onOpen={(a) => setArtistId(a.id)} />
                ) : (
                  <Empty
                    title={
                      search || filter !== "all"
                        ? "No matching artists"
                        : "No profiles waiting here"
                    }
                    text="Artist submissions and verification videos appear here when received."
                  />
                ))}
              {tab === "Patrons" &&
                (selectedPatrons.length ? (
                  <div className="kd-table-wrap">
                    <table className="kd-table">
                      <thead>
                        <tr>
                          <th>Patron</th>
                          <th>Contact</th>
                          <th>Location</th>
                          <th>Booking reason</th>
                          <th>Bookings</th>
                          <th>Joined</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedPatrons.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <div className="kd-person">
                                <span className="kd-avatar">
                                  {(p.full_name || "P").slice(0, 1)}
                                </span>
                                <div>
                                  <strong>{p.full_name || "Unnamed patron"}</strong>
                                  <small>
                                    {[p.patron_type, p.industry].filter(Boolean).join(" · ") ||
                                      "Not provided"}
                                  </small>
                                </div>
                              </div>
                            </td>
                            <td>{p.phone || "Not provided"}</td>
                            <td>{p.city || "Not provided"}</td>
                            <td>{p.reason || "Not provided"}</td>
                            <td>{data.bookings.filter((b) => b.patron_id === p.id).length}</td>
                            <td>{date(p.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty
                    title="No matching patrons"
                    text="Patron accounts will appear here when they register."
                  />
                ))}
              {tab === "Bookings" &&
                (selectedBookings.length ? (
                  <div className="kd-table-wrap">
                    <table className="kd-table">
                      <thead>
                        <tr>
                          <th>Artist / patron</th>
                          <th>Event</th>
                          <th>Amount</th>
                          <th>Payment / progress</th>
                          <th>Payout / refund</th>
                          <th>Review</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedBookings.map((b) => (
                          <tr key={b.id}>
                            <td>
                              <strong>{b.artist_name}</strong>
                              <small>
                                {data.patrons.find((p) => p.id === b.patron_id)?.full_name ||
                                  (b as { patron_name?: string }).patron_name ||
                                  "Registered patron"}
                              </small>
                              <small>{b.id.slice(0, 8)}</small>
                            </td>
                            <td>
                              <strong>
                                {b.event_date} · {b.slot}
                              </strong>
                              <small>{b.address}</small>
                              {b.note && <small>{b.note}</small>}
                            </td>
                            <td>
                              <strong>{money(b.amount_inr)}</strong>
                              <small>Artist: {money(bookingFee(b).artist)}</small>
                              <small>Handling fee: {money(bookingFee(b).fee)}</small>
                            </td>
                            <td>
                              <Status value={b.status} />
                              <small>{human(b.workflow_stage)}</small>
                            </td>
                            <td>
                              <Status value={b.payout_status} />
                              <small>Refund: {human(b.refund_status)}</small>
                            </td>
                            <td><Button variant="outline" size="sm" onClick={() => setBookingId(b.id)}>Review <ArrowUpRight size={14} /></Button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty
                    title="No matching bookings"
                    text="Real bookings and their progress will appear here."
                  />
                ))}
              {tab === "Support" &&
                (selectedDeskTickets.length ? (
                  <div className="kd-table-wrap">
                    <table className="kd-table">
                      <thead>
                        <tr>
                          <th>Note</th>
                          <th>Account</th>
                          <th>Status</th>
                          <th>Received</th>
                          <th>Desk</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedDeskTickets.map((t) => (
                          <tr key={t.id}>
                            <td>
                              <strong>
                                {t.number} · {t.subject}
                              </strong>
                              <small>{t.category}</small>
                            </td>
                            <td>{t.user?.email || "Registered account"}</td>
                            <td>
                              <Status value={t.status} />
                            </td>
                            <td>{date(t.createdAt)}</td>
                            <td>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={acting(`desk:open:${t.id}`)}
                                onClick={() => void openDeskTicket(t.id)}
                              >
                                {acting(`desk:open:${t.id}`) ? (
                                  "Opening…"
                                ) : (
                                  <>
                                    Open <ArrowUpRight size={14} />
                                  </>
                                )}
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty
                    title="No desk notes"
                    text="Support tickets from Leave a note appear here."
                  />
                ))}
              {tab === "Inquiries" &&
                (selectedThreads.length ? (
                  <div className="kd-table-wrap">
                    <table className="kd-table">
                      <thead>
                        <tr>
                          <th>Issue</th>
                          <th>Customer</th>
                          <th>Status</th>
                          <th>Received</th>
                          <th>Conversation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedThreads.map((t) => (
                          <tr key={t.id}>
                            <td>
                              <strong>{t.title}</strong>
                              <small>{t.category}</small>
                            </td>
                            <td>
                              {data.patrons.find((p) => p.id === t.owner_id)?.full_name ||
                                data.artists.find((a) => a.owner_id === t.owner_id)?.stage_name ||
                                "Registered account"}
                            </td>
                            <td>
                              <Status value={t.status} />
                            </td>
                            <td>{date(t.created_at)}</td>
                            <td>
                              <Button variant="outline" size="sm" onClick={() => setThread(t)}>
                                Open <ArrowUpRight size={14} />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty
                    title="No matching issues"
                    text="Saved booking inquiries appear here."
                  />
                ))}
              {tab === "Visits" && (
                <section className="kd-section">
                  <div className="kd-section-head">
                    <h2>Published-site analytics</h2>
                    <Eye size={24} />
                  </div>
                  <div className="kd-notice">
                    Visitor counts are not connected to this admin panel yet. See your site's
                    visits, page views, countries and devices in your analytics dashboard.
                  </div>
                  <Empty
                    title="Live visitor feed not connected"
                    text="No visit totals or growth figures are estimated here."
                  />
                </section>
              )}
              {tab === "Wallet earnings" && (
                <section className="kd-section">
                  <div className="kd-section-head">
                    <h2>Booking earnings</h2>
                    <IndianRupee size={24} />
                  </div>
                  {walletStats && (
                    <div className="kd-metrics">
                      {[
                        {
                          label: "Artist earnings credited",
                          value: money(walletStats.totalArtistEarningsInr),
                          note: "25% + 75% to wallets",
                          icon: IndianRupee,
                        },
                        {
                          label: "Handling fees collected",
                          value: money(walletStats.totalPlatformFeeInr),
                          note: "Kalzo handling fee",
                          icon: IndianRupee,
                        },
                        {
                          label: "Pending withdrawals",
                          value: money(walletStats.pendingWithdrawals.amountInr),
                          note: `${walletStats.pendingWithdrawals.count} requests`,
                          icon: Clock,
                        },
                      ].map((m) => (
                        <div key={m.label} className="kd-metric">
                          <m.icon size={18} />
                          <small>{m.label}</small>
                          <strong>{m.value}</strong>
                          <span>{m.note}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {walletEarnings.length === 0 ? (
                    <Empty
                      title="No wallet earnings yet"
                      text="Earnings appear when artists accept paid bookings and complete shows."
                    />
                  ) : (
                    <div className="kd-table-wrap">
                      <table className="kd-table">
                        <thead>
                          <tr>
                            <th>Booking</th>
                            <th>Artist</th>
                            <th>Customer</th>
                            <th>Date</th>
                            <th>Total</th>
                            <th>Advance 25%</th>
                            <th>Remaining 75%</th>
                            <th>Fee</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {walletEarnings
                            .filter((e) =>
                              match(
                                e.bookingId,
                                e.artistName,
                                e.customerName,
                                e.eventDate,
                              ),
                            )
                            .map((e) => (
                              <tr key={e.id}>
                                <td>
                                  <code>{e.bookingId.slice(0, 8)}</code>
                                </td>
                                <td>{e.artistName || "—"}</td>
                                <td>{e.customerName || "—"}</td>
                                <td>{e.eventDate}</td>
                                <td>{money(e.bookingAmountInr)}</td>
                                <td>{money(e.advanceInr)}</td>
                                <td>{money(e.balanceInr)}</td>
                                <td>{money(e.platformFeeInr)}</td>
                                <td>
                                  <Status value={e.paymentStatus} />
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
              {tab === "Wallet requests" && (
                <section className="kd-section">
                  <div className="kd-section-head">
                    <h2>Withdrawal requests</h2>
                    <IndianRupee size={24} />
                  </div>
                  {walletStats && (
                    <div className="kd-metrics">
                      {[
                        {
                          label: "Pending",
                          value: money(walletStats.pendingWithdrawals.amountInr),
                          note: `${walletStats.pendingWithdrawals.count} open`,
                        },
                        {
                          label: "Approved",
                          value: money(walletStats.approvedWithdrawals.amountInr),
                          note: `${walletStats.approvedWithdrawals.count} ready to pay`,
                        },
                        {
                          label: "Paid",
                          value: money(walletStats.paidWithdrawals.amountInr),
                          note: `${walletStats.paidWithdrawals.count} settled`,
                        },
                      ].map((m) => (
                        <div key={m.label} className="kd-metric">
                          <IndianRupee size={18} />
                          <small>{m.label}</small>
                          <strong>{m.value}</strong>
                          <span>{m.note}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="kd-tools" style={{ marginBottom: 12 }}>
                    <VintageFilterSelect
                      variant="field"
                      aria-label="Filter withdrawal status"
                      value={filter}
                      onChange={(e) => {
                        const v = e.target.value || "all";
                        setFilter(v);
                        void loadWallet(v);
                      }}
                      options={[
                        { value: "all", label: "All statuses" },
                        { value: "pending", label: "Pending" },
                        { value: "approved", label: "Approved" },
                        { value: "rejected", label: "Rejected" },
                        { value: "paid", label: "Paid" },
                      ]}
                    />
                  </div>
                  {walletRequests.length === 0 ? (
                    <Empty
                      title="No withdrawal requests"
                      text="Artist withdrawal requests will show here for manual payout."
                    />
                  ) : (
                    <div className="kd-table-wrap">
                      <table className="kd-table">
                        <thead>
                          <tr>
                            <th>Artist</th>
                            <th>Amount</th>
                            <th>Status</th>
                            <th>Requested</th>
                            <th>Bank</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {walletRequests
                            .filter((r) =>
                              match(r.artistName, r.artistEmail, r.status, String(r.amountInr)),
                            )
                            .map((r) => (
                              <tr key={r.id}>
                                <td>
                                  <div>{r.artistName || "—"}</div>
                                  <small>{r.artistEmail || ""}</small>
                                  {r.adminRemark ? (
                                    <p>
                                      <small>Remark: {r.adminRemark}</small>
                                    </p>
                                  ) : null}
                                </td>
                                <td>{money(r.amountInr)}</td>
                                <td>
                                  <Status value={r.status} />
                                </td>
                                <td>{date(r.createdAt)}</td>
                                <td>
                                  {r.bank?.accountNumber ? (
                                    <small>
                                      {r.bank.holder || "—"} · {r.bank.bankName || "—"}
                                      <br />
                                      ••••{String(r.bank.accountNumber).slice(-4)} ·{" "}
                                      {r.bank.ifsc || ""}
                                    </small>
                                  ) : (
                                    "—"
                                  )}
                                </td>
                                <td>
                                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                    {r.status === "pending" && (
                                      <>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          disabled={acting(
                                            `withdraw:${r.id}:approved`,
                                            `withdraw:${r.id}:rejected`,
                                            `withdraw:${r.id}:paid`,
                                          )}
                                          onClick={() =>
                                            void updateWithdraw(r.id, "approved")
                                          }
                                        >
                                          {acting(`withdraw:${r.id}:approved`)
                                            ? "Saving…"
                                            : "Approve"}
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          disabled={acting(
                                            `withdraw:${r.id}:approved`,
                                            `withdraw:${r.id}:rejected`,
                                            `withdraw:${r.id}:paid`,
                                          )}
                                          onClick={() =>
                                            void updateWithdraw(r.id, "rejected")
                                          }
                                        >
                                          {acting(`withdraw:${r.id}:rejected`)
                                            ? "Saving…"
                                            : "Reject"}
                                        </Button>
                                      </>
                                    )}
                                    {(r.status === "pending" || r.status === "approved") && (
                                      <Button
                                        size="sm"
                                        disabled={acting(
                                          `withdraw:${r.id}:approved`,
                                          `withdraw:${r.id}:rejected`,
                                          `withdraw:${r.id}:paid`,
                                        )}
                                        onClick={() => void updateWithdraw(r.id, "paid")}
                                      >
                                        {acting(`withdraw:${r.id}:paid`) ? "Saving…" : "Mark paid"}
                                      </Button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </div>
      <Dialog
        open={!!artist}
        onOpenChange={(o) => {
          if (!o) setArtistId(null);
        }}
      >
        <DialogContent className="kd-dialog">
          <DialogTitle>{artist?.stage_name || "Artist review"}</DialogTitle>
          <DialogDescription>Artist profile and identity review</DialogDescription>
          {artist && (
            <>
              {error && (
                <p role="alert" className="kd-error">
                  {error}
                </p>
              )}
              <div className="kd-detail-grid">
                <div>
                  {urls[artist.photo_path] ? (
                    <img src={urls[artist.photo_path]} alt={`${artist.stage_name} profile`} />
                  ) : (
                    <Empty title="Profile photograph" text="No photo available." />
                  )}
                  {urls[artist.art_photo_path] && (
                    <>
                      <h3>Art photograph</h3>
                      <img
                        src={urls[artist.art_photo_path]}
                        alt={`${artist.stage_name} performing`}
                      />
                    </>
                  )}
                </div>
                <div>
                  <div className="kd-tools">
                    <Status value={artist.verification_status} />
                  </div>
                  <dl>
                    {[
                      ["Name as per Aadhaar", artist.legal_name],
                      ["Email", (artist as { email?: string }).email ?? ""],
                      [
                        "Art form",
                        [artist.discipline, artist.subcategory].filter(Boolean).join(" · "),
                      ],
                      [
                        "Base city",
                        [artist.base_city, artist.state_name].filter(Boolean).join(", "),
                      ],
                      [
                        "Current city",
                        [artist.current_city, artist.current_state].filter(Boolean).join(", "),
                      ],
                      ["Preferred cities", (artist.preferred_cities ?? []).join(", ")],
                      ["Hourly rate", money(artist.rate_inr)],
                      [
                        "Travel / stay",
                        `${human(artist.travel_setting)} · Travel ${money(artist.travel_charge_inr)} · Stay ${money(artist.stay_charge_inr)}`,
                      ],
                      [
                        "Bank",
                        [
                          (artist as { bank_account_holder?: string }).bank_account_holder,
                          (artist as { bank_name?: string }).bank_name,
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      ],
                      [
                        "Rejection reason",
                        (artist as { rejection_reason?: string }).rejection_reason ?? "",
                      ],
                      ["Joined", date(artist.created_at)],
                    ]
                      .filter(([, v]) => v !== "")
                      .map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v || "Not provided"}</dd>
                      </div>
                    ))}
                  </dl>
                  <h3>About the artist</h3>
                  <p className="text-sm">{artist.bio || "Not provided"}</p>
                  {/^https:\/\/(www\.)?instagram\.com\//.test(artist.instagram) && (
                    <a
                      className="flex items-center gap-2 text-sm my-4 underline"
                      href={artist.instagram}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Instagram profile <ExternalLink size={14} />
                    </a>
                  )}
                  <div className="kd-notice">
                    DigiLocker verification is not connected. A face-match decision below is a
                    manual review only.
                  </div>
                </div>
              </div>
              <h3>Live face verification video</h3>
              {urls[artist.face_video_path] ? (
                <video src={urls[artist.face_video_path]} controls playsInline />
              ) : (
                <p className="text-sm">No face video available.</p>
              )}
              <h3>Showreels</h3>
              <div className="kd-videos">
                {Array.isArray(artist.reels) &&
                  artist.reels.map((r, i) =>
                    typeof r === "string" && urls[r] ? (
                      <div key={r}>
                        <p className="text-xs mb-2">
                          Reel {i + 1}
                          {i === artist.primary_reel ? " · Primary" : ""}
                        </p>
                        <video src={urls[r]} controls playsInline />
                      </div>
                    ) : null,
                  )}
              </div>
              <div className="kd-tools">
                <Button
                  disabled={
                    acting(`verified:${artist.id}`, `rejected:${artist.id}`) ||
                    artist.verification_status === "verified" ||
                    !canPublishArtist({
                      ...artist,
                      verification_status: "verified",
                      reels: Array.isArray(artist.reels) ? artist.reels : [],
                    })
                  }
                  onClick={() => void decision(artist, "verified")}
                >
                  <ShieldCheck size={16} />
                  {acting(`verified:${artist.id}`) ? "Verifying…" : "Verify artist"}
                </Button>
                <Button
                  variant="outline"
                  disabled={
                    acting(`verified:${artist.id}`, `rejected:${artist.id}`) ||
                    artist.verification_status === "rejected"
                  }
                  onClick={() => void decision(artist, "rejected")}
                >
                  {acting(`rejected:${artist.id}`) ? "Rejecting…" : "Reject profile"}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!deskTicket}
        onOpenChange={(o) => {
          if (!o) {
            setDeskTicket(null);
            setDeskError("");
            setReopenReason("");
          }
        }}
      >
        <DialogContent className="kd-dialog">
          <DialogTitle>
            {deskTicket ? `${deskTicket.number} · ${deskTicket.subject}` : "Desk note"}
          </DialogTitle>
          <DialogDescription>
            {deskTicket
              ? `${deskTicket.category} · ${deskTicket.user?.email ?? "account"} · ${date(deskTicket.createdAt)}`
              : "Kalzo Desk ticket"}
          </DialogDescription>
          {deskError && (
            <p role="alert" className="kd-error">
              {deskError}
            </p>
          )}
          {deskTicket && (
            <>
              <p>
                <Status value={deskTicket.status} />
              </p>
              <article className="kd-message">
                <small>Original note</small>
                {deskTicket.body}
              </article>
              <h3>Desk trail</h3>
              {(deskTicket.activity ?? []).length ? (
                deskTicket.activity!.map((a) => (
                  <article className="kd-message" key={a.id}>
                    <small>
                      {a.label} · {date(a.createdAt)}
                    </small>
                    {a.reason ? <p>“{a.reason}”</p> : null}
                  </article>
                ))
              ) : (
                <Empty title="No trail yet" text="Status stamps will appear here." />
              )}
              <div className="kd-tools">
                {deskTicket.status === "pending" ? (
                  <Button
                    disabled={deskBusy || acting("desk:resolve", "desk:reopen")}
                    onClick={() => void updateDeskStatus("resolved")}
                  >
                    <CircleCheck size={16} />
                    {acting("desk:resolve") ? "Stamping…" : "Stamp closed"}
                  </Button>
                ) : (
                  <>
                    <label className="kd-reopen-field" style={{ flex: 1 }}>
                      <span className="sr-only">Reopen reason</span>
                      <textarea
                        aria-label="Reopen reason"
                        placeholder="Reason to reopen (required)"
                        value={reopenReason}
                        rows={3}
                        onChange={(e) => setReopenReason(e.target.value)}
                      />
                    </label>
                    <Button
                      variant="outline"
                      disabled={deskBusy || acting("desk:resolve", "desk:reopen")}
                      onClick={() => void updateDeskStatus("pending")}
                    >
                      {acting("desk:reopen") ? "Reopening…" : "Reopen to pending"}
                    </Button>
                  </>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!thread}
        onOpenChange={(o) => {
          if (!o) setThread(null);
        }}
      >
        <DialogContent className="kd-dialog">
          <DialogTitle>{thread?.title || "Support conversation"}</DialogTitle>
          <DialogDescription>
            {thread ? `${thread.category} · ${date(thread.created_at)}` : "Saved support history"}
          </DialogDescription>
          {threadError && (
            <p role="alert" className="kd-error">
              {threadError}
            </p>
          )}
          {messages === null && !threadError ? (
            <p>Opening conversation…</p>
          ) : messages?.length ? (
            messages.map((m, i) => {
              const text = textMessage(m.message);
              return (
                <article className="kd-message" key={i}>
                  <small>
                    {text.role} · {date(m.created_at)}
                  </small>
                  {text.text || "Non-text message"}
                </article>
              );
            })
          ) : (
            !threadError && (
              <Empty
                title="No messages yet"
                text="This issue has been opened, but no messages have been sent."
              />
            )
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!booking} onOpenChange={o => { if (!o) setBookingId(null); }}>
        <DialogContent className="kd-dialog">
          <DialogTitle>Booking audit · {booking?.id.slice(0, 8)}</DialogTitle>
          <DialogDescription>Read-only Razorpay refund ledger (no manual approval)</DialogDescription>
          {booking && <>
            <h3>{booking.artist_name}</h3>
            <p>{booking.event_date} · {booking.slot}</p>
            <p>{booking.address}</p>
            <dl>
              <div><dt>Artist amount</dt><dd>{money(bookingFee(booking).artist)}</dd></div>
              <div><dt>Handling fee</dt><dd>{money(bookingFee(booking).fee)}</dd></div>
              <div><dt>Total paid</dt><dd>{money(booking.amount_inr)}</dd></div>
              <div><dt>Status</dt><dd>{human(booking.workflow_stage)}</dd></div>
              <div><dt>Refund status</dt><dd>{human(booking.refund_status)}</dd></div>
              {(booking as { refund_razorpay_id?: string }).refund_razorpay_id ? (
                <div>
                  <dt>Razorpay refund</dt>
                  <dd>
                    <code>{(booking as { refund_razorpay_id?: string }).refund_razorpay_id}</code>
                  </dd>
                </div>
              ) : null}
              {(booking as { refund_amount_inr?: number }).refund_amount_inr ? (
                <div>
                  <dt>Refund amount</dt>
                  <dd>{money(Number((booking as { refund_amount_inr?: number }).refund_amount_inr))}</dd>
                </div>
              ) : null}
            </dl>
            {booking.note && <p>{booking.note}</p>}
            {error && <p role="alert" className="kd-error">{error}</p>}
            {booking.refund_status === "failed" ? (
              <div className="kd-notice" role="alert">
                Automated Razorpay refund failed. Check merchant balance and retry from the patron
                booking page, or contact Razorpay support. Do not mark refunds as successful here.
              </div>
            ) : (
              <div className="kd-notice">
                Patron refunds run instantly via the Razorpay Refund API. This panel is audit-only.
              </div>
            )}
          </>}
        </DialogContent>
      </Dialog>
    </main>
  );
}
function Attention({
  icon: Icon,
  title,
  text,
  onClick,
}: {
  icon: typeof ScanFace;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <Button variant="ghost" className="kd-action-row kd-attention" onClick={onClick} aria-label={`Open ${title}`}>
      <Icon size={20} />
      <span className="kd-attention-copy">
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
        <ArrowUpRight size={17} />
    </Button>
  );
}
function ArtistTable({ artists, onOpen }: { artists: Artist[]; onOpen: (a: Artist) => void }) {
  return (
    <div className="kd-table-wrap">
      <table className="kd-table">
        <thead>
          <tr>
            <th>Artist</th>
            <th>City</th>
            <th>Identity</th>
            <th>Review</th>
          </tr>
        </thead>
        <tbody>
          {artists.map((a) => (
            <tr key={a.id}>
              <td>
                <div className="kd-person">
                  <span className="kd-avatar">{(a.stage_name || "A").slice(0, 1)}</span>
                  <div>
                    <strong>{a.stage_name || "Unnamed artist"}</strong>
                    <small>{a.discipline}</small>
                  </div>
                </div>
              </td>
              <td>{a.base_city || "Not provided"}</td>
              <td>
                <Status value={a.verification_status} />
              </td>
              <td>
                <Button size="sm" variant="outline" onClick={() => onOpen(a)}>
                  Review <ArrowUpRight size={14} />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function ActivityChart({
  artists,
  threads,
  patrons,
  bookings,
  days,
}: {
  artists: { created_at: string }[];
  threads: { created_at: string }[];
  patrons: { created_at: string }[];
  bookings: { created_at: string }[];
  days: number;
}) {
  const a = dailyCounts(artists, days),
    t = dailyCounts(threads, days),
    p = dailyCounts(patrons, days),
    b = dailyCounts(bookings, days),
    max = Math.max(1, ...[...a, ...t, ...p, ...b].map((x) => x.count));
  const x = (i: number) => 40 + (i * 540) / (days - 1),
    y = (n: number) => 160 - (n * 130) / max;
  const path = (rows: typeof a) =>
    rows.map((r, i) => `${i ? "L" : "M"}${x(i)},${y(r.count)}`).join(" ");
  return (
    <svg
      className="kd-chart"
      viewBox="0 0 600 195"
      role="img"
      aria-label={`Artist enrollments, patrons, bookings and support issues over ${days} days`}
    >
      <title>Actual daily artist enrollments, patrons, bookings and support issues</title>
      {[0, max / 2, max].map((n, i) => (
        <g key={i}>
          <line x1="40" y1={y(n)} x2="580" y2={y(n)} />
          <text x="8" y={y(n) + 4}>
            {Number.isInteger(n) ? n : n.toFixed(1)}
          </text>
        </g>
      ))}
      <path className="artist" d={path(a)} />
      <path className="support" d={path(t)} />
      <path className="patrons" d={path(p)} />
      <path className="bookings" d={path(b)} />
      {[{ rows: t, kind: "support" }, { rows: p, kind: "patrons" }, { rows: b, kind: "bookings" }].map(({rows, kind}) => rows.map((r, i) => <circle className={`dot-${kind}`} key={`${kind}-${i}`} cx={x(i)} cy={y(r.count)} r="3"><title>{r.day}: {r.count} {kind}</title></circle>))}
      {a.map((r, i) => (
        <circle key={i} cx={x(i)} cy={y(r.count)} r="3">
          <title>
            {r.day}: {r.count} artists
          </title>
        </circle>
      ))}
      {[0, Math.floor(days / 2), days - 1].map((i) => {
        const row = a[i];
        return row ? (
          <text
            key={i}
            x={x(i)}
            y="185"
            textAnchor={i === 0 ? "start" : i === days - 1 ? "end" : "middle"}
          >
            {new Date(row.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
          </text>
        ) : null;
      })}
    </svg>
  );
}
