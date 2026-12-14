// API Client for ShuttlePro Badminton Platform

export interface Tournament {
  id: string;
  organizer_id?: string;
  slug: string;
  title: string;
  venue: string;
  city?: string;
  venue_name?: string;
  venue_address?: string;
  latitude?: number | null;
  longitude?: number | null;
  google_maps_url?: string | null;
  start_date: string;
  end_date: string;
  registration_deadline?: string;
  age_cutoff_date: string;
  upi_ids: string[];
  max_non_mixed_events: number;
  max_mixed_events: number;
  format?: 'KNOCKOUT' | 'LEAGUE' | string;
  league_mode?: 'AGE_CATEGORIES' | 'POOL_TEAMS' | string | null;
  pool_size?: number | null;
  status: 'DRAFT' | 'OPEN' | 'CLOSED' | 'DRAWS_LIVE' | 'COMPLETED';
  categories?: Category[];
}

export interface Category {
  id: string;
  tournament_id?: string;
  code: string;
  name: string;
  event_type: 'SINGLES' | 'DOUBLES' | 'MIXED_DOUBLES';
  gender_rule: 'MALE' | 'FEMALE' | 'MIXED' | 'OPEN';
  min_individual_age?: number | null;
  max_individual_age?: number | null;
  min_combined_age?: number | null;
  entry_fee: number;
  draw_size: number;
  min_entries_required?: number;
  prize_tiers?: Record<string, any>;
  confirmed_entries?: number;
  entry_count?: number;
  unlocked_prize_tier?: string;
  prize_summary?: any;
  next_tier_remaining?: number;
}

export interface AdminCategoryAlerts {
  cancellation_risk_count: number;
  tier_1_unlocked_count: number;
  tier_2_unlocked_count: number;
}

export interface AdminCategoryBreakdown {
  id: string;
  code: string;
  name: string;
  event_type: string;
  min_individual_age?: number | null;
  max_individual_age?: number | null;
  min_combined_age?: number | null;
  entry_fee: number;
  draw_size: number;
  min_entries_required?: number;
  confirmed_count: number;
  pending_count: number;
  total_count: number;
  alert_badge: 'RISK' | 'TIER_1' | 'TIER_2' | 'FORMING';
  alert_label: string;
  fill_percentage: number;
}

export interface AdminEntryItem {
  id: string;
  category_id: string;
  category_code: string;
  category_name: string;
  event_type: string;
  player1_name: string;
  player1_phone: string;
  player1_dob: string;
  player1_age: number;
  player1_city: string;
  player2_name?: string | null;
  player2_phone?: string | null;
  player2_dob?: string | null;
  player2_age?: number | null;
  partner_confirmed?: boolean;
  combined_age?: number | null;
  club_or_pool_group?: string | null;
  seed_rank?: number | null;
  entry_fee?: number;
  payment_status?: 'PAYMENT_DONE' | 'APPROVED' | 'PAYMENT_PENDING' | string;
  rejection_comment?: string | null;
  status: 'REGISTERED' | 'PENDING' | 'CONFIRMED' | 'CANCELLED' | string;
  payment_id?: string | null;
  created_at?: string | null;
}

export interface AdminPaymentBundledEntry {
  id: string;
  category_id: string;
  category_code: string;
  category_name: string;
  player1_name: string;
  player2_name?: string | null;
  entry_fee: number;
  payment_status: 'PAYMENT_DONE' | 'APPROVED' | 'PAYMENT_PENDING' | string;
  rejection_comment?: string | null;
  status: string;
}

export interface AdminPaymentQueueItem {
  id: string;
  primary_player_name: string;
  primary_phone: string;
  upi_id_used: string;
  expected_amount: number;
  utr_number: string;
  screenshot_url?: string | null;
  verification_status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PARTIALLY_APPROVED';
  reviewer_comment?: string | null;
  created_at?: string | null;
  verified_at?: string | null;
  categories?: Array<{
    code: string;
    name?: string;
    fee?: number;
  }>;
  entries?: AdminPaymentBundledEntry[];
}

export interface AdminDashboardData {
  tournament: Tournament;
  all_tournaments: Array<{
    id: string;
    title: string;
    slug: string;
    status: string;
    start_date: string;
  }>;
  analytics: {
    total_approved_fees: number;
    total_pending_fees: number;
    total_rejected_fees: number;
    total_unpaid_dues?: number;
    unpaid_dues_count?: number;
    awaiting_verification_count?: number;
    total_confirmed_players: number;
    total_confirmed_entries: number;
    total_pending_entries: number;
    category_alerts: AdminCategoryAlerts;
  };
  category_breakdown: AdminCategoryBreakdown[];
  entries: AdminEntryItem[];
  payments_queue: AdminPaymentQueueItem[];
}

