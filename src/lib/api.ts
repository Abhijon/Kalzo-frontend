/**
 * Kalzo API Client
 * Base URL: VITE_API_BASE_URL (defaults to http://localhost:8000/api/v1)
 *
 * Auth:
 *  POST /customer-signup, /artist-signup, /login, /resend-otp, /verify-otp
 *  GET  /me
 * Artist:
 *  GET  /artist/profile · POST /artist/profile (multipart)
 *  GET  /artists/verified
 *  POST /artist/kyc/digilocker/initiate · POST /artist/kyc/digilocker/complete
 *  GET  /artist/kyc/status
 * Admin:
 *  GET  /admin/artists · GET /admin/artists/:id
 *  PATCH /admin/artists/:id/verify · PATCH /admin/artists/:id/reject
 */

/** Unwrap `{ success, data }` envelopes from the Node API. */
export function unwrapData<T = any>(payload: any): T {
  if (payload && typeof payload === "object" && "data" in payload && ("success" in payload || Array.isArray(payload.data) || typeof payload.data === "object")) {
    return payload.data as T;
  }
  return payload as T;
}

/** Normalize artist rows (camelCase or snake_case) for existing Kalzo UI. */
export function normalizeArtist(raw: any) {
  if (!raw || typeof raw !== "object") return raw;
  const pick = <T,>(...vals: T[]) => vals.find((v) => v !== undefined && v !== null) as T;
  const reelsRaw = pick(raw.reels, raw.reelPaths, raw.reel_paths) ?? [];
  return {
    ...raw,
    id: raw.id,
    owner_id: pick(raw.owner_id, raw.ownerId, raw.userId, raw.user_id) ?? "",
    stage_name: pick(raw.stage_name, raw.stageName) ?? "",
    legal_name: pick(raw.legal_name, raw.legalName) ?? "",
    discipline: pick(raw.discipline) ?? "",
    subcategory: pick(raw.subcategory) ?? "",
    bio: pick(raw.bio) ?? "",
    base_city: pick(raw.base_city, raw.baseCity) ?? "",
    state_name: pick(raw.state_name, raw.stateName) ?? "",
    current_city: pick(raw.current_city, raw.currentCity) ?? "",
    current_state: pick(raw.current_state, raw.currentState) ?? "",
    preferred_cities: pick(raw.preferred_cities, raw.preferredCities) ?? [],
    preferred_states: pick(raw.preferred_states, raw.preferredStates) ?? [],
    rate_inr: Number(pick(raw.rate_inr, raw.rateInr) ?? 0),
    pricing_unit: pick(raw.pricing_unit, raw.pricingUnit) ?? "hour",
    travel_setting: pick(raw.travel_setting, raw.travelSetting) ?? "including",
    travel_charge_inr: Number(pick(raw.travel_charge_inr, raw.travelChargeInr) ?? 0),
    stay_charge_inr: Number(pick(raw.stay_charge_inr, raw.stayChargeInr) ?? 0),
    city_rates: pick(raw.city_rates, raw.cityRates) ?? {},
    instagram: pick(raw.instagram) ?? "",
    photo_path: pick(raw.photo_path, raw.photoPath) ?? "",
    art_photo_path: pick(raw.art_photo_path, raw.artPhotoPath) ?? "",
    face_video_path: pick(raw.face_video_path, raw.faceVideoPath, raw.faceVideo) ?? "",
    // Public verified list / get-by-id return ready S3 URLs — prefer these in the UI.
    photo_url: pick(raw.photo_url, raw.photoUrl) ?? "",
    art_photo_url: pick(raw.art_photo_url, raw.artPhotoUrl) ?? "",
    face_video_url: pick(raw.face_video_url, raw.faceVideoUrl) ?? "",
    reel_urls: (() => {
      const urls = pick(raw.reel_urls, raw.reelUrls);
      return Array.isArray(urls) ? urls.filter((u: unknown): u is string => typeof u === "string" && !!u) : [];
    })(),
    reels: Array.isArray(reelsRaw) ? reelsRaw : [],
    primary_reel: Number(pick(raw.primary_reel, raw.primaryReel) ?? 0),
    status: pick(raw.status) ?? "pending_review",
    verification_status: pick(raw.verification_status, raw.verificationStatus) ?? "unverified",
    rejection_reason: pick(raw.rejection_reason, raw.rejectionReason) ?? "",
    kyc_status: pick(raw.kyc_status, raw.kycStatus) ?? "not_started",
    kyc_client_id: pick(raw.kyc_client_id, raw.kycClientId) ?? "",
    kyc_verified_name: pick(raw.kyc_verified_name, raw.kycVerifiedName) ?? "",
    kyc_masked_aadhaar: pick(raw.kyc_masked_aadhaar, raw.kycMaskedAadhaar) ?? "",
    kyc_dob: pick(raw.kyc_dob, raw.kycDob) ?? "",
    kyc_gender: pick(raw.kyc_gender, raw.kycGender) ?? "",
    kyc_verified_at: pick(raw.kyc_verified_at, raw.kycVerifiedAt) ?? "",
    bank_account_holder: pick(raw.bank_account_holder, raw.bankAccountHolder) ?? "",
    bank_name: pick(raw.bank_name, raw.bankName) ?? "",
    bank_account_number: pick(raw.bank_account_number, raw.bankAccountNumber) ?? "",
    bank_ifsc: pick(raw.bank_ifsc, raw.bankIfsc) ?? "",
    email: pick(raw.email) ?? "",
    availability: pick(raw.availability) ?? [],
    avg_rating: Number(pick(raw.avg_rating, raw.avgRating) ?? 0),
    review_count: Number(pick(raw.review_count, raw.reviewCount) ?? 0),
    // Aliases used by KalzoLogic artist cards / profile.
    rating: Number(pick(raw.avg_rating, raw.avgRating, raw.rating) ?? 0),
    reviews: Number(pick(raw.review_count, raw.reviewCount, raw.reviews) ?? 0),
    created_at: pick(raw.created_at, raw.createdAt) ?? "",
    updated_at: pick(raw.updated_at, raw.updatedAt) ?? "",
  };
}

