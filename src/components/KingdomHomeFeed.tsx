import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Play,
  Pause,
  Radio,
  Tv,
  CheckCircle2,
  UserPlus,
  UserCheck,
  BookOpen,
  Music,
  Headphones,
  ChevronRight,
  Sparkles,
  Clapperboard,
  Podcast,
  Users,
  Zap,
  Bell,
  BellRing,
  Calendar,
  Clock,
  RotateCcw,
  Plus
} from 'lucide-react';
import { VideoStream, AudioTrack } from '../data/gospelData';
import { decodeHtml } from '../lib/utils';
import StreamingVideoCard from './StreamingVideoCard';
import { UserSession } from './AuthModal';
import { WatchHistoryItem } from './WatchHistoryView';
import { ActiveAudioSpace } from './AudioSpaceStudio';

interface KingdomHomeFeedProps {
  videoStreams: VideoStream[];
  audioQueue: AudioTrack[];
  currentAudio: AudioTrack | null;
  isAudioPlaying: boolean;
  onSelectVideo: (video: VideoStream) => void;
  onPlayAudioTrack: (track: AudioTrack) => void;
  subscribedChannels: string[];
  onToggleFollow: (channelName: string) => void;
  onOpenChannelModal: (channelName: string) => void;
  onOpenDailyPromise?: () => void;
  onOpenPrayerModal?: () => void;
  onNavigateTab: (tab: 'platform' | 'discover' | 'community' | 'profile' | 'create' | 'history') => void;
  onOpenAudioSpace: () => void;
  followerCounts: Record<string, number>;
  userSession?: UserSession;
  onOpenAuthPage?: (mode?: 'signin' | 'signup') => void;
  onOpenShorts?: (shortId?: string) => void;
  shorts?: VideoStream[];
  watchHistory?: WatchHistoryItem[];
  onRemoveWatchHistory?: (videoId: string) => void;
  activeAudioSpace?: ActiveAudioSpace | null;
  onJoinAudioSpace?: () => void;
}