export interface DrawMatchEntry {
  id: string;
  player1_name: string;
  display_name?: string | null;
  player1_city?: string | null;
  player2_name?: string | null;
  club_or_pool_group?: string | null;
  seed_rank?: number | null;
  status?: string;
}

export interface DrawMatch {
  id: string;
  category_id?: string;
  category_code?: string;
  category_name?: string;
  round_number: number;
  round_name?: string;
  match_number: number;
  court_number?: string | null;
  status?: 'SCHEDULED' | 'ON_COURT' | 'COMPLETED' | 'BYE';
  slot_a_entry_id?: string | null;
  slot_b_entry_id?: string | null;
  slot_a_entry?: DrawMatchEntry | null;
  slot_b_entry?: DrawMatchEntry | null;
  is_bye: boolean;
  winner_entry_id?: string | null;
  winner_entry?: DrawMatchEntry | null;
  score_text?: string | null;
  score?: string | null;
}

export interface PodiumEntryInfo {
  entry_id: string;
  display_name: string;
  player1_name: string;
  player2_name?: string | null;
  club_or_pool_group?: string | null;
  city?: string | null;
  prize_amount: number;
  medal: 'GOLD' | 'SILVER' | 'BRONZE';
}

export interface CategoryPodiumResponse {
  category_id: string;
  category_code: string;
  category_name: string;
  is_completed: boolean;
  status_label: string;
  unlocked_tier: string;
  total_entries: number;
  first_place?: PodiumEntryInfo | null;
  second_place?: PodiumEntryInfo | null;
  third_place: PodiumEntryInfo[];
  final_score?: string | null;
  final_match_score?: string | null;
  prize_summary: Record<string, any>;
  winner?: PodiumEntryInfo | null;
  runner_up?: PodiumEntryInfo | null;
  joint_third?: PodiumEntryInfo[];
}

export interface TournamentMatchListItem {
  id: string;
  category_id: string;
  category_code: string;
  category_name: string;
  round_number: number;
  round_name: string;
  match_number: number;
  court_number?: string | null;
  status: 'SCHEDULED' | 'ON_COURT' | 'COMPLETED' | 'BYE';
  score_text?: string | null;
  is_bye: boolean;
  slot_a_entry?: DrawMatchEntry | null;
  slot_b_entry?: DrawMatchEntry | null;
  winner_entry?: DrawMatchEntry | null;
  winner_entry_id?: string | null;
}

export type DrawMatchResponse = DrawMatch;
export type EntryResponse = DrawMatchEntry;

export interface BracketRound {
  round_number: number;
  round_name: string;
  matches: DrawMatch[];
}

export interface DrawBracketResponse {
  category_id: string;
  category_code: string;
  category_name: string;
  bracket_size: number;
  total_entries?: number;
  rounds: BracketRound[];
  is_published?: boolean;
}

export interface RegistrationCategoryItem {
  category_id: string;
  category_code?: string;
  partner_confirmed?: boolean;
  player2_name?: string;
  player2_email?: string;
  player2_phone?: string;
  player2_password?: string;
  player2_dob?: string;
  player2_gender?: string;
  player2_state?: string;
  player2_city?: string;
  player2_club_name?: string;
}

export interface ConfirmPartnerPayload {
  full_name: string;
  email: string;
  phone: string;
  password?: string;
  dob: string;
  gender: string;
  state: string;
  city: string;
  club_name?: string;
}

export interface RegistrationSubmissionData {
  primary_player_name: string;
  primary_phone: string;
  primary_dob: string;
  primary_city: string;
  primary_gender?: string;
  club_or_pool_group?: string;
  upi_id_used: string;
  utr_number: string;
  screenshot_url?: string;
  categories: RegistrationCategoryItem[];
}

export interface RegistrationSuccessResponse {
  success: boolean;
  pay_later?: boolean;
  registration_ref: string;
  payment_id: string | null;
  primary_player_name: string;
  primary_phone: string;
  expected_amount: number;
  utr_number: string;
  screenshot_url: string;
  verification_status: string;
  payment_status?: string;
  registered_categories: Array<{
    category_id: string;
    category_code: string;
    category_name: string;
    event_type: string;
    entry_fee: number;
    partner_confirmed?: boolean;
    player2_name?: string | null;
    player2_dob?: string | null;
  }>;
  upi_deep_link: string;
  qr_code_data_uri: string;
  created_at: string;
  message: string;
}

export interface DatabaseHealth {
  status: string;
  connected: boolean;
  latency_ms: number;
  database: string;
  version?: string | null;
  error?: string | null;
}