/** Extract a paginated or bare artist array from an API payload. */
export function artistListFrom(payload: any): any[] {
  const data = unwrapData(payload);
  if (Array.isArray(data)) return data.map(normalizeArtist);
  if (Array.isArray(data?.artists)) return data.artists.map(normalizeArtist);
  if (Array.isArray(data?.items)) return data.items.map(normalizeArtist);
  if (Array.isArray(data?.results)) return data.results.map(normalizeArtist);
  return [];
}

/** Extract favorites items from API payload, normalizing the embedded artist */
export function favoritesListFrom(payload: any): Array<{ favoriteId: string; favoritedAt: string; artist: any }> {
  const data = unwrapData(payload);
  const items = Array.isArray(data) ? data : (data?.favorites ?? []);
  return items.map((item: any) => ({
    favoriteId: item.favoriteId ?? item.id ?? "",
    favoritedAt: item.favoritedAt ?? item.createdAt ?? "",
    artist: normalizeArtist(item.artist ?? item.artistProfile ?? item),
  }));
}

/**
 * Extract one artist/profile from API envelopes:
 * `{ success, data: { artist } }` · `{ profile }` · or a bare artist row.
 */
export function artistFrom(payload: any) {
  const data = unwrapData(payload);
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const row = data.artist ?? data.profile ?? data;
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  if (!("id" in row) && !("stageName" in row) && !("stage_name" in row)) return null;
  return normalizeArtist(row);
}

function resolveApiBaseUrl() {
  const configured = (
    (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_API_BASE_URL) ||
    (typeof process !== "undefined" && process.env?.VITE_API_BASE_URL) ||
    "/api/v1"
  ).replace(/\/+$/, "");

  // Relative paths are for the browser (Vite proxy). SSR/server needs an absolute backend URL.
  if (configured.startsWith("/") && typeof window === "undefined") {
    const proxyTarget = (
      (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_API_PROXY_TARGET) ||
      (typeof process !== "undefined" && process.env?.VITE_API_PROXY_TARGET) ||
      "http://127.0.0.1:8000"
    ).replace(/\/+$/, "");
    return `${proxyTarget}${configured}`;
  }
  return configured;
}

export const API_BASE_URL = resolveApiBaseUrl();

/** All REST calls go through the base URL (which already includes /api/v1) */
const API_V1 = API_BASE_URL;

const TOKEN_KEY = "kalzo_auth_token";
const USER_KEY = "kalzo_auth_user";
const PROFILE_KEY = "kalzo_auth_profile";

// ─── Token / User Helpers ────────────────────────────────────────────────────

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getStoredUser(): any | null {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(localStorage.getItem(USER_KEY) ?? "null"); } catch { return null; }
}

export function setStoredUser(user: any | null) {
  if (typeof window === "undefined") return;
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
}

export function getStoredProfile(): any | null {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null"); } catch { return null; }
}

export function setStoredProfile(profile: any | null) {
  if (typeof window === "undefined") return;
  if (profile) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  else localStorage.removeItem(PROFILE_KEY);
}

// ─── Auth Event Bus ───────────────────────────────────────────────────────────

type AuthEvent = "SIGNED_IN" | "SIGNED_OUT" | "TOKEN_REFRESHED";
type AuthListener = (event: AuthEvent, session: { access_token: string; user: any } | null) => void;
const authListeners = new Set<AuthListener>();

function notifyAuth(event: AuthEvent, session: { access_token: string; user: any } | null) {
  authListeners.forEach((fn) => { try { fn(event, session); } catch {} });
}

// ─── Generic HTTP Fetch ───────────────────────────────────────────────────────

export interface ApiResponse<T = any> {
  data: T | null;
  error: { message: string; status?: number; raw?: any } | null;
}

async function req<T = any>(
  url: string,
  opts: RequestInit & { params?: Record<string, any> } = {}
): Promise<ApiResponse<T>> {
  const { params, body, headers: extraHeaders, ...rest } = opts;

  let fullUrl = url;
  if (params) {
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))
    ).toString();
    if (qs) fullUrl += (fullUrl.includes("?") ? "&" : "?") + qs;
  }

  const headers = new Headers(extraHeaders);
  const token = getAuthToken();
  if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
  if (body && !(body instanceof FormData) && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");

  try {
    const res = await fetch(fullUrl, {
      ...rest,
      headers,
      body: body instanceof FormData || typeof body === "string" || !body
        ? body
        : JSON.stringify(body),
    });

    const isJson = (res.headers.get("content-type") ?? "").includes("application/json");
    const data = isJson ? await res.json().catch(() => null) : await res.text();

    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      if (typeof data === "object" && data) {
        if (typeof data.message === "string" && data.message.trim()) message = data.message.trim();
        else if (typeof data.error === "string" && data.error.trim()) message = data.error.trim();
        else if (data.error && typeof data.error.message === "string" && data.error.message.trim()) {
          message = data.error.message.trim();
        }
      } else if (typeof data === "string" && data.trim()) {
        message = data.trim();
      }
      return { data: null, error: { message, status: res.status, raw: data } };
    }

    return { data: data as T, error: null };
  } catch (err: any) {
    return { data: null, error: { message: err?.message ?? "Network error", status: 0, raw: err } };
  }
}

