import React, { useEffect, useState } from 'react';
import GivingPayoutsPanel from './GivingPayoutsPanel';
import {
  BarChart3,
  Film,
  Video,
  Calendar,
  Compass,
  MessageSquare,
  DollarSign,
  Settings,
  Plus,
  RadioTower,
  Play,
  Eye,
  Heart,
  Clock,
  CheckCircle2,
  AlertCircle,
  MoreVertical,
  ExternalLink,
  Share2,
  Copy,
  Users,
  Sparkles,
  TrendingUp,
  Download,
  Filter,
  Search,
  Check,
  ShieldCheck,
  Building2,
  Globe,
  Radio,
  Sliders,
  Send,
  Pin,
  Lock,
  Globe2,
  ArrowRight,
  Zap,
  Activity,
  Bell,
  RefreshCw,
  Key,
  ChevronDown,
  CheckCheck,
  Landmark,
  Trash2,
  Loader2,
  Mic,
  Music
} from 'lucide-react';
import { motion } from 'motion/react';
import { UserSession } from './AuthModal';
import { ChurchLocation, SocialLink } from '../data/gospelData';
import { RecordedStreamData } from './LiveRecordingVODModal';
import {
  djangoApi,
  type CreatorAnalyticsApi,
  type CreatorAnalyticsRange,
  type ScheduledLiveStreamApi,
} from '../services/djangoApi';
import { useStudioNavigation } from './creatorStudioState';

interface KingdomStudioSectionsProps {
  currentUser?: UserSession;
  creatorAnalytics: CreatorAnalyticsApi | null;
  analyticsLoading: boolean;
  analyticsError: string | null;
  analyticsTimeRange: CreatorAnalyticsRange;
  onAnalyticsTimeRangeChange: (range: CreatorAnalyticsRange) => void;
  onRetryAnalytics: () => void;
  ministryName: string;
  ownerName: string;
  avatarUrl: string;
  payoutAccounts: Array<{ id: string; label: string; type: string; currency: string; bankOrProvider: string; isPrimary: boolean }>;
  payoutLoadError?: string | null;
  onRetryPayoutLoad?: () => void;
  churchCampuses: ChurchLocation[];
  socialRows: SocialLink[];
  prayerRequests: Array<{ id: string; name: string; request: string; time: string; status: 'Prayed' | 'Pending'; prayedCount: number }>;
  onPrayForRequest: (id: string) => void;
  onAddPrayerRequest: (request: string) => void;
  onTriggerUpload: () => void;
  onTriggerAudioUpload?: () => void;
  onTriggerShort: () => void;
  onTriggerGoLive: () => void;
  onTriggerAudioSpace?: () => void;
  onEnterLiveControlRoom: () => void;
  onTriggerSchedule: (schedule?: ScheduledLiveStreamApi) => void;
  scheduleRefreshKey: number;
  onInspectRecordingVOD: (recording: RecordedStreamData) => void;
  onMediaDeleted?: (id: string) => void;
  theme?: 'light' | 'dark';
}