export default function KingdomHomeFeed({
  videoStreams = [],
  audioQueue = [],
  currentAudio,
  isAudioPlaying,
  onSelectVideo,
  onPlayAudioTrack,
  subscribedChannels = [],
  onToggleFollow,
  onOpenChannelModal,
  onNavigateTab,
  onOpenAudioSpace,
  followerCounts = {},
  userSession,
  onOpenAuthPage = () => {},
  onOpenShorts = (_shortId?: string) => {},
  shorts = [],
  watchHistory = [],
  onRemoveWatchHistory = () => {},
  activeAudioSpace,
  onJoinAudioSpace = () => {},
}: KingdomHomeFeedProps) {
  // Mode: Guest vs Returning Logged-in Viewer
  const isActuallyLoggedIn = Boolean(
    userSession?.isLoggedIn || (userSession?.id && userSession.id !== 'usr-guest')
  );

  const [viewingMode, setViewingMode] = useState<'guest' | 'returning'>(() => {
    return isActuallyLoggedIn ? 'returning' : 'guest';
  });

  // Sync viewing mode if user signs in or out
  useEffect(() => {
    if (isActuallyLoggedIn) {
      setViewingMode('returning');
    }
  }, [isActuallyLoggedIn]);

  // Simplified Category Filters: All | Live | Sermons | Worship | Shorts | Podcasts | Ministries
  const [selectedFilter, setSelectedFilter] = useState<'All' | 'Live' | 'Sermons' | 'Worship' | 'Shorts' | 'Podcasts' | 'Ministries'>('All');

  const safeVideos = videoStreams && videoStreams.length > 0 ? videoStreams : [];
  const safeAudio = audioQueue && audioQueue.length > 0 ? audioQueue : [];

  // Categorized video streams
  const liveStreams = safeVideos.filter((v) => Boolean(v && v.isLive));
  const sermonVideos = safeVideos.filter((v) => v && !v.isLive && v.category === 'Sermon');
  const effectiveSermons = sermonVideos;

  const worshipVideos = safeVideos.filter(
    (v) => v && !v.isLive && (v.category === 'Live Worship' || v.category === 'Choir Special' || v.category === 'Gospel Music')
  );
  const effectiveWorship = worshipVideos;

  // Returning user's followed churches live streams
  const ownChannelNames = [
    userSession?.ministryName,
    userSession?.churchName,
    userSession?.fullName,
    userSession?.username,
  ].filter((name): name is string => Boolean(name?.trim()));
  const yourChurchesLive = liveStreams.filter((v) =>
    v && (
      subscribedChannels.some(
        (ch) =>
          (v.churchOrMinistry && v.churchOrMinistry.toLowerCase().includes(ch.toLowerCase())) ||
          (v.speakerOrArtist && v.speakerOrArtist.toLowerCase().includes(ch.toLowerCase()))
      ) ||
      ownChannelNames.some((name) =>
        v.churchOrMinistry?.toLowerCase() === name.toLowerCase() ||
        v.speakerOrArtist?.toLowerCase() === name.toLowerCase()
      )
    )
  );

  // Continue Watching items from real watch history only
  const continueWatchingItems =
    watchHistory && watchHistory.length > 0
      ? watchHistory
          .filter((h) => h?.video?.title)
          .slice(0, 4)
          .map((h) => ({ video: h.video, watchedAt: h.watchedAt }))
      : [];

  const dayName = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(new Date());
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const liveRadioTrack: AudioTrack | undefined =
    safeAudio.find((a) => a?.isLiveRadio || a?.category === '24/7 Gospel Radio');
  const hasPodcastContent = safeAudio.some(
    (track) =>
      track?.isLiveRadio ||
      track?.category === '24/7 Gospel Radio' ||
      track?.category === 'Audio Sermon' ||
      track?.category === 'Podcast'
  );

  const filterTabs: Array<{
    id: 'All' | 'Live' | 'Sermons' | 'Worship' | 'Shorts' | 'Podcasts' | 'Ministries';
    label: string;
    icon: React.ElementType;
  }> = [
    { id: 'Live', label: 'Live', icon: Radio },
    { id: 'Shorts', label: 'Gospel Nuggets', icon: Zap },
    { id: 'Sermons', label: 'Sermons', icon: BookOpen },
    { id: 'Worship', label: 'Worship', icon: Music },
    { id: 'Podcasts', label: 'Podcasts', icon: Podcast },
    { id: 'Ministries', label: 'Ministries', icon: Users },
  ];

  // ===========================================================================
  // SECTION RENDERERS
  // ===========================================================================

  // 1. LIVE NOW (GUEST)
  const renderGuestLiveSection = () => (
    <section id="section-live" className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping" />
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>🔴 LIVE NOW</span>
            {liveStreams.length > 0 && (
              <span className="text-xs font-semibold text-red-400 bg-red-500/10 border border-red-500/20 px-2 py-0.5 rounded-full">
                {liveStreams.length} active
              </span>
            )}
          </h2>
        </div>
        {liveStreams.length > 0 && (
          <span className="text-xs text-slate-400 hidden sm:inline">Join interactive prayer &amp; communion</span>
        )}
      </div>

      {liveStreams.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {liveStreams.map((video) => (
            <StreamingVideoCard
              key={video.id}
              video={video}
              onSelect={onSelectVideo}
              onOpenChannel={onOpenChannelModal}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 sm:p-5 text-center space-y-1">
          <div className="flex items-center justify-center gap-2 text-slate-300">
            <Radio className="w-4 h-4 text-red-500 animate-pulse" />
            <p className="text-sm font-bold text-white">No broadcasts right now.</p>
          </div>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Partner sanctuaries broadcast during scheduled Sunday services and mid-week prayer altars.
          </p>
        </div>
      )}
    </section>
  );

  // 1. NETWORK LIVE (RETURNING VIEWER)
  const renderNetworkLiveSection = () => (
    <section id="section-your-churches-live" className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping" />
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <span>🔴 Live Across Gospread</span>
              {liveStreams.length > 0 ? (
                <span className="text-xs font-bold text-amber-400 bg-amber-400/10 border border-amber-400/30 px-2 py-0.5 rounded-full">
                  {liveStreams.length} broadcasts on air
                </span>
              ) : (
                <span className="text-xs font-semibold text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                  No broadcasts on air
                </span>
              )}
            </h2>
          </div>
        </div>
        <span className="text-xs text-slate-400 hidden sm:inline">
          Live broadcasts from creators across Gospread
        </span>
      </div>

      {liveStreams.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {liveStreams.map((video) => (
            <div key={video.id} className="relative">
              {yourChurchesLive.some(followedVideo => followedVideo.id === video.id) && (
                <span className="absolute top-2.5 left-2.5 z-20 px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow">
                  ⭐ Following
                </span>
              )}
              <StreamingVideoCard
                video={video}
                onSelect={onSelectVideo}
                onOpenChannel={onOpenChannelModal}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-5 text-center space-y-2.5">
          <div className="flex items-center justify-center gap-2 text-slate-300">
            <Radio className="w-4 h-4 text-amber-400 animate-pulse" />
            <p className="text-sm font-bold text-white">
              No live broadcasts right now.
            </p>
          </div>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Live broadcasts from ministries and YouTube channels will appear here while they are on air.
          </p>
        </div>
      )}
    </section>
  );

  // 2. UPCOMING FROM YOUR CHURCHES (RETURNING VIEWER)
  const renderUpcomingSection = () => (
    <section id="section-upcoming" className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
            <Calendar className="w-4 h-4" />
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>📅 Upcoming Services</span>
            <span className="text-[11px] font-bold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-full">
              Scheduled
            </span>
          </h2>
        </div>
      </div>
      <div className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-5 text-center space-y-2">
        <Calendar className="w-6 h-6 text-indigo-400/40 mx-auto" />
        <p className="text-sm font-bold text-white">No upcoming services scheduled.</p>
        <p className="text-xs text-slate-400">Follow churches to see their upcoming broadcast schedule here.</p>
        <button
          type="button"
          onClick={() => onNavigateTab('discover')}
          className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border border-indigo-400/20 bg-indigo-400/10 px-4 text-xs font-bold text-indigo-300 transition hover:bg-indigo-400/20"
        >
          Explore ministries
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );

  // 3. CONTINUE WATCHING (RETURNING VIEWER)
  const renderContinueWatchingSection = () => (
    <section id="section-continue-watching" className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="p-1.5 rounded-lg bg-rose-500/20 text-rose-400 border border-rose-500/30">
            <RotateCcw className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <span>❤️ Continue Watching</span>
              <span className="text-[11px] font-bold text-rose-300 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-full">
                Resume Studies
              </span>
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('history')}
          className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1 transition"
        >
          <span>View Watch History</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {continueWatchingItems.map((item, idx) => {
          if (!item || !item.video) return null;
          return (
            <div
              key={item.video.id || idx}
              onClick={() => onSelectVideo(item.video)}
              className="group cursor-pointer rounded-2xl bg-slate-900 border border-slate-800 hover:border-amber-400/60 overflow-hidden shadow-lg transition-all hover:scale-[1.01] flex flex-col justify-between"
            >
              <div className="relative aspect-video bg-slate-950 overflow-hidden">
                <img
                  src={item.video.thumbnail || ''}
                  alt={item.video.title || 'Video'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-black/30 to-transparent" />

                {/* Hover Resume Button */}
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
                  <div className="px-3.5 py-1.5 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Resume</span>
                  </div>
                </div>

                {/* Duration Pill */}
                {item.video.duration && (
                  <div className="absolute bottom-2.5 right-2 px-1.5 py-0.5 rounded bg-black/80 font-mono text-[10px] font-bold text-white">
                    {item.video.duration}
                  </div>
                )}
              </div>

              <div className="p-3.5 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-amber-400 truncate max-w-[140px]">
                    {item.video.churchOrMinistry || ''}
                  </span>
                  <span className="font-semibold text-amber-300/90">
                    Watched {new Date(item.watchedAt).toLocaleDateString()}
                  </span>
                </div>
                <h4 className="text-xs sm:text-sm font-bold text-white line-clamp-2 group-hover:text-amber-200 transition">
                  {decodeHtml(item.video.title || '')}
                </h4>
                <p className="text-[11px] text-slate-400 truncate">{item.video.speakerOrArtist || ''}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );

  // 4. SHORTS (SHARED CONTINUITY LAYER)
  const renderShortsSection = () => {
    const displayShorts = shorts && shorts.length > 0 ? shorts.slice(0, 8) : [];
    if (displayShorts.length === 0) return (
      <section id="section-shorts" className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Zap className="w-4 h-4 fill-amber-400" />
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <span>⚡ GOSPEL NUGGETS</span>
            </h2>
          </div>
        </div>
        <div className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-6 text-center space-y-1">
          <Zap className="w-6 h-6 text-amber-400/40 mx-auto" />
          <p className="text-sm font-bold text-white">No Gospel Nuggets uploaded yet.</p>
          <p className="text-xs text-slate-400">Gospel Nuggets from ministries will appear here once uploaded.</p>
        </div>
      </section>
    );
    return (
      <section id="section-shorts" className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Zap className="w-4 h-4 fill-amber-400" />
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
                <span>⚡ GOSPEL NUGGETS</span>
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenShorts?.()}
            className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1.5 transition px-3 py-1.5 rounded-xl bg-amber-400/10 border border-amber-400/20 hover:bg-amber-400/20"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Watch All Gospel Nuggets</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {displayShorts.map((short) => (
            <div
              key={short.id}
              onClick={() => onOpenShorts?.(short.id)}
              className="group cursor-pointer relative aspect-[9/14] rounded-2xl overflow-hidden bg-slate-950 border border-slate-800/90 hover:border-amber-400/60 shadow-xl transition-all duration-300 hover:scale-[1.02] flex flex-col justify-between p-3"
            >
              <img src={short.thumbnail} alt={short.title} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-black/60" />
              <div className="relative z-10 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/90 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow"><Zap className="w-2.5 h-2.5 fill-slate-950" />Nugget</span>
                <span className="px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md border border-white/10 text-[10px] font-mono font-bold text-white">{short.duration}</span>
              </div>
              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10 pointer-events-none">
                <div className="w-12 h-12 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-xl">
                  <Play className="w-5 h-5 fill-slate-950 translate-x-0.5" />
                </div>
              </div>
              <div className="relative z-10 space-y-1.5 pt-4">
                <p className="text-[11px] font-bold text-amber-300 truncate">{short.speakerOrArtist}</p>
                <h4 className="text-xs sm:text-sm font-bold text-white line-clamp-2 leading-snug group-hover:text-amber-200 transition-colors">{short.title}</h4>
                <p className="text-[10px] text-slate-400 truncate">{short.churchOrMinistry}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  };

  // 5. SERMONS (SHARED)
  const renderSermonsSection = () => (
    <section id="section-sermons" className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg">📖</span>
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
            Sermons &amp; Teachings
          </h2>
        </div>
        <span className="text-xs text-slate-400 hidden sm:inline">
          Apostolic exposition &amp; revelation
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {effectiveSermons.length > 0 ? (
          effectiveSermons.map((video) => (
            <StreamingVideoCard
              key={video.id}
              video={video}
              onSelect={onSelectVideo}
              onOpenChannel={onOpenChannelModal}
            />
          ))
        ) : (
          <div className="col-span-full rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 text-center">
            <p className="text-sm font-semibold text-slate-300">No sermons available yet.</p>
            <p className="mt-1 text-xs text-slate-400">Published teachings will appear here.</p>
          </div>
        )}
      </div>
    </section>
  );

  // 6. WORSHIP (SHARED)
  const renderWorshipSection = () => (
    <section id="section-worship" className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg">🎵</span>
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
            Anointed Worship &amp; Praise
          </h2>
        </div>
        <span className="text-xs text-slate-400 hidden sm:inline">
          Praise nights, choirs &amp; acoustic sanctuaries
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {effectiveWorship.length > 0 ? (
          effectiveWorship.map((video) => (
            <StreamingVideoCard
              key={video.id}
              video={video}
              onSelect={onSelectVideo}
              onOpenChannel={onOpenChannelModal}
            />
          ))
        ) : (
          <div className="col-span-full rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 text-center">
            <p className="text-sm font-semibold text-slate-300">No worship videos available yet.</p>
            <p className="mt-1 text-xs text-slate-400">New praise and worship will appear here.</p>
          </div>
        )}
      </div>
    </section>
  );

  // 7. PODCASTS & AUDIO FEEDS
  const renderPodcastsSection = () => (
    <section id="section-podcasts" className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg">🎙</span>
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
            Podcasts &amp; 24/7 Gospel Radio
          </h2>
        </div>
        <span className="text-xs text-slate-400 hidden sm:inline">
          Nonstop praise broadcasts &amp; daily devotions
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 24/7 Live Radio Card */}
        {liveRadioTrack ? (
          <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-red-950/40 via-slate-900 to-slate-900 border border-red-500/20 flex items-center justify-between gap-4 shadow-xl">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative w-14 h-14 rounded-2xl bg-red-600/20 border border-red-500/30 flex items-center justify-center shrink-0 text-red-400">
                <Radio className="w-7 h-7 animate-pulse" />
                <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-slate-900 animate-ping" />
              </div>
              <div className="overflow-hidden min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-red-600 text-white font-black text-[9px] rounded uppercase">
                    24/7 Live Radio
                  </span>
                  {liveRadioTrack.listenersCount !== undefined && (
                    <span className="text-[10px] text-red-300 font-mono">
                      {liveRadioTrack.listenersCount.toLocaleString()} Listeners
                    </span>
                  )}
                </div>
                <h4 className="text-xs sm:text-sm font-bold text-white truncate mt-1">
                  {liveRadioTrack.title}
                </h4>
                <p className="text-[11px] text-slate-400 truncate">{liveRadioTrack.artistOrPreacher}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onPlayAudioTrack(liveRadioTrack)}
              className="px-4 py-2 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition flex items-center gap-1.5 shrink-0 shadow-lg shadow-red-600/20"
            >
              {currentAudio?.id === liveRadioTrack.id && isAudioPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Listen Live</span>
                </>
              )}
            </button>
          </div>
        ) : null}

        {/* Audio Devotionals / Podcast Card */}
        {safeAudio.find(a => a?.category === 'Audio Sermon' || a?.category === 'Podcast') ? (
          (() => {
            const podcastTrack = safeAudio.find(a => a?.category === 'Audio Sermon' || a?.category === 'Podcast')!;
            return (
              <div className="p-4 sm:p-5 rounded-3xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-4 shadow-xl">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
                    <BookOpen className="w-6 h-6" />
                  </div>
                  <div className="overflow-hidden min-w-0">
                    <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 font-bold text-[9px] rounded uppercase">
                      {podcastTrack.category}
                    </span>
                    <h4 className="text-xs sm:text-sm font-bold text-white truncate mt-1">
                      {podcastTrack.title}
                    </h4>
                    <p className="text-[11px] text-slate-400 truncate">
                      {podcastTrack.artistOrPreacher} · {podcastTrack.duration}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onPlayAudioTrack(podcastTrack)}
                  className="px-4 py-2 rounded-2xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-bold text-xs transition flex items-center gap-1.5 shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play</span>
                </button>
              </div>
            );
          })()
        ) : null}
        {!hasPodcastContent && (
          <div className="col-span-full rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 text-center">
            <p className="text-sm font-semibold text-slate-300">No audio shows available yet.</p>
            <p className="mt-1 text-xs text-slate-400">Podcasts and gospel radio will appear here.</p>
          </div>
        )}
      </div>
    </section>
  );

  // 8. MINISTRIES SECTION
  const renderMinistriesSection = (title: string, subtitle: string) => (
    <section id="section-ministries" className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg">⛪</span>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">{title}</h2>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('discover')}
          className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1 font-bold transition"
        >
          <span>Explore All Sanctuaries</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {liveStreams.length === 0 && sermonVideos.length === 0 ? (
          <div className="col-span-full rounded-2xl bg-slate-900/60 border border-slate-800/80 p-6 text-center space-y-1">
            <Users className="w-6 h-6 text-amber-400/40 mx-auto" />
            <p className="text-sm font-bold text-white">No ministries found.</p>
            <p className="text-xs text-slate-400">Ministries that publish content on Gospread will appear here.</p>
          </div>
        ) : (
          // Build ministry cards from unique churches in the video feed
          Array.from(
            new Map(
              safeVideos
                .filter(v => v?.churchOrMinistry)
                .map(v => [v.churchOrMinistry, v])
            ).values()
          ).slice(0, 4).map((video) => {
            const name = video.churchOrMinistry;
            const isFollowed = subscribedChannels.includes(name);
            const count = followerCounts[name] || 0;
            const followersFormatted = count > 1000 ? `${(count / 1000).toFixed(1)}K` : count > 0 ? count.toString() : null;

            return (
              <div
                key={name}
                className="rounded-2xl bg-slate-900 border border-slate-800/80 hover:border-amber-500/40 p-4 flex flex-col justify-between space-y-3 transition-colors shadow-md"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={video.channelAvatar}
                    alt={name}
                    onClick={() => onOpenChannelModal(name)}
                    className="w-12 h-12 rounded-full object-cover ring-2 ring-slate-800 cursor-pointer hover:ring-amber-400 transition shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <h4
                      onClick={() => onOpenChannelModal(name)}
                      className="text-sm font-bold text-white hover:text-amber-300 truncate cursor-pointer flex items-center gap-1"
                    >
                      {name}
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 fill-amber-400/20 shrink-0" />
                    </h4>
                    {followersFormatted && (
                      <p className="text-[11px] text-slate-400">{followersFormatted} worshippers</p>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                  {video.description || 'Gospel ministry broadcasting on Gospread.'}
                </p>

                <div className="flex items-center gap-2 pt-1 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => onOpenChannelModal(name)}
                    className="flex-1 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition text-center"
                  >
                    Sanctuary
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFollow(name)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                      isFollowed
                        ? 'bg-slate-800 text-emerald-400 border border-slate-700'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow'
                    }`}
                  >
                    {isFollowed ? (
                      <><UserCheck className="w-3.5 h-3.5" /><span>Following</span></>
                    ) : (
                      <><UserPlus className="w-3.5 h-3.5" /><span>Follow</span></>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );

  return (
    <div className="space-y-8 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {activeAudioSpace && (
        <button onClick={onJoinAudioSpace} className="mt-4 w-full rounded-3xl border border-fuchsia-400/40 bg-gradient-to-r from-fuchsia-950/80 via-slate-900 to-slate-900 p-5 text-left shadow-xl shadow-fuchsia-950/20 transition hover:border-fuchsia-300/70">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><div className="mb-1 flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-fuchsia-300"><span className="h-2 w-2 animate-pulse rounded-full bg-fuchsia-400" /> Happening now · Audio Space</div><h2 className="truncate text-lg font-black text-white">{activeAudioSpace.title}</h2><p className="mt-1 truncate text-xs text-slate-400">{activeAudioSpace.topic || 'Live voice conversation'} · Hosted by {activeAudioSpace.hostName}</p></div>
            <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-fuchsia-500 px-5 py-2.5 text-xs font-black text-white">Join conversation</span>
          </div>
        </button>
      )}
      {/* ========================================================================= */}
      {/* HEADER & VIEW SWITCHER (GUEST VS RETURNING VIEWER)                        */}
      {/* ========================================================================= */}
      <section className="pt-4 sm:pt-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-500 dark:text-amber-400">
              {dayName} on Gospread
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight">
              {greeting}
              {viewingMode === 'returning' && userSession?.fullName
                ? `, ${userSession.fullName.split(' ')[0]}`
                : ', Believer'}
              .
            </h1>
            <p className="mt-1 text-xs sm:text-sm font-semibold text-slate-300">
              {viewingMode === 'returning'
                ? 'Here is what God is doing across your home churches today.'
                : 'Discover apostolic preaching, live broadcasts, and spirit-filled praise from sanctuaries worldwide.'}
            </p>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex w-full min-w-0 flex-nowrap touch-pan-x overscroll-x-contain gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedFilter('All')}
            className={`flex min-h-11 items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-black shrink-0 transition ${
              selectedFilter === 'All'
                ? 'bg-amber-400 border-amber-300 text-slate-950 shadow-lg shadow-amber-400/20'
                : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-amber-500/50 hover:text-white'
            }`}
            aria-pressed={selectedFilter === 'All'}
          >
            <Sparkles className="w-4 h-4" />
            Home Overview
          </button>
          {filterTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = selectedFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedFilter(tab.id)}
                className={`flex min-h-11 items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-black shrink-0 transition ${
                  isActive
                    ? 'bg-amber-400 border-amber-300 text-slate-950 shadow-lg shadow-amber-400/20'
                    : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-amber-500/50 hover:text-white'
                }`}
                aria-pressed={isActive}
              >
                <Icon className="w-4 h-4" />
                {tab.id === 'Live' && (
                  <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 🎙️ ACTIVE AUDIO SPACES                                                    */}
      {/* ========================================================================= */}
      {(selectedFilter === 'All' || selectedFilter === 'Live') && (
        <section className="-mx-1 overflow-hidden px-1 py-2 sm:px-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-black text-slate-900 dark:text-white">Audio Space</h2>
            {activeAudioSpace && <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-rose-500"><span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" /> Live now</span>}
          </div>

          <div className="flex gap-5 overflow-x-auto pb-2 scrollbar-none sm:gap-7">
            <button type="button" onClick={onOpenAudioSpace} className="group flex min-w-[92px] flex-col items-center gap-2 text-center">
              <span className="relative rounded-full bg-gradient-to-tr from-orange-400 via-rose-500 to-fuchsia-600 p-[3px] shadow-sm transition duration-200 group-hover:scale-105">
                <span className="flex h-[86px] w-[86px] items-center justify-center overflow-hidden rounded-full border-4 border-white bg-slate-100 dark:border-slate-950 dark:bg-slate-800">
                  {userSession?.avatarUrl || userSession?.avatar ? <img src={userSession.avatarUrl || userSession.avatar} alt="" className="h-full w-full object-cover" /> : <span className="text-2xl font-black text-slate-400">{(userSession?.fullName || 'You').slice(0, 1).toUpperCase()}</span>}
                </span>
                <span className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-blue-500 text-white shadow-sm dark:border-slate-950"><Plus className="h-4 w-4" strokeWidth={3} /></span>
              </span>
              <span className="max-w-[92px] truncate text-xs font-bold text-slate-900 dark:text-white">Your Space</span>
            </button>

            {activeAudioSpace && (
              <button type="button" onClick={onJoinAudioSpace} className="group flex min-w-[92px] flex-col items-center gap-2 text-center">
                <span className="relative rounded-full bg-gradient-to-tr from-orange-400 via-rose-500 to-fuchsia-600 p-[3px] shadow-sm transition duration-200 group-hover:scale-105">
                  <span className="flex h-[86px] w-[86px] items-center justify-center overflow-hidden rounded-full border-4 border-white bg-slate-100 dark:border-slate-950 dark:bg-slate-800">
                    <span className="text-2xl font-black text-slate-400">{activeAudioSpace.hostName.slice(0, 1).toUpperCase()}</span>
                  </span>
                  <span className="absolute right-0 top-1 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-400 dark:border-slate-950" />
                </span>
                <span className="max-w-[92px] truncate text-xs font-bold text-slate-900 dark:text-white">{activeAudioSpace.hostName}</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* ========================================================================= */}
      {/* 🌟 SCENARIO A: FOR A GUEST                                                */}
      {/* Order:                                                                    */}
      {/* 1. 🔴 Live Now                                                            */}
      {/* 2. ⚡ Shorts                                                             */}
      {/* 3. 📖 Sermons & Teachings                                                 */}
      {/* 4. 🎵 Worship & Praise                                                    */}
      {/* 5. 🎙 Podcasts                                                            */}
      {/* 6. ⛪ Ministries                                                          */}
      {/* ========================================================================= */}
      {viewingMode === 'guest' && selectedFilter === 'All' && (
        <>
          {/* 1. 🔴 Live Now */}
          {renderGuestLiveSection()}

          {/* 2. ⚡ Shorts */}
          {shorts.length > 0 && renderShortsSection()}

          {/* 3. 📖 Sermons & Teachings */}
          {effectiveSermons.length > 0 && renderSermonsSection()}

          {/* 4. 🎵 Worship & Praise */}
          {effectiveWorship.length > 0 && renderWorshipSection()}

          {/* 5. 🎙 Podcasts */}
          {hasPodcastContent && renderPodcastsSection()}

          {/* 6. ⛪ Ministries */}
          {renderMinistriesSection(
            'Ministries & Sanctuaries',
            'Explore apostolic ministries broadcasting across the Kingdom'
          )}
        </>
      )}

      {/* ========================================================================= */}
      {/* 🌟 SCENARIO B: FOR A RETURNING LOGGED-IN VIEWER                           */}
      {/* Order:                                                                    */}
      {/* 1. 🔴 Your Churches Live                                                  */}
      {/* 2. ❤️ Continue Watching (when available)                                 */}
      {/* 3. 📅 Upcoming From Your Churches                                         */}
      {/* 4. ⚡ Shorts (when available)                                             */}
      {/* 5. 📖 Sermons (when available)                                           */}
      {/* 6. 🎵 Worship (when available)                                           */}
      {/* 7. 🎙 Podcasts (when available)                                          */}
      {/* 8. ⛪ Discover Ministries                                                 */}
      {/* ========================================================================= */}
      {viewingMode === 'returning' && selectedFilter === 'All' && (
        <>
          {/* 1. 🔴 Your Churches Live */}
          {renderNetworkLiveSection()}

          {/* 2. ❤️ Continue Watching */}
          {continueWatchingItems.length > 0 && renderContinueWatchingSection()}

          {/* 3. 📅 Upcoming From Your Churches */}
          {renderUpcomingSection()}

          {/* 4. ⚡ Shorts */}
          {shorts.length > 0 && renderShortsSection()}

          {/* 5. 📖 Sermons */}
          {effectiveSermons.length > 0 && renderSermonsSection()}

          {/* 6. 🎵 Worship */}
          {effectiveWorship.length > 0 && renderWorshipSection()}

          {/* 7. 🎙 Podcasts */}
          {hasPodcastContent && renderPodcastsSection()}

          {/* 8. ⛪ Discover Ministries */}
          {renderMinistriesSection(
            'Discover Ministries',
            'Expand your kingdom community and connect with new sanctuaries'
          )}
        </>
      )}

      {/* ========================================================================= */}
      {/* SINGLE CATEGORY FILTER VIEWS (WHEN USER CLICKS FILTER TABS)              */}
      {/* ========================================================================= */}
      {selectedFilter === 'Live' &&
        (viewingMode === 'returning'
          ? renderNetworkLiveSection()
          : renderGuestLiveSection())}
      {selectedFilter === 'Shorts' && renderShortsSection()}
      {selectedFilter === 'Sermons' && renderSermonsSection()}
      {selectedFilter === 'Worship' && renderWorshipSection()}
      {selectedFilter === 'Podcasts' && renderPodcastsSection()}
      {selectedFilter === 'Ministries' &&
        renderMinistriesSection(
          viewingMode === 'returning' ? 'Discover Ministries' : 'Ministries & Sanctuaries',
          'Explore ministries across the Kingdom'
        )}
    </div>
  );
}