// ─── Auth Module ──────────────────────────────────────────────────────────────
// Maps to actual backend routes under /api/v1

const authModule = {
  /**
   * Customer signup → POST /api/v1/customer-signup
   * Body: { email, fullName, location, customerType, reasonForBooking, mobileNumber, businessName? }
   * Response: { success, data: { message, user, profile } }
   * NOTE: account is created but NOT yet active; must call verify-otp next.
   */
  async signupCustomer(params: {
    email: string;
    fullName: string;
    location: string;
    customerType: string;
    reasonForBooking: string;
    mobileNumber: string;
    businessName?: string;
  }): Promise<ApiResponse<{ message: string; user: any; profile: any }>> {
    const res = await req(`${API_V1}/customer-signup`, { method: "POST", body: params as any });
    return res as ApiResponse<{ message: string; user: any; profile: any }>;
  },

  /**
   * Artist signup → POST /api/v1/artist-signup
   * Body: { email, mobileNumber }
   * Response: { success, data: { message, user, profile } }
   * NOTE: account is created but NOT yet active; must call verify-otp next.
   */
  async signupArtist(params: {
    email: string;
    mobileNumber: string;
  }): Promise<ApiResponse<{ message: string; user: any; profile: any }>> {
    try {
      const { clearArtistProfileDraft } = await import("@/kalzo/extras/artistProfileDraft");
      await clearArtistProfileDraft();
    } catch {}
    const res = await req(`${API_V1}/artist-signup`, { method: "POST", body: params as any });
    return res as ApiResponse<{ message: string; user: any; profile: any }>;
  },

  /**
   * Login (request OTP) → POST /api/v1/login
   * Body: { email, role: CUSTOMER | ARTIST } — role must match the account.
   */
  async login(
    email: string,
    role: "CUSTOMER" | "ARTIST",
  ): Promise<ApiResponse<{ message: string }>> {
    return req(`${API_V1}/login`, { method: "POST", body: { email, role } as any });
  },

  /**
   * Resend OTP → POST /api/v1/resend-otp
   * Body: { email, role: CUSTOMER | ARTIST }
   */
  async resendOtp(
    email: string,
    role: "CUSTOMER" | "ARTIST",
  ): Promise<ApiResponse<{ message: string }>> {
    return req(`${API_V1}/resend-otp`, { method: "POST", body: { email, role } as any });
  },

  /**
   * Verify OTP → POST /api/v1/verify-otp
   * Body: { email, otp, role: CUSTOMER | ARTIST }
   * Saves JWT + user to localStorage and fires SIGNED_IN.
   */
  async verifyOtp(params: {
    email: string;
    otp: string;
    role: "CUSTOMER" | "ARTIST";
  }): Promise<ApiResponse<{ token: string; user: any }>> {
    const res = await req<{ success: boolean; data: { token: string; user: any } }>(
      `${API_V1}/verify-otp`,
      { method: "POST", body: params as any }
    );
    if (res.data) {
      // Backend wraps in { success, data: { token, user } }
      const payload = (res.data as any)?.data ?? res.data;
      const token: string = payload?.token;
      const user: any = payload?.user;
      if (token) {
        setAuthToken(token);
        setStoredUser(user);
        try {
          const { readDraftMeta, clearArtistProfileDraft } = await import("@/kalzo/extras/artistProfileDraft");
          const meta = readDraftMeta();
          if (meta && (!meta.userId || meta.userId !== user?.id)) {
            await clearArtistProfileDraft();
          }
        } catch {}
        notifyAuth("SIGNED_IN", { access_token: token, user });
      }
      return { data: { token, user }, error: null };
    }
    return res as ApiResponse<{ token: string; user: any }>;
  },

  /**
   * Get current user and profile → GET /api/v1/me  (Bearer required)
   * Response: { success, data: { user, profile } }
   */
  async getUser(): Promise<{ data: { user: any | null; profile?: any | null }; error: any }> {
    const token = getAuthToken();
    if (!token) return { data: { user: null, profile: null }, error: null };

    const res = await req<{ success: boolean; data: { user: any; profile: any } }>(`${API_V1}/me`);
    if (res.data) {
      const payload = (res.data as any)?.data ?? res.data;
      const user = payload?.user ?? payload;
      const profile = payload?.profile ?? null;
      setStoredUser(user);
      setStoredProfile(profile);
      return { data: { user, profile }, error: null };
    }
    if (res.error?.status === 401) {
      setAuthToken(null); setStoredUser(null); setStoredProfile(null);
      notifyAuth("SIGNED_OUT", null);
    }
    // Fallback to cached user and profile to avoid UI flicker on transient errors
    return { data: { user: getStoredUser(), profile: getStoredProfile() }, error: res.error };
  },

  async getMe() {
    return this.getUser();
  },

  async getSession(): Promise<{ data: { session: { access_token: string; user: any } | null }; error: any }> {
    const token = getAuthToken();
    if (!token) return { data: { session: null }, error: null };
    const { data } = await this.getUser();
    if (!data.user) return { data: { session: null }, error: null };
    return { data: { session: { access_token: token, user: data.user } }, error: null };
  },

  async signOut(): Promise<{ error: any }> {
    try {
      const { unregisterFcmToken } = await import("@/lib/fcm");
      await unregisterFcmToken();
    } catch {}
    setAuthToken(null); setStoredUser(null); setStoredProfile(null);
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.removeItem("kalzo-saved");
      } catch {}
    }
    if (typeof window !== "undefined") {
      try {
        window.dispatchEvent(new CustomEvent("kalzo:favorites-cleared"));
      } catch {}
    }
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem("kalzo_artist_profile_draft_v1");
      sessionStorage.removeItem("kalzo_digilocker_client_id");
    }
    try {
      const { clearArtistProfileDraft } = await import("@/kalzo/extras/artistProfileDraft");
      await clearArtistProfileDraft();
    } catch {}
    notifyAuth("SIGNED_OUT", null);
    return { error: null };
  },

  /** OAuth: redirect to backend OAuth initiation endpoint (Google etc.) */
  async signInWithOAuth(provider: string, options?: { redirect_uri?: string }): Promise<{ error: any }> {
    const redirect = options?.redirect_uri ?? (typeof window !== "undefined" ? window.location.origin : "");
    if (typeof window !== "undefined")
      window.location.href = `${API_V1}/auth/${provider}?redirect_uri=${encodeURIComponent(redirect)}`;
    return { error: null };
  },

  /** Update user profile */
  async updateProfile(attrs: Record<string, any>): Promise<ApiResponse<any>> {
    const res = await req(`${API_V1}/me`, { method: "PATCH", body: attrs as any });
    if (res.data) {
      const payload = (res.data as any)?.data ?? res.data;
      if (payload?.user) setStoredUser(payload.user);
      if (payload?.profile) setStoredProfile(payload.profile);
    } else {
      // Optimistically update cached profile if backend doesn't reject
      const cached = getStoredProfile() ?? {};
      setStoredProfile({ ...cached, ...attrs });
    }
    return res;
  },

  /** Update user (e.g. password) */
  async updateUser(attrs: { password?: string; data?: any }): Promise<{ error: any }> {
    const res = await req(`${API_V1}/me`, { method: "PATCH", body: attrs as any });
    if (res.data) {
      const payload = (res.data as any)?.data ?? res.data;
      if (payload?.user) setStoredUser(payload.user);
    }
    return { error: res.error };
  },

  getStoredUser() {
    return getStoredUser();
  },

  getStoredProfile() {
    return getStoredProfile();
  },

  onAuthStateChange(cb: (event: AuthEvent, session: { access_token: string; user: any } | null) => void) {
    authListeners.add(cb);
    return { data: { subscription: { unsubscribe: () => authListeners.delete(cb) } } };
  },
};

