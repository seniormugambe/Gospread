// Production-ready Django REST Framework / Django Ninja API Client Service
// Connected directly to Django 5.x / DRF endpoints with JWT Authentication (SimpleJWT)

import { getSavedReferrer } from '../lib/invites';

export interface DirectoryEntryApi {
  id: string;
  name: string;
  category: 'churches' | 'artistes' | 'creators';
  avatar: string;
  banner_image: string;
  followers_count: number;
  location: string;
  lead: string;
  description: string;
  verified: boolean;
  tags: string[];
  handle: string;
}

export interface PublicUserProfile {
  username: string;
  name: string;
  avatar_url: string;
  bio: string;
  role: 'believer' | 'creator' | 'pastor' | 'artiste';
  verified: boolean;
  media?: PublicUserMedia[];
}

export interface PublicUserMedia {
  id: number;
  title: string;
  speaker: string;
  church_name: string;
  channel_avatar: string;
  description: string;
  category: string;
  kind: 'video' | 'audio';
  media_url: string;
  thumbnail_url: string;
  duration_seconds: number;
  view_count: number;
  published_at: string | null;
}

export interface ChurchCampusLocation {
  id?: string;
  campusName: string;
  address: string;
  cityState: string;
  country?: string;
  googleMapsUrl?: string;
  serviceTimes: string;
  pastorOrLeader?: string;
  phone?: string;
  email?: string;
  isMainCampus?: boolean;
}

export interface ChurchLocation {
  id: string;
  name: string;
  slug?: string;
  address: string;
  cityState: string;
  distance?: string;
  serviceTimes: string;
  leadPastor: string;
  phone: string;
  email?: string;
  website: string;
  googleMapsUrl?: string;
  verified: boolean;
  avatar: string;
  coverImage?: string;
  category: string;
  weeklyScheduleCount: number;
  campuses?: ChurchCampusLocation[];
  affiliatedArtistes?: string[];
  totalMembers?: number;
}

export interface FaithBadgeAward {
  id: string;
  name: string;
  icon: string;
  tier: 'Bronze' | 'Silver' | 'Gold';
  category: string;
  description: string;
  earnedDate: string;
}

export type OnboardingTrack = 'ministry' | 'artiste' | 'creator';
export type OnboardingFieldType = 'text' | 'textarea' | 'url' | 'phone' | 'email' | 'single' | 'list' | 'urls' | 'locations';

export interface OnboardingField {
  key: string;
  label: string;
  type: OnboardingFieldType;
  required: boolean;
  options: string[];
  hint: string;
}

export type OnboardingAnswers = Record<string, unknown>;

export interface OnboardingState {
  completed: boolean;
  track: OnboardingTrack | null;
  answers: OnboardingAnswers;
  user?: UserProfileData;
}

export type VerificationStatus =
  | 'pending'
  | 'under_review'
  | 'verified'
  | 'action_required'
  | 'rejected'
  | 'suspended';

export interface VerificationStatusHistoryEntry {
  status: VerificationStatus;
  reason: string;
  created_at: string;
}

export interface VerificationApplication {
  track: OnboardingTrack;
  status: VerificationStatus;
  official_profile_url: string;
  evidence_urls: string[];
  evidence_notes: string;
  decision_reason: string;
  appeal_reason: string;
  appeal_evidence_urls: string[];
  appealed_at: string | null;
  submitted_at: string;
  updated_at: string;
  reviewed_at: string | null;
  status_history: VerificationStatusHistoryEntry[];
}

export interface VerificationState {
  email_verified: boolean;
  track: OnboardingTrack | null;
  application: VerificationApplication | null;
}

interface PendingPlaybackEvent {
  sermonId: number;
  sessionId: string;
  eventId: string;
  positionSeconds: number;
}

export class OnboardingValidationError extends Error {
  fieldErrors: Record<string, string>;
  constructor(message: string, fieldErrors: Record<string, string>) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

export interface UserProfileData {
  id: number | string;
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
  bio?: string;
  church_name?: string;
  ministry_name?: string;
  creator_type?: 'church' | 'artiste' | 'creator' | 'radio';
  praise_xp?: number;
  streak_days?: number;
  avatar_url?: string;
  role?: 'believer' | 'creator' | 'pastor' | 'artiste';
  onboarding_completed?: boolean;
  onboarding_track?: OnboardingTrack | null;
  email_verified?: boolean;
  badges?: FaithBadgeAward[];
}

export interface VideoStream {
  id: string;
  title: string;
  speakerOrArtist: string;
  churchOrMinistry: string;
  channelAvatar: string;
  subscribersCount: string;
  likesCount: string;
  category: 'Live Worship' | 'Sermon' | 'Choir Special' | 'Bible Study' | 'Gospel Music';
  isLive: boolean;
  isShort?: boolean;
  isOwner?: boolean;
  viewersCount?: number;
  viewsText?: string;
  duration?: string;
  mediaKind?: 'video' | 'audio';
  thumbnail: string;
  description: string;
  bibleVerse?: string;
  date: string;
  videoUrl?: string;
  streamUrl?: string;
  cropPosition?: string;
  commentCount?: number;
}

export interface AudioChapter {
  time: string;
  seconds: number;
  title: string;
  scriptureRef?: string;
}

export interface AudioTrack {
  id: string;
  title: string;
  artistOrPreacher: string;
  albumOrSeries: string;
  channelAvatar: string;
  category: 'Praise & Worship' | 'Audio Sermon' | '24/7 Gospel Radio' | 'Podcast' | 'Devotional';
  coverUrl: string;
  duration: string;
  isLiveRadio?: boolean;
  listenersCount?: number;
  lyricsOrNotes?: string;
  publishedDate?: string;
  episodeNumber?: number;
  seasonNumber?: number;
  chapters?: AudioChapter[];
  sermonOutline?: string[];
  scriptureVerses?: { reference: string; text: string }[];
  tags?: string[];
  downloadsCount?: string;
  rating?: number;
  audioUrl?: string;
}

export interface CreatorSermonApi {
  id: number;
  title: string;
  speaker: string;
  description: string;
  category: string;
  kind: 'video' | 'audio' | 'article';
  is_published: boolean;
  is_owner: boolean;
  created_at: string;
  published_at: string | null;
  scheduled_for: string | null;
  media_url: string;
  thumbnail_url: string;
}

export type LiveStreamScheduleType =
  | 'video'
  | 'video_stream'
  | 'audio_space'
  | 'live_broadcast'
  | 'prerecorded_premiere'
  | 'prayer_summit';

export interface ScheduledLiveStreamApi {
  id: number;
  title: string;
  description: string;
  host_name: string;
  speaker_name: string;
  channel_avatar: string;
  thumbnail_url: string;
  schedule_type: LiveStreamScheduleType;
  scripture_reference: string;
  schedule_timezone: string;
  scheduled_for: string;
  status: 'scheduled' | 'live' | 'ended';
  is_owner: boolean;
}

export type CreatorAnalyticsRange = '7d' | '28d' | '90d' | 'all';

export type NotificationBellMode = 'all' | 'personalized' | 'none';

export interface GospreadNotification {
  id: number;
  kind: 'live_started' | 'new_content' | 'event' | 'account' | 'daily_digest' | 'weekly_digest' | 'social_like' | 'comment' | 'prayer' | 'follow' | 'bookmark';
  title: string;
  body: string;
  link: string;
  is_read: boolean;
  created_at: string;
  church: string | null;
  actor: string | null;
}

export interface NotificationInboxApi {
  unread_count: number;
  notifications: GospreadNotification[];
}

export interface NotificationPreferenceApi {
  live_broadcast_alerts: boolean;
  daily_rhema_alerts: boolean;
  morning_reminder_time: string;
  prayer_update_alerts: boolean;
  social_activity_alerts: boolean;
  giving_receipt_emails: boolean;
  weekly_spiritual_digest: boolean;
}

// Machine-readable code the backend sends when the unfinished-upload limit is hit.
// Keep in sync with SERMON_UPLOAD_LIMIT_CODE in views.py.
export const UPLOAD_SESSION_LIMIT_CODE = 'upload_session_limit';

export function getApiErrorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

export interface PendingSermonUpload {
  upload_id: string;
  file_name: string;
  file_size: number;
  received_size: number;
  created_at: string;
}

export interface CreatorAnalyticsApi {
  range: CreatorAnalyticsRange;
  period_start: string | null;
  period_end: string;
  playback_tracking_enabled: boolean;
  content: {
    published_content_count: number;
    lifetime_playback_sessions: number | null;
    playback_sessions: number;
    unique_viewers: number;
    qualified_sessions: number;
    qualified_rate: number | null;
    watch_seconds: number | null;
    watch_hours: number | null;
    top_content: Array<{
      sermon_id: number;
      title: string;
      playback_sessions: number;
      unique_viewers: number;
      watch_hours: number | null;
    }>;
  };
  giving: {
    completed_donations: number;
    totals_by_currency: Array<{
      currency: string;
      amount: string;
      donations: number;
    }>;
  };
}

// Base API URL configuration from environment or direct default
export const DJANGO_API_BASE_URL = import.meta.env.VITE_DJANGO_API_URL || 'https://gospread-api.onrender.com/api/v1';

// Token Storage Keys
const JWT_ACCESS_KEY = 'gospread_django_jwt_access';
const JWT_REFRESH_KEY = 'gospread_django_jwt_refresh';
const CSRF_TOKEN_KEY = 'gospread_django_csrftoken';
const PUBLIC_READ_ENDPOINTS = new Set([
  '/audio-spaces/',
  '/churches/',
  '/discovery/config/',
  '/sermons/discover/',
  '/sermons/',
  '/streams/',
  '/shorts/',
  '/worship-songs/',
]);
const PUBLIC_AUTH_ENDPOINTS = new Set([
  '/auth/token/',
  '/auth/signup/',
  '/auth/login/',
  '/auth/register/',
  '/auth/logout/',
  '/auth/password-reset/',
  '/auth/password-reset/confirm/',
  '/auth/email/verify/',
]);

export interface DjangoApiError {
  detail?: string;
  code?: string;
  non_field_errors?: string[];
  [field: string]: any;
}

export interface DjangoAuthResponse {
  access: string;
  refresh: string;
  user: UserProfileData;
  email_verification_sent?: boolean;
}

export interface CommunityCommentApi {
  id: number;
  author_name: string;
  author_handle: string;
  author_avatar: string;
  author_role: string;
  content: string;
  created_at: string;
  amens_count: number;
  has_amened: boolean;
}

export interface CommunityPostApi {
  id: number;
  author_name: string;
  author_handle: string;
  author_avatar: string;
  author_role: string;
  author_church: string;
  category: 'testimony' | 'prayer' | 'reflection' | 'discussion';
  title: string;
  content: string;
  scripture_reference: string;
  scripture_text: string;
  image_url: string;
  audio_url: string;
  audio_snippet_title: string;
  audio_snippet_duration: string;
  created_at: string;
  amens_count: number;
  prayers_count: number;
  glory_count: number;
  shares_count: number;
  comments: CommunityCommentApi[];
  is_anonymous: boolean;
  has_amened: boolean;
  has_prayed: boolean;
  has_glory: boolean;
  has_bookmarked: boolean;
  tags: string[];
}

export interface ScriptureApi {
  id: number;
  reference: string;
  text: string;
  translation: string;
}

export interface PrayerRequestApi {
  id: number;
  author_name: string;
  church?: number;
  body: string;
  tag?: string;
  is_anonymous: boolean;
  is_public: boolean;
  prayed_count: number;
  comment_count: number;
  comments: Array<{
    id: number;
    author_name: string;
    body: string;
    created_at: string;
  }>;
  has_prayed: boolean;
  created_at: string;
}

export interface LiveChatMessageApi {
  id: number;
  stream_id: number;
  author_name: string;
  author_avatar: string;
  message: string;
  is_host: boolean;
  is_moderator: boolean;
  is_pinned: boolean;
  created_at: string;
}

export interface LiveViewerSessionApi {
  joined: boolean;
  viewer_count: number;
  session_id: string;
}

export interface AudioSpaceTokenResponse {
  server_url: string;
  participant_token: string;
  room_name: string;
  identity: string;
  role: 'host' | 'cohost' | 'speaker' | 'listener';
}

export interface AudioSpaceParticipantApi {
  identity: string;
  display_name: string;
  role: 'cohost' | 'speaker';
}

export interface ActiveAudioSpaceApi {
  room_name: string;
  title: string;
  topic: string;
  host_name: string;
  host_id: number;
  ministry_name: string;
  started_at: string;
}

export interface PayoutAccountApi {
  id: number;
  label: string;
  account_type: 'bank' | 'mobile_money';
  currency: string;
  account_holder: string;
  provider: string;
  account_number_masked: string;
  routing_or_swift: string;
  phone_number: string;
  is_primary: boolean;
}

export interface PayoutAccountInput {
  label: string;
  account_type: 'bank' | 'mobile_money';
  currency: string;
  account_holder: string;
  provider: string;
  account_number?: string;
  routing_or_swift?: string;
  phone_number?: string;
  is_primary?: boolean;
}

export interface DonationLedgerApi {
  id: number;
  church: number;
  church_name: string;
  fund_name: string;
  donor: number | null;
  donor_name: string;
  amount: string;
  currency: string;
  status: string;
  is_anonymous: boolean;
  created_at: string;
}

class DjangoApiClient {
  private baseUrl: string;
  private refreshInFlight: Promise<string | null> | null = null;
  private playbackQueueFlushInProgress = false;
  private readonly maxPendingPlaybackEvents = 100;