export interface HealthResponse {
  status: string;
  timestamp: string;
  app_name?: string;
  version?: string;
  environment?: string;
  database: DatabaseHealth;
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || '';

export function calculateAgeOnCutoff(dobStr: string, cutoffStr: string): number {
  if (!dobStr || !cutoffStr) return 0;
  const dob = new Date(dobStr);
  const cutoff = new Date(cutoffStr);
  let age = cutoff.getFullYear() - dob.getFullYear();
  const m = cutoff.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && cutoff.getDate() < dob.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

export interface LeaguePoolPlayer {
  id: string;
  tournament_id: string;
  player_id?: string | null;
  player_name: string;
  phone?: string | null;
  city?: string | null;
  pool: 'A' | 'B' | 'C' | string;
  sub_group?: '1' | '2' | string | null;
  assigned_team_id?: string | null;
  created_at?: string | null;
}

export interface LeagueTeam {
  id: string;
  tournament_id: string;
  team_number: number;
  team_name: string;
  group_name?: 'GROUP_1' | 'GROUP_2' | string | null;
  captain?: LeaguePoolPlayer | null;
  pool_b_player?: LeaguePoolPlayer | null;
  pool_c_player?: LeaguePoolPlayer | null;
  is_complete: boolean;
}

export interface LeagueStandingsRow {
  rank: number;
  team_id: string;
  team_number: number;
  team_name: string;
  group_name: string;
  captain_name?: string | null;
  pool_b_name?: string | null;
  pool_c_name?: string | null;
  matches_played: number;
  matches_won: number;
  matches_lost: number;
  sets_won: number;
  sets_lost: number;
  points_won: number;
  points_against: number;
}

export interface LeagueMatchItem {
  id: string;
  tournament_id: string;
  stage: 'GROUP_1' | 'GROUP_2' | 'SEMI_FINAL' | 'FINAL' | string;
  round_number: number;
  match_number: number;
  team_a_id?: string | null;
  team_b_id?: string | null;
  team_a_name: string;
  team_b_name: string;
  sets_json: Array<{ a: number; b: number }>;
  score_text: string;
  team_a_sets_won: number;
  team_b_sets_won: number;
  team_a_points_won: number;
  team_b_points_won: number;
  winner_team_id?: string | null;
  winner_team_name?: string | null;
  status: 'SCHEDULED' | 'COMPLETED' | string;
  court_number?: string | null;
}

export interface LeagueOverviewResponse {
  tournament: {
    id: string;
    slug: string;
    title: string;
    format: string;
    league_mode: string;
    pool_size: number;
    total_capacity: number;
    total_registered_players: number;
    status: string;
  };
  pools: {
    A: LeaguePoolPlayer[];
    B: LeaguePoolPlayer[];
    C: LeaguePoolPlayer[];
  };
  pool_counts: {
    A: number;
    B: number;
    C: number;
    unassigned_B: number;
    unassigned_C: number;
  };
  teams: LeagueTeam[];
  standings: {
    GROUP_1: LeagueStandingsRow[];
    GROUP_2: LeagueStandingsRow[];
  };
  matches: LeagueMatchItem[];
}

async function leagueRequest<T>(url: string, init: RequestInit = {}, token?: string): Promise<T> {
  const authToken =
    token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
  };
  if (init.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(url, { ...init, headers, cache: 'no-store' });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'League request failed' }));
    const err: any = new Error(errData.detail || 'League request failed');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function fetchAdminLeagueOverview(slug: string, token?: string): Promise<LeagueOverviewResponse> {
  return leagueRequest(`${BASE_URL}/api/v1/admin/tournaments/${encodeURIComponent(slug)}/league`, {}, token);
}

export async function fetchPublicLeagueOverview(slug: string): Promise<LeagueOverviewResponse> {
  return leagueRequest(`${BASE_URL}/api/v1/tournaments/${encodeURIComponent(slug)}/league`);
}