// ─── Storage Module ───────────────────────────────────────────────────────────

const storageAdapter = {
  from(_bucket = "kalzo-media") {
    return {
      async upload(path: string, file: Blob | File | ArrayBuffer) {
        const fd = new FormData();
        const blob = file instanceof Blob ? file : new Blob([file]);
        fd.append("file", blob);
        fd.append("path", path);
        return req<{ path: string; url: string }>(`${API_V1}/media/upload`, { method: "POST", body: fd });
      },

      async createSignedUrl(path: string, _expiresIn = 3600) {
        if (!path) return { data: { signedUrl: "" }, error: null };
        if (/^https?:\/\//i.test(path)) return { data: { signedUrl: path }, error: null };
        const clean = String(path).replace(/^\/+/, "");
        const res = await req(`${API_V1}/media/url`, { params: { path: clean } });
        if (!res.error) {
          const payload = unwrapData(res.data) as { signedUrl?: string; url?: string } | null;
          const signedUrl = payload?.signedUrl ?? payload?.url;
          if (signedUrl) return { data: { signedUrl }, error: null };
        }
        // Local uploads are served at GET /api/v1/media/<object-key>
        return { data: { signedUrl: `${API_BASE_URL}/media/${clean}` }, error: null };
      },

      getPublicUrl(path: string) {
        if (!path) return { data: { publicUrl: "" } };
        if (/^https?:\/\//i.test(path)) return { data: { publicUrl: path } };
        return { data: { publicUrl: `${API_BASE_URL}/media/${String(path).replace(/^\/+/, "")}` } };
      },
    };
  },
};

/** Direct-to-S3 artist media (presigned single or multipart). */
const mediaApi = {
  startUpload: (body: {
    purpose:
      | "photo"
      | "artPhoto"
      | "faceVideo"
      | "reel"
      | "venueVideo"
      | "chatImage"
      | "chatVideo";
    contentType: string;
    fileSize: number;
    fileName?: string;
  }) => req(`${API_V1}/media/uploads`, { method: "POST", body }),
  presignPart: (body: { key: string; uploadId: string; partNumber: number }) =>
    req(`${API_V1}/media/uploads/presign-part`, { method: "POST", body }),
  completeUpload: (body: {
    key: string;
    uploadId: string;
    parts: Array<{ partNumber: number; etag: string }>;
  }) => req(`${API_V1}/media/uploads/complete`, { method: "POST", body }),
  abortUpload: (body: { key: string; uploadId: string }) =>
    req(`${API_V1}/media/uploads/abort`, { method: "POST", body }),
  discard: (body: { key: string }) =>
    req(`${API_V1}/media/discard`, { method: "POST", body }),
};

// ─── Table Query Builder ──────────────────────────────────────────────────────

class TableQueryBuilder<T = any> {
  private filters: Record<string, string> = {};
  private selectFields = "*";
  private orderField?: string;
  private orderAsc = true;
  private returnSingle = false;
  private returnMaybe = false;
  private limitCount?: number;

  constructor(private tableName: string) {}

  select(f = "*") { this.selectFields = f; return this; }
  eq(field: string, value: any) { this.filters[field] = String(value); return this; }
  neq(field: string, value: any) { this.filters[`${field}_neq`] = String(value); return this; }
  gt(field: string, value: any) { this.filters[`${field}_gt`] = String(value); return this; }
  gte(field: string, value: any) { this.filters[`${field}_gte`] = String(value); return this; }
  lt(field: string, value: any) { this.filters[`${field}_lt`] = String(value); return this; }
  lte(field: string, value: any) { this.filters[`${field}_lte`] = String(value); return this; }
  in(field: string, values: any[]) { this.filters[`${field}_in`] = values.join(","); return this; }
  or(f: string) { this.filters["_or"] = f; return this; }
  order(field: string, opts?: { ascending?: boolean }) { this.orderField = field; this.orderAsc = opts?.ascending ?? true; return this; }
  limit(n: number) { this.limitCount = n; return this; }
  single() { this.returnSingle = true; return this; }
  maybeSingle() { this.returnMaybe = true; return this; }

  async then<R1 = ApiResponse<T>, R2 = never>(
    ok?: ((v: ApiResponse<T>) => R1 | PromiseLike<R1>) | null,
    fail?: ((e: any) => R2 | PromiseLike<R2>) | null
  ): Promise<R1 | R2> {
    const params: Record<string, string> = { ...this.filters };
    if (this.selectFields !== "*") params["_select"] = this.selectFields;
    if (this.orderField) { params["_sort"] = this.orderField; params["_order"] = this.orderAsc ? "asc" : "desc"; }
    if (this.limitCount) params["_limit"] = String(this.limitCount);

    let endpoint = `${API_V1}/${this.tableName}`;
    if (this.filters["id"] && (this.returnSingle || this.returnMaybe)) {
      endpoint += `/${encodeURIComponent(this.filters["id"])}`;
      delete params["id"];
    }

    const res = await req<T>(endpoint, { params });
    if ((this.returnSingle || this.returnMaybe) && Array.isArray(res.data))
      (res as any).data = res.data[0] ?? null;

    if (ok) return Promise.resolve(ok(res));
    return res as unknown as R1;
  }

  async insert(data: any) { return req<T>(`${API_V1}/${this.tableName}`, { method: "POST", body: data }); }
  async upsert(data: any, _opts?: { onConflict?: string }) { return req<T>(`${API_V1}/${this.tableName}`, { method: "PUT", body: data }); }
  async update(data: any) {
    const id = this.filters["id"];
    const endpoint = id ? `${API_V1}/${this.tableName}/${encodeURIComponent(id)}` : `${API_V1}/${this.tableName}`;
    return req<T>(endpoint, { method: "PATCH", params: this.filters, body: data });
  }
  async delete() {
    const id = this.filters["id"];
    const endpoint = id ? `${API_V1}/${this.tableName}/${encodeURIComponent(id)}` : `${API_V1}/${this.tableName}`;
    return req<T>(endpoint, { method: "DELETE", params: this.filters });
  }
}

// ─── Main API Object ──────────────────────────────────────────────────────────

export const api = {
  /** Base URL (no trailing slash), e.g. "http://localhost:8000" */
  baseUrl: API_BASE_URL,
  /** Base URL with /api/v1 prefix */
  v1: API_V1,

  // HTTP verbs (raw, for custom endpoints not in the builder)
  get:    <T = any>(path: string, opts?: RequestInit & { params?: Record<string, any> }) => req<T>(`${API_V1}/${path.replace(/^\//, "")}`, { ...opts, method: "GET" }),
  post:   <T = any>(path: string, body?: any, opts?: RequestInit) => req<T>(`${API_V1}/${path.replace(/^\//, "")}`, { ...opts, method: "POST", body }),
  patch:  <T = any>(path: string, body?: any, opts?: RequestInit) => req<T>(`${API_V1}/${path.replace(/^\//, "")}`, { ...opts, method: "PATCH", body }),
  put:    <T = any>(path: string, body?: any, opts?: RequestInit) => req<T>(`${API_V1}/${path.replace(/^\//, "")}`, { ...opts, method: "PUT", body }),
  delete: <T = any>(path: string, opts?: RequestInit) => req<T>(`${API_V1}/${path.replace(/^\//, "")}`, { ...opts, method: "DELETE" }),

  // Modules
  auth:    authModule,
  storage: storageAdapter,
  media:   mediaApi,

  /** Fluent table query builder (maps to REST CRUD on /api/v1/:table) */
  from: <T = any>(table: string) => new TableQueryBuilder<T>(table),

  /** RPC-style procedures → POST /api/v1/rpc/:name */
  rpc: async (name: string, args: Record<string, any> = {}) => {
    const res = await req(`${API_V1}/rpc/${name}`, { method: "POST", body: args as any });
    return { data: res.data, error: res.error };
  },

  // ─── Domain helpers ───────────────────────────────────────────────────────

  health: () => req(`${API_BASE_URL.replace(/\/api\/v1$/, "")}/health`),

  artists: {
    list:           (params?: Record<string, any>) => req(`${API_V1}/artists`, { params }),
    getById:        (id: string)                   => req(`${API_V1}/artists/${id}`),
    /**
     * Verified artists → GET /artists/verified
     * Filters: city, state, tier (all|current|base|preferred), discipline, maxRate, date/weekday
     */
    listVerified: (params?: {
      page?: number;
      limit?: number;
      city?: string;
      state?: string;
      tier?: string;
      discipline?: string;
      subcategory?: string;
      maxRate?: number;
      anyDay?: boolean;
      date?: string;
      weekday?: number;
      day?: string;
    }) => req(`${API_V1}/artists/verified`, { params }),
    /** Logged-in artist onboarding profile → GET /artist/profile */
    getProfile:     () => req(`${API_V1}/artist/profile`),
    /**
     * Submit artist profile for verification → POST /artist/profile
     * Preferred: JSON with photoPath/artPhotoPath/faceVideoPath/reels after /media/uploads.
     * Legacy: FormData multipart with binary files still accepted by the API.
     */
    saveProfile: (body: FormData | Record<string, unknown>) =>
      req(`${API_V1}/artist/profile`, { method: "POST", body }),
    /** Update an existing artist profile → PATCH /artist/profile */
    updateProfile: (body: Record<string, unknown>) =>
      req(`${API_V1}/artist/profile`, { method: "PATCH", body }),
    saveDraft:      (data: any)                    => req(`${API_V1}/artists/draft`,    { method: "POST",  body: data }),
    updateLocation: (data: any)                    => req(`${API_V1}/artists/location`, { method: "PUT",   body: data }),
  },

  kyc: {
    /** Start Digilocker Via Link → POST /artist/kyc/digilocker/initiate */
    initiateDigilocker: () =>
      req(`${API_V1}/artist/kyc/digilocker/initiate`, { method: "POST" }),
    /** Finalize after Digilocker success → POST /artist/kyc/digilocker/complete */
    completeDigilocker: (clientId: string) =>
      req(`${API_V1}/artist/kyc/digilocker/complete`, {
        method: "POST",
        body: { clientId } as any,
      }),
    /** Current Digilocker status → GET /artist/kyc/status */
    getStatus: () => req(`${API_V1}/artist/kyc/status`),
  },

  catalogs: {
    /** GET /art-forms → { artForms: [{ type, subtypes }] } */
    artForms: () => req(`${API_V1}/art-forms`),
    /** GET /locations → { locations: [{ state, name, cities: string[] }] } */
    locations: () => req(`${API_V1}/locations`),
  },

  availability: {
    /** Artist — Mon–Sun recurring weekdays + isActive */
    mine: () => req(`${API_V1}/artist/availability`),
    /** Artist — toggle a weekday (0–6 or day name) */
    setDay: (body: { weekday?: number; day?: string; isActive: boolean }) =>
      req(`${API_V1}/artist/availability/days`, { method: "PATCH", body }),
    /** Public — verified artist Mon–Sun */
    forArtist: (artistId: string) =>
      req(`${API_V1}/artists/${encodeURIComponent(artistId)}/availability`),
  },

  bookings: {
    list:    (params?: { page?: number; limit?: number }) =>
      req(`${API_V1}/bookings`, { params }),
    getById: (id: string)                   => req(`${API_V1}/bookings/${id}`),
    create:  (data: any)                    => req(`${API_V1}/bookings`,             { method: "POST", body: data }),
    cancel:  (id: string, reason?: string)  => req(`${API_V1}/bookings/${id}/cancel`,{ method: "POST", body: { reason } }),
    /** Catalog of booking status values → GET /booking-statuses */
    statuses: () => req(`${API_V1}/booking-statuses`),
    /** Artist booking inbox — page/limit + optional status filter */
    listForArtist: (params?: {
      page?: number;
      limit?: number;
      status?: string;
    }) => req(`${API_V1}/artist/bookings`, { params }),
    /** Artist status: accepted | rejected | arrived | finished */
    updateStatus: (id: string, status: string) =>
      req(`${API_V1}/artist/bookings/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        body: { status },
      }),
    /** Patron — current-stage OTP digits */
    codes: (id: string) =>
      req(`${API_V1}/bookings/${encodeURIComponent(id)}/codes`),
    /** Artist — verify patron arrival OTP */
    verifyArrival: (id: string, code: string) =>
      req(`${API_V1}/artist/bookings/${encodeURIComponent(id)}/arrival/verify`, {
        method: "POST",
        body: { code },
      }),
    /** Artist — submit venue check-in video path after S3 upload */
    submitVenueVideo: (id: string, path: string) =>
      req(`${API_V1}/artist/bookings/${encodeURIComponent(id)}/venue-video`, {
        method: "POST",
        body: { path },
      }),
    /** Artist — verify patron closing OTP */
    verifyClosing: (id: string, code: string) =>
      req(`${API_V1}/artist/bookings/${encodeURIComponent(id)}/closing/verify`, {
        method: "POST",
        body: { code },
      }),
    /** Patron — replacement artists (pending / artist_unavailable / rejected) */
    alternatives: (
      id: string,
      params?: {
        q?: string;
        discipline?: string;
        city?: string;
        state?: string;
        tier?: string;
        minRate?: number;
        maxRate?: number;
        minRating?: number;
        sort?: string;
      },
    ) => req(`${API_V1}/bookings/${encodeURIComponent(id)}/alternatives`, { params }),
    /** Patron — reassign (auto partial refund when cheaper) */
    reassign: (id: string, targetArtistProfileId: string) =>
      req(`${API_V1}/bookings/${encodeURIComponent(id)}/reassign`, {
        method: "POST",
        body: { targetArtistProfileId },
      }),
    /** Patron — Razorpay order for price difference */
    reassignPayDifference: (id: string, targetArtistProfileId: string) =>
      req(`${API_V1}/bookings/${encodeURIComponent(id)}/reassign/pay-difference`, {
        method: "POST",
        body: { targetArtistProfileId },
      }),
    /** Patron — verify difference payment signature */
    reassignVerifyDifference: (
      id: string,
      data: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      },
    ) =>
      req(`${API_V1}/bookings/${encodeURIComponent(id)}/reassign/verify-difference`, {
        method: "POST",
        body: {
          razorpayOrderId: data.razorpay_order_id,
          razorpayPaymentId: data.razorpay_payment_id,
          razorpaySignature: data.razorpay_signature,
        },
      }),
    /** Patron — instant full Razorpay refund */
    instantRefund: (id: string) =>
      req(`${API_V1}/bookings/${encodeURIComponent(id)}/instant-refund`, {
        method: "POST",
        body: {},
      }),
  },

  payments: {
    /** Create/reuse Razorpay order — POST /bookings/:id/payment/order */
    createOrder: (
      bookingId: string,
      idempotencyKey: string,
      opts?: { forceNew?: boolean },
    ) =>
      req(`${API_V1}/bookings/${encodeURIComponent(bookingId)}/payment/order`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: opts?.forceNew ? { forceNew: true } : {},
      }),
    /** Verify Checkout signature — POST /bookings/:id/payment/verify */
    verifyPayment: (
      bookingId: string,
      data: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      },
    ) =>
      req(`${API_V1}/bookings/${encodeURIComponent(bookingId)}/payment/verify`, {
        method: "POST",
        body: data,
      }),
    /** Mark cancelled/failed attempt — POST /bookings/:id/payment/fail */
    failPayment: (bookingId: string, razorpayOrderId?: string) =>
      req(`${API_V1}/bookings/${encodeURIComponent(bookingId)}/payment/fail`, {
        method: "POST",
        body: razorpayOrderId ? { razorpay_order_id: razorpayOrderId } : {},
      }),
    /** GET /bookings/:id/payment */
    getStatus: (bookingId: string) =>
      req(`${API_V1}/bookings/${encodeURIComponent(bookingId)}/payment`),
  },

  reviews: {
    /** POST /bookings/:id/review — after job completed */
    create: (bookingId: string, data: { rating: number; body: string; tags?: string[] }) =>
      req(`${API_V1}/bookings/${encodeURIComponent(bookingId)}/review`, {
        method: "POST",
        body: data,
      }),
    /** PATCH /bookings/:id/review — patron edits their review (allowed for 15 days) */
    update: (bookingId: string, data: { rating: number; body: string; tags?: string[] }) =>
      req(`${API_V1}/bookings/${encodeURIComponent(bookingId)}/review`, {
        method: "PATCH",
        body: data,
      }),
    /** GET /bookings/:id/review */
    forBooking: (bookingId: string) =>
      req(`${API_V1}/bookings/${encodeURIComponent(bookingId)}/review`),
    /** GET /artists/:id/reviews */
    forArtist: (artistId: string, params?: { page?: number; limit?: number }) =>
      req(`${API_V1}/artists/${encodeURIComponent(artistId)}/reviews`, { params }),
  },

  devices: {
    /** POST /devices — register FCM token */
    register: (data: { token: string; platform?: "web" | "android" | "ios" }) =>
      req(`${API_V1}/devices`, { method: "POST", body: data }),
    /** DELETE /devices */
    unregister: (token: string) =>
      req(`${API_V1}/devices`, { method: "DELETE", body: { token } }),
  },

  conversations: {
    /** POST /conversations — customer opens/gets chat with artist */
    open: (artistId: string) =>
      req(`${API_V1}/conversations`, { method: "POST", body: { artistId } }),
    /** GET /conversations */
    list: () => req(`${API_V1}/conversations`),
    /** GET /conversations/:id */
    get: (id: string) => req(`${API_V1}/conversations/${encodeURIComponent(id)}`),
    /** GET /conversations/:id/messages */
    messages: (id: string, params?: { limit?: number; before?: string }) =>
      req(`${API_V1}/conversations/${encodeURIComponent(id)}/messages`, { params }),
    /** POST /conversations/:id/messages */
    send: (
      id: string,
      body:
        | string
        | FormData
        | {
            body?: string;
            mediaPath?: string;
            mediaMime?: string;
            media?: Array<{ mediaPath: string; mediaMime: string }>;
          },
    ) =>
      req(`${API_V1}/conversations/${encodeURIComponent(id)}/messages`, {
        method: "POST",
        body:
          typeof body === "string" || body instanceof FormData
            ? body
            : body,
      }),
    /** POST /conversations/:id/seen */
    markSeen: (id: string) =>
      req(`${API_V1}/conversations/${encodeURIComponent(id)}/seen`, {
        method: "POST",
      }),
  },

  /** Zoom calls between a patron and an artist (Kalzo hosts every meeting). */
  meetings: {
    /** GET /meetings — my calls across all conversations, paginated */
    list: (params?: { page?: number; limit?: number; scope?: "upcoming" | "past" }) =>
      req(`${API_V1}/meetings`, { params }),
    /** POST /conversations/:id/meetings — request a call */
    request: (
      conversationId: string,
      body: { eventAt: string; durationMinutes?: number; recordingConsent?: boolean },
    ) =>
      req(`${API_V1}/conversations/${encodeURIComponent(conversationId)}/meetings`, {
        method: "POST",
        body,
      }),
    /** POST /meetings/:id/decision — accept (creates the Zoom meeting) or decline */
    decide: (id: string, accept: boolean) =>
      req(`${API_V1}/meetings/${encodeURIComponent(id)}/decision`, {
        method: "POST",
        body: { accept },
      }),
    /** POST /meetings/:id/cancel */
    cancel: (id: string) =>
      req(`${API_V1}/meetings/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
  },

  favorites: {
    /** List all favorited artists — GET /favorites */
    list: () => req(`${API_V1}/favorites`),
    /** Array of favorited artist IDs — GET /favorites/ids */
    listIds: () => req(`${API_V1}/favorites/ids`),
    /** Add artist to favorites — POST /favorites */
    add: (artistId: string) =>
      req(`${API_V1}/favorites`, { method: "POST", body: { artistId } }),
    /** Remove artist from favorites — DELETE /favorites/:artistId */
    remove: (artistId: string) =>
      req(`${API_V1}/favorites/${encodeURIComponent(artistId)}`, { method: "DELETE" }),
  },

  wallet: {
    /** GET /artist/wallet */
    summary: () => req(`${API_V1}/artist/wallet`),
    /** GET /artist/wallet/earnings */
    earnings: (params?: { page?: number; limit?: number }) =>
      req(`${API_V1}/artist/wallet/earnings`, { params }),
    /** GET /artist/wallet/withdrawals */
    withdrawals: (params?: { page?: number; limit?: number }) =>
      req(`${API_V1}/artist/wallet/withdrawals`, { params }),
    /** POST /artist/wallet/withdrawals */
    requestWithdraw: (amountInr: number) =>
      req(`${API_V1}/artist/wallet/withdrawals`, {
        method: "POST",
        body: { amountInr },
      }),
  },

  support: {
    /** POST /support/tickets */
    createTicket: (body: {
      category: string;
      subject: string;
      body: string;
      bookingId?: string | null;
    }) => req(`${API_V1}/support/tickets`, { method: "POST", body }),
    /** GET /support/tickets */
    listTickets: (params?: {
      page?: number;
      limit?: number;
      status?: "pending" | "resolved";
    }) => req(`${API_V1}/support/tickets`, { params }),
    /** GET /support/tickets/:id */
    getTicket: (id: string) =>
      req(`${API_V1}/support/tickets/${encodeURIComponent(id)}`),
    /**
     * POST /support/assistant/chat — Kalzo Desk AI assistant (works logged in or out).
     * Answers only (never creates tickets). Response: { success, data: { reply } }
     */
    assistantChat: (body: {
      messages: { role: "user" | "assistant"; content: string }[];
      page?: string;
    }) => req(`${API_V1}/support/assistant/chat`, { method: "POST", body }),
  },

  admin: {
    getStats:     ()                            => req(`${API_V1}/admin/stats`),
    listBookings: (params?: Record<string, any>) => req(`${API_V1}/admin/bookings`,     { params }),
    /** Paginated artist profiles → GET /admin/artists */
    listArtists:  (params?: { page?: number; limit?: number }) =>
      req(`${API_V1}/admin/artists`, { params }),
    /** One artist with media paths → GET /admin/artists/:id */
    getArtist:    (id: string) => req(`${API_V1}/admin/artists/${id}`),
    /** Mark verified → PATCH /admin/artists/:id/verify */
    verifyArtist: (id: string) =>
      req(`${API_V1}/admin/artists/${id}/verify`, { method: "PATCH" }),
    /** Reject with required comment → PATCH /admin/artists/:id/reject */
    rejectArtist: (id: string, reason: string) =>
      req(`${API_V1}/admin/artists/${id}/reject`, { method: "PATCH", body: { reason } }),
    /** GET /admin/wallet/stats */
    walletStats: () => req(`${API_V1}/admin/wallet/stats`),
    /** GET /admin/wallet/earnings */
    walletEarnings: (params?: { page?: number; limit?: number }) =>
      req(`${API_V1}/admin/wallet/earnings`, { params }),
    /** GET /admin/wallet/withdrawals */
    walletWithdrawals: (params?: {
      page?: number;
      limit?: number;
      status?: "pending" | "approved" | "rejected" | "paid";
    }) => req(`${API_V1}/admin/wallet/withdrawals`, { params }),
    /** PATCH /admin/wallet/withdrawals/:id */
    updateWalletWithdrawal: (
      id: string,
      body: { status: "approved" | "rejected" | "paid"; adminRemark?: string },
    ) =>
      req(`${API_V1}/admin/wallet/withdrawals/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body,
      }),
    /** GET /admin/support/tickets */
    listSupportTickets: (params?: {
      page?: number;
      limit?: number;
      status?: "pending" | "resolved";
    }) => req(`${API_V1}/admin/support/tickets`, { params }),
    /** GET /admin/support/tickets/:id */
    getSupportTicket: (id: string) =>
      req(`${API_V1}/admin/support/tickets/${encodeURIComponent(id)}`),
    /** PATCH /admin/support/tickets/:id/status — reason required when reopening */
    updateSupportTicketStatus: (
      id: string,
      body: { status: "pending" | "resolved"; reason?: string },
    ) =>
      req(`${API_V1}/admin/support/tickets/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        body,
      }),
  },
};

export default api;