  constructor() {
    this.baseUrl = DJANGO_API_BASE_URL.replace(/\/$/, '');
  }

  public setBaseUrl(newUrl: string): void {
    this.baseUrl = newUrl.replace(/\/$/, '');
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public async createAudioSpaceToken(roomName: string, canPublish = false, metadata?: { title?: string; topic?: string; ministry_name?: string }): Promise<AudioSpaceTokenResponse> {
    let guestIdentity = '';
    if (typeof window !== 'undefined') {
      const storageKey = 'gospread_audio_guest_identity';
      guestIdentity = window.localStorage.getItem(storageKey) || '';
      if (!/^guest-[A-Za-z0-9_-]{8,64}$/.test(guestIdentity)) {
        guestIdentity = `guest-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
        window.localStorage.setItem(storageKey, guestIdentity);
      }
    }
    return this.request<AudioSpaceTokenResponse>('/audio-spaces/token/', {
      method: 'POST',
      body: JSON.stringify({ room_name: roomName, can_publish: canPublish, guest_identity: guestIdentity, ...metadata }),
    });
  }

  public async getActiveAudioSpaces(): Promise<ActiveAudioSpaceApi[]> {
    const response = await this.request<ActiveAudioSpaceApi[] | { results: ActiveAudioSpaceApi[] }>('/audio-spaces/');
    return Array.isArray(response) ? response : response.results || [];
  }

  public async endAudioSpace(roomName: string): Promise<void> {
    await this.request('/audio-spaces/end/', {
      method: 'POST',
      body: JSON.stringify({ room_name: roomName }),
    });
  }

  public async getAudioSpaceParticipants(roomName: string): Promise<AudioSpaceParticipantApi[]> {
    const response = await this.request<AudioSpaceParticipantApi[]>(
      `/audio-spaces/participants/?room_name=${encodeURIComponent(roomName)}`
    );
    return response;
  }

  public async setAudioSpaceParticipantRole(
    roomName: string,
    identity: string,
    role: 'speaker' | 'cohost' | 'listener' | 'remove',
    displayName = '',
  ): Promise<{ identity: string; display_name: string; role: AudioSpaceParticipantApi['role'] | 'listener' | 'removed' }> {
    return this.request<{ identity: string; display_name: string; role: AudioSpaceParticipantApi['role'] | 'listener' | 'removed' }>('/audio-spaces/participants/', {
      method: 'POST',
      body: JSON.stringify({
        room_name: roomName,
        identity,
        role,
        display_name: displayName,
      }),
    });
  }

  // Auth Token Management
  public getAccessToken(): string | null {
    const accessToken = localStorage.getItem(JWT_ACCESS_KEY);
    if (accessToken) return accessToken;

    try {
      const savedSession = JSON.parse(localStorage.getItem('gospread_user_session') || 'null');
      return typeof savedSession?.token === 'string' ? savedSession.token : null;
    } catch {
      return null;
    }
  }

  public getRefreshToken(): string | null {
    return localStorage.getItem(JWT_REFRESH_KEY);
  }

  public setTokens(access: string, refresh?: string): void {
    localStorage.setItem(JWT_ACCESS_KEY, access);
    if (refresh) {
      localStorage.setItem(JWT_REFRESH_KEY, refresh);
    }
  }

  public clearTokens(): void {
    localStorage.removeItem(JWT_ACCESS_KEY);
    localStorage.removeItem(JWT_REFRESH_KEY);
    localStorage.removeItem(CSRF_TOKEN_KEY);
  }

  public getCsrfToken(): string | null {
    const match = document.cookie.match(/csrftoken=([^;]+)/);
    if (match) return match[1];
    return localStorage.getItem(CSRF_TOKEN_KEY);
  }

  private refreshAccessToken(): Promise<string | null> {
    if (!this.refreshInFlight) {
      this.refreshInFlight = this.performTokenRefresh().finally(() => {
        this.refreshInFlight = null;
      });
    }
    return this.refreshInFlight;
  }

  private async performTokenRefresh(): Promise<string | null> {
    const refresh = this.getRefreshToken();
    if (!refresh) return null;

    const response = await fetch(`${this.baseUrl}/auth/token/refresh/`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    });
    if (!response.ok) {
      if (response.status >= 500) {
        throw new Error(`Token refresh failed on the server (${response.status}).`);
      }
      this.clearTokens();
      localStorage.removeItem('gospread_user_session');
      return null;
    }

    const data = await response.json() as { access?: string; refresh?: string };
    if (!data.access) {
      this.clearTokens();
      localStorage.removeItem('gospread_user_session');
      return null;
    }
    this.setTokens(data.access, data.refresh || refresh);
    return data.access;
  }

  // Core HTTP Fetcher connecting directly to DRF backend endpoints
  private async request<T>(endpoint: string, options: RequestInit = {}, anonymous = false): Promise<T> {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${this.baseUrl}${cleanEndpoint}`;
    const endpointPath = cleanEndpoint.split('?')[0];
    const token = anonymous ? null : this.getAccessToken();
    const csrfToken = this.getCsrfToken();
    const method = options.method?.toUpperCase() || 'GET';
    const isPublicRead = (
      PUBLIC_READ_ENDPOINTS.has(endpointPath) || endpointPath.startsWith('/profiles/')
    ) && ['GET', 'HEAD', 'OPTIONS'].includes(method);
    const isPublicAuth = PUBLIC_AUTH_ENDPOINTS.has(cleanEndpoint);

    const headers: Record<string, string> = {
      'Accept': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };
    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    if (token && !isPublicAuth) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    if (csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(options.method?.toUpperCase() || 'GET')) {
      headers['X-CSRFToken'] = csrfToken;
    }

    const controller = new AbortController();
    // Image uploads and cold-starting hosts need more than 10s.
    const timeoutId = setTimeout(() => controller.abort(), options.body instanceof FormData ? 90000 : 30000);

    try {
      let response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      const canRefresh = Boolean(token && this.getRefreshToken())
        && !cleanEndpoint.startsWith('/auth/token/refresh/')
        && !cleanEndpoint.startsWith('/auth/logout/')
        && !cleanEndpoint.startsWith('/auth/token/')
        && !cleanEndpoint.startsWith('/auth/login/');
      if (response.status === 401 && canRefresh) {
        const refreshedToken = await this.refreshAccessToken();
        if (refreshedToken) {
          response = await fetch(url, {
            ...options,
            headers: { ...headers, Authorization: `Bearer ${refreshedToken}` },
            signal: controller.signal,
          });
        }
      }

      // A stale JWT must not block public read endpoints. Retry once without
      // credentials; protected endpoints will still return their 401.
      if (response.status === 401 && ['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        if (!isPublicRead) this.clearTokens();
        const anonymousHeaders = { ...headers };
        delete anonymousHeaders.Authorization;
        response = await fetch(url, {
          ...options,
          headers: anonymousHeaders,
          signal: controller.signal,
        });
      }

      // Only clear session on 401 for authenticated non-auth endpoints.
      // Never clear on login/signup endpoints — their 401 means wrong password,
      // not an expired session, and the real error must surface to the user.
      const isAuthEndpoint = isPublicAuth
        || cleanEndpoint.startsWith('/auth/token/')
        || cleanEndpoint.startsWith('/auth/login/')
        || cleanEndpoint.startsWith('/auth/signup/')
        || cleanEndpoint.startsWith('/auth/register/');
      if (response.status === 401 && token && !['GET', 'HEAD', 'OPTIONS'].includes(method) && !isAuthEndpoint) {
        this.clearTokens();
        localStorage.removeItem('gospread_user_session');
        throw new Error('Your session has expired. Please sign in again.');
      }

      clearTimeout(timeoutId);

      if (response.status === 204) {
        return null as unknown as T;
      }

      if (!response.ok) {
        const errorData: DjangoApiError = await response.json().catch(() => ({ detail: response.statusText }));
        // Walk through common DRF error shapes to find the most useful message
        let errorMessage: string =
          errorData.detail ||
          errorData.non_field_errors?.[0] ||
          (Array.isArray(Object.values(errorData)[0])
            ? (Object.values(errorData)[0] as string[])[0]
            : Object.values(errorData)[0]) ||
          `API Error ${response.status}`;
        if (typeof errorMessage !== 'string') errorMessage = JSON.stringify(errorMessage);
        const apiError = new Error(errorMessage) as Error & { status: number; code?: string };
        apiError.status = response.status;
        if (typeof errorData.code === 'string') apiError.code = errorData.code;
        throw apiError;
      }

      return await response.json();
    } catch (err: any) {
      clearTimeout(timeoutId);
      throw err;
    }
  }

  // Health Check Endpoint
  public async checkDjangoHealth(overrideUrl?: string): Promise<{
    connected: boolean;
    baseUrl: string;
    latencyMs: number;
    message: string;
    version?: string;
  }> {
    const targetUrl = overrideUrl ? overrideUrl.replace(/\/$/, '') : this.baseUrl;
    const startTime = performance.now();
    try {
      // Try root router first (returns registered endpoints in DRF), then /health/
      let res = await fetch(`${targetUrl}/`, { method: 'GET', headers: { Accept: 'application/json' } }).catch(() => null);
      if (!res || !res.ok) {
        res = await fetch(`${targetUrl}/health/`, { method: 'GET', headers: { Accept: 'application/json' } }).catch(() => null);
      }

      const latencyMs = Math.round(performance.now() - startTime);
      if (res && (res.ok || res.status === 200)) {
        const data = await res.json().catch(() => ({ status: 'ok' }));
        return {
          connected: true,
          baseUrl: targetUrl,
          latencyMs,
          message: 'Connected to Django Backend API successfully (DRF Router Active)',
          version: data.version || 'Django 5.x / DRF 3.15 (Render)'
        };
      }
      return {
        connected: false,
        baseUrl: targetUrl,
        latencyMs,
        message: res ? `Django server responded with status HTTP ${res.status}` : 'No response received'
      };
    } catch (e: any) {
      return {
        connected: false,
        baseUrl: targetUrl,
        latencyMs: 0,
        message: `Unable to reach Django backend at ${targetUrl} (${e.message}).`
      };
    }
  }

  // === 1. AUTHENTICATION & USER PROFILE ===
  public async login(credentials: { email: string; password?: string }): Promise<DjangoAuthResponse> {
    const payload = {
      email: credentials.email.trim().toLowerCase(),
      password: credentials.password,
    };
    const res = await this.request<DjangoAuthResponse>('/auth/token/', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    if (res?.access) {
      this.setTokens(res.access, res.refresh);
    }
    return res;
  }

  public async register(payload: {
    email: string;
    password?: string;
    church_name?: string;
    name?: string;
    first_name?: string;
    last_name?: string;
    role?: string;
    church_id?: number;
  }): Promise<DjangoAuthResponse> {
    const referrer = getSavedReferrer();
    const res = await this.request<DjangoAuthResponse>('/auth/signup/', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        ...(referrer ? { referred_by: referrer.id } : {}),
        name: payload.name || `${payload.first_name || ''} ${payload.last_name || ''}`.trim() || payload.email.split('@')[0],
      })
    });

    if (res?.access) {
      this.setTokens(res.access, res.refresh);
    }
    return res;
  }

  public async requestPasswordReset(email: string): Promise<{ detail: string }> {
    return this.request<{ detail: string }>('/auth/password-reset/', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  public async confirmPasswordReset(payload: {
    uid: string;
    token: string;
    new_password: string;
  }): Promise<{ detail: string }> {
    return this.request<{ detail: string }>('/auth/password-reset/confirm/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async requestEmailVerification(): Promise<{ email_verified: boolean; detail: string }> {
    return this.request<{ email_verified: boolean; detail: string }>('/auth/email/verification/', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  public async confirmEmailVerification(uid: string, token: string): Promise<{ email_verified: boolean; detail: string }> {
    return this.request<{ email_verified: boolean; detail: string }>('/auth/email/verify/', {
      method: 'POST',
      body: JSON.stringify({ uid, token }),
    });
  }

  public async getMe(): Promise<UserProfileData> {
    return await this.request<UserProfileData>('/auth/me/');
  }

  public async getOnboardingQuestions(): Promise<Record<OnboardingTrack, OnboardingField[]>> {
    const data = await this.request<{ tracks: Record<OnboardingTrack, OnboardingField[]> }>('/onboarding/questions/');
    return data.tracks;
  }

  public async getOnboarding(): Promise<OnboardingState> {
    return this.request<OnboardingState>('/onboarding/');
  }

  public async getVerificationState(): Promise<VerificationState> {
    return this.request<VerificationState>('/verification/application/');
  }

  public async submitVerificationApplication(payload: {
    track: OnboardingTrack;
    official_profile_url: string;
    evidence_urls: string[];
    evidence_notes: string;
    authorization_confirmed: boolean;
    privacy_notice_acknowledged: boolean;
  }): Promise<VerificationApplication> {
    return this.request<VerificationApplication>('/verification/application/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async submitVerificationAppeal(payload: {
    reason: string;
    evidence_urls: string[];
  }): Promise<VerificationApplication> {
    return this.request<VerificationApplication>('/verification/application/appeal/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async submitOnboarding(track: OnboardingTrack, answers: OnboardingAnswers): Promise<OnboardingState> {
    try {
      return await this.request<OnboardingState>('/onboarding/', {
        method: 'POST',
        body: JSON.stringify({ track, answers }),
      });
    } catch (error) {
      // The request helper flattens DRF's {answers: {field: message}} into a JSON string.
      const message = error instanceof Error ? error.message : '';
      try {
        const parsed = JSON.parse(message);
        if (parsed && typeof parsed === 'object') {
          const fieldErrors: Record<string, string> = {};
          Object.entries(parsed).forEach(([key, value]) => {
            fieldErrors[key] = Array.isArray(value) ? String(value[0]) : String(value);
          });
          throw new OnboardingValidationError('Please fix the highlighted fields.', fieldErrors);
        }
      } catch (parseError) {
        if (parseError instanceof OnboardingValidationError) throw parseError;
      }
      throw error;
    }
  }

  public async updateMe(payload: {
    avatar?: File | null;
    avatar_url?: string;
    username?: string;
    first_name?: string;
    last_name?: string;
    bio?: string;
    role?: 'believer' | 'creator' | 'pastor' | 'artiste';
    church_name_update?: string;
  }): Promise<UserProfileData> {
    const form = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      form.append(key, value);
    });
    return await this.request<UserProfileData>('/auth/me/', { method: 'PATCH', body: form });
  }

  public async getPendingSermonUploads(): Promise<PendingSermonUpload[]> {
    return await this.request<PendingSermonUpload[]>('/sermons/uploads/');
  }

  public async discardPendingSermonUpload(uploadId: string): Promise<void> {
    await this.request<void>(`/sermons/uploads/${uploadId}/`, { method: 'DELETE' });
  }

  public async createSermon(
    payload: {
      title: string;
      speaker: string;
      description?: string;
      category?: string;
      kind?: 'video' | 'audio' | 'article';
      is_published?: boolean;
      scheduled_for?: string;
      tags?: string[];
      scripture_reference?: string;
      key_takeaways?: string[];
      visibility?: 'public' | 'unlisted' | 'private';
      audience?: 'all_ages' | 'made_for_kids';
      media_file: File;
      thumbnail_url?: string;
      // Set when resuming a specific unfinished upload chosen from the manage list.
      resume_upload_id?: string;
    },
    onProgress?: (percent: number, uploadedBytes: number, totalBytes: number) => void,
  ): Promise<Record<string, unknown>> {
    if (!this.getAccessToken()) {
      throw new Error('Your session is not connected to the Gospread API. Sign in again before uploading media.');
    }

    if (!onProgress) {
      return await this.createSermonMultipartLegacy(payload);
    }

    const { media_file: file, resume_upload_id: resumeUploadId, ...metadata } = payload;
    const fileIdentityKey = JSON.stringify({
      file_name: file.name,
      file_size: file.size,
      file_last_modified: file.lastModified,
      file_type: file.type,
    });
    const sampleSize = Math.min(file.size, 64 * 1024);
    const firstSample = new Uint8Array(await file.slice(0, sampleSize).arrayBuffer());
    const lastSample = new Uint8Array(await file.slice(file.size - sampleSize).arrayBuffer());
    const identityBytes = new TextEncoder().encode(fileIdentityKey);
    const fingerprintBytes = new Uint8Array(
      identityBytes.length + firstSample.length + lastSample.length,
    );
    fingerprintBytes.set(identityBytes);
    fingerprintBytes.set(firstSample, identityBytes.length);
    fingerprintBytes.set(lastSample, identityBytes.length + firstSample.length);
    const fileIdentityHash = await crypto.subtle.digest('SHA-256', fingerprintBytes);
    const legacyMetadataKey = JSON.stringify({
      file_name: file.name,
      file_size: file.size,
      file_last_modified: file.lastModified,
      metadata,
    });
    const legacyMetadataHash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(legacyMetadataKey),
    );
    const storageKey = `gospread_sermon_upload_${Array.from(
      new Uint8Array(fileIdentityHash),
      byte => byte.toString(16).padStart(2, '0'),
    ).join('')}`;
    const legacyStorageKey = `gospread_sermon_upload_${Array.from(
      new Uint8Array(legacyMetadataHash),
      byte => byte.toString(16).padStart(2, '0'),
    ).join('')}`;
    const storedUploadId = resumeUploadId
      || localStorage.getItem(storageKey)
      || sessionStorage.getItem(storageKey)
      || sessionStorage.getItem(legacyStorageKey);
    let uploadId = storedUploadId || crypto.randomUUID();
    localStorage.setItem(storageKey, uploadId);
    sessionStorage.removeItem(legacyStorageKey);

    const startSession = (id: string) => this.request<{
      offset: number;
      file_size: number;
      chunk_size: number;
      complete: boolean;
    }>('/sermons/uploads/', {
      method: 'POST',
      body: JSON.stringify({
        upload_id: id,
        file_name: file.name,
        file_size: file.size,
        metadata,
      }),
    });
    let session: Awaited<ReturnType<typeof startSession>>;
    try {
      session = await startSession(uploadId);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (!storedUploadId || !/not found|already associated with different file details/i.test(message)) {
        throw error;
      }
      uploadId = crypto.randomUUID();
      localStorage.setItem(storageKey, uploadId);
      session = await startSession(uploadId);
    }

    if (session.complete) {
      const sermon = await this.request<Record<string, unknown>>(
        `/sermons/uploads/${uploadId}/complete/`,
        { method: 'POST', body: '{}' },
      );
      localStorage.removeItem(storageKey);
      sessionStorage.removeItem(storageKey);
      sessionStorage.removeItem(legacyStorageKey);
      return sermon;
    }
    if (session.file_size !== file.size || session.offset > file.size) {
      throw new Error('The saved upload session does not match this file. Restart the upload.');
    }

    // Restore the server-confirmed progress immediately when resuming an upload.
    // This prevents the progress UI from appearing to jump back to zero.
    onProgress?.(
      file.size > 0
        ? Math.min(100, Math.round((session.offset / file.size) * 100))
        : 0,
      session.offset,
      file.size,
    );

    const sendChunk = (chunk: Blob, offset: number, token: string): Promise<void> =>
      new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', `${this.baseUrl}/sermons/uploads/${uploadId}/chunks/`);
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');
        xhr.setRequestHeader('Upload-Offset', String(offset));
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.upload.addEventListener('progress', event => {
          if (event.lengthComputable) {
            const loaded = offset + event.loaded;
            onProgress?.(Math.round((loaded / file.size) * 100), loaded, file.size);
          }
        });
        xhr.addEventListener('load', async () => {
          if (xhr.status === 401) {
            try {
              const refreshedToken = await this.refreshAccessToken();
              if (refreshedToken) {
                sendChunk(chunk, offset, refreshedToken).then(resolve, reject);
                return;
              }
              this.clearTokens();
              localStorage.removeItem('gospread_user_session');
              reject(new Error('Your session has expired. Please sign in again and retry the upload.'));
            } catch (error) {
              reject(error);
            }
            return;
          }
          if (xhr.status < 200 || xhr.status >= 300) {
            let message = `Upload chunk failed (HTTP ${xhr.status}).`;
            try {
              const body = JSON.parse(xhr.responseText);
              message = body.detail || Object.values(body)[0] || message;
              if (typeof message !== 'string') message = JSON.stringify(message);
            } catch {
              // Preserve the status-based error if the backend response is not JSON.
            }
            reject(new Error(message));
            return;
          }
          resolve();
        });
        xhr.addEventListener('error', () => reject(new Error('Network error — upload could not be completed.')));
        xhr.addEventListener('abort', () => reject(new Error('Upload was cancelled.')));
        xhr.send(chunk);
      });

    let offset = session.offset;
    while (offset < file.size) {
      const end = Math.min(offset + session.chunk_size, file.size);
      const token = this.getAccessToken();
      if (!token) throw new Error('You must be signed in to upload media.');
      await sendChunk(file.slice(offset, end), offset, token);
      offset = end;
      onProgress?.(Math.round((offset / file.size) * 100), offset, file.size);
    }

    const sermon = await this.request<Record<string, unknown>>(
      `/sermons/uploads/${uploadId}/complete/`,
      { method: 'POST', body: '{}' },
    );
    localStorage.removeItem(storageKey);
    sessionStorage.removeItem(storageKey);
    sessionStorage.removeItem(legacyStorageKey);
    onProgress?.(100, file.size, file.size);
    return sermon;
  }

  private async createSermonMultipartLegacy(
    payload: {
      title: string;
      speaker: string;
      description?: string;
      category?: string;
      kind?: 'video' | 'audio' | 'article';
      is_published?: boolean;
      scheduled_for?: string;
      tags?: string[];
      scripture_reference?: string;
      key_takeaways?: string[];
      visibility?: 'public' | 'unlisted' | 'private';
      audience?: 'all_ages' | 'made_for_kids';
      media_file: File;
      thumbnail_url?: string;
    },
    onProgress?: (percent: number, uploadedBytes: number, totalBytes: number) => void,
  ): Promise<any> {
    const formData = new FormData();
    formData.append('title', payload.title);
    formData.append('speaker', payload.speaker);
    formData.append('description', payload.description || '');
    formData.append('category', payload.category || 'Sermon');
    formData.append('kind', payload.kind || 'video');
    formData.append('is_published', String(payload.is_published ?? true));
    if (payload.scheduled_for) formData.append('scheduled_for', payload.scheduled_for);
    if (payload.tags) formData.append('tags', JSON.stringify(payload.tags));
    if (payload.scripture_reference) formData.append('scripture_reference', payload.scripture_reference);
    if (payload.key_takeaways) formData.append('key_takeaways', JSON.stringify(payload.key_takeaways));
    if (payload.visibility) formData.append('visibility', payload.visibility);
    if (payload.audience) formData.append('audience', payload.audience);
    formData.append('media_file', payload.media_file);

    // Handle thumbnail: send as a file when it's a data URI, otherwise as a URL string
    if (payload.thumbnail_url) {
      if (payload.thumbnail_url.startsWith('data:')) {
        // Convert data URI → Blob → File so the backend stores it properly
        const [header, base64] = payload.thumbnail_url.split(',');
        const mimeMatch = header.match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const ext = mime.split('/')[1] || 'jpg';
        const thumbFile = new File([bytes], `thumbnail.${ext}`, { type: mime });
        formData.append('thumbnail_file', thumbFile);
      } else {
        formData.append('thumbnail_url', payload.thumbnail_url);
      }
    }

    // Use XHR for real upload progress; fall back to fetch when no callback needed
    if (onProgress) {
      // Ensure we have a fresh token before starting — refresh if possible
      let token = this.getAccessToken();
      if (!token) {
        // No token at all — the user is not signed in
        throw new Error('You must be signed in to upload media.');
      }

      // If a refresh token exists, proactively refresh to avoid mid-upload expiry
      const refreshToken = this.getRefreshToken();
      if (refreshToken) {
        try {
          const refreshed = await this.refreshAccessToken();
          if (refreshed) token = refreshed;
        } catch {
          // Refresh failed; proceed with existing token and let the 401 handler below deal with it
        }
      }

      const sendXhr = (authToken: string): Promise<any> =>
        new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', `${this.baseUrl}/sermons/`);
          xhr.setRequestHeader('Accept', 'application/json');
          xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
          xhr.upload.addEventListener('progress', (event) => {
            if (event.lengthComputable) {
              onProgress(Math.round((event.loaded / event.total) * 100), event.loaded, event.total);
            }
          });
          xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              try { resolve(JSON.parse(xhr.responseText)); } catch { resolve({}); }
            } else {
              // Pass the status and raw response back so the caller can retry on 401
              const err = new Error(`HTTP_${xhr.status}`);
              (err as any).status = xhr.status;
              (err as any).responseText = xhr.responseText;
              reject(err);
            }
          });
          xhr.addEventListener('error', () => reject(new Error('Network error — upload could not be completed.')));
          xhr.addEventListener('abort', () => reject(new Error('Upload was cancelled.')));
          xhr.send(formData);
        });