export async function addLeaguePoolPlayers(
  slug: string,
  payload:
    | { player_name: string; pool: 'A' | 'B' | 'C'; phone?: string; city?: string; sub_group?: '1' | '2' }
    | { players: Array<{ player_name: string; pool: 'A' | 'B' | 'C'; phone?: string; city?: string; sub_group?: '1' | '2' }> },
  token?: string
): Promise<{ added_count: number; added_players: LeaguePoolPlayer[]; league: LeagueOverviewResponse }> {
  return leagueRequest(
    `${BASE_URL}/api/v1/admin/tournaments/${encodeURIComponent(slug)}/league/players`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function removeLeaguePoolPlayer(
  slug: string,
  playerId: string,
  token?: string
): Promise<LeagueOverviewResponse> {
  return leagueRequest(
    `${BASE_URL}/api/v1/admin/tournaments/${encodeURIComponent(slug)}/league/players/${playerId}`,
    { method: 'DELETE' },
    token
  );
}

export async function drawPoolPick(
  slug: string,
  payload: { captain_id?: string; team_id?: string; pool: 'B' | 'C' | 'BOTH' },
  token?: string
): Promise<{ team_id: string; drawn_b: LeaguePoolPlayer | null; drawn_c: LeaguePoolPlayer | null; league: LeagueOverviewResponse }> {
  return leagueRequest(
    `${BASE_URL}/api/v1/admin/tournaments/${encodeURIComponent(slug)}/league/draft/draw-pick`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function randomizeLeagueGroups(slug: string, token?: string): Promise<LeagueOverviewResponse> {
  return leagueRequest(
    `${BASE_URL}/api/v1/admin/tournaments/${encodeURIComponent(slug)}/league/groups/randomize`,
    { method: 'POST' },
    token
  );
}

export async function assignLeagueTeamGroup(
  slug: string,
  payload: { team_id: string; group_name?: 'GROUP_1' | 'GROUP_2' },
  token?: string
): Promise<LeagueOverviewResponse> {
  return leagueRequest(
    `${BASE_URL}/api/v1/admin/tournaments/${encodeURIComponent(slug)}/league/groups/assign`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function generateLeagueGroupMatches(slug: string, token?: string): Promise<LeagueOverviewResponse> {
  return leagueRequest(
    `${BASE_URL}/api/v1/admin/tournaments/${encodeURIComponent(slug)}/league/matches/generate-group`,
    { method: 'POST' },
    token
  );
}

export async function updateLeagueMatchScore(
  slug: string,
  matchId: string,
  payload: { sets: Array<{ a: number; b: number }>; court_number?: string },
  token?: string
): Promise<LeagueOverviewResponse> {
  return leagueRequest(
    `${BASE_URL}/api/v1/admin/tournaments/${encodeURIComponent(slug)}/league/matches/${matchId}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token
  );
}

export async function generateLeagueKnockout(slug: string, token?: string): Promise<LeagueOverviewResponse> {
  return leagueRequest(
    `${BASE_URL}/api/v1/admin/tournaments/${encodeURIComponent(slug)}/league/matches/generate-knockout`,
    { method: 'POST' },
    token
  );
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${BASE_URL}/api/health`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Health probe failed with status ${res.status}`);
  }
  return res.json();
}

export async function fetchTournaments(params?: { city?: string; search?: string; status?: string }): Promise<Tournament[]> {
  const query = new URLSearchParams();
  if (params?.city && params.city.toLowerCase() !== 'all') query.set('city', params.city);
  if (params?.search) query.set('search', params.search);
  if (params?.status) query.set('status', params.status);
  const qs = query.toString() ? `?${query.toString()}` : '';
  const res = await fetch(`${BASE_URL}/api/tournaments${qs}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to fetch tournaments');
  }
  return res.json();
}

export async function fetchTournamentBySlug(slug: string): Promise<Tournament> {
  const res = await fetch(`${BASE_URL}/api/v1/tournaments/${encodeURIComponent(slug)}`, { cache: 'no-store' });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: `Tournament '${slug}' not found.` }));
    const detailMsg =
      typeof errData?.detail === 'string'
        ? errData.detail
        : `Tournament '${slug}' not found.`;
    const err: any = new Error(detailMsg);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function fetchCategoryBracket(categoryId: string, token?: string, tournamentSlug?: string): Promise<DrawBracketResponse> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const qs = tournamentSlug ? `?tournament_slug=${encodeURIComponent(tournamentSlug)}` : '';
  const res = await fetch(`${BASE_URL}/api/v1/categories/${encodeURIComponent(categoryId)}/draw${qs}`, {
    headers,
    cache: 'no-store'
  });
  if (!res.ok) {
    throw new Error('Failed to fetch category bracket');
  }
  return res.json();
}

export async function generateCategoryDraw(categoryId: string, token?: string, tournamentSlug?: string): Promise<DrawBracketResponse> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const qs = tournamentSlug ? `?tournament_slug=${encodeURIComponent(tournamentSlug)}` : '';
  const res = await fetch(`${BASE_URL}/api/v1/admin/categories/${encodeURIComponent(categoryId)}/generate-draw${qs}`, {
    method: 'POST',
    headers,
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to generate draw' }));
    const err: any = new Error(errData.detail || 'Failed to generate draw');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function swapDrawSlots(
  categoryId: string,
  slotA: number,
  slotB: number,
  token?: string,
  tournamentSlug?: string
): Promise<DrawBracketResponse> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const qs = tournamentSlug ? `?tournament_slug=${encodeURIComponent(tournamentSlug)}` : '';
  const res = await fetch(`${BASE_URL}/api/v1/admin/categories/${encodeURIComponent(categoryId)}/draw/swap${qs}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ slot_index_a: slotA, slot_index_b: slotB, slot_a: slotA, slot_b: slotB }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to swap draw slots' }));
    const detailMsg = typeof errData.detail === 'string'
      ? errData.detail
      : Array.isArray(errData.detail)
        ? errData.detail.map((d: any) => d.msg || JSON.stringify(d)).join(', ')
        : (errData.detail ? JSON.stringify(errData.detail) : 'Failed to swap slots');
    const err: any = new Error(detailMsg);
    err.status = res.status;
    err.detail = detailMsg;
    throw err;
  }
  return res.json();
}

export async function publishCategoryDraw(
  categoryId: string,
  isPublished: boolean,
  token?: string,
  tournamentSlug?: string
): Promise<{ success: boolean; is_published: boolean }> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const qs = tournamentSlug ? `?tournament_slug=${encodeURIComponent(tournamentSlug)}` : '';
  const res = await fetch(`${BASE_URL}/api/v1/admin/categories/${encodeURIComponent(categoryId)}/draw/publish${qs}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ is_published: isPublished }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to publish draw' }));
    const err: any = new Error(errData.detail || 'Failed to publish draw');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function submitTournamentRegistration(
  slug: string,
  data: RegistrationSubmissionData | FormData,
  token?: string | null
): Promise<RegistrationSuccessResponse> {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  const headers: Record<string, string> = {};
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  const authToken =
    token === null
      ? null
      : token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const res = await fetch(`${BASE_URL}/api/v1/tournaments/${slug}/register`, {
    method: 'POST',
    headers,
    body: isFormData ? data : JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Registration submission failed' }));
    throw new Error(err.detail || 'Registration submission failed');
  }
  return res.json();
}

export async function fetchAdminDashboard(slug: string, token?: string): Promise<AdminDashboardData> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${BASE_URL}/api/v1/admin/tournaments/${slug}/dashboard`, {
    headers,
    cache: 'no-store',
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to load admin dashboard' }));
    const err: any = new Error(errData.detail || 'Failed to load admin dashboard');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function fetchAdminTournaments(token?: string): Promise<Tournament[]> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${BASE_URL}/api/v1/admin/tournaments`, {
    headers,
    cache: 'no-store',
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to fetch admin tournaments' }));
    const err: any = new Error(errData.detail || 'Failed to fetch admin tournaments');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function approvePayment(paymentId: string, token?: string): Promise<any> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${BASE_URL}/api/v1/admin/payments/${paymentId}/approve`, {
    method: 'POST',
    headers,
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Payment approval failed' }));
    const err: any = new Error(errData.detail || 'Payment approval failed');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function rejectPayment(paymentId: string, token?: string, comment?: string): Promise<any> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${BASE_URL}/api/admin/payments/${paymentId}/reject`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ verification_status: 'REJECTED', comment: comment || null }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Payment rejection failed' }));
    const err: any = new Error(errData.detail || 'Payment rejection failed');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export interface ReviewPaymentPayload {
  approved_entry_ids: string[];
  rejected_entry_ids: string[];
  approve_all?: boolean;
  comment?: string | null;
}

export async function bulkApproveEntries(entryIds: string[], token?: string): Promise<{
  status: string;
  approved_count: number;
  approved_entry_ids: string[];
}> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${BASE_URL}/api/v1/admin/entries/bulk-approve`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ entry_ids: entryIds }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Bulk entry approval failed' }));
    const err: any = new Error(errData.detail || 'Bulk entry approval failed');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function reviewPayment(
  paymentId: string,
  payload: ReviewPaymentPayload,
  token?: string
): Promise<any> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${BASE_URL}/api/v1/admin/payments/${paymentId}/review`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Payment review failed' }));
    const err: any = new Error(errData.detail || 'Payment review failed');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function updateEntrySeeding(
  entryId: string,
  data: { seed_rank?: number | null; club_or_pool_group?: string | null },
  token?: string
): Promise<any> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}/api/admin/entries/${entryId}/seeding`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to update entry seeding' }));
    const err: any = new Error(errData.detail || 'Failed to update seeding');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export interface PlayerProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  dob: string;
  gender: string;
  state: string;
  city: string;
  club_name?: string | null;
  role: 'player';
  created_at?: string | null;
}

export interface PlayerRegistrationItem {
  entry_id: string;
  tournament_id: string;
  tournament_slug: string;
  tournament_title: string;
  tournament_venue?: string | null;
  tournament_start_date?: string | null;
  tournament_upi_ids?: string[];
  primary_upi_id?: string | null;
  category_id: string;
  category_code: string;
  category_name: string;
  event_type: string;
  entry_fee: number;
  entry_status: string;
  partner_confirmed?: boolean;
  player2_id?: string | null;
  player2_name?: string | null;
  player2_phone?: string | null;
  player2_dob?: string | null;
  player1_dob?: string | null;
  tournament_age_cutoff_date?: string | null;
  min_individual_age?: number;
  max_individual_age?: number | null;
  min_combined_age?: number | null;
  club_or_pool_group?: string | null;
  seed_rank?: number | null;
  payment_id?: string | null;
  utr_number?: string | null;
  verification_status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  payment_status?: 'PAYMENT_DONE' | 'APPROVED' | 'PAYMENT_PENDING' | string;
  rejection_comment?: string | null;
  screenshot_url?: string | null;
  expected_amount: number;
  created_at?: string | null;
}

export interface PlayerUpcomingMatchItem {
  match_id: string;
  tournament_slug?: string | null;
  tournament_title?: string | null;
  category_id: string;
  category_code?: string | null;
  category_name?: string | null;
  round_number: number;
  match_number: number;
  court_number?: string | null;
  status: string;
  score_text?: string | null;
  opponent_name: string;
  partner_name?: string | null;
  is_bye: boolean;
}

export interface PlayerMeDashboardResponse {
  player: PlayerProfile;
  registrations: PlayerRegistrationItem[];
  entries?: PlayerRegistrationItem[];
  upcoming_matches: PlayerUpcomingMatchItem[];
}

export interface PlayerDirectoryResponse {
  players: PlayerProfile[];
  total: number;
  state_counts: Array<{ state: string; count: number }>;
  city_counts: Array<{ state: string; city: string; count: number }>;
}

export interface UnifiedRegisterPayload {
  role: 'organizer' | 'player';
  full_name: string;
  email: string;
  phone: string;
  password: string;
  dob?: string;
  gender?: string;
  state?: string;
  city?: string;
  club_name?: string;
}

export async function loginAccount(email: string, password: string, role?: 'organizer' | 'player'): Promise<any> {
  const res = await fetch(`${BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, ...(role ? { role } : {}) }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Login failed' }));
    throw new Error(err.detail || 'Login failed');
  }
  return res.json();
}

export async function registerAccount(payload: UnifiedRegisterPayload): Promise<any> {
  const res = await fetch(`${BASE_URL}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Registration failed' }));
    const detailMsg = typeof err.detail === 'string'
      ? err.detail
      : Array.isArray(err.detail)
        ? err.detail.map((d: any) => d.msg || JSON.stringify(d)).join(', ')
        : 'Registration failed';
    throw new Error(detailMsg);
  }
  return res.json();
}

export async function fetchPlayerMe(token?: string): Promise<PlayerMeDashboardResponse> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${BASE_URL}/api/v1/players/me`, {
    headers,
    cache: 'no-store',
  });
  if (!res.ok) {
    const rawText = await res.text().catch(() => '');
    let errData: any = {};
    try {
      errData = rawText ? JSON.parse(rawText) : {};
    } catch {
      errData = { detail: rawText || res.statusText };
    }
    const detailMsg =
      typeof errData?.detail === 'string' && errData.detail.trim()
        ? errData.detail
        : errData?.detail
        ? JSON.stringify(errData.detail)
        : rawText || res.statusText || 'Failed to load player profile';
    console.error('[GET /api/v1/players/me] Failed:', res.status, detailMsg, errData);
    const err: any = new Error(detailMsg);
    err.status = res.status;
    err.detail = detailMsg;
    throw err;
  }
  return res.json();
}

export async function updatePlayerMe(
  data: Partial<{
    full_name: string;
    phone: string;
    dob: string;
    gender: string;
    state: string;
    city: string;
    club_name: string;
  }>,
  token?: string
): Promise<PlayerProfile> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${BASE_URL}/api/v1/players/me`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to update profile' }));
    throw new Error(errData.detail || 'Failed to update profile');
  }
  return res.json();
}

export async function fetchPlayersDirectory(params?: {
  state?: string;
  city?: string;
  search?: string;
}): Promise<PlayerDirectoryResponse> {
  const qs = new URLSearchParams();
  if (params?.state && params.state !== 'ALL') qs.set('state', params.state);
  if (params?.city && params.city !== 'ALL') qs.set('city', params.city);
  if (params?.search) qs.set('search', params.search);
  const q = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${BASE_URL}/api/v1/players${q}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to fetch players directory');
  }
  return res.json();
}

export async function organizerLogin(email: string, password: string): Promise<any> {
  return loginAccount(email, password, 'organizer');
}

export async function organizerRegister(fullName: string, email: string, phone: string, password: string): Promise<any> {
  return registerAccount({ role: 'organizer', full_name: fullName, email, phone, password });
}

export interface CreateCategoryPayload {
  code: string;
  name: string;
  event_type: 'SINGLES' | 'DOUBLES' | 'MIXED_DOUBLES';
  gender_rule: 'MALE' | 'FEMALE' | 'MIXED';
  min_individual_age: number | null;
  max_individual_age: number | null;
  min_combined_age: number | null;
  entry_fee: number;
  draw_size?: number;
  min_entries_required: number;
}

export interface CreateTournamentPayload {
  title: string;
  slug: string;
  venue?: string;
  venue_name?: string;
  venue_address?: string;
  city?: string;
  latitude?: number | null;
  longitude?: number | null;
  google_maps_url?: string | null;
  start_date: string;
  end_date: string;
  registration_deadline: string;
  age_cutoff_date: string;
  upi_ids: string[];
  max_non_mixed_events: number;
  max_mixed_events: number;
  format: 'KNOCKOUT' | 'LEAGUE';
  league_mode?: 'AGE_CATEGORIES' | 'POOL_TEAMS' | null;
  pool_size?: number | null;
  status?: string;
  categories?: CreateCategoryPayload[];
  preset_template?: string | null;
}

export async function createTournament(data: CreateTournamentPayload | any, token?: string): Promise<any> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}/api/v1/admin/tournaments`, {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Tournament creation failed' }));
    const err: any = new Error(errData.detail || 'Failed to create tournament');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export interface UpdateTournamentPayload {
  title?: string;
  venue?: string;
  city?: string;
  venue_name?: string;
  venue_address?: string;
  latitude?: number | null;
  longitude?: number | null;
  google_maps_url?: string | null;
  start_date?: string;
  end_date?: string;
  registration_deadline?: string;
  age_cutoff_date?: string;
  upi_ids?: string[];
  max_non_mixed_events?: number;
  max_mixed_events?: number;
  format?: 'KNOCKOUT' | 'LEAGUE';
  league_mode?: 'AGE_CATEGORIES' | 'POOL_TEAMS' | null;
  pool_size?: number | null;
  status?: 'DRAFT' | 'OPEN' | 'CLOSED' | 'DRAWS_LIVE' | 'COMPLETED' | string;
}

export async function updateTournament(
  tournamentIdOrSlug: string,
  data: UpdateTournamentPayload,
  token?: string
): Promise<Tournament> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const authToken =
    token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${BASE_URL}/api/v1/admin/tournaments/${tournamentIdOrSlug}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Tournament update failed' }));
    const err: any = new Error(errData.detail || 'Failed to update tournament');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function cloneTournament(slug: string, data: any, token?: string): Promise<any> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}/api/v1/admin/tournaments/${slug}/clone`, {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Tournament cloning failed' }));
    const err: any = new Error(errData.detail || 'Failed to clone tournament');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function updateMatchScoreAndCourt(
  matchId: string,
  payload: {
    court_number?: string | null;
    score_text?: string | null;
    score?: string | null;
    status?: string | null;
    winner_entry_id?: string | null;
  },
  token?: string
): Promise<DrawMatch> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const bodyPayload = {
    court_number: payload.court_number,
    score_text: payload.score_text || payload.score,
    status: payload.status,
    winner_entry_id: payload.winner_entry_id,
  };
  const res = await fetch(`${BASE_URL}/api/admin/matches/${matchId}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(bodyPayload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Failed to update match' }));
    throw new Error(err.detail || 'Failed to update match');
  }
  return res.json();
}

export async function fetchCategoryPodium(categoryId: string): Promise<CategoryPodiumResponse> {
  const res = await fetch(`${BASE_URL}/api/categories/${categoryId}/podium`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to fetch podium results');
  }
  return res.json();
}

export async function fetchTournamentMatches(
  slug: string,
  filters?: { category_id?: string; court_number?: string; status?: string }
): Promise<TournamentMatchListItem[]> {
  const query = new URLSearchParams();
  if (filters?.category_id) query.set('category_id', filters.category_id);
  if (filters?.court_number) query.set('court_number', filters.court_number);
  if (filters?.status) query.set('status', filters.status);
  const qs = query.toString() ? `?${query.toString()}` : '';
  const res = await fetch(`${BASE_URL}/api/tournaments/${slug}/matches${qs}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to fetch tournament matches');
  }
  return res.json();
}

export function getTournamentExportUrl(
  slug: string,
  exportType: 'meals_and_refreshments' | 'player_audit' | 'financial',
  format: 'csv' | 'json' = 'csv'
): string {
  return `${BASE_URL}/api/admin/tournaments/${slug}/exports?export_type=${exportType}&format=${format}`;
}

export async function confirmEntryPartner(
  entryId: string,
  payload: ConfirmPartnerPayload,
  token?: string
): Promise<any> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${BASE_URL}/api/v1/entries/${entryId}/partner`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Failed to update partner' }));
    throw new Error(err.detail || 'Failed to confirm partner details');
  }
  return res.json();
}

export interface AdminPlayersRosterEntry {
  entry_id: string;
  category_id: string;
  category_code: string;
  category_name: string;
  event_type: string;
  player1_id?: string | null;
  player1_name: string;
  player1_phone: string;
  player1_city?: string | null;
  player2_id?: string | null;
  player2_name?: string | null;
  player2_phone?: string | null;
  partner_confirmed: boolean;
  entry_fee: number;
  entry_status: string;
  payment_status: 'PAYMENT_DONE' | 'APPROVED' | 'PAYMENT_PENDING' | string;
  rejection_comment?: string | null;
  payment_id?: string | null;
  utr_number?: string | null;
  upi_id_used?: string | null;
  screenshot_url?: string | null;
  payment_verification_status?: string | null;
  created_at?: string | null;
}

export interface AdminPlayersRosterResponse {
  tournament: {
    id: string;
    title: string;
    slug: string;
    upi_id?: string;
  };
  categories: Array<{
    id: string;
    code: string;
    name: string;
    event_type: string;
    entry_fee: number;
  }>;
  summary: {
    total_unique_players: number;
    total_entries: number;
    filtered_entries: number;
    total_collected_fees: number;
    total_pending_fees: number;
    total_unpaid_dues?: number;
    approved_entries_count: number;
    payment_done_entries_count: number;
    payment_pending_entries_count: number;
    unpaid_pay_later_count?: number;
    rejected_entries_count?: number;
  };
  entries: AdminPlayersRosterEntry[];
}

export async function fetchAdminPlayersRoster(
  slug: string,
  filters?: { category_id?: string; payment_status?: string; search?: string },
  token?: string
): Promise<AdminPlayersRosterResponse> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const query = new URLSearchParams();
  if (filters?.category_id) query.set('category_id', filters.category_id);
  if (filters?.payment_status && filters.payment_status !== 'ALL') query.set('payment_status', filters.payment_status);
  if (filters?.search) query.set('search', filters.search);
  const qs = query.toString() ? `?${query.toString()}` : '';
  const res = await fetch(`${BASE_URL}/api/v1/admin/tournaments/${slug}/players-roster${qs}`, {
    headers,
    cache: 'no-store',
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to load players & fees roster' }));
    const err: any = new Error(errData.detail || 'Failed to load players & fees roster');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function fetchTournamentQrCode(
  slug: string,
  amount: number,
  upiId?: string
): Promise<{
  tournament_slug: string;
  amount: number;
  upi_id: string;
  upi_link: string;
  qr_code_data_uri: string;
}> {
  const query = new URLSearchParams({ amount: String(amount) });
  if (upiId) query.set('upi_id', upiId);
  const res = await fetch(`${BASE_URL}/api/v1/tournaments/${slug}/qr-code?${query.toString()}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to generate UPI QR code' }));
    throw new Error(errData.detail || 'Failed to generate UPI QR code');
  }
  return res.json();
}

export async function resubmitMultiEntryPayment(
  payload: {
    entry_ids: string[];
    utr_number: string;
    upi_id_used?: string;
    screenshotFile?: File | null;
  },
  token?: string
): Promise<{
  status: string;
  entry_id: string;
  entry_ids: string[];
  payment_id: string;
  payment_status: string;
  entry_status: string;
  utr_number: string;
  upi_id_used?: string;
  screenshot_url?: string | null;
  expected_amount: number;
}> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

  const fd = new FormData();
  fd.append(
    'data',
    JSON.stringify({
      entry_ids: payload.entry_ids,
      utr_number: payload.utr_number.trim(),
      upi_id_used: payload.upi_id_used?.trim() || '',
    })
  );
  if (payload.screenshotFile) {
    fd.append('screenshot', payload.screenshotFile);
  }

  const res = await fetch(`${BASE_URL}/api/v1/entries/resubmit-payment`, {
    method: 'POST',
    headers,
    body: fd,
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to resubmit payment UTR' }));
    const err: any = new Error(errData.detail || 'Failed to resubmit payment UTR');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function resubmitEntryPayment(
  entryId: string,
  payload: { utr_number: string; screenshotFile?: File | null },
  token?: string
): Promise<any> {
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('shuttlepro_token') : null);
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

  let body: BodyInit;
  if (payload.screenshotFile) {
    const fd = new FormData();
    fd.append('utr_number', payload.utr_number.trim());
    fd.append('screenshot', payload.screenshotFile);
    body = fd;
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({ utr_number: payload.utr_number.trim() });
  }

  const res = await fetch(`${BASE_URL}/api/v1/entries/${entryId}/resubmit-payment`, {
    method: 'POST',
    headers,
    body,
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: 'Failed to resubmit payment UTR' }));
    const err: any = new Error(errData.detail || 'Failed to resubmit payment UTR');
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function downloadTournamentExport(
  slug: string,
  exportType: 'meals_and_refreshments' | 'player_audit' | 'financial',
  token?: string
): Promise<void> {
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}/api/admin/tournaments/${slug}/exports?export_type=${exportType}&format=csv`, {
    headers,
  });
  if (!res.ok) {
    throw new Error('Failed to generate tournament export');
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}_${exportType}.csv`;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}