export default function KingdomStudioSections({
  currentUser,
  creatorAnalytics,
  analyticsLoading,
  analyticsError,
  analyticsTimeRange,
  onAnalyticsTimeRangeChange,
  onRetryAnalytics,
  ministryName,
  ownerName,
  avatarUrl,
  payoutAccounts,
  payoutLoadError,
  onRetryPayoutLoad,
  churchCampuses,
  socialRows,
  prayerRequests,
  onPrayForRequest,
  onAddPrayerRequest,
  onTriggerUpload,
  onTriggerAudioUpload,
  onTriggerShort,
  onTriggerGoLive,
  onTriggerAudioSpace,
  onEnterLiveControlRoom,
  onTriggerSchedule,
  scheduleRefreshKey,
  onInspectRecordingVOD,
  onMediaDeleted,
  theme = 'dark'
}: KingdomStudioSectionsProps) {
  const isLight = theme === 'light';
  const { state: navigation, dispatch: dispatchNavigation } = useStudioNavigation();
  const { studioNavTab, contentSubTab, liveSubTab, communitySubTab } = navigation;
  const setContentSubTab = (value: typeof contentSubTab) =>
    dispatchNavigation({ type: 'set-content-subtab', value });
  const setLiveSubTab = (value: typeof liveSubTab) =>
    dispatchNavigation({ type: 'set-live-subtab', value });
  const setCommunitySubTab = (value: typeof communitySubTab) =>
    dispatchNavigation({ type: 'set-community-subtab', value });
  const formatAnalyticsMetric = (value: number | null | undefined) => {
    if (analyticsLoading) return '...';
    if (analyticsError) return 'Unavailable';
    if (!currentUser?.isLoggedIn) return 'Sign in';
    return value == null ? '--' : value.toLocaleString();
  };
  const formatPlaybackMetric = (value: number | null | undefined) => {
    if (analyticsLoading) return '...';
    if (analyticsError) return 'Unavailable';
    if (!currentUser?.isLoggedIn) return 'Sign in';
    if (!creatorAnalytics?.playback_tracking_enabled) return 'Not tracked';
    return value == null ? '--' : value.toLocaleString();
  };
  const formatWatchHours = () => {
    if (analyticsLoading) return '...';
    if (analyticsError) return 'Unavailable';
    if (!currentUser?.isLoggedIn) return 'Sign in';
    if (!creatorAnalytics?.playback_tracking_enabled) return 'Not tracked';
    return `${(creatorAnalytics.content.watch_hours ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} hrs`;
  };
  const formatDonationTotals = () => {
    if (analyticsLoading) return '...';
    if (analyticsError) return 'Unavailable';
    if (!currentUser?.isLoggedIn) return 'Sign in';
    const totals = creatorAnalytics?.giving.totals_by_currency ?? [];
    return totals.length
      ? totals.map(item => `${item.currency} ${Number(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join(' · ')
      : 'No completed gifts';
  };

  const [sampleVideos, setSampleVideos] = useState<any[]>([]);
  const [sampleShorts, setSampleShorts] = useState<any[]>([]);
  const [sampleDrafts, setSampleDrafts] = useState<any[]>([]);
  const [sampleScheduled, setSampleScheduled] = useState<any[]>([]);
  const [sampleLiveRecordings] = useState<RecordedStreamData[]>([]);
  const [sampleComments, setSampleComments] = useState<any[]>([]);
  const [isContentLoading, setIsContentLoading] = useState(true);
  const [contentLoadError, setContentLoadError] = useState<string | null>(null);
  const [contentLoadAttempt, setContentLoadAttempt] = useState(0);
  const [publishingDraftId, setPublishingDraftId] = useState<string | null>(null);
  const [draftError, setDraftError] = useState('');
  const [draftNotice, setDraftNotice] = useState('');

  useEffect(() => {
    let active = true;
    setIsContentLoading(true);
    setContentLoadError(null);
    setSampleVideos([]);
    setSampleShorts([]);
    setSampleScheduled([]);
    setSampleComments([]);
    const loadStudioContent = async () => {
      const [videos, shorts, scheduledStreams, posts, sermons] = await Promise.all([
        djangoApi.getVideos(undefined, undefined, undefined, 'home', true),
        djangoApi.getShorts('newest', true),
        currentUser?.isLoggedIn
          ? djangoApi.getCreatorScheduledStreams()
          : Promise.resolve([]),
        djangoApi.getCommunityPosts(),
        currentUser?.isLoggedIn
          ? djangoApi.getCreatorSermons()
          : Promise.resolve([]),
      ]);
      if (!active) return;

      setSampleVideos(videos.filter(video => video.isOwner).map(video => ({
        ...video,
        ...{
          speakerOrArtist: currentUser?.fullName || currentUser?.username || '',
          churchOrMinistry: currentUser?.ministryName || currentUser?.churchName || '',
          channelAvatar: currentUser?.avatarUrl || currentUser?.avatar || '',
        },
        visibility: 'Public',
        views: video.viewsText || '0',
        likes: video.likesCount || '0',
        comments: '0',
        scripture: video.bibleVerse || '',
      })));
      setSampleShorts(shorts.filter(short => short.isOwner).map(short => ({
        ...short,
        ...{
          speakerOrArtist: currentUser?.fullName || currentUser?.username || '',
          churchOrMinistry: currentUser?.ministryName || currentUser?.churchName || '',
          channelAvatar: currentUser?.avatarUrl || currentUser?.avatar || '',
        },
        views: short.viewsText || '0',
        likes: short.likesCount || '0',
        shares: '0',
      })));
      const scheduledMedia = sermons.filter(
        sermon => sermon.is_owner && !sermon.is_published && Boolean(sermon.scheduled_for),
      );
      setSampleScheduled([
        ...scheduledStreams.map(stream => ({
          id: String(stream.id),
          kind: 'stream',
          title: stream.title,
          thumbnail: stream.thumbnail_url || '',
          date: new Intl.DateTimeFormat(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: stream.schedule_timezone,
          }).format(new Date(stream.scheduled_for)),
          status: 'Scheduled broadcast',
          isOwner: stream.is_owner,
          schedule: stream,
        })),
        ...scheduledMedia.map(sermon => ({
          id: String(sermon.id),
          kind: 'sermon',
          title: sermon.title,
          thumbnail: sermon.thumbnail_url || '',
          date: sermon.scheduled_for
            ? new Date(sermon.scheduled_for).toLocaleString()
            : '',
          status: `Scheduled ${sermon.kind === 'audio' ? 'audio' : 'video'}`,
          isOwner: sermon.is_owner,
          mediaKind: sermon.kind,
        })),
      ]);
      setSampleComments(posts.flatMap(post => post.comments.map(comment => ({
        id: String(comment.id),
        user: comment.author_name,
        avatar: comment.author_avatar,
        videoTitle: post.title,
        comment: comment.content,
        time: new Date(comment.created_at).toLocaleDateString(),
        likes: comment.amens_count,
        replied: false,
        replyText: '',
      }))));
      setSampleDrafts(sermons
        .filter(sermon => sermon.is_owner && !sermon.is_published && !sermon.scheduled_for)
        .map(sermon => ({
          id: String(sermon.id),
          title: sermon.title,
          size: sermon.kind === 'audio' ? 'Audio recording' : 'Video',
          lastEdited: new Date(sermon.created_at).toLocaleDateString(),
          status: 'Private draft',
        })));
      setIsContentLoading(false);
    };
    loadStudioContent().catch((error: unknown) => {
      if (active) {
        setSampleVideos([]);
        setSampleShorts([]);
        setSampleScheduled([]);
        setSampleComments([]);
        setSampleDrafts([]);
        setIsContentLoading(false);
        setContentLoadError(
          error instanceof Error
            ? `Studio content could not be loaded: ${error.message}`
            : 'Studio content could not be loaded. Check your connection and try again.',
        );
      }
    });
    return () => { active = false; };
  }, [contentLoadAttempt, scheduleRefreshKey,
    currentUser?.id,
    currentUser?.isLoggedIn,
    currentUser?.token,
    currentUser?.username,
    currentUser?.fullName,
    currentUser?.churchName,
    currentUser?.ministryName,
    currentUser?.avatarUrl,
    currentUser?.avatar,
  ]);

  // Comments state
  const [commentReplyInput, setCommentReplyInput] = useState<{ [id: string]: string }>({});
  const [commentFilter, setCommentFilter] = useState<'all' | 'unreplied' | 'prayers'>('all');

  const [copiedKey, setCopiedKey] = useState(false);
  const handleCopyKey = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  // 🎛️ Interactive Filters & UX State
  const [contentSearchQuery, setContentSearchQuery] = useState('');
  const [contentCategoryFilter, setContentCategoryFilter] = useState<'all' | 'sermon' | 'worship' | 'podcast'>('all');
  const [activeEncoderTab, setActiveEncoderTab] = useState<'obs' | 'streamlabs' | 'vmix' | 'hardware'>('obs');
  const [revealStreamKey, setRevealStreamKey] = useState(false);
  const [givingFilter, setGivingFilter] = useState<'all' | 'tithes' | 'missions' | 'building'>('all');
  const [newPrayerInput, setNewPrayerInput] = useState('');
  const [isAddingPrayer, setIsAddingPrayer] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<{ kind: 'video' | 'short' | 'stream' | 'sermon'; id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      if (pendingDelete.kind === 'video') {
        await djangoApi.deleteSermon(pendingDelete.id);
        setSampleVideos(prev => prev.filter(v => v.id !== pendingDelete.id));
        setSampleScheduled(prev => prev.filter(v => v.id !== pendingDelete.id));
      } else if (pendingDelete.kind === 'stream') {
        await djangoApi.deleteLiveStream(pendingDelete.id);
        setSampleScheduled(prev => prev.filter(item => item.kind !== 'stream' || item.id !== pendingDelete.id));
      } else if (pendingDelete.kind === 'sermon') {
        await djangoApi.unscheduleSermon(pendingDelete.id);
        setSampleScheduled(prev => prev.filter(item => item.kind !== 'sermon' || item.id !== pendingDelete.id));
        setSampleDrafts(prev => [
          ...prev,
          { id: pendingDelete.id, title: pendingDelete.title, size: 'Scheduled media', lastEdited: 'Just now', status: 'Private draft' },
        ]);
      } else {
        await djangoApi.deleteShort(pendingDelete.id);
        setSampleShorts(prev => prev.filter(v => v.id !== pendingDelete.id));
      }
      if (pendingDelete.kind === 'video' || pendingDelete.kind === 'short') {
        onMediaDeleted?.(pendingDelete.id);
      }
      setPendingDelete(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete this item.');
    } finally {
      setIsDeleting(false);
    }
  };

  const publishDraft = async (id: string) => {
    const draft = sampleDrafts.find(item => item.id === id);
    if (!draft) return;
    setPublishingDraftId(id);
    setDraftError('');
    setDraftNotice('');
    try {
      await djangoApi.publishSermon(id);
      setSampleDrafts(current => current.filter(item => item.id !== id));
      setDraftNotice(`"${draft.title}" is now published to the public library.`);
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : 'Could not publish this draft. Try again.');
    } finally {
      setPublishingDraftId(null);
    }
  };

  // Filtered Content
  const filteredVideos = sampleVideos.filter(v => {
    const matchesSearch = !contentSearchQuery || 
      v.title.toLowerCase().includes(contentSearchQuery.toLowerCase()) || 
      (v.scripture && v.scripture.toLowerCase().includes(contentSearchQuery.toLowerCase()));
    const matchesCat = contentCategoryFilter === 'all' || 
      (contentCategoryFilter === 'worship' && v.title.toLowerCase().includes('worship')) ||
      (contentCategoryFilter === 'podcast' && v.title.toLowerCase().includes('podcast')) ||
      (contentCategoryFilter === 'sermon' && !v.title.toLowerCase().includes('worship') && !v.title.toLowerCase().includes('podcast'));
    return matchesSearch && matchesCat;
  });
  const creatorVideos = sampleVideos.filter(video => video.isOwner);
  const topContent = creatorAnalytics?.content.top_content ?? [];
  const maxTopContentSessions = Math.max(1, ...topContent.map(item => item.playback_sessions));
  const analyticsRanges: Array<{ id: CreatorAnalyticsRange; label: string }> = [
    { id: '7d', label: '7D' },
    { id: '28d', label: '28D' },
    { id: '90d', label: '90D' },
    { id: 'all', label: 'All-Time' },
  ];

  return (
    <div className="space-y-6">
      {contentLoadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-950/30 p-4 text-sm text-rose-200">
          <p>{contentLoadError}</p>
          <button
            type="button"
            onClick={() => setContentLoadAttempt(attempt => attempt + 1)}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-rose-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry loading
          </button>
        </div>
      )}
      {analyticsError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-950/30 p-4 text-sm text-rose-200">
          <p>{analyticsError}</p>
          <button
            type="button"
            onClick={onRetryAnalytics}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-rose-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry analytics
          </button>
        </div>
      )}
      {payoutLoadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-950/30 p-4 text-sm text-rose-200">
          <p>{payoutLoadError}</p>
          <button
            type="button"
            onClick={onRetryPayoutLoad}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-rose-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry loading
          </button>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          1. 📊 DASHBOARD VIEW
         ══════════════════════════════════════════════════════════ */}
      {studioNavTab === 'dashboard' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
          {/* Quick Metrics Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="p-4 sm:p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-1.5 shadow-lg">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold">Lifetime Playback Sessions</span>
                <Eye className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-white">{formatPlaybackMetric(creatorAnalytics?.content.lifetime_playback_sessions)}</p>
              <span className="text-[11px] text-slate-400">Across all recorded sessions on public sermons</span>
            </div>

            <div className="p-4 sm:p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-1.5 shadow-lg">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold">Sermon Watch Hours</span>
                <Compass className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-white">{formatWatchHours()}</p>
              <span className="text-[11px] text-slate-400">Accepted play time over {analyticsTimeRange}</span>
            </div>

            <div className="p-4 sm:p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-1.5 shadow-lg">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold">Unique Viewers</span>
                <Users className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-white">{formatPlaybackMetric(creatorAnalytics?.content.unique_viewers)}</p>
              <span className="text-[11px] text-slate-400">Signed-in viewers over {analyticsTimeRange}</span>
            </div>

            <div className="p-4 sm:p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-1.5 shadow-lg">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold">Completed Donations</span>
                <DollarSign className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-emerald-400">{formatDonationTotals()}</p>
              <span className="text-[10px] text-slate-400">Grouped by currency over {analyticsTimeRange}</span>
            </div>
          </div>

          {/* Real-time Broadcast Ingest Status & Quick Actions */}
          <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30 border border-amber-500/25 shadow-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <span>Cloud Broadcast Transcoder & RTMP Ingest</span>
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                Direct HLS packaging, real-time live chat moderation, and worldwide congregation prayer altar active.
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                onClick={onTriggerShort}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-black text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Create Short</span>
              </button>
              <button
                onClick={onTriggerUpload}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" />
                <span>Upload Video</span>
              </button>
              <button
                onClick={onEnterLiveControlRoom}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md shadow-red-600/20 transition cursor-pointer"
              >
                <RadioTower className="w-3.5 h-3.5" />
                <span>Live Control Room</span>
              </button>
              <button
                onClick={onTriggerSchedule}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Schedule Service</span>
              </button>
            </div>
          </div>

          {/* CREATOR CONTENT PERFORMANCE */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            
            {/* Latest Published Content */}
            <div className="p-5 sm:p-6 rounded-3xl bg-[#161616] border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-amber-400" />
                  <span>Latest Published Content</span>
                </h3>
                <span className="text-[11px] font-bold text-slate-300 bg-slate-800 px-2 py-0.5 rounded-full">
                  {creatorVideos.length} published
                </span>
              </div>

              {creatorVideos[0] ? (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-slate-900/80 p-3.5 rounded-2xl border border-slate-800/80">
                  <div className="relative shrink-0 w-full sm:w-44 aspect-video rounded-xl overflow-hidden bg-slate-950">
                    {creatorVideos[0].thumbnail && <img src={creatorVideos[0].thumbnail} alt={creatorVideos[0].title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />}
                    {creatorVideos[0].duration && <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">{creatorVideos[0].duration}</span>}
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <h4 className="text-xs sm:text-sm font-bold text-white line-clamp-2">{creatorVideos[0].title}</h4>
                    <p className="text-[11px] text-slate-400">Published {creatorVideos[0].date} • {creatorVideos[0].scripture || creatorVideos[0].category}</p>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-slate-400">No published content found for this creator.</div>
              )}

              <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                <span>Lifetime playback sessions: {formatPlaybackMetric(creatorAnalytics?.content.lifetime_playback_sessions)}</span>
                <button
                  onClick={() => {
                    setContentSubTab('videos');
                    // navigate to content
                  }}
                  className="text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <span>View All {creatorVideos.length} Videos</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Top Content by Real Playback Sessions */}
            <div className="p-5 sm:p-6 rounded-3xl bg-[#161616] border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-sky-400" />
                  <span>Top Content</span>
                </h3>
                <span className="text-xs text-slate-400">{analyticsTimeRange}</span>
              </div>

              {analyticsLoading ? (
                <p role="status" className="py-8 text-center text-xs text-slate-400">Loading playback data...</p>
              ) : analyticsError ? (
                <p className="py-8 text-center text-xs text-slate-400">Playback data is unavailable. Use Retry analytics above.</p>
              ) : creatorAnalytics && !creatorAnalytics.playback_tracking_enabled ? (
                <p className="py-8 text-center text-xs text-slate-400">Playback tracking is disabled for this deployment.</p>
              ) : topContent.length ? (
                <div className="space-y-4 pt-1">
                  {topContent.map(item => (
                    <div key={item.sermon_id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="truncate text-slate-300 font-medium">{item.title}</span>
                        <span className="shrink-0 font-mono font-bold text-white">{item.playback_sessions.toLocaleString()} plays</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full rounded-full bg-sky-500" style={{ width: `${(item.playback_sessions / maxTopContentSessions) * 100}%` }} />
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {formatAnalyticsMetric(item.unique_viewers)} unique viewers
                        {item.watch_hours === null ? '' : ` · ${item.watch_hours.toLocaleString(undefined, { maximumFractionDigits: 2 })} watch hours`}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 text-center text-xs text-slate-400">
                  No playback sessions were recorded in this period.
                </p>
              )}
            </div>

          </div>
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════════════
          2. 🎬 CONTENT MANAGEMENT VIEW (Videos, Shorts, Drafts, Scheduled)
         ══════════════════════════════════════════════════════════ */}
      {studioNavTab === 'content' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          
          {/* Top Controls: Sub-Tabs & Action Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-none">
              {[
                { id: 'videos', label: `Videos (${sampleVideos.length})`, icon: Film },
                { id: 'shorts', label: `Gospel Nuggets (${sampleShorts.length})`, icon: Video },
                { id: 'drafts', label: `Drafts (${sampleDrafts.length})`, icon: Clock },
                { id: 'scheduled', label: `Scheduled (${sampleScheduled.length})`, icon: Calendar }
              ].map(tab => {
                const TabIcon = tab.icon;
                const isActive = contentSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setContentSubTab(tab.id as any)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-black'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
              <button
                onClick={onTriggerShort}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-black text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Create Short</span>
              </button>
            <button
              onClick={onTriggerUpload}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Upload Video</span>
            </button>
            </div>
          </div>

          {/* Search & Category Filter Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#161616] p-3 rounded-2xl border border-slate-800">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search sermon title, scripture, or tag..."
                value={contentSearchQuery}
                onChange={(e) => setContentSearchQuery(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700/80 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
              {contentSearchQuery && (
                <button
                  onClick={() => setContentSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              {[
                { id: 'all', label: 'All' },
                { id: 'sermon', label: 'Sermons' },
                { id: 'worship', label: 'Worship' },
                { id: 'podcast', label: 'Podcasts' }
              ].map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setContentCategoryFilter(cat.id as any)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    contentCategoryFilter === cat.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {pendingDelete && (
            <div className="fixed inset-0 z-[300] bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true">
              <div className="w-full max-w-sm rounded-2xl bg-[#161616] border border-slate-700 p-5 space-y-4">
                <div className="space-y-1.5">
                  <h4 className="text-sm font-black text-white">
                    {pendingDelete.kind === 'sermon'
                      ? 'Remove this upload from the schedule?'
                      : pendingDelete.kind === 'stream'
                        ? 'Cancel this broadcast?'
                        : `Delete this ${pendingDelete.kind}?`}
                  </h4>
                  <p className="text-xs text-slate-400">
                    {pendingDelete.kind === 'sermon'
                      ? `"${pendingDelete.title}" will return to Drafts. Its uploaded media will be kept.`
                      : pendingDelete.kind === 'stream'
                        ? `"${pendingDelete.title}" will be removed from your upcoming broadcasts.`
                        : `"${pendingDelete.title}" and its uploaded files will be permanently removed, along with viewer watch progress and saves. This cannot be undone.`}
                  </p>
                  {deleteError && <p className="text-xs text-red-400 font-semibold">{deleteError}</p>}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setPendingDelete(null)}
                    disabled={isDeleting}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={confirmDelete}
                    disabled={isDeleting}
                    className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {isDeleting
                        ? 'Saving…'
                        : pendingDelete.kind === 'sermon'
                          ? 'Remove schedule'
                          : pendingDelete.kind === 'stream'
                            ? 'Cancel broadcast'
                            : 'Delete'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2.1: VIDEOS */}
          {contentSubTab === 'videos' && (
            <div className="space-y-3">
              {filteredVideos.length === 0 ? (
                <div className="p-8 text-center text-slate-400 bg-[#161616] rounded-2xl border border-slate-800">
                  <Film className="w-8 h-8 mx-auto text-slate-600 mb-2" />
                  <p className="text-sm font-bold text-white">No videos found matching "{contentSearchQuery}"</p>
                  <p className="text-xs mt-1">Try clearing your search query or uploading a new sermon.</p>
                </div>
              ) : (
                filteredVideos.map(vid => (
                  <div key={vid.id} className="p-4 rounded-2xl bg-[#161616] border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:border-slate-700 transition shadow-sm">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="relative shrink-0 w-28 h-18 rounded-xl overflow-hidden bg-slate-950">
                        <img
                          src={vid.thumbnail}
                          alt={vid.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-1 right-1 px-1 py-0.2 rounded bg-black/80 text-[9px] font-mono text-white">
                          {vid.duration}
                        </span>
                        <span className="absolute top-1 left-1 px-1.5 py-0.2 rounded bg-amber-500 text-slate-950 text-[8px] font-black uppercase">
                          4K UHD
                        </span>
                      </div>
                      <div className="min-w-0 space-y-1">
                        <h4 className="text-xs sm:text-sm font-bold text-white truncate">{vid.title}</h4>
                        <div className="flex items-center gap-2 text-[11px] text-slate-400 flex-wrap">
                          <span className="text-amber-400 font-semibold">{vid.scripture}</span>
                          <span>•</span>
                          <span>{vid.date}</span>
                        </div>
                        <div className="flex items-center gap-2 pt-0.5">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                            {vid.visibility}
                          </span>
                          <span className="text-[10px] text-slate-300 font-mono font-bold">{vid.views} views</span>
                          <span className="text-slate-600">•</span>
                          <span className="text-[10px] text-emerald-400 font-bold">{vid.likes} likes</span>
                          <span className="text-slate-600">•</span>
                          <span className="text-[10px] text-amber-400 font-bold">{vid.comments} Amens</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <button 
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        title="View Analytics"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-amber-400" />
                        <span>Analytics</span>
                      </button>
                      <button 
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                        title="Edit Sermon Details"
                      >
                        <Sliders className="w-4 h-4" />
                      </button>
                      {vid.isOwner && !vid.isLive && (
                        <button
                          onClick={() => { setDeleteError(''); setPendingDelete({ kind: 'video', id: vid.id, title: vid.title }); }}
                          className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 transition cursor-pointer"
                          title="Delete video"
                          aria-label={`Delete ${vid.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 2.2: SHORTS */}
          {contentSubTab === 'shorts' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {sampleShorts.map(short => (
                <div key={short.id} className="p-3.5 rounded-2xl bg-[#161616] border border-slate-800 space-y-3 shadow-sm hover:border-slate-700 transition">
                  <div className="relative aspect-[9/16] max-h-68 rounded-xl overflow-hidden bg-slate-950">
                    <img
                      src={short.thumbnail}
                      alt={short.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                      {short.duration}
                    </span>
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-red-600 text-white text-[9px] font-black uppercase">
                      Nugget
                    </span>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white line-clamp-2">{short.title}</h4>
                    <p className="text-[10px] text-slate-400 mt-1">{short.views} views • {short.likes} likes</p>
                  </div>
                  {short.isOwner && (
                    <button
                      onClick={() => { setDeleteError(''); setPendingDelete({ kind: 'short', id: short.id, title: short.title }); }}
                      className="w-full px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* TAB 2.3: DRAFTS */}
          {contentSubTab === 'drafts' && (
            <div className="space-y-3">
              {draftError && <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-300">{draftError}</p>}
              {draftNotice && <p role="status" className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-300">{draftNotice}</p>}
              {isContentLoading && (
                <p role="status" className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-[#161616] p-5 text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading drafts...
                </p>
              )}
              {!isContentLoading && !contentLoadError && sampleDrafts.length === 0 && (
                <p className="rounded-2xl border border-slate-800 bg-[#161616] p-5 text-center text-xs text-slate-400">
                  No private drafts yet. Record an Audio Space and save it here for review.
                </p>
              )}
              {sampleDrafts.map(draft => (
                <div key={draft.id} className="p-4 rounded-2xl bg-[#161616] border border-slate-800 flex items-center justify-between shadow-sm">
                  <div className="space-y-1">
                    <h4 className="text-xs sm:text-sm font-bold text-white">{draft.title}</h4>
                    <p className="text-[11px] text-slate-400">{draft.size} • Last edited {draft.lastEdited}</p>
                    <span className="inline-block px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                      {draft.status}
                    </span>
                  </div>
                  <button
                    onClick={() => publishDraft(draft.id)}
                    disabled={publishingDraftId !== null}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition cursor-pointer flex items-center gap-1.5 disabled:cursor-wait disabled:opacity-60"
                  >
                    {publishingDraftId === draft.id
                      ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : <CheckCheck className="w-3.5 h-3.5" />}
                    <span>{publishingDraftId === draft.id ? 'Publishing...' : 'Publish'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* TAB 2.4: SCHEDULED */}
          {contentSubTab === 'scheduled' && (
            <div className="space-y-3">
              {!isContentLoading && sampleScheduled.length === 0 && (
                <p className="rounded-2xl border border-slate-800 bg-[#161616] p-5 text-center text-xs text-slate-400">
                  No scheduled uploads or broadcasts.
                </p>
              )}
              {sampleScheduled.map(sch => (
                <div key={sch.id} className="p-4 rounded-2xl bg-[#161616] border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <img
                      src={sch.thumbnail}
                      alt={sch.title}
                      referrerPolicy="no-referrer"
                      className="w-20 h-14 rounded-xl object-cover shrink-0"
                    />
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-white">{sch.title}</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">{sch.date}</p>
                      <span className="text-[10px] text-blue-400 font-bold">{sch.status}</span>
                    </div>
                  </div>
                  {sch.kind === 'stream' ? (
                    <button
                      onClick={() => onTriggerSchedule(sch.schedule as ScheduledLiveStreamApi)}
                      className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
                    >
                      Edit Broadcast
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setDeleteError('');
                        setPendingDelete({ kind: 'sermon', id: sch.id, title: sch.title });
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
                    >
                      Remove Schedule
                    </button>
                  )}
                  {sch.isOwner && sch.kind === 'stream' && (
                    <button
                      onClick={() => {
                        setDeleteError('');
                        setPendingDelete({ kind: 'stream', id: sch.id, title: sch.title });
                      }}
                      className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 transition cursor-pointer"
                      title="Cancel scheduled broadcast"
                      aria-label={`Cancel ${sch.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════════════
          3. 🔴 LIVE HUB (Go Live, Live Streams, Live Recordings)
         ══════════════════════════════════════════════════════════ */}
      {studioNavTab === 'live_hub' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          {/* Sub-Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
            {[
              { id: 'go_live', label: 'Go Live Setup', icon: RadioTower },
              { id: 'streams', label: 'Live Streams History', icon: Video },
              { id: 'recordings', label: `Live Recordings (${sampleLiveRecordings.length})`, icon: Play }
            ].map(tab => {
              const TabIcon = tab.icon;
              const isActive = liveSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setLiveSubTab(tab.id as any)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-red-600 text-white font-black shadow-md shadow-red-600/20'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <TabIcon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 3.1: GO LIVE SETUP */}
          {liveSubTab === 'go_live' && (
            <div className="bg-[#161616] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-6">
              
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
                    <h3 className="text-base font-black text-white">Live Broadcasting Ingest & Control</h3>
                  </div>
                  <p className="text-xs text-slate-400">
                    Broadcast Sunday service, healing crusade, or prayer altar using OBS Studio, vMix, or hardware encoders.
                  </p>
                </div>

                <div className="flex items-center gap-2.5 self-end sm:self-auto">
                  <button
                    onClick={onTriggerGoLive}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
                  >
                    Encoder Wizard
                  </button>
                  <button
                    onClick={onEnterLiveControlRoom}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-black text-xs flex items-center gap-2 shadow-lg shadow-red-600/25 transition cursor-pointer"
                  >
                    <RadioTower className="w-4 h-4" />
                    <span>Launch Live Control Room</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* RTMP Credentials Panel */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Primary Server URL */}
                <div className="p-4 rounded-2xl bg-[#0f0f0f] border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-amber-400" />
                      Primary RTMP Server
                    </span>
                    <span className="text-[10px] text-emerald-400 font-bold">Awaiting signal</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-amber-400">
                    <span className="truncate">rtmps://live.gospread.com/live</span>
                    <button
                      onClick={() => handleCopyKey('rtmps://live.gospread.com/live')}
                      className="p-1 text-slate-400 hover:text-white transition cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Stream Key */}
                <div className="p-4 rounded-2xl bg-[#0f0f0f] border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-amber-400" />
                      Stream Key (Keep Private)
                    </span>
                    <button
                      onClick={() => setRevealStreamKey(!revealStreamKey)}
                      className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer font-semibold"
                    >
                      <span>{revealStreamKey ? 'Hide' : 'Reveal'}</span>
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-amber-400">
                    <span className="truncate">{revealStreamKey ? 'live_gc_9921_sacred_altar_key' : '••••••••••••••••••••••••'}</span>
                    <button
                      onClick={() => handleCopyKey('live_gc_9921_sacred_altar_key')}
                      className="p-1 text-slate-400 hover:text-white transition cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

              </div>

              {/* Encoder Quick Guide Tabs */}
              <div className="p-4 rounded-2xl bg-[#0f0f0f] border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">Supported Production Software:</span>
                  <div className="flex items-center gap-1 text-xs">
                    {['obs', 'streamlabs', 'vmix', 'hardware'].map(t => (
                      <button
                        key={t}
                        onClick={() => setActiveEncoderTab(t as any)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase transition cursor-pointer ${
                          activeEncoderTab === t
                            ? 'bg-amber-500 text-slate-950 font-black'
                            : 'bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-xs text-slate-400">
                  {activeEncoderTab === 'obs' && 'In OBS Studio: Settings → Stream → Service: Custom → Paste Server URL & Stream Key → Output: CBR 6,000 kbps, Keyframe: 2s.'}
                  {activeEncoderTab === 'streamlabs' && 'In Streamlabs Desktop: Settings → Stream → Custom Ingest → Paste credentials. Audio: 48kHz Stereo.'}
                  {activeEncoderTab === 'vmix' && 'In vMix: Stream Settings → Destination: Custom RTMP → URL and Stream Key → Quality: 1080p 60fps.'}
                  {activeEncoderTab === 'hardware' && 'In ATEM Mini / LiveShell / Yolobox: Paste RTMP URL and Stream Key into the Streaming XML / web interface.'}
                </p>
              </div>

            </div>
          )}

          {/* TAB 3.2: LIVE STREAMS HISTORY */}
          {liveSubTab === 'streams' && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-[#161616] border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <h4 className="text-xs sm:text-sm font-bold text-white">Sunday Worship Service (Completed)</h4>
                    <span className="px-2 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">Recorded</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Aug 30, 2026 • Peak 412 concurrent worshippers • 74 mins duration</p>
                </div>
                <button
                  onClick={() => onInspectRecordingVOD(sampleLiveRecordings[0])}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition cursor-pointer"
                >
                  Publish as VOD
                </button>
              </div>
            </div>
          )}

          {/* TAB 3.3: LIVE RECORDINGS (VODs) */}
          {liveSubTab === 'recordings' && (
            <div className="space-y-3">
              {sampleLiveRecordings.map((rec, idx) => (
                <div key={idx} className="p-4 rounded-2xl bg-[#161616] border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative shrink-0 w-28 h-18 rounded-xl overflow-hidden bg-slate-950">
                      <img
                        src={rec.thumbnail}
                        alt={rec.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1 right-1 px-1 py-0.2 rounded bg-black/80 text-[9px] font-mono text-white">
                        {rec.durationFormatted}
                      </span>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-white truncate">{rec.title}</h4>
                      <p className="text-[11px] text-slate-400">{rec.durationFormatted} • {rec.totalWorshippers} views • {rec.prayersCount} prayers</p>
                      <span className="text-[10px] text-amber-400 font-mono font-bold">{rec.scripture}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <button
                      onClick={() => onInspectRecordingVOD(rec)}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Publish as VOD</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════════════
          4. 📅 SCHEDULE BROADCAST VIEW
         ══════════════════════════════════════════════════════════ */}
      {studioNavTab === 'schedule_hub' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-400" />
                <span>Upcoming Church Broadcasts & Service Schedule</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Schedule videos, video streams, Audio Spaces, live services, and prerecorded premieres.
              </p>
            </div>
            <button
              onClick={onTriggerSchedule}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md shadow-blue-600/20 transition self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Schedule New Service</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {[
              { label: 'Video', icon: Film, action: onTriggerUpload, color: 'text-amber-400 border-amber-500/25 bg-amber-500/10' },
              { label: 'Video Stream', icon: Video, action: onTriggerGoLive, color: 'text-red-400 border-red-500/25 bg-red-500/10' },
              { label: 'Audio Space', icon: Mic, action: onTriggerAudioSpace, color: 'text-fuchsia-400 border-fuchsia-500/25 bg-fuchsia-500/10' },
              { label: 'Audio Upload', icon: Music, action: onTriggerAudioUpload, color: 'text-violet-400 border-violet-500/25 bg-violet-500/10' },
              { label: 'Create Short', icon: Zap, action: onTriggerShort, color: 'text-emerald-400 border-emerald-500/25 bg-emerald-500/10' },
            ].map(feature => {
              const FeatureIcon = feature.icon;
              return (
                <button
                  key={feature.label}
                  type="button"
                  onClick={feature.action}
                  disabled={!feature.action}
                  className={`rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 hover:border-current disabled:cursor-not-allowed disabled:opacity-50 ${feature.color}`}
                >
                  <FeatureIcon className="mb-2 h-4 w-4" />
                  <span className="block text-xs font-black text-white">{feature.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {isContentLoading ? (
              <p className="rounded-2xl border border-slate-800 bg-[#161616] p-5 text-center text-xs text-slate-400">
                Loading scheduled studio features...
              </p>
            ) : sampleScheduled.length === 0 ? (
              <p className="rounded-2xl border border-slate-800 bg-[#161616] p-5 text-center text-xs text-slate-400">
                No scheduled videos, streams, or Audio Spaces yet.
              </p>
            ) : sampleScheduled.map(item => (
              <div key={`${item.kind}-${item.id}`} className="p-5 rounded-3xl bg-[#161616] border border-blue-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg">
                <div className="flex min-w-0 items-center gap-3">
                  {item.thumbnail && (
                    <img src={item.thumbnail} alt="" referrerPolicy="no-referrer" className="h-14 w-20 shrink-0 rounded-xl object-cover" />
                  )}
                  <div className="min-w-0 space-y-1">
                    <span className="inline-block rounded-full bg-blue-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-blue-300">
                      {item.status}
                    </span>
                    <h4 className="truncate text-sm sm:text-base font-black text-white">{item.title}</h4>
                    <p className="text-xs text-slate-300">{item.date}</p>
                  </div>
                </div>
                <button
                  onClick={() => item.kind === 'stream'
                    ? onTriggerSchedule(item.schedule as ScheduledLiveStreamApi)
                    : onTriggerSchedule()}
                  className="shrink-0 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  {item.kind === 'stream' ? 'Edit Schedule' : 'Manage Media'}
                </button>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════════════
          5. 📈 ANALYTICS VIEW
         ══════════════════════════════════════════════════════════ */}
      {studioNavTab === 'analytics' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
          
          {/* Time Range Selector */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-amber-400" />
              <span>Creator Performance</span>
            </h3>

            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
              {analyticsRanges.map(t => (
                <button
                  key={t.id}
                  onClick={() => onAnalyticsTimeRangeChange(t.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                    analyticsTimeRange === t.id
                      ? 'bg-amber-500 text-slate-950 font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-1.5 shadow-sm">
              <span className="text-[11px] text-slate-400 font-bold">Playback Sessions</span>
              <p className="text-2xl font-black text-white">{formatPlaybackMetric(creatorAnalytics?.content.playback_sessions)}</p>
              <span className="text-[10px] text-slate-400">{analyticsTimeRange} period</span>
            </div>
            <div className="p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-1.5 shadow-sm">
              <span className="text-[11px] text-slate-400 font-bold">Unique Viewers</span>
              <p className="text-2xl font-black text-white">{formatPlaybackMetric(creatorAnalytics?.content.unique_viewers)}</p>
              <span className="text-[10px] text-slate-400">Signed-in accounts</span>
            </div>
            <div className="p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-1.5 shadow-sm">
              <span className="text-[11px] text-slate-400 font-bold">Qualified Sessions</span>
              <p className="text-2xl font-black text-white">{formatPlaybackMetric(creatorAnalytics?.content.qualified_sessions)}</p>
              <span className="text-[10px] text-slate-400">At least 30 accepted watch seconds</span>
            </div>
            <div className="p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-1.5 shadow-sm">
              <span className="text-[11px] text-slate-400 font-bold">Watch Hours</span>
              <p className="text-2xl font-black text-white">{formatWatchHours()}</p>
              <span className="text-[10px] text-slate-400">
                {creatorAnalytics?.playback_tracking_enabled ? 'Accepted play time' : 'Playback tracking status'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="p-5 sm:p-6 rounded-3xl bg-[#161616] border border-slate-800 space-y-4">
              <h3 className="text-sm font-bold text-white">Top Content by Playback Sessions</h3>
              {analyticsLoading ? (
                <p role="status" className="py-6 text-center text-xs text-slate-400">Loading playback data...</p>
              ) : analyticsError ? (
                <p className="py-6 text-center text-xs text-slate-400">Playback data is unavailable. Use Retry analytics above.</p>
              ) : !creatorAnalytics?.playback_tracking_enabled ? (
                <p className="py-6 text-center text-xs text-slate-400">Playback tracking is disabled for this deployment.</p>
              ) : creatorAnalytics.content.top_content.length ? (
                <div className="space-y-3">
                  {creatorAnalytics.content.top_content.map(item => (
                    <div key={item.sermon_id} className="flex items-center justify-between gap-4 border-b border-slate-800 pb-3 last:border-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">{item.title}</p>
                        <p className="mt-1 text-[10px] text-slate-400">{formatPlaybackMetric(item.unique_viewers)} unique viewers</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-bold text-white">{item.playback_sessions.toLocaleString()} plays</p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {item.watch_hours === null ? 'Watch time unavailable' : `${item.watch_hours.toLocaleString(undefined, { maximumFractionDigits: 2 })} hrs`}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-slate-400">No playback sessions were recorded in this period.</p>
              )}
            </section>

            <section className="p-5 sm:p-6 rounded-3xl bg-[#161616] border border-slate-800 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-white">Completed Donations</h3>
                <span className="text-xs text-slate-400">{formatAnalyticsMetric(creatorAnalytics?.giving.completed_donations)} gifts</span>
              </div>
              {analyticsLoading ? (
                <p role="status" className="py-6 text-center text-xs text-slate-400">Loading donation data...</p>
              ) : analyticsError ? (
                <p className="py-6 text-center text-xs text-slate-400">Donation data is unavailable. Use Retry analytics above.</p>
              ) : creatorAnalytics?.giving.totals_by_currency.length ? (
                <div className="space-y-3">
                  {creatorAnalytics.giving.totals_by_currency.map(item => (
                    <div key={item.currency} className="flex items-center justify-between border-b border-slate-800 pb-3 last:border-0 last:pb-0">
                      <span className="text-xs font-semibold text-slate-300">{item.currency}</span>
                      <span className="text-sm font-black text-emerald-400">
                        {Number(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-slate-400">No completed donations in this period.</p>
              )}
            </section>
          </div>
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════════════
          6. 💬 COMMUNITY VIEW (Comments, Prayer Requests, Live Chat)
         ══════════════════════════════════════════════════════════ */}
      {studioNavTab === 'community' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          {/* Sub-Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
            {[
              { id: 'comments', label: `Comments (${sampleComments.length})`, icon: MessageSquare },
              { id: 'prayers', label: `Prayer Requests (${prayerRequests.length})`, icon: Heart },
              { id: 'chat', label: 'Live Chat Moderation', icon: Radio }
            ].map(tab => {
              const TabIcon = tab.icon;
              const isActive = communitySubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setCommunitySubTab(tab.id as any)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <TabIcon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 6.1: COMMENTS */}
          {communitySubTab === 'comments' && (
            <div className="space-y-3">
              {sampleComments.map(cm => (
                <div key={cm.id} className="p-4 rounded-2xl bg-[#161616] border border-slate-800 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <img src={cm.avatar} alt={cm.user} className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-700" />
                      <div>
                        <span className="text-xs font-bold text-white">{cm.user}</span>
                        <span className="text-[10px] text-slate-500 ml-1.5">• {cm.time}</span>
                      </div>
                    </div>
                    <span className="text-[10px] text-amber-400 font-medium">{cm.videoTitle}</span>
                  </div>
                  
                  <p className="text-xs text-slate-300 leading-relaxed">{cm.comment}</p>
                  
                  {cm.replied && (
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-amber-300">
                      <strong>Pastor {ownerName} replied:</strong> {cm.replyText}
                    </div>
                  )}

                  {!cm.replied && (
                    <div className="flex items-center gap-2 pt-1 border-t border-slate-800/60">
                      <input
                        type="text"
                        placeholder="Reply to this saint as Pastor..."
                        value={commentReplyInput[cm.id] || ''}
                        onChange={(e) => setCommentReplyInput(prev => ({ ...prev, [cm.id]: e.target.value }))}
                        className="flex-1 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                      />
                      <button
                        onClick={() => {
                          const replyText = commentReplyInput[cm.id];
                          if (!replyText) return;
                          setSampleComments(prev => prev.map(c => c.id === cm.id ? { ...c, replied: true, replyText } : c));
                          setCommentReplyInput(prev => ({ ...prev, [cm.id]: '' }));
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition cursor-pointer"
                      >
                        Reply
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* TAB 6.2: PRAYER REQUESTS */}
          {communitySubTab === 'prayers' && (
            <div className="space-y-4">
              
              {/* Add Prayer Input */}
              <div className="p-4 rounded-2xl bg-[#161616] border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                    <Heart className="w-4 h-4 text-rose-400" />
                    <span>Post Prayer Need to Sanctuary Altar</span>
                  </h4>
                  <span className="text-[10px] text-slate-400">Prayers synced with congregation</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Enter prayer point (e.g. Divine healing, job breakthrough, salvation of family)..."
                    value={newPrayerInput}
                    onChange={(e) => setNewPrayerInput(e.target.value)}
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                  />
                  <button
                    onClick={() => {
                      if (!newPrayerInput.trim()) return;
                      onAddPrayerRequest(newPrayerInput.trim());
                      setNewPrayerInput('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition cursor-pointer shrink-0"
                  >
                    Submit
                  </button>
                </div>
              </div>

              {/* Prayer List */}
              <div className="space-y-3">
                {prayerRequests.map(prayer => (
                  <div key={prayer.id} className="p-4 rounded-2xl bg-[#161616] border border-slate-800 flex items-start justify-between gap-4 shadow-sm">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white">{prayer.name}</span>
                        <span className="text-[10px] text-slate-500">• {prayer.time}</span>
                        <span className={`px-2 py-0.5 text-[9px] font-bold rounded-full ${
                          prayer.status === 'Prayed' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                        }`}>
                          {prayer.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{prayer.request}</p>
                    </div>
                    <button
                      onClick={() => onPrayForRequest(prayer.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
                        prayer.status === 'Prayed'
                          ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-rose-600 hover:bg-rose-500 text-white'
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5 fill-current" />
                      <span>{prayer.status === 'Prayed' ? 'Prayed' : 'Amen'} ({prayer.prayedCount})</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6.3: LIVE CHAT MODERATION */}
          {communitySubTab === 'chat' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-[#161616] border border-slate-800 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Radio className="w-4 h-4 text-red-500" />
                <span>Live Chat Moderation & Protection Filters</span>
              </h3>
              <p className="text-xs text-slate-400">
                Gospread automatically hides profanity, spam links, and hostile comments during church broadcasts.
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                  ✓ Kingdom Altar AI Moderation Active
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-800 text-slate-300 text-xs font-bold">
                  Slow mode: 3 seconds
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-800 text-slate-300 text-xs font-bold">
                  Scripture Emoji Reaction Enabled
                </span>
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════════════
          7. 💰 GIVING VIEW
         ══════════════════════════════════════════════════════════ */}
      {studioNavTab === 'giving' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <GivingPayoutsPanel />
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════════════
          8. ⚙️ MINISTRY SETTINGS VIEW
         ══════════════════════════════════════════════════════════ */}
      {studioNavTab === 'settings' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
          <div className="p-5 sm:p-6 rounded-3xl bg-[#161616] border border-slate-800 space-y-5">
            <h3 className="text-base font-black text-white flex items-center gap-2">
              <Settings className="w-4 h-4 text-amber-400" />
              <span>Ministry Identity & Sanctuary Directory</span>
            </h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-slate-400 font-bold mb-1">Ministry Legal Name</label>
                <input
                  type="text"
                  readOnly
                  value={ministryName}
                  className="w-full bg-[#0f0f0f] border border-slate-700 rounded-xl px-3.5 py-2.5 text-white font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1">Senior Pastor / Lead Minister</label>
                <input
                  type="text"
                  readOnly
                  value={ownerName}
                  className="w-full bg-[#0f0f0f] border border-slate-700 rounded-xl px-3.5 py-2.5 text-white"
                />
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block text-slate-400 font-bold mb-1">Recognized Sanctuaries & Global Campuses</label>
              <div className="space-y-2">
                {churchCampuses.map(camp => (
                  <div key={camp.id} className="p-3 bg-[#0f0f0f] rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-bold text-white">{camp.campusName}</span>
                    <span className="text-slate-400">{camp.city}, {camp.country}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}

    </div>
  );
}