      try {
        return await sendXhr(token);
      } catch (err: any) {
        // On 401, try once to refresh the token and retry the upload
        if (err?.status === 401) {
          const retryToken = await this.refreshAccessToken().catch(() => null);
          if (retryToken) {
            return await sendXhr(retryToken);
          }
          // Refresh failed — session is fully expired
          this.clearTokens();
          localStorage.removeItem('gospread_user_session');
          throw new Error('Your session has expired. Please sign in again and retry the upload.');
        }
        // Parse backend error message from non-401 failures
        let message = err?.message || 'Upload failed. Please try again.';
        if (err?.responseText) {
          try {
            const parsed = JSON.parse(err.responseText);
            message = parsed.detail || parsed.non_field_errors?.[0] || Object.values(parsed)[0] || message;
          } catch { /* ignore */ }
        }
        throw new Error(typeof message === 'string' ? message : JSON.stringify(message));
      }
    }

    return await this.request('/sermons/', { method: 'POST', body: formData });
  }

  public mapSermonToVideoStream(
    sermon: Record<string, unknown>,
    extras?: {
      bibleVerse?: string;
      channelAvatar?: string;
      speaker?: string;
      ministry?: string;
      category?: VideoStream['category'];
      titlePrefix?: string;
      viewsText?: string;
      dateLabel?: string;
    },
  ): VideoStream {
    const durationSec = Number(sermon.duration_seconds) || 0;
    const titleBase = String(sermon.title || 'Untitled');
    const title = extras?.titlePrefix ? `${extras.titlePrefix}${titleBase}` : titleBase;
    const category = extras?.category || (String(sermon.category || 'Sermon') as VideoStream['category']);

    return {
      id: String(sermon.id),
      title,
      speakerOrArtist: String(extras?.speaker || sermon.speaker || 'Pastor'),
      churchOrMinistry: String(extras?.ministry || sermon.church_name || ''),
      channelAvatar: extras?.channelAvatar || String(sermon.channel_avatar || ''),
      subscribersCount: 'Verified',
      likesCount: String(sermon.view_count ?? 0),
      category,
      isLive: false,
      mediaKind: sermon.kind === 'audio' ? 'audio' : 'video',
      viewersCount: Number(sermon.view_count) || 0,
      viewsText: extras?.viewsText ?? `${sermon.view_count ?? 0} views`,
      duration: durationSec
        ? `${Math.floor(durationSec / 60)}:${String(durationSec % 60).padStart(2, '0')}`
        : undefined,
      thumbnail: String(sermon.thumbnail_url || ''),
      description: String(sermon.description || ''),
      bibleVerse: extras?.bibleVerse,
      date: extras?.dateLabel || (sermon.published_at ? new Date(String(sermon.published_at)).toLocaleDateString() : 'Recent'),
      videoUrl: sermon.media_url ? String(sermon.media_url) : undefined,
      isOwner: Boolean(sermon.is_owner),
    };
  }

  public async logout(): Promise<void> {
    const refresh = this.getRefreshToken();
    this.clearTokens();
    try {
      localStorage.removeItem('gospread_user_session');
    } catch (e) {
      console.error(e);
    }

    if (refresh) {
      try {
        await this.request('/auth/logout/', {
          method: 'POST',
          body: JSON.stringify({ refresh })
        });
      } catch (e) {
        console.warn('[Django API] Logout notification error:', e);
      }
    }
  }

  // === 2. DAILY GRACE STREAK & PRAISE XP CHECKIN ===
  public async checkInDailyStreak(): Promise<{
    success: boolean;
    streak_days: number;
    praise_xp_earned: number;
    total_praise_xp: number;
    already_checked_in: boolean;
    message: string;
  }> {
    return await this.request<any>('/auth/streak/checkin/', {
      method: 'POST'
    });
  }

  // === 3. VIDEO STREAMS & SERMONS ===
  public async getVideos(
    category?: string,
    isLive?: boolean,
    search?: string,
    surface: 'home' | 'explore' | 'sermons' | 'following' = 'home',
    ownerOnly = false,
  ): Promise<VideoStream[]> {
    const params = new URLSearchParams();
    if (category && category !== 'all') params.append('category', category);
    if (search?.trim()) params.append('search', search.trim());
    params.append('surface', surface);
    if (ownerOnly) params.append('mine', 'true');

    const streamsPromise = this.request<any[] | { results: any[] }>(`/streams/${params.toString() ? `?${params.toString()}` : ''}`).catch(() => []);
    const sermonsPromise = this.request<any[] | { results: any[] }>(`/sermons/discover/?${params.toString()}`).catch((error) => {
      console.warn('[Django API] Discovery feed request failed:', error);
      return [];
    });

    const [streamsRes, sermonsRes] = await Promise.all([streamsPromise, sermonsPromise]);

    const streamsData = Array.isArray(streamsRes) ? streamsRes : (streamsRes?.results || []);
    const sermonsData = Array.isArray(sermonsRes) ? sermonsRes : (sermonsRes?.results || []);

    const videoList: VideoStream[] = [];

    // Map live streams
    for (const s of streamsData) {
      videoList.push({
        id: String(s.id),
        title: s.title,
        speakerOrArtist: s.speaker_name || s.host_name || s.church_name || 'Ministry Leader',
        churchOrMinistry: s.church_name || s.host_name || 'Gospread Creator',
        channelAvatar: s.channel_avatar || '',
        isOwner: Boolean(s.is_owner),
        subscribersCount: 'Live',
        likesCount: `${s.viewer_count || 0}`,
        category: 'Live Worship',
        isLive: s.status === 'live',
        viewersCount: s.viewer_count || 0,
        viewsText: s.status === 'live'
          ? `${s.viewer_count || 1} watching now`
          : s.status === 'scheduled'
            ? 'Upcoming broadcast'
            : 'Recorded Broadcast',
        thumbnail: s.thumbnail_url || 'https://images.unsplash.com/photo-1510511459019-5dda7724fd87?auto=format&fit=crop&w=1200&q=80',
        description: s.description || 'Live congregational worship and preaching.',
        date: s.scheduled_for
          ? new Intl.DateTimeFormat(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: s.schedule_timezone || undefined,
          }).format(new Date(s.scheduled_for))
          : 'Today',
        streamUrl: s.playback_url || s.recording_url,
      });
    }

    // Map sermons
    for (const s of sermonsData) {
      const durationSec: number = s.duration_seconds || 0;
      videoList.push({
        id: String(s.id),
        title: s.title,
        speakerOrArtist: s.speaker || s.church_name || 'Pastor',
        churchOrMinistry: s.church_name || 'Grace Ministry',
        channelAvatar: s.channel_avatar || '',
        subscribersCount: 'Verified',
        likesCount: `${s.view_count || 0}`,
        category: s.category || 'Sermon',
        isLive: false,
        isShort: false,
        viewersCount: s.view_count || 0,
        viewsText: `${s.view_count || 0} views`,
        duration: durationSec ? `${Math.floor(durationSec / 60)}:${String(durationSec % 60).padStart(2, '0')}` : '45:00',
        thumbnail: s.thumbnail_url || 'https://images.unsplash.com/photo-1438232992991-995b7058bbb3?auto=format&fit=crop&w=800&q=80',
        description: s.description || '',
        date: s.published_at ? new Date(s.published_at).toLocaleDateString() : 'Recent',
        videoUrl: s.media_url,
        isOwner: Boolean(s.is_owner),
      });
    }

    let finalVideos = videoList;

    if (category && category.toLowerCase() !== 'all') {
      const cat = category.toLowerCase();
      if (cat === 'live') {
        finalVideos = finalVideos.filter(v => v.isLive);
      } else if (cat === 'sermons' || cat === 'sermon') {
        finalVideos = finalVideos.filter(v => v.category.toLowerCase().includes('sermon'));
      } else if (cat === 'worship') {
        finalVideos = finalVideos.filter(v => 
          v.category.toLowerCase().includes('worship') || 
          v.category.toLowerCase().includes('choir') || 
          v.category.toLowerCase().includes('music')
        );
      } else {
        finalVideos = finalVideos.filter(v => v.category.toLowerCase().includes(cat));
      }
    }

    if (isLive !== undefined) {
      finalVideos = finalVideos.filter(v => v.isLive === isLive);
    }

    if (search?.trim()) {
      const q = search.toLowerCase().trim();
      finalVideos = finalVideos.filter(v => 
        v.title.toLowerCase().includes(q) || 
        v.speakerOrArtist.toLowerCase().includes(q) || 
        v.churchOrMinistry.toLowerCase().includes(q)
      );
    }

    if (finalVideos.length > 0) {
      return finalVideos;
    }

    return [];
  }

  public async getDiscoveryConfig(): Promise<{
    config_version: string;
    algorithm_enabled: boolean;
    events_enabled: boolean;
    playback_analytics_enabled: boolean;
  }> {
    return this.request<{
      config_version: string;
      algorithm_enabled: boolean;
      events_enabled: boolean;
      playback_analytics_enabled: boolean;
    }>('/discovery/config/');
  }

  public async getLiveStreams(category?: string): Promise<VideoStream[]> {
    return this.getVideos(category, true);
  }

  public async getLiveStreamChat(streamId: string | number): Promise<LiveChatMessageApi[]> {
    const response = await this.request<{ results?: LiveChatMessageApi[]; count?: number; }>(`/streams/${encodeURIComponent(String(streamId))}/chat/`);
    return Array.isArray(response) ? response : (response.results || []);
  }

  public async postLiveStreamChat(streamId: string | number, message: string): Promise<LiveChatMessageApi> {
    return this.request<LiveChatMessageApi>(`/streams/${encodeURIComponent(String(streamId))}/chat/`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  }

  public async joinLiveStream(streamId: string | number, sessionId: string): Promise<LiveViewerSessionApi> {
    return this.request<LiveViewerSessionApi>(`/streams/${encodeURIComponent(String(streamId))}/join/`, {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    });
  }

  public async leaveLiveStream(streamId: string | number, sessionId: string): Promise<{ viewer_count: number; left: boolean }> {
    return this.request<{ viewer_count: number; left: boolean }>(`/streams/${encodeURIComponent(String(streamId))}/leave/`, {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    });
  }

  public async createLiveStream(stream: {
    title: string;
    description?: string;
    thumbnail_url?: string;
    quality_label?: string;
  }): Promise<{
    id: number;
    playback_url: string;
    ingest_endpoint: string;
    stream_key: string;
  }> {
    const startedAt = new Date().toISOString();
    return this.request('/streams/start/', {
      method: 'POST',
      body: JSON.stringify({
        ...stream,
        stream_type: 'video',
        status: 'live',
        scheduled_for: startedAt,
        started_at: startedAt,
      }),
    });
  }

  public async getCreatorScheduledStreams(): Promise<ScheduledLiveStreamApi[]> {
    const response = await this.request<ScheduledLiveStreamApi[] | { results: ScheduledLiveStreamApi[] }>(
      '/streams/?status=scheduled&mine=true',
    );
    const streams = Array.isArray(response) ? response : response.results;
    return streams.filter(stream => stream.is_owner);
  }

  public async createScheduledLiveStream(schedule: {
    title: string;
    description: string;
    scheduled_for: string;
    schedule_type: LiveStreamScheduleType;
    speaker_name: string;
    scripture_reference: string;
    schedule_timezone: string;
    thumbnail_file?: File;
  }): Promise<ScheduledLiveStreamApi> {
    if (schedule.thumbnail_file) {
      const formData = new FormData();
      Object.entries(schedule).forEach(([key, value]) => {
        if (key !== 'thumbnail_file' && value !== undefined && value !== null) {
          formData.append(key, String(value));
        }
      });
      formData.append('thumbnail_file', schedule.thumbnail_file);
      return this.request<ScheduledLiveStreamApi>('/streams/schedule/', {
        method: 'POST',
        body: formData,
      });
    }
    return this.request<ScheduledLiveStreamApi>('/streams/schedule/', {
      method: 'POST',
      body: JSON.stringify(schedule),
    });
  }

  public async rescheduleLiveStream(
    streamId: number | string,
    schedule: Partial<Pick<
      ScheduledLiveStreamApi,
      'title' | 'description' | 'scheduled_for' | 'schedule_type' | 'scripture_reference' | 'schedule_timezone'
      | 'speaker_name'
    >> & { thumbnail_file?: File },
  ): Promise<ScheduledLiveStreamApi> {
    if (schedule.thumbnail_file) {
      const formData = new FormData();
      Object.entries(schedule).forEach(([key, value]) => {
        if (key !== 'thumbnail_file' && value !== undefined && value !== null) {
          formData.append(key, String(value));
        }
      });
      formData.append('thumbnail_file', schedule.thumbnail_file);
      return this.request<ScheduledLiveStreamApi>(
        `/streams/${encodeURIComponent(String(streamId))}/reschedule/`,
        { method: 'PATCH', body: formData },
      );
    }
    return this.request<ScheduledLiveStreamApi>(
      `/streams/${encodeURIComponent(String(streamId))}/reschedule/`,
      { method: 'PATCH', body: JSON.stringify(schedule) },
    );
  }

  public async deleteLiveStream(streamId: number | string): Promise<void> {
    await this.request(`/streams/${encodeURIComponent(String(streamId))}/`, { method: 'DELETE' });
  }

  public async endLiveStream(streamId: string): Promise<void> {
    await this.request(`/streams/${encodeURIComponent(streamId)}/end/`, {
      method: 'POST',
    });
  }

  public async syncLiveStream(streamId: string | number): Promise<{ active: boolean; status: string }> {
    return this.request(`/streams/${encodeURIComponent(String(streamId))}/sync/`, {
      method: 'POST',
    });
  }

  public async updateLiveStreamPlayback(streamId: string, playbackUrl: string): Promise<void> {
    await this.request(`/streams/${encodeURIComponent(streamId)}/`, {
      method: 'PATCH',
      body: JSON.stringify({ playback_url: playbackUrl }),
    });
  }

  public async deleteSermon(id: string): Promise<void> {
    await this.request(`/sermons/${encodeURIComponent(id)}/`, { method: 'DELETE' });
  }

  public async unscheduleSermon(id: string | number): Promise<CreatorSermonApi> {
    return this.request<CreatorSermonApi>(`/sermons/${encodeURIComponent(String(id))}/`, {
      method: 'PATCH',
      body: JSON.stringify({ scheduled_for: null }),
    });
  }

  public async getCreatorSermons(kind?: CreatorSermonApi['kind']): Promise<CreatorSermonApi[]> {
    const params = new URLSearchParams();
    params.set('mine', 'true');
    if (kind) params.set('kind', kind);
    const query = params.toString();
    const response = await this.request<CreatorSermonApi[] | { results: CreatorSermonApi[] }>(
      `/sermons/${query ? `?${query}` : ''}`,
    );
    return Array.isArray(response) ? response : response.results;
  }

  public async getCreatorAnalytics(range: CreatorAnalyticsRange): Promise<CreatorAnalyticsApi> {
    const params = new URLSearchParams({ range });
    return this.request<CreatorAnalyticsApi>(`/analytics/?${params.toString()}`);
  }

  public async publishSermon(id: string | number): Promise<CreatorSermonApi> {
    return this.request<CreatorSermonApi>(`/sermons/${encodeURIComponent(String(id))}/`, {
      method: 'PATCH',
      body: JSON.stringify({ is_published: true, visibility: 'public' }),
    });
  }

  public async createShort(
    payload: { caption: string; speaker: string; duration_seconds: number; crop_x?: number; crop_y?: number; tags?: string[]; video_file: File; thumbnail_file?: Blob | null },
    onProgress?: (percent: number) => void,
  ): Promise<{ id: number }> {
    const formData = new FormData();
    const title = payload.caption.trim().slice(0, 140) || payload.video_file.name.replace(/\.[^/.]+$/, '');
    formData.append('title', title);
    formData.append('speaker', payload.speaker);
    formData.append('caption', payload.caption.trim().slice(0, 280));
    formData.append('duration_seconds', String(Math.max(1, Math.ceil(payload.duration_seconds))));
    formData.append('crop_x', String(payload.crop_x ?? 0.5));
    formData.append('crop_y', String(payload.crop_y ?? 0.5));
    formData.append('is_published', 'true');
    if (payload.tags && payload.tags.length > 0) {
      formData.append('tags', JSON.stringify(payload.tags));
    }
    formData.append('video_file', payload.video_file);
    if (payload.thumbnail_file) formData.append('thumbnail_file', payload.thumbnail_file, 'thumbnail.jpg');

    const send = (authToken: string) =>
      new Promise<{ id: number }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${this.baseUrl}/shorts/`);
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
        xhr.upload.addEventListener('progress', (event) => {
          if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
        });
        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try { resolve(JSON.parse(xhr.responseText)); } catch { resolve({ id: 0 }); }
            return;
          }
          const err: any = new Error(`HTTP_${xhr.status}`);
          err.status = xhr.status;
          try {
            const body = JSON.parse(xhr.responseText);
            console.error('Gospel Nugget upload rejected:', body);
            err.message = Object.entries(body)
              .map(([field, msg]) => (field === 'detail' || field === 'non_field_errors' ? '' : `${field}: `) + String(Array.isArray(msg) ? msg.join(' ') : msg))
              .join(' · ') || err.message;
          } catch { /* keep generic message */ }
          reject(err);
        });
        xhr.addEventListener('error', () => reject(new Error('Network error — upload could not be completed.')));
        xhr.send(formData);
      });

    const token = this.getAccessToken();
    if (!token) throw new Error('You must be signed in to post a Gospel Nugget.');
    try {
      return await send(token);
    } catch (err: any) {
      if (err?.status !== 401) throw err;
      const retryToken = await this.refreshAccessToken().catch(() => null);
      if (!retryToken) throw new Error('Your session expired. Please sign in again.');
      return send(retryToken);
    }
  }

  public async deleteShort(id: string): Promise<void> {
    await this.request(`/shorts/${encodeURIComponent(id.replace(/^short-/, ''))}/`, { method: 'DELETE' });
  }

  public async getShorts(ordering: 'newest' | 'trending' | 'popular' = 'newest', ownerOnly = false): Promise<VideoStream[]> {
    const orderingParam = ordering === 'trending' ? '-view_count' : ordering === 'popular' ? '-like_count' : '-created_at';
    try {
      const ownerParam = ownerOnly ? '&mine=true' : '';
      const res = await this.request<any[] | { results: any[] }>(`/shorts/?ordering=${orderingParam}${ownerParam}`).catch(() => []);
      const items = Array.isArray(res) ? res : (res?.results || []);
      if (items.length > 0) {
        return items.map((short: any) => ({
          id: `short-${short.id}`,
          title: short.title,
          speakerOrArtist: short.speaker || short.church_name || 'Ministry Leader',
          churchOrMinistry: short.church_name || 'Gospread Ministry',
          channelAvatar: short.channel_avatar || '',
          subscribersCount: 'Verified',
          likesCount: String(short.like_count || '0'),
          category: (['Live Worship', 'Sermon', 'Choir Special', 'Bible Study', 'Gospel Music'].includes(short.category)
            ? short.category
            : 'Sermon') as VideoStream['category'],
          isLive: false,
          isShort: true,
          viewersCount: short.view_count ?? short.views_count ?? 0,
          viewsText: `${short.view_count ?? short.views_count ?? 0} views`,
          duration: short.duration_seconds ? `${Math.floor(short.duration_seconds / 60)}:${String(short.duration_seconds % 60).padStart(2, '0')}` : '0:45',
          thumbnail: short.thumbnail_url || '',
          description: short.caption || '',
          date: short.created_at ? new Date(short.created_at).toLocaleDateString() : 'Today',
          videoUrl: short.video_url,
          cropPosition: `${Math.round((Number(short.crop_x ?? 0.5)) * 100)}% ${Math.round((Number(short.crop_y ?? 0.5)) * 100)}%`,
          isOwner: Boolean(short.is_owner),
          commentCount: Number(short.comment_count ?? short.comments_count ?? 0),
          // tags stored as JSON array string or native array from backend
          tags: Array.isArray(short.tags) ? short.tags : [],
        }));
      }
    } catch {
      // fall through
    }
    return [];
  }

  // === 4. AUDIO & PODCASTS ===
  public async getAudioTracks(category?: string): Promise<AudioTrack[]> {
    const params = new URLSearchParams();
    if (category && category !== 'all') params.append('category', category);

    const songEndpoint = `/worship-songs/${params.toString() ? `?${params.toString()}` : ''}`;
    const sermonParams = new URLSearchParams({
      kind: 'audio',
      public_only: 'true',
    });
    if (category && category !== 'all') sermonParams.append('category', category);
    const fetchPublicAudioSermons = async () => {
      const sermons: any[] = [];
      let page = 1;
      let hasNextPage = true;
      while (hasNextPage) {
        const pageParams = new URLSearchParams(sermonParams);
        pageParams.set('page', String(page));
        const response = await this.request<any[] | { results: any[]; next: string | null }>(
          `/sermons/?${pageParams.toString()}`,
        );
        if (Array.isArray(response)) {
          sermons.push(...response);
          break;
        }
        sermons.push(...(response.results || []));
        hasNextPage = Boolean(response.next);
        page += 1;
      }
      return sermons;
    };
    const [songsResponse, sermonsResponse] = await Promise.all([
      this.request<any[] | { results: any[] }>(songEndpoint).catch(() => []),
      fetchPublicAudioSermons().catch(error => {
        console.warn('[Django API] Public audio catalog request failed:', error);
        return [];
      }),
    ]);
    const songs = Array.isArray(songsResponse) ? songsResponse : (songsResponse?.results || []);
    const sermons = sermonsResponse;

    const songTracks: AudioTrack[] = songs.map((song: any) => ({
      id: String(song.id),
      title: song.title,
      artistOrPreacher: song.author || song.church_name || 'Worship Leader',
      albumOrSeries: song.church_name || 'Worship Collection',
      channelAvatar: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=120&q=80',
      category: 'Praise & Worship',
      coverUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=800&q=80',
      duration: '4:30',
      lyricsOrNotes: song.slides?.map((s: any) => s.text).join('\n\n') || '',
      publishedDate: song.created_at ? new Date(song.created_at).toLocaleDateString() : 'Recent',
    }));
    const sermonTracks: AudioTrack[] = sermons.map((sermon: any) => ({
      id: `sermon-audio-${sermon.id}`,
      title: sermon.title,
      artistOrPreacher: sermon.speaker || sermon.church_name || 'Creator',
      albumOrSeries: sermon.church_name || 'Audio Sermons',
      channelAvatar: sermon.channel_avatar || '',
      category: sermon.category === '24/7 Gospel Radio'
        ? '24/7 Gospel Radio'
        : sermon.category || 'Audio Sermon',
      coverUrl: sermon.thumbnail_url || '',
      duration: sermon.duration_seconds
        ? `${Math.floor(sermon.duration_seconds / 60)}:${String(sermon.duration_seconds % 60).padStart(2, '0')}`
        : '',
      lyricsOrNotes: sermon.description || '',
      publishedDate: sermon.published_at ? new Date(sermon.published_at).toLocaleDateString() : 'Recent',
      audioUrl: sermon.media_url,
    }));
    const availableTracks = [...sermonTracks, ...songTracks];
    const categoryFilter = category?.toLowerCase().trim();
    return categoryFilter && categoryFilter !== 'all'
      ? availableTracks.filter(track => track.category.toLowerCase().includes(categoryFilter))
      : availableTracks;
  }

  // === 5. CHURCH DIRECTORY & REGISTRATION ===
  public async toggleChurchFollow(slug: string): Promise<{ following: boolean; bell_mode: NotificationBellMode }> {
    return await this.request<{ following: boolean; bell_mode: NotificationBellMode }>(`/churches/${encodeURIComponent(slug)}/follow/`, {
      method: 'POST',
    });
  }

  public async setChurchNotificationPreference(
    slug: string,
    bellMode: NotificationBellMode,
  ): Promise<{ following: boolean; bell_mode: NotificationBellMode }> {
    return await this.request<{ following: boolean; bell_mode: NotificationBellMode }>(
      `/churches/${encodeURIComponent(slug)}/notification-preference/`,
      {
        method: 'PATCH',
        body: JSON.stringify({ bell_mode: bellMode }),
      },
    );
  }

  public async getNotifications(): Promise<NotificationInboxApi> {
    return await this.request<NotificationInboxApi>('/notifications/');
  }

  public async getNotificationPreferences(): Promise<NotificationPreferenceApi> {
    return await this.request<NotificationPreferenceApi>('/notifications/preferences/');
  }

  public async updateNotificationPreferences(
    preferences: Partial<NotificationPreferenceApi>,
  ): Promise<NotificationPreferenceApi> {
    return await this.request<NotificationPreferenceApi>('/notifications/preferences/', {
      method: 'PATCH',
      body: JSON.stringify(preferences),
    });
  }

  public async markNotificationRead(notificationId: number): Promise<{ ok: boolean }> {
    return await this.request<{ ok: boolean }>(`/notifications/${notificationId}/read/`, {
      method: 'POST',
    });
  }

  public async markAllNotificationsRead(): Promise<{ ok: boolean }> {
    return await this.request<{ ok: boolean }>('/notifications/read-all/', {
      method: 'POST',
    });
  }

  public async streamNotifications(
    onInbox: (inbox: NotificationInboxApi) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    let token = this.getAccessToken();
    if (!token) throw new Error('Authentication required.');

    const openStream = async (authToken: string) => fetch(
      `${this.baseUrl}/notifications/stream/`,
      {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${authToken}`,
        },
        signal,
      },
    );

    let response = await openStream(token);
    if (response.status === 401) {
      const refreshedToken = await this.refreshAccessToken();
      if (!refreshedToken) throw new Error('Your session has expired.');
      token = refreshedToken;
      response = await openStream(token);
    }
    if (!response.ok || !response.body) {
      throw new Error(`Notification stream failed with HTTP ${response.status}.`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop() || '';
      for (const event of events) {
        const dataLine = event
          .split('\n')
          .find(line => line.startsWith('data: '));
        if (!dataLine) continue;
        try {
          onInbox(JSON.parse(dataLine.slice(6)) as NotificationInboxApi);
        } catch (error) {
          console.warn('Could not parse notification stream update:', error);
        }
      }
    }
  }

  public async getChurchLocations(query?: string): Promise<ChurchLocation[]> {
    const params = new URLSearchParams();
    if (query) params.append('search', query);

    const endpoint = `/churches/${params.toString() ? `?${params.toString()}` : ''}`;
    const res = await this.request<any[] | { results: any[] }>(endpoint).catch(() => []);
    const list = Array.isArray(res) ? res : (res?.results || []);

    if (list.length > 0) {
      return list.map((c: any) => ({
        id: String(c.id),
        name: c.name,
        slug: c.slug,
        address: c.location || 'Sanctuary Campus',
        cityState: c.location || 'Global Fellowship',
        distance: 'Available Online',
        serviceTimes: c.schedule?.[0]?.starts_at ? new Date(c.schedule[0].starts_at).toLocaleString() : 'Sundays 9:00 AM & 11:30 AM',
        leadPastor: c.head_pastor?.name || c.owner_name || 'Pastor',
        phone: c.phone || '',
        email: c.email || '',
        website: c.website || '',
        googleMapsUrl: c.location ? `https://maps.google.com/?q=${encodeURIComponent(c.location)}` : undefined,
        verified: Boolean(c.verified),
        avatar: c.logo_url || 'https://images.unsplash.com/photo-1548625361-188f58b6fa24?auto=format&fit=crop&w=120&q=80',
        coverImage: c.cover_image_url || 'https://images.unsplash.com/photo-1510511459019-5dda7724fd87?auto=format&fit=crop&w=1200&q=80',
        category: c.denomination || c.ministry_focus || 'Sanctuary Worship Center',
        weeklyScheduleCount: c.schedule?.length || 2,
      }));
    }

    return [];
  }

  public async registerMinistry(ministryData: {
    name: string;
    description?: string;
    location?: string;
    denomination?: string;
    ministry_focus?: string;
    phone?: string;
    email?: string;
    website?: string;
  }): Promise<{ id: number; name: string; slug: string }> {
    return await this.request<any>('/churches/', {
      method: 'POST',
      body: JSON.stringify(ministryData)
    });
  }

  // === 6. SUBMIT DONATION / TITHE VIA DJANGO PAYMENT GATEWAY ===
  public async submitDonation(donation: {
    amount: number;
    currency?: string;
    ministryName?: string;
    churchId?: number;
    fundType?: string;
    fundId?: number;
    isRecurring?: boolean;
    paymentMethod?: string;
    donorName?: string;
    donorEmail?: string;
    prayerNote?: string;
  }): Promise<{ success: boolean; transactionId: string; receiptUrl: string; message: string }> {
    const res = await this.request<any>('/donations/checkout/', {
      method: 'POST',
      body: JSON.stringify({
        amount: donation.amount,
        currency: donation.currency || 'UGX',
        church: donation.churchId,
        fund: donation.fundId,
        fund_name: donation.fundType || 'General Kingdom Fund',
        donor_name: donation.donorName || 'Anonymous Giver',
        donor_email: donation.donorEmail || '',
        frequency: donation.isRecurring ? 'monthly' : 'one_time',
        provider: donation.paymentMethod === 'mtn_momo' ? 'mtn_momo' : donation.paymentMethod === 'airtel_money' ? 'airtel_money' : 'card',
        return_url: window.location.href,
      })
    });

    const gatewayReference = res?.gateway_reference || `REF-${Date.now()}`;
    return {
      success: true,
      transactionId: gatewayReference,
      receiptUrl: res?.checkout_url || '',
      message: 'Donation registered successfully in Django backend.'
    };
  }

  // === PAYOUT ACCOUNTS & GIVING LEDGER ===
  public async getPayoutAccounts(): Promise<PayoutAccountApi[]> {
    const res = await this.request<PayoutAccountApi[] | { results: PayoutAccountApi[] }>('/payout-accounts/');
    return Array.isArray(res) ? res : (res?.results || []);
  }

  public async savePayoutAccount(payload: PayoutAccountInput, id?: number): Promise<PayoutAccountApi> {
    return this.request<PayoutAccountApi>(id ? `/payout-accounts/${id}/` : '/payout-accounts/', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async deletePayoutAccount(id: number): Promise<void> {
    await this.request<unknown>(`/payout-accounts/${id}/`, { method: 'DELETE' });
  }

  public async getGivingLedger(): Promise<DonationLedgerApi[]> {
    const res = await this.request<DonationLedgerApi[] | { results: DonationLedgerApi[] }>('/donations/?ordering=-created_at');
    return Array.isArray(res) ? res : (res?.results || []);
  }

  // === 7. PRAYER REQUESTS & ALTAR INTERCESSION ===
  public async getPrayerRequests(search?: string): Promise<PrayerRequestApi[]> {
    const params = new URLSearchParams();
    if (search?.trim()) params.append('search', search.trim());
    const endpoint = `/prayers/${params.toString() ? `?${params.toString()}` : ''}`;
    const res = await this.request<PrayerRequestApi[] | { results: PrayerRequestApi[] }>(endpoint).catch(() => []);
    return Array.isArray(res) ? res : (res?.results || []);
  }

  public async submitPrayerRequest(prayerData: {
    body: string;
    tag?: string;
    is_anonymous?: boolean;
  }): Promise<PrayerRequestApi> {
    return await this.request<PrayerRequestApi>('/prayers/', {
      method: 'POST',
      body: JSON.stringify(prayerData)
    });
  }

  public async togglePrayer(prayerId: number | string): Promise<{ prayed: boolean; prayed_count: number }> {
    return await this.request<{ prayed: boolean; prayed_count: number }>(`/prayers/${prayerId}/pray/`, {
      method: 'POST'
    });
  }

  public async addPrayerComment(prayerId: number | string, body: string): Promise<any> {
    return await this.request(`/prayers/${prayerId}/comment/`, {
      method: 'POST',
      body: JSON.stringify({ body })
    });
  }

  public async getDirectory(): Promise<DirectoryEntryApi[]> {
    const res = await this.request<DirectoryEntryApi[]>('/directory/').catch(() => []);
    return Array.isArray(res) ? res : [];
  }

  public async getPublicUserProfile(username: string): Promise<PublicUserProfile> {
    return this.request<PublicUserProfile>(`/profiles/${encodeURIComponent(username)}/`);
  }

  // === 8. FELLOWSHIP & VOICES COMMUNITY ===
  public async getCommunityPosts(category?: string, search?: string): Promise<CommunityPostApi[]> {
    const params = new URLSearchParams();
    if (category && category !== 'all') params.append('category', category);
    if (search?.trim()) params.append('search', search.trim());
    const endpoint = `/community/posts/${params.toString() ? `?${params.toString()}` : ''}`;
    const res = await this.request<CommunityPostApi[] | { results: CommunityPostApi[] }>(endpoint).catch(() => []);
    return Array.isArray(res) ? res : (res?.results || []);
  }

  public async createCommunityPost(payload: {
    category: CommunityPostApi['category'];
    title?: string;
    content: string;
    scripture_reference?: string;
    scripture_text?: string;
    image_url?: string;
    audio_url?: string;
    audio_snippet_title?: string;
    audio_snippet_duration?: string;
    tags?: string[];
    is_anonymous?: boolean;
    image?: File | null;
  }): Promise<CommunityPostApi> {
    const { image, ...fields } = payload;
    if (image) {
      const form = new FormData();
      Object.entries(fields).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return;
        form.append(key, key === 'tags' ? JSON.stringify(value) : String(value));
      });
      form.append('image', image);
      return await this.request<CommunityPostApi>('/community/posts/', { method: 'POST', body: form });
    }
    return await this.request<CommunityPostApi>('/community/posts/', {
      method: 'POST',
      body: JSON.stringify(fields),
    });
  }

  public async toggleCommunityPost(postId: string | number, action: 'amen' | 'pray' | 'glory' | 'bookmark'): Promise<any> {
    return await this.request(`/community/posts/${postId}/${action}/`, { method: 'POST' });
  }

  public async addCommunityComment(postId: string | number, content: string): Promise<CommunityCommentApi> {
    return await this.request<CommunityCommentApi>(`/community/posts/${postId}/comment/`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  }

  public async submitFeedback(payload: {
    category: 'bug' | 'suggestion' | 'other';
    message: string;
    contact_email?: string;
    page_path?: string;
  }): Promise<void> {
    await this.request('/feedback/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // === 9. SCRIPTURES & SAVED SERMONS ===
  public async getRandomScripture(exclude?: string): Promise<ScriptureApi> {
    const params = new URLSearchParams();
    if (exclude) params.append('exclude', exclude);
    const endpoint = `/scriptures/random/${params.toString() ? `?${params.toString()}` : ''}`;
    return await this.request<ScriptureApi>(endpoint);
  }

  public async getSavedSermons(): Promise<any[]> {
    const res = await this.request<any[] | { results: any[] }>('/saved/').catch(() => []);
    return Array.isArray(res) ? res : (res?.results || []);
  }

  public async saveSermon(sermonId: number | string): Promise<{ saved: boolean }> {
    return await this.request<{ saved: boolean }>(`/sermons/${sermonId}/save/`, {
      method: 'POST'
    });
  }

  public async getWatchProgress(): Promise<any[]> {
    const res = await this.request<any[] | { results: any[] }>('/progress/').catch(() => []);
    return Array.isArray(res) ? res : (res?.results || []);
  }

  public async updateWatchProgress(sermonId: number | string, positionSeconds: number, completed: boolean = false): Promise<any> {
    return await this.request('/progress/', {
      method: 'POST',
      body: JSON.stringify({
        sermon: sermonId,
        position_seconds: positionSeconds,
        completed
      })
    });
  }

  public async submitPlaybackHeartbeat(
    sermonId: number,
    sessionId: string,
    eventId: string,
    positionSeconds: number,
  ): Promise<{ accepted: boolean; duplicate: boolean; qualified_watch_seconds?: number; qualified_view?: boolean }> {
    return await this.request(`/sermons/${sermonId}/heartbeat/`, {
      method: 'POST',
      body: JSON.stringify({
        session_id: sessionId,
        event_id: eventId,
        position_seconds: positionSeconds,
      }),
    });
  }

  private playbackQueueKey(userId: string | number): string {
    return `gospread_playback_events_${encodeURIComponent(String(userId))}`;
  }

  private readPlaybackQueue(key: string): PendingPlaybackEvent[] {
    const stored = localStorage.getItem(key);
    if (!stored) return [];

    let parsed: unknown;
    try {
      parsed = JSON.parse(stored);
    } catch (error) {
      console.error('Playback event queue contains invalid JSON:', error);
      throw new Error('Saved playback events could not be read.');
    }

    if (
      !Array.isArray(parsed)
      || parsed.some((event) => (
        !event
        || !Number.isInteger(event.sermonId)
        || typeof event.sessionId !== 'string'
        || typeof event.eventId !== 'string'
        || !Number.isInteger(event.positionSeconds)
      ))
    ) {
      throw new Error('Saved playback events have an invalid format.');
    }
    return parsed as PendingPlaybackEvent[];
  }

  public async queuePlaybackHeartbeat(
    userId: string | number,
    sermonId: number,
    sessionId: string,
    eventId: string,
    positionSeconds: number,
  ): Promise<void> {
    const key = this.playbackQueueKey(userId);
    const queue = this.readPlaybackQueue(key);
    if (queue.length >= this.maxPendingPlaybackEvents) {
      throw new Error('Playback event queue is full; saved events were kept for retry.');
    }
    queue.push({ sermonId, sessionId, eventId, positionSeconds });
    localStorage.setItem(key, JSON.stringify(queue));
    await this.flushPlaybackEvents(userId);
  }

  public async flushPlaybackEvents(userId: string | number): Promise<void> {
    if (this.playbackQueueFlushInProgress || !navigator.onLine || !this.getAccessToken()) return;

    this.playbackQueueFlushInProgress = true;
    const key = this.playbackQueueKey(userId);
    try {
      const queue = this.readPlaybackQueue(key);
      while (queue.length > 0 && navigator.onLine) {
        const event = queue[0];
        try {
          await this.submitPlaybackHeartbeat(
            event.sermonId,
            event.sessionId,
            event.eventId,
            event.positionSeconds,
          );
        } catch (error) {
          const status = (error as Error & { status?: number }).status;
          if (status && status >= 400 && status < 500 && status !== 401 && status !== 429) {
            console.warn('Dropping permanently rejected playback event:', error);
            queue.shift();
            localStorage.setItem(key, JSON.stringify(queue));
            continue;
          }
          console.warn('Playback event delivery paused; queued events will be retried:', error);
          return;
        }

        queue.shift();
        localStorage.setItem(key, JSON.stringify(queue));
      }
    } finally {
      this.playbackQueueFlushInProgress = false;
    }
  }
}

export const djangoApi = new DjangoApiClient();