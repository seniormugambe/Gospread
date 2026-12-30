import { useState, useRef, useEffect, useLayoutEffect, useMemo, FormEvent } from 'react';
import {
  Play, 
  Pause, 
  Maximize2, 
  Copy, 
  Tv, 
  Compass, 
  Bookmark, 
  Search, 
  Bell, 
  Sparkles,
  ChevronRight,
  Radio as RadioIcon,
  Music,
  Heart,
  Send,
  Volume2,
  VolumeX,
  Share2,
  MessageSquare,
  FileText,
  CheckCircle2,
  Menu,
  Mic,
  ThumbsUp,
  ThumbsDown,
  MoreVertical,
  Clock,
  Radio,
  Flame,
  Mic2,
  Headphones,
  Plus,
  UserCheck,
  UserPlus,
  BellRing,
  BellOff,
  Church,
  Rss,
  DollarSign,
  Gift,
  Award,
  Calendar,
  User,
  X,
  History,
  Trash2,
  Sun,
  Moon,
  Building2,
  Server,
  ShieldCheck,
  Download,
  Settings,
  MessageSquareHeart,
  MessageSquarePlus,
  RadioTower
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import GospreadLogo from './components/GospreadLogo';
import youtubeGospelImg from './assets/images/youtube_gospel_ui_1785687242032.jpg';
import CreatePage, { StudioAction } from './components/CreatePage';
import CreateModalDropdown from './components/CreateModalDropdown';
import DiscoverMinistriesHub from './components/DiscoverMinistriesHub';
import UserProfilePage from './components/UserProfilePage';
import PublicUserProfile from './components/PublicUserProfile';
import FellowshipCommunityHub from './components/FellowshipCommunityHub';
import AccountSettingsModal from './components/AccountSettingsModal';
import FeedbackModal from './components/FeedbackModal';
import UserAccountMenuDropdown from './components/UserAccountMenuDropdown';
import ChannelProfileModal from './components/ChannelProfileModal';
import NotificationCenterModal from './components/NotificationCenterModal';
import GivingModal, { GivingTarget } from './components/GivingModal';
import DailyStreakModal from './components/DailyStreakModal';
import DailyPromiseModal from './components/DailyPromiseModal';
import GraceShortsModal from './components/GraceShortsModal';
import AuthModal, { UserSession } from './components/AuthModal';
import AuthPage from './components/AuthPage';
import { djangoApi } from './services/djangoApi';
import { GospreadNotification } from './services/djangoApi';
import VideoDownloadModal from './components/VideoDownloadModal';
import VideoPlayer from './components/VideoPlayer';
import VideoShareDialog from './components/VideoShareDialog';
import PictureInPictureWindow from './components/PictureInPictureWindow';
import LiveViewerTrendSparkline from './components/LiveViewerTrendSparkline';
import AudioPodcastPlayer from './components/AudioPodcastPlayer';
import AudioPodcastHub from './components/AudioPodcastHub';
import AudioSpaceStudio, { ActiveAudioSpace } from './components/AudioSpaceStudio';
import KingdomHomeFeed from './components/KingdomHomeFeed';
import StreamingVideoCard from './components/StreamingVideoCard';
import { SearchEngineOverlay } from './components/SearchEngineOverlay';
import { WatchHistoryView, WatchHistoryItem } from './components/WatchHistoryView';
import { MobileBottomNav } from './components/MobileBottomNav';
import ChurchLocationsCard from './components/ChurchLocationsCard';
import ChannelAvatar from './components/ChannelAvatar';
import LiveChatPanel from './components/LiveChatPanel';
import UpNextRail from './components/UpNextRail';
import FloatingReactions from './components/FloatingReactions';
import LiveBroadcastsHub from './components/LiveBroadcastsHub';
import ChurchScheduleTimetable from './components/ChurchScheduleTimetable';
import { 
  CHURCH_SCHEDULES,
  VideoStream, 
  AudioTrack,
  ChatMessage,
  ReactionType,
} from './data/gospelData';
import { ministryPath, parseAppRoute, profilePath, updatePageMetadata, videoPath } from './lib/routes';
import { Referrer, captureReferrerFromLocation } from './lib/invites';
import InviteBanner from './components/InviteBanner';

const LEGACY_PROFILE_PLACEHOLDERS = new Set([
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=80',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
]);

type MobileNavigationState = {
  activeTab: 'platform' | 'profile' | 'discover' | 'create' | 'auth';
  selectedCategory: string;
};

const MOBILE_NAVIGATION_STATE_KEY = 'gospreadMobileNavigation';
const WATCH_HISTORY_STORAGE_KEY = 'gospread_watch_history';

const getWatchHistoryStorageKey = (user: UserSession) => {
  if (!user.isLoggedIn) return `${WATCH_HISTORY_STORAGE_KEY}:guest`;

  const id = String(user.id ?? '').trim();
  const username = user.username.trim().toLowerCase();
  const email = user.email.trim().toLowerCase();
  const identity = id
    ? `id:${id}`
    : username
      ? `username:${username}`
      : email
        ? `email:${email}`
        : 'authenticated';

  return `${WATCH_HISTORY_STORAGE_KEY}:account:${encodeURIComponent(identity)}`;
};

const loadWatchHistory = (storageKey: string): WatchHistoryItem[] => {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item: any) => Boolean(item && (item.video?.title || item.title)))
          .map((item: any) => {
            if (!item.video && item.title) {
              return { video: item, watchedAt: item.watchedAt || Date.now() };
            }
            return item;
          });
      }
    }
  } catch (e) {
    console.error('Failed to load watch history:', e);
  }
  return [];
};

const isMobileNavigationTab = (tab: unknown): tab is MobileNavigationState['activeTab'] =>
  tab === 'platform' || tab === 'profile' || tab === 'discover' || tab === 'create' || tab === 'auth';

const getMobileNavigationState = (historyState: unknown): MobileNavigationState | null => {
  if (!historyState || typeof historyState !== 'object') return null;

  const mobileNavigation = (historyState as Record<string, unknown>)[MOBILE_NAVIGATION_STATE_KEY];
  if (!mobileNavigation || typeof mobileNavigation !== 'object') return null;

  const { activeTab, selectedCategory } = mobileNavigation as Record<string, unknown>;
  if (!isMobileNavigationTab(activeTab) || typeof selectedCategory !== 'string') return null;

  return {
    activeTab,
    selectedCategory,
  };
};

export default function App() {
  // 🌤️ Sky Light Theme State (Defaulting to the requested Heavenly Sky Light Theme)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('gospread_theme');
      if (saved === 'dark') return 'dark';
    } catch (e) {
      console.error(e);
    }
    return 'light';
  });

  useEffect(() => {
    try {
      localStorage.setItem('gospread_theme', theme);
      if (theme === 'light') {
        document.documentElement.classList.add('light-theme');
        document.documentElement.classList.remove('dark');
      } else {
        document.documentElement.classList.remove('light-theme');
        document.documentElement.classList.add('dark');
      }
    } catch (e) {
      console.error(e);
    }
  }, [theme]);

  const [activeTab, setActiveTab] = useState<'platform' | 'generated' | 'create' | 'profile' | 'public-profile' | 'history' | 'discover' | 'community' | 'auth'>(() => {
    const params = new URLSearchParams(window.location.search);
    const hasPasswordReset = params.has('password_reset_uid') && params.has('password_reset_token');
    const hasEmailVerification = params.has('email_verify_uid') && params.has('email_verify_token');
    return hasPasswordReset || hasEmailVerification ? 'auth' : 'platform';
  });
  const [routePath, setRoutePath] = useState(() => window.location.pathname);
  const currentRoute = parseAppRoute(routePath);
  const [selectedCommunityPostId, setSelectedCommunityPostId] = useState<string | null>(null);
  const [inviteReferrer, setInviteReferrer] = useState<Referrer | null>(() => captureReferrerFromLocation());
  const [homeNavigationKey, setHomeNavigationKey] = useState(0);
  const mainContentRef = useRef<HTMLElement>(null);
  const scrollToTop = () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    mainContentRef.current?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  };

  useLayoutEffect(() => {
    scrollToTop();
  }, [homeNavigationKey]);

  const isSuppressedAudioSpace = (roomName?: string) => {
    if (!roomName) return false;
    try {
      const endedRooms = JSON.parse(localStorage.getItem('gospread_ended_audio_spaces') || '[]');
      return Array.isArray(endedRooms) && endedRooms.includes(roomName);
    } catch {
      return false;
    }
  };

  const isFreshActiveAudioSpace = (space?: ActiveAudioSpace | null) => {
    if (!space?.roomName || !space.startedAt) return false;
    const ageMs = Date.now() - space.startedAt;
    return ageMs >= 0 && ageMs < 12 * 60 * 60 * 1000;
  };

  const clearActiveAudioSpaceState = (roomName?: string) => {
    localStorage.removeItem('gospread_active_audio_space');
    if (roomName) {
      try {
        const endedRooms = JSON.parse(localStorage.getItem('gospread_ended_audio_spaces') || '[]');
        const nextEnded = Array.isArray(endedRooms) ? [...new Set([...endedRooms, roomName])] : [roomName];
        localStorage.setItem('gospread_ended_audio_spaces', JSON.stringify(nextEnded));
      } catch {
        localStorage.setItem('gospread_ended_audio_spaces', JSON.stringify([roomName]));
      }
    }
    return null;
  };

  const [activeAudioSpace, setActiveAudioSpace] = useState<ActiveAudioSpace | null>(() => {
    try {
      const saved = localStorage.getItem('gospread_active_audio_space');
      const space = saved ? JSON.parse(saved) as ActiveAudioSpace : null;
      if (!space || isSuppressedAudioSpace(space.roomName) || !isFreshActiveAudioSpace(space)) {
        if (space?.roomName) localStorage.removeItem('gospread_active_audio_space');
        return null;
      }
      return space;
    } catch {
      return null;
    }
  });
  const [activeAudioSpaces, setActiveAudioSpaces] = useState<ActiveAudioSpace[]>([]);

  useEffect(() => {
    const audioSpaceChannel = typeof window !== 'undefined' && 'BroadcastChannel' in window
      ? new BroadcastChannel('gospread_audio_space')
      : null;

    if (audioSpaceChannel) {
      audioSpaceChannel.onmessage = (event: MessageEvent<ActiveAudioSpace | null>) => {
        const space = event.data || null;
        setActiveAudioSpace(isSuppressedAudioSpace(space?.roomName) ? null : space);
      };
    }

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== 'gospread_active_audio_space') return;
      try {
        const space = event.newValue ? JSON.parse(event.newValue) as ActiveAudioSpace : null;
        setActiveAudioSpace(isSuppressedAudioSpace(space?.roomName) ? null : space);
      } catch {
        setActiveAudioSpace(null);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      audioSpaceChannel?.close();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const syncActiveAudioSpace = async () => {
      try {
        const spaces = await djangoApi.getActiveAudioSpaces();
        if (!active) return;
        const requestedRoomName = new URLSearchParams(window.location.search).get('audio_space');
        const visibleSpaces = (spaces || []).filter(space => !isSuppressedAudioSpace(space.room_name));
        const nextSpaces = visibleSpaces.map(space => ({
          title: space.title,
          topic: space.topic,
          hostName: space.host_name,
          hostId: space.host_id,
          ministryName: space.ministry_name,
          startedAt: Date.parse(space.started_at) || Date.now(),
          roomName: space.room_name,
        }));
        setActiveAudioSpaces(nextSpaces);
        const nextSpace = nextSpaces.find(space => space.roomName === requestedRoomName) || nextSpaces[0];
        if (nextSpace) {
          setActiveAudioSpace(nextSpace);
          localStorage.setItem('gospread_active_audio_space', JSON.stringify(nextSpace));
        } else {
          setActiveAudioSpace(null);
          localStorage.removeItem('gospread_active_audio_space');
        }
      } catch (error) {
        console.warn('[Audio Space] Metadata sync notice:', error);
      }
    };

    void syncActiveAudioSpace();
    if (new URLSearchParams(window.location.search).has('audio_space')) {
      setSelectedCategory('Podcasts');
    }
    const interval = window.setInterval(syncActiveAudioSpace, 10000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const handleAudioSpaceChange = (space: ActiveAudioSpace | null, endedRoomName?: string) => {
    const previousRoomName = endedRoomName || activeAudioSpace?.roomName;
    setActiveAudioSpace(space);
    if (!space) setInitialStudioAction('choose');
    // Keep the host room mounted while the app navigates between pages.
    try {
      if (space) {
        localStorage.setItem('gospread_active_audio_space', JSON.stringify(space));
        const endedRooms = JSON.parse(localStorage.getItem('gospread_ended_audio_spaces') || '[]');
        const filteredEnded = Array.isArray(endedRooms) ? endedRooms.filter((room: string) => room !== space.roomName) : [];
        localStorage.setItem('gospread_ended_audio_spaces', JSON.stringify(filteredEnded));
      } else {
        clearActiveAudioSpaceState(previousRoomName);
        const url = new URL(window.location.href);
        url.searchParams.delete('audio_space');
        window.history.replaceState({}, '', url);
      }
      if ('BroadcastChannel' in window) {
        const audioSpaceChannel = new BroadcastChannel('gospread_audio_space');
        audioSpaceChannel.postMessage(space);
        audioSpaceChannel.close();
      }
    } catch (error) {
      console.error(error);
    }
  };
  const [initialAuthMode, setInitialAuthMode] = useState<'signin' | 'signup'>('signin');

  const handleOpenAuthPage = (mode: 'signin' | 'signup' = 'signin') => {
    setInitialAuthMode(mode);
    setActiveTab('auth');
    setIsPipDocked(false);
    setActiveVideo(null);
  };
  const [videoStreams, setVideoStreams] = useState<VideoStream[]>([]);
  const playbackSessionsRef = useRef(new Map<string, string>());
  const playbackAnalyticsEnabledRef = useRef(false);
  const [shorts, setShorts] = useState<VideoStream[]>([]);
  const [churches, setChurches] = useState<Awaited<ReturnType<typeof djangoApi.getChurchLocations>>>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  useEffect(() => {
    scrollToTop();
  }, [activeTab, selectedCategory]);

  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  );
  useEffect(() => {
    const mobileBreakpoint = window.matchMedia('(max-width: 767px)');
    const closeSidebarOnMobile = (event: MediaQueryListEvent) => {
      if (event.matches) setIsSidebarOpen(false);
    };

    mobileBreakpoint.addEventListener('change', closeSidebarOnMobile);
    return () => mobileBreakpoint.removeEventListener('change', closeSidebarOnMobile);
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [isYoutubeLoading, setIsYoutubeLoading] = useState(false);

  // Home content comes only from published backend media.
  useEffect(() => {
    let isMounted = true;
    setIsYoutubeLoading(false);
    const loadChurches = async () => {
      try {
        const backendChurches = await djangoApi.getChurchLocations();
        if (isMounted) setChurches(backendChurches);
      } catch (e) {
        console.warn('Backend churches notice (home page intentionally empty):', e);
      }
    };
    const refreshPlatformVideos = async () => {
      try {
        const backendVideos = await djangoApi.getVideos();
        if (isMounted) setVideoStreams(backendVideos);
      } catch (error) {
        console.warn('Backend videos notice:', error);
      }
    };
    const refreshShorts = async () => {
      try {
        const backendShorts = await djangoApi.getShorts();
        if (isMounted) setShorts(backendShorts);
      } catch (error) {
        console.warn('Backend shorts notice:', error);
      }
    };

    void loadChurches();
    void refreshPlatformVideos();
    void refreshShorts();

    const refreshInterval = window.setInterval(() => {
      void refreshPlatformVideos();
      void refreshShorts();
    }, 30_000);
    return () => {
      isMounted = false;
      window.clearInterval(refreshInterval);
    };
  }, []);

  const [userSession, setUserSession] = useState<UserSession>(() => {
    try {
      const saved = localStorage.getItem('gospread_user_session');
      if (saved) {
        const session = JSON.parse(saved) as UserSession;
        if (LEGACY_PROFILE_PLACEHOLDERS.has(session.avatarUrl || '') || LEGACY_PROFILE_PLACEHOLDERS.has(session.avatar || '')) {
          return { ...session, avatarUrl: '', avatar: '' };
        }
        return session;
      }
    } catch (e) {
      console.error(e);
    }
    return {
      id: '',
      username: '',
      email: '',
      fullName: '',
      churchName: '',
      ministryName: '',
      avatarUrl: '',
      isLoggedIn: false,
      token: ''
    };
  });

  // 🕒 Watch History State & Local Persistence
  const watchHistoryStorageKey = getWatchHistoryStorageKey(userSession);
  const [storedWatchHistory, setStoredWatchHistory] = useState<{
    storageKey: string;
    items: WatchHistoryItem[];
  }>(() => ({
    storageKey: watchHistoryStorageKey,
    items: loadWatchHistory(watchHistoryStorageKey),
  }));

  useEffect(() => {
    setStoredWatchHistory(current => current.storageKey === watchHistoryStorageKey
      ? current
      : {
          storageKey: watchHistoryStorageKey,
          items: loadWatchHistory(watchHistoryStorageKey),
        });
  }, [watchHistoryStorageKey]);

  const accountWatchHistory = storedWatchHistory.storageKey === watchHistoryStorageKey
    ? storedWatchHistory.items
    : [];

  // Saved snapshots can outlive their media (old thumbnails, deleted uploads). Once the
  // catalog has loaded, show fresh metadata and hide entries the backend no longer serves.
  const watchHistory = useMemo(() => {
    const catalog = new Map<string, VideoStream>();
    [...shorts, ...videoStreams].forEach(v => catalog.set(String(v.id), v));
    if (catalog.size === 0) return accountWatchHistory;
    return accountWatchHistory.flatMap(item => {
      if (!item?.video?.id) return [];
      const fresh = catalog.get(String(item.video.id));
      return fresh ? [{ ...item, video: fresh }] : [];
    });
  }, [accountWatchHistory, videoStreams, shorts]);

  const addToWatchHistory = (video: VideoStream) => {
    if (!video?.id) return;
    setStoredWatchHistory(previous => {
      const current = previous.storageKey === watchHistoryStorageKey
        ? previous.items
        : loadWatchHistory(watchHistoryStorageKey);
      const videoId = String(video.id);
      const filtered = current.filter(item =>
        Boolean(item?.video?.id && String(item.video.id) !== videoId)
      );
      const updated = [{ video, watchedAt: Date.now() }, ...filtered].slice(0, 30);
      try {
        localStorage.setItem(watchHistoryStorageKey, JSON.stringify(updated));
      } catch (err) {
        console.error(err);
      }
      return { storageKey: watchHistoryStorageKey, items: updated };
    });
  };

  const handlePlaybackStarted = (video: VideoStream) => {
    addToWatchHistory(video);
    if (!video.isLive && !video.isShort && /^\d+$/.test(video.id)) {
      playbackSessionsRef.current.set(video.id, crypto.randomUUID());
      if (playbackSessionsRef.current.size > 20) {
        const oldestVideoId = playbackSessionsRef.current.keys().next().value;
        if (oldestVideoId) playbackSessionsRef.current.delete(oldestVideoId);
      }
    }
  };

  const handlePlaybackProgress = (video: VideoStream, positionSeconds: number, completed: boolean) => {
    if (!video?.id) return;
    const isEligibleSermon = !video.isLive && !video.isShort && /^\d+$/.test(video.id);
    if (userSession?.isLoggedIn && isEligibleSermon) {
      void djangoApi.updateWatchProgress(video.id, Math.max(0, Math.floor(positionSeconds)), completed).catch((error) => {
        console.warn('Watch progress update notice:', error);
      });
      if (playbackAnalyticsEnabledRef.current) {
        const sessionId = playbackSessionsRef.current.get(video.id) || crypto.randomUUID();
        playbackSessionsRef.current.set(video.id, sessionId);
        void djangoApi.queuePlaybackHeartbeat(
          userSession.id,
          Number(video.id),
          sessionId,
          crypto.randomUUID(),
          Math.max(0, Math.floor(positionSeconds)),
        ).catch((error) => {
          console.warn('Playback heartbeat notice:', error);
        });
      }
    }
  };

  const removeFromWatchHistory = (videoId: string) => {
    setStoredWatchHistory(previous => {
      const current = previous.storageKey === watchHistoryStorageKey
        ? previous.items
        : loadWatchHistory(watchHistoryStorageKey);
      const updated = current.filter(item => Boolean(item && item.video && item.video.id !== videoId));
      try {
        localStorage.setItem(watchHistoryStorageKey, JSON.stringify(updated));
      } catch (err) {
        console.error(err);
      }
      return { storageKey: watchHistoryStorageKey, items: updated };
    });
  };

  const clearWatchHistory = () => {
    setStoredWatchHistory({ storageKey: watchHistoryStorageKey, items: [] });
    localStorage.removeItem(watchHistoryStorageKey);
  };

  // Watch view state & Channel Following state
  const [activeVideo, setActiveVideo] = useState<VideoStream | null>(null);
  const [sharingVideo, setSharingVideo] = useState<VideoStream | null>(null);
  useEffect(() => {
    if (!activeVideo) return;

    const refreshedVideo = videoStreams.find(
      (video) => video.id === activeVideo.id && video.title === activeVideo.title
    );
    if (
      refreshedVideo &&
      (refreshedVideo.videoUrl !== activeVideo.videoUrl ||
        refreshedVideo.streamUrl !== activeVideo.streamUrl ||
        refreshedVideo.channelAvatar !== activeVideo.channelAvatar)
    ) {
      setActiveVideo(refreshedVideo);
    }
  }, [activeVideo, videoStreams]);

  const [isPipDocked, setIsPipDocked] = useState(false);
  const [subscribedChannels, setSubscribedChannels] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('gospread_subscribed_channels');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return [];
  });
  const [followerCounts, setFollowerCounts] = useState<Record<string, number>>({});
  const [bellSettings, setBellSettings] = useState<Record<string, 'all' | 'personalized' | 'none'>>({});
  const [selectedChannelModal, setSelectedChannelModal] = useState<string | null>(null);
  const [followToast, setFollowToast] = useState<string | null>(null);

  const navigateTo = (path: string, replace = false) => {
    if (window.location.pathname !== path) {
      window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
    }
    setRoutePath(path);
  };

  const openChannelProfile = (channelName: string) => {
    setSelectedChannelModal(channelName);
    const church = churches.find(item => item.name.toLowerCase() === channelName.toLowerCase());
    if (church) navigateTo(ministryPath(church.slug || church.id));
  };

  const openUserProfile = (username: string) => {
    const handle = username.replace(/^@/, '');
    if (!handle) return;
    setSelectedChannelModal(null);
    setActiveVideo(null);
    setIsPipDocked(false);
    setActiveTab(userSession.isLoggedIn && userSession.username === handle ? 'profile' : 'public-profile');
    navigateTo(profilePath(handle));
  };

  const openMinistry = (ministryId: string) => {
    const ministry = churches.find(item => item.slug === ministryId || item.id === ministryId);
    if (!ministry) return;
    setActiveTab('discover');
    setSelectedChannelModal(ministry.name);
    navigateTo(ministryPath(ministryId));
  };

  // Church Membership & Member Count State
  const [joinedChurches, setJoinedChurches] = useState<string[]>(() => {
    const saved = localStorage.getItem('gospread_joined_churches');
    return saved ? JSON.parse(saved) : [];
  });

  const [churchMemberCounts, setChurchMemberCounts] = useState<Record<string, number>>(() => {
    const saved = localStorage.getItem('gospread_church_member_counts');
    return saved ? JSON.parse(saved) : {};
  });

  const [dualJoinNotification, setDualJoinNotification] = useState<{
    churchName: string;
    userNotice: string;
    churchNotice: string;
  } | null>(null);

  const handleToggleJoinChurch = (churchName: string) => {
    if (!userSession.isLoggedIn) {
      handleOpenAuthPage('signin');
      return;
    }
    setJoinedChurches(prev => {
      const isAlreadyJoined = prev.some(c => c.toLowerCase() === churchName.toLowerCase());
      const updated = isAlreadyJoined
        ? prev.filter(c => c.toLowerCase() !== churchName.toLowerCase())
        : [...prev, churchName];

      localStorage.setItem('gospread_joined_churches', JSON.stringify(updated));

      // Update church member count
      setChurchMemberCounts(mc => {
        const current = mc[churchName] || 0;
        const newCount = Math.max(0, current + (isAlreadyJoined ? -1 : 1));
        const updatedMc = { ...mc, [churchName]: newCount };
        localStorage.setItem('gospread_church_member_counts', JSON.stringify(updatedMc));
        return updatedMc;
      });

      // Auto-follow if joining
      if (!isAlreadyJoined && !subscribedChannels.some(s => s.toLowerCase() === churchName.toLowerCase())) {
        setSubscribedChannels(sub => [...sub, churchName]);
      }

      if (!isAlreadyJoined) {
        setDualJoinNotification({
          churchName,
          userNotice: `🎉 Welcome to ${churchName}! You are now an official registered member. Certificate of Fellowship issued!`,
          churchNotice: `⛪ Admin Log Alert: New member registration notification sent to ${churchName} pastoral team.`
        });
        setTimeout(() => setDualJoinNotification(null), 8000);
      } else {
        setFollowToast(`You left ${churchName} church membership.`);
        setTimeout(() => setFollowToast(null), 3000);
      }

      return updated;
    });
  };

  const [autoJoinAudioSpace, setAutoJoinAudioSpace] = useState(false);
  
  // Video player controls state
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // Audio player state
  const [currentAudio, setCurrentAudio] = useState<AudioTrack | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [audioQueue, setAudioQueue] = useState<AudioTrack[]>([]);

  const handlePlayAudioTrack = (track: AudioTrack) => {
    if (currentAudio?.id === track.id) {
      setIsAudioPlaying(!isAudioPlaying);
    } else {
      setCurrentAudio(track);
      setIsAudioPlaying(true);
      setIsVideoPlaying(false);
    }
  };

  const handleAddToAudioQueue = (track: AudioTrack) => {
    if (!audioQueue.some((t) => t.id === track.id)) {
      setAudioQueue((prev) => [...prev, track]);
    }
  };

  // Saved / Prayer
  const [likedVideos, setLikedVideos] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [prayerModalOpen, setPrayerModalOpen] = useState(false);
  const [prayerText, setPrayerText] = useState('');
  const [prayerSubmitted, setPrayerSubmitted] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);

  // 💳 Giving & Payments State
  const [showGivingModal, setShowGivingModal] = useState(false);
  const [givingModalTarget, setGivingModalTarget] = useState<GivingTarget | null>(null);
  const [totalGivingAmount, setTotalGivingAmount] = useState(0);
  const [givingToast, setGivingToast] = useState<string | null>(null);

  // 🔥 Gamification & UI/UX Psychology Engagement State
  const [showStreakModal, setShowStreakModal] = useState(false);
  const [showPromiseModal, setShowPromiseModal] = useState(false);
  const [showShortsModal, setShowShortsModal] = useState(false);
  const [selectedShortId, setSelectedShortId] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showUserAccountDropdown, setShowUserAccountDropdown] = useState(false);
  const [showNotificationCenter, setShowNotificationCenter] = useState(false);
  const [notifications, setNotifications] = useState<GospreadNotification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);

  useEffect(() => {
    if (!userSession.isLoggedIn) {
      setNotifications([]);
      setUnreadNotificationCount(0);
      return;
    }

    let active = true;
    let reconnectTimer: number | null = null;
    const streamController = new AbortController();
    const refresh = async () => {
      try {
        const inbox = await djangoApi.getNotifications();
        if (active) {
          setNotifications(inbox.notifications);
          setUnreadNotificationCount(inbox.unread_count);
        }
      } catch (error) {
        console.warn('Could not refresh notifications:', error);
      }
    };

    const connectStream = async () => {
      try {
        await djangoApi.streamNotifications((inbox) => {
          if (active) {
            setNotifications(inbox.notifications);
            setUnreadNotificationCount(inbox.unread_count);
          }
        }, streamController.signal);
      } catch (error) {
        if (active && !(error instanceof DOMException && error.name === 'AbortError')) {
          console.warn('Notification stream disconnected:', error);
        }
      }
      if (active) {
        reconnectTimer = window.setTimeout(connectStream, 3000);
      }
    };

    void refresh();
    void connectStream();
    const fallbackInterval = window.setInterval(refresh, 60_000);
    return () => {
      active = false;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      streamController.abort();
      window.clearInterval(fallbackInterval);
    };
  }, [userSession.isLoggedIn]);
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [downloadingVideo, setDownloadingVideo] = useState<VideoStream | null>(null);

  const handleOpenDownloadModal = (videoToDownload?: VideoStream | null) => {
    setDownloadingVideo(videoToDownload || activeVideo);
    setShowDownloadModal(true);
  };
  useEffect(() => {
    let isMounted = true;
    void djangoApi.getDiscoveryConfig().then((config) => {
      if (!isMounted) return;
      playbackAnalyticsEnabledRef.current = config.playback_analytics_enabled;
      if (config.playback_analytics_enabled && userSession.isLoggedIn && userSession.id) {
        void djangoApi.flushPlaybackEvents(userSession.id).catch((error) => {
          console.warn('Queued playback event notice:', error);
        });
      }
    }).catch((error) => {
      console.warn('Discovery configuration notice:', error);
    });
    return () => { isMounted = false; };
  }, [userSession.id, userSession.isLoggedIn]);

  useEffect(() => {
    if (!userSession.isLoggedIn || !userSession.id) return;
    const flushWhenOnline = () => {
      if (!playbackAnalyticsEnabledRef.current) return;
      void djangoApi.flushPlaybackEvents(userSession.id).catch((error) => {
        console.warn('Queued playback event notice:', error);
      });
    };
    window.addEventListener('online', flushWhenOnline);
    return () => window.removeEventListener('online', flushWhenOnline);
  }, [userSession.id, userSession.isLoggedIn]);

  const HeaderProfileIcon = {
    church: Church,
    heart: Heart,
    music: Music,
    sparkles: Sparkles,
    flame: Flame,
    user: User,
  }[userSession.profileIcon || 'user'] || User;
  const [streakDays, setStreakDays] = useState(0);
  const [praiseXp, setPraiseXp] = useState(0);

  const openProtectedTab = (tab: 'profile' | 'history' | 'create') => {
    const accessToken = djangoApi.getAccessToken() || userSession.token;
    if (!userSession.isLoggedIn && !accessToken) {
      handleOpenAuthPage('signin');
      return;
    }
    if (accessToken && !djangoApi.getAccessToken()) {
      djangoApi.setTokens(accessToken);
    }
    if (accessToken && !userSession.isLoggedIn) {
      setUserSession(previous => ({ ...previous, isLoggedIn: true, token: accessToken }));
    }
    setActiveTab(tab);
  };

  const handleClaimDailyReward = (xpGained: number) => {
    setPraiseXp(prev => prev + xpGained);
    setStreakDays((prev: number) => Math.min(7, prev + 1));
  };

  const handleOpenGiving = (target?: GivingTarget) => {
    setGivingModalTarget(target || {
      id: 'platform-global',
      name: 'Gospread Global Mission Fund',
      avatar: 'https://images.unsplash.com/photo-1510511459019-5dda7724fd87?auto=format&fit=crop&w=120&q=80',
      type: 'platform',
      categoryTitle: 'Global Gospel Broadcasting & Satellite Network'
    });
    setShowGivingModal(true);
  };

  const handlePaymentSuccess = (amount: number, targetName: string, givingType: string) => {
    setTotalGivingAmount(prev => prev + amount);
    setGivingToast(`🙌 Seed of $${amount} received for ${targetName}! God bless your cheerful giving.`);
    
    // Add Super Amen highlight message to chat if watching active live stream
    if (givingType === 'super_amen' && activeVideo) {
      setChatMessages(prev => [
        ...prev,
        {
          id: `super-amen-${Date.now()}`,
          user: 'Senior Member (Super Amen)',
          text: `🙌 Sowed $${amount} Super Amen Blessing for ${activeVideo.speakerOrArtist}!`,
          time: 'Just now',
          badge: 'VIP',
          reactionCount: 5,
          reactions: { amen: 3, fire: 2, heart: 0, pray: 0 },
          userReactions: ['amen']
        }
      ]);
    }

    setTimeout(() => setGivingToast(null), 4500);
  };
  
  // Showcase state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const audioTimerRef = useRef<NodeJS.Timeout | null>(null);

  const promptText = "A sleek dark-themed YouTube style Gospel streaming interface mockup, featuring a centered search bar, top category filter chips, main live worship video player with live chat panel, grid of video thumbnails, and 24/7 praise audio stream cards.";

  const categories: { label: string; icon: any; count?: number }[] = [
    { label: 'All', icon: Compass },
    { label: 'Live', icon: Tv },
    { label: 'Sermons', icon: Mic2 },
    { label: 'Worship', icon: Music },
    { label: 'Podcasts', icon: Headphones },
    { label: 'Ministries', icon: Building2 },
  ];

  // Category options

  const toggleSubscribe = (channelName: string) => {
    if (!userSession.isLoggedIn) {
      handleOpenAuthPage('signin');
      return;
    }
    const church = churches.find(item => item.name.toLowerCase() === channelName.toLowerCase());
    if (church?.slug) {
      void djangoApi.toggleChurchFollow(church.slug).then((result) => {
        setBellSettings(bs => ({
          ...bs,
          [channelName]: result.bell_mode,
        }));
      }).catch((error) => {
        console.warn('Could not sync follow preference:', error);
      });
    }
    setSubscribedChannels(prev => {
      const isSubbed = prev.some(c => c.toLowerCase() === channelName.toLowerCase());
      const newSubbed = isSubbed 
        ? prev.filter(c => c.toLowerCase() !== channelName.toLowerCase()) 
        : [...prev, channelName];

      try {
        localStorage.setItem('gospread_subscribed_channels', JSON.stringify(newSubbed));
      } catch (e) {
        console.error(e);
      }
      
      // Update follower count
      setFollowerCounts(fc => ({
        ...fc,
        [channelName]: Math.max(0, (fc[channelName] || 1000) + (isSubbed ? -1 : 1))
      }));

      // Trigger notification toast
      if (!isSubbed) {
        setFollowToast(`🔔 Following ${channelName}! Added to your Following feed. (Create an account anytime to sync)`);
        setBellSettings(bs => ({ ...bs, [channelName]: 'all' }));
      } else {
        setFollowToast(`Unfollowed ${channelName}`);
      }
      setTimeout(() => setFollowToast(null), 3500);

      return newSubbed;
    });
  };

  const handleBellChange = (channelName: string, setting: 'all' | 'personalized' | 'none') => {
    setBellSettings(prev => ({ ...prev, [channelName]: setting }));
    const church = churches.find(item => item.name.toLowerCase() === channelName.toLowerCase());
    if (church?.slug) {
      void djangoApi.setChurchNotificationPreference(church.slug, setting).catch((error) => {
        console.warn('Could not sync notification preference:', error);
      });
    }
    setFollowToast(`Notification preference for ${channelName} updated to: ${setting.toUpperCase()}`);
    setTimeout(() => setFollowToast(null), 3000);
  };

  const getChannelAvatar = (channelName: string) => {
    const match = videoStreams.find(v => 
      v.churchOrMinistry.toLowerCase().includes(channelName.toLowerCase()) || 
      v.speakerOrArtist.toLowerCase().includes(channelName.toLowerCase())
    );
    if (match) return match.channelAvatar;
    const subMatch = churches.find(c => c.name.toLowerCase().includes(channelName.toLowerCase()));
    if (subMatch) return subMatch.avatar;
    return '';
  };

  const subscriptionChannels = churches.map(church => ({
    name: church.name,
    avatar: church.avatar,
    liveNow: videoStreams.some(video => video.churchOrMinistry === church.name && video.isLive),
  }));

  const toggleLike = (videoId: string) => {
    if (!userSession.isLoggedIn) {
      handleOpenAuthPage('signin');
      return;
    }
    setLikedVideos(prev =>
      prev.includes(videoId) ? prev.filter(id => id !== videoId) : [...prev, videoId]
    );
  };

  const toggleSave = (id: string) => {
    if (!userSession.isLoggedIn) {
      handleOpenAuthPage('signin');
      return;
    }
    setSavedIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleSendChatMessage = (text: string) => {
    if (!userSession.isLoggedIn) {
      handleOpenAuthPage('signin');
      return;
    }
    if (!text.trim()) return;
    const msg: ChatMessage = {
      id: `c-${Date.now()}`,
      user: 'You',
      text: text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isPrayer: false,
      reactionCount: 0,
      reactions: { amen: 0, fire: 0, heart: 0, pray: 0 },
      userReactions: []
    };
    setChatMessages(prev => [...prev, msg]);
  };

  const handleToggleReaction = (messageId: string, reactionType: ReactionType) => {
    if (!userSession.isLoggedIn) {
      handleOpenAuthPage('signin');
      return;
    }
    setChatMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId) return msg;

        const userReactions = msg.userReactions || [];
        const reactions = msg.reactions || { amen: 0, fire: 0, heart: 0, pray: 0 };
        const hasAlreadyReacted = userReactions.includes(reactionType);

        const newUserReactions = hasAlreadyReacted
          ? userReactions.filter((r) => r !== reactionType)
          : [...userReactions, reactionType];

        const currentCount = reactions[reactionType] || 0;
        const newCountForType = hasAlreadyReacted
          ? Math.max(0, currentCount - 1)
          : currentCount + 1;

        const newReactions = {
          ...reactions,
          [reactionType]: newCountForType
        };

        const newTotalCount = Object.values(newReactions).reduce((sum: number, val: number) => sum + val, 0);

        return {
          ...msg,
          userReactions: newUserReactions,
          reactions: newReactions,
          reactionCount: newTotalCount
        };
      })
    );
  };

  const handleSelectVideo = (video: VideoStream, updateUrl = true) => {
    setActiveVideo(video);
    setIsVideoPlaying(false);
    setIsAudioPlaying(false);
    setActiveTab('platform');
    setSelectedCommunityPostId(null);
    if (updateUrl) navigateTo(videoPath(video.id, video.title));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const storedState = window.history.state;
    const currentHistoryState =
      storedState && typeof storedState === 'object' ? storedState : {};
    window.history.replaceState({
      ...currentHistoryState,
      [MOBILE_NAVIGATION_STATE_KEY]: {
        activeTab,
        selectedCategory,
      } satisfies MobileNavigationState,
    }, '', window.location.href);

    const handlePopState = (event: PopStateEvent) => {
      setRoutePath(window.location.pathname);
      const mobileNavigation = getMobileNavigationState(event.state);
      if (mobileNavigation) {
        setActiveTab(mobileNavigation.activeTab);
        setSelectedCategory(mobileNavigation.selectedCategory);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const route = parseAppRoute(routePath);
    if (route.kind === 'home') return;

    if (route.kind === 'video') {
      const video = [...videoStreams, ...shorts].find(item => item.id === route.id);
      if (video) {
        handleSelectVideo(video, false);
        updatePageMetadata({
          title: `${video.title} | Gospread`,
          description: `Watch ${video.title} by ${video.speakerOrArtist} on Gospread.`,
          path: videoPath(video.id, video.title),
          image: video.thumbnail,
        });
      }
      return;
    }

    if (route.kind === 'profile') {
      if (userSession.isLoggedIn && userSession.username === route.name) {
        setActiveTab('profile');
        setSelectedChannelModal(null);
        setSelectedCommunityPostId(null);
        updatePageMetadata({
          title: `${userSession.fullName || userSession.username} | Gospread`,
          description: `Visit ${userSession.fullName || userSession.username}'s profile on Gospread.`,
          path: profilePath(userSession.username),
          image: userSession.avatarUrl || userSession.avatar,
        });
        return;
      }
      setActiveTab('public-profile');
      setActiveVideo(null);
      setIsPipDocked(false);
      setSelectedCommunityPostId(null);
      setSelectedChannelModal(null);
      return;
    }

    if (route.kind === 'ministry') {
      const church = churches.find(item => item.slug === route.id || item.id === route.id);
      const ministryName = church?.name;
      if (ministryName) {
        setActiveTab('discover');
        setSelectedCommunityPostId(null);
        setSelectedChannelModal(ministryName);
        updatePageMetadata({
          title: `${ministryName} | Gospread`,
          description: `Visit the digital home of ${ministryName} on Gospread.`,
          path: ministryPath(route.id),
          image: church?.coverImage || church?.avatar,
        });
      }
      return;
    }

    setActiveTab('community');
    setActiveVideo(null);
    setIsPipDocked(false);
    setSelectedChannelModal(null);
    setSelectedCommunityPostId(route.id);
  }, [routePath, shorts, videoStreams, churches, userSession]);

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(promptText);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handleSubmitPrayer = (e: FormEvent) => {
    e.preventDefault();
    if (!prayerText.trim()) return;
    setPrayerSubmitted(true);
    setTimeout(() => {
      setPrayerSubmitted(false);
      setPrayerModalOpen(false);
      setPrayerText('');
    }, 1800);
  };

  const [isCreateDropdownOpen, setIsCreateDropdownOpen] = useState(false);
  const [initialStudioAction, setInitialStudioAction] = useState<StudioAction>('choose');
  const [initialUploadSource, setInitialUploadSource] = useState<'device' | 'url' | 'youtube'>('device');

  const handleCreateMenuSelect = (action: StudioAction, importSource: 'device' | 'url' | 'youtube' = 'device') => {
    if (action === 'audio_space' && activeAudioSpace) {
      const isCurrentUserHost = Boolean(
        userSession?.isLoggedIn &&
        activeAudioSpace.hostId &&
        String(activeAudioSpace.hostId) === String(userSession.id)
      );
      if (!isCurrentUserHost) {
        setSelectedCategory('Podcasts');
        setAutoJoinAudioSpace(true);
        setIsCreateDropdownOpen(false);
        return;
      }
    }
    setInitialStudioAction(action);
    setInitialUploadSource(importSource);
    openProtectedTab('create');
    setIsCreateDropdownOpen(false);
  };

  const handlePublishSuccess = (newStream: VideoStream) => {
    if (newStream.mediaKind === 'audio') {
      setActiveVideo(null);
      setIsVideoPlaying(false);
      setCurrentAudio({
        id: `sermon-audio-${newStream.id}`,
        title: newStream.title,
        artistOrPreacher: newStream.speakerOrArtist,
        albumOrSeries: newStream.churchOrMinistry,
        channelAvatar: newStream.channelAvatar,
        category: 'Audio Sermon',
        coverUrl: newStream.thumbnail,
        duration: newStream.duration || '',
        lyricsOrNotes: newStream.description,
        audioUrl: newStream.videoUrl,
      });
      setIsAudioPlaying(false);
      setSelectedCategory('Podcasts');
      setActiveTab('platform');
      return;
    }

    if (newStream.isShort) {
      // Short-form clip — goes into the shorts reel
      setShorts(prev => [newStream, ...prev.filter(s => s.id !== newStream.id)]);
    } else {
      // Normal video — prepend to the main feed
      setVideoStreams(prev => [newStream, ...prev.filter(s => s.id !== newStream.id)]);
    }
    setActiveVideo(newStream.isShort ? null : newStream);
    setIsVideoPlaying(false);
    setActiveTab('platform');
  };

  const handleMediaDeleted = (id: string) => {
    setVideoStreams(prev => prev.filter(v => v.id !== id));
    setShorts(prev => prev.filter(s => s.id !== id));
    removeFromWatchHistory(id);
    playbackSessionsRef.current.delete(id);
    setActiveVideo(prev => (prev?.id === id ? null : prev));
    setIsVideoPlaying(false);
  };

  const handleLiveCreated = (newStream: VideoStream, replacedId?: string) => {
    setVideoStreams(prev => [newStream, ...prev.filter(stream =>
      stream.id !== newStream.id && stream.id !== replacedId
    )]);
  };

  const handleLiveEnded = (streamId: string) => {
    setVideoStreams(prev => prev.filter(stream => stream.id !== streamId));
    setActiveVideo(prev => (prev?.id === streamId ? null : prev));
  };

  const handleLivePlaybackUpdated = (streamId: string, playbackUrl: string) => {
    setVideoStreams(prev => prev.map(stream =>
      stream.id === streamId ? { ...stream, streamUrl: playbackUrl, videoUrl: playbackUrl } : stream
    ));
  };

  const handleNavigateHome = (fromMobileNavigation = false) => {
    setActiveTab('platform');
    setSelectedCategory('All');
    setSearchQuery('');
    setActiveVideo(null);
    setIsPipDocked(false);
    setSelectedChannelModal(null);
    setSelectedCommunityPostId(null);
    if (fromMobileNavigation) {
      if (window.location.pathname !== '/' || activeTab !== 'platform' || selectedCategory !== 'All') {
        window.history.pushState({
          [MOBILE_NAVIGATION_STATE_KEY]: {
            activeTab: 'platform',
            selectedCategory: 'All',
          } satisfies MobileNavigationState,
        }, '', '/');
      }
      setRoutePath('/');
    } else {
      navigateTo('/');
    }
    setHomeNavigationKey(key => key + 1);
  };

  const handleLogout = () => {
    void djangoApi.logout();
    setShowAuthModal(false);
    setUserSession({
      id: '',
      username: '',
      email: '',
      fullName: '',
      churchName: '',
      avatarUrl: '',
      ministryName: '',
      isLoggedIn: false,
      token: '',
    });
    localStorage.removeItem('gospread_user_session');
    handleNavigateHome();
  };

  const handleMobileNavigation = (
    tab: 'platform' | 'profile' | 'discover' | 'create',
    category = selectedCategory,
  ) => {
    if (tab === 'platform' && category === 'All') {
      handleNavigateHome(true);
      return;
    }

    const requiresAuthentication =
      (tab === 'profile' || tab === 'create') &&
      !userSession.isLoggedIn &&
      !(djangoApi.getAccessToken() || userSession.token);
    const nextTab = requiresAuthentication ? 'auth' : tab;
    if (window.location.pathname !== '/' || activeTab !== nextTab || selectedCategory !== category) {
      window.history.pushState({
        [MOBILE_NAVIGATION_STATE_KEY]: {
          activeTab: nextTab,
          selectedCategory: category,
        } satisfies MobileNavigationState,
      }, '', '/');
    }
    setRoutePath('/');
    setSelectedCategory(category);
    setActiveVideo(null);
    setIsPipDocked(false);
    if (tab === 'profile') openProtectedTab('profile');
    else if (tab === 'create') {
      setInitialStudioAction('choose');
      openProtectedTab('create');
    }
    else setActiveTab(tab);
  };

  // Filter video streams based on search and category
  const filteredVideos = videoStreams.filter(v => {
    let matchesCategory = false;
    if (selectedCategory === 'All') {
      matchesCategory = true;
    } else if (selectedCategory === 'Live' || selectedCategory === 'Live Worship') {
      matchesCategory = v.isLive;
    } else if (selectedCategory === 'Sermons') {
      matchesCategory = v.category === 'Sermon';
    } else if (selectedCategory === 'Worship' || selectedCategory === 'Gospel Music' || selectedCategory === 'Choir Special') {
      matchesCategory = v.category === 'Live Worship' || v.category === 'Choir Special' || v.category === 'Gospel Music';
    } else if (selectedCategory === 'Podcasts' || selectedCategory === '24/7 Gospel Radio') {
      matchesCategory = true;
    } else if (selectedCategory === 'Ministries' || selectedCategory === 'Discover Ministries') {
      matchesCategory = true;
    } else if (selectedCategory === 'Following') {
      matchesCategory = subscribedChannels.length === 0 || subscribedChannels.some(ch => 
        v.churchOrMinistry.toLowerCase().includes(ch.toLowerCase()) || 
        v.speakerOrArtist.toLowerCase().includes(ch.toLowerCase())
      );
    } else {
      matchesCategory = v.category === selectedCategory || v.category.toLowerCase().includes(selectedCategory.toLowerCase());
    }

    if (!searchQuery.trim()) return matchesCategory;

    const matchesSearch = 
      v.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
      v.speakerOrArtist.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.churchOrMinistry.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const isActiveAudioSpaceHost = Boolean(
    userSession.isLoggedIn &&
    activeAudioSpace?.hostId &&
    String(activeAudioSpace.hostId) === String(userSession.id)
  );
  const isAudioSpaceStudioVisible = activeTab === 'create' && initialStudioAction === 'audio_space';

  return (
    <div className={`min-h-screen font-sans selection:bg-pink-500 selection:text-white flex flex-col pb-20 transition-all duration-500 relative overflow-x-clip ${theme === 'light' ? 'light-theme text-[#0f172a]' : 'bg-[#0f0f0f] text-slate-100'}`}>
      
      {/* ☁️ FLOATING SUNSET PINK & BLUE CLOUD BACKDROP LAYERS */}
      {theme === 'light' && (
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden opacity-75">
          {/* Magenta & Rose Sunset Clouds */}
          <div className="sky-cloud-1 absolute -top-16 -left-20 w-[650px] h-[350px] bg-pink-400/35 rounded-full blur-3xl" />
          <div className="sky-cloud-2 absolute top-1/4 -right-28 w-[750px] h-[400px] bg-purple-400/30 rounded-full blur-3xl" />
          <div className="sky-cloud-1 absolute bottom-12 left-1/3 w-[850px] h-[450px] bg-fuchsia-300/30 rounded-full blur-3xl" />
          <div className="sky-shimmer absolute top-16 right-1/3 w-[350px] h-[350px] bg-amber-300/25 rounded-full blur-2xl" />
          <div className="sky-cloud-2 absolute top-2/3 left-10 w-[550px] h-[300px] bg-sky-300/30 rounded-full blur-3xl" />
        </div>
      )}
      
      {inviteReferrer && !userSession.isLoggedIn && (
        <InviteBanner
          referrer={inviteReferrer}
          onJoin={() => handleOpenAuthPage('signup')}
          onDismiss={() => setInviteReferrer(null)}
        />
      )}

      {/* 🔴 CONTENT-FIRST STREAMING HEADER */}
      <header className="sticky top-0 z-40 bg-[#0f0f0f]/95 backdrop-blur-md border-b border-slate-800/80 px-3 sm:px-5 py-2 sm:py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-2 sm:gap-4">
        
        {/* Left: Brand Logo & Top Navigation Links */}
        <div className="flex items-center space-x-3 sm:space-x-6 shrink-0">
          {/* Platform Side Menu Toggle Hamburger */}
          <button 
            onClick={() => setIsSidebarOpen(prev => !prev)}
            className="p-2 rounded-xl hover:bg-slate-800/80 text-slate-300 hover:text-white transition"
            title={isSidebarOpen ? "Collapse Platform Menu" : "Expand Platform Menu"}
          >
            <Menu className="w-5 h-5" />
          </button>

          <GospreadLogo
            size="sm"
            showBadge={false}
            onClick={handleNavigateHome}
          />

        </div>

        {/* Search: full-width second row on mobile, centered inline from sm up */}
        <div className="order-last basis-full w-full sm:order-none sm:basis-auto sm:w-auto flex-1 min-w-0 sm:max-w-md sm:mx-4">
          <SearchEngineOverlay
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            onSelectVideo={handleSelectVideo}
            onSelectAudioTrack={handlePlayAudioTrack}
            onSelectChannel={openChannelProfile}
            activeVideo={activeVideo}
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
            subscribedChannels={subscribedChannels}
            onDownloadVideo={handleOpenDownloadModal}
          />
        </div>

        {/* Right Header: Theme Toggle, Sign In / Avatar Menu */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div>
            <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => setShowFeedbackModal(true)}
            className="rounded-full border border-slate-700 bg-slate-900 p-2 text-slate-300 shadow-sm transition hover:bg-slate-800 hover:text-amber-400"
            title="Send feedback"
            aria-label="Send feedback"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </button>
          {/* Theme Toggle Button */}
          <button
            onClick={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
            className={`p-2 rounded-full transition flex items-center justify-center border shadow-sm ${
              theme === 'light'
                ? 'bg-gradient-to-r from-pink-500 via-purple-500 to-sky-500 text-white border-pink-300/80 shadow-pink-500/25'
                : 'bg-slate-900 text-pink-400 border-slate-700 hover:bg-slate-800'
            }`}
            title={theme === 'light' ? "Sunset 🌸 Theme Active" : "Night Theme Active"}
          >
            {theme === 'light' ? (
              <Sun className="w-3.5 h-3.5 text-pink-200 fill-pink-200" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-pink-400" />
            )}
          </button>
            </div>
          </div>

          {/* User Profile Avatar Header Button with Account Dropdown Popover */}
          <div className="relative shrink-0">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowUserAccountDropdown(prev => !prev)}
              className={`flex items-center gap-1.5 p-1 rounded-full border transition shrink-0 ${
                activeTab === 'profile' || showUserAccountDropdown
                  ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold shadow-md shadow-amber-500/20'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
              }`}
              title="Account Menu"
            >
              {userSession.avatarUrl ? (
                <img
                  src={userSession.avatarUrl}
                  alt={userSession.fullName || userSession.username || 'User'}
                  className="w-7 h-7 rounded-full object-cover ring-1 ring-amber-400"
                />
              ) : (
                <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${
                  activeTab === 'profile' || showUserAccountDropdown
                    ? 'bg-slate-950 text-amber-400'
                    : 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                }`}>
                  <HeaderProfileIcon className="w-3.5 h-3.5" />
                </div>
              )}
            </motion.button>

            {/* Dropdown containing Following, Saved, Prayer, Notifications, Settings, Giving, and session actions */}
            <UserAccountMenuDropdown
              isOpen={showUserAccountDropdown}
              onClose={() => setShowUserAccountDropdown(false)}
              userSession={userSession}
              onOpenSettings={() => userSession.isLoggedIn ? setShowSettingsModal(true) : handleOpenAuthPage('signin')}
              onOpenProfile={() => openProtectedTab('profile')}
              onOpenCommunity={() => setActiveTab('community')}
              onOpenGiving={() => handleOpenGiving()}
              onOpenFollowing={() => {
                setSelectedCategory('Following');
                setActiveTab('platform');
                setActiveVideo(null);
              }}
              onOpenSaved={() => openProtectedTab('profile')}
              onOpenPrayer={() => setPrayerModalOpen(true)}
              onOpenNotifications={() => {
                setShowNotificationCenter(true);
                void djangoApi.getNotifications().then((inbox) => {
                  setNotifications(inbox.notifications);
                  setUnreadNotificationCount(inbox.unread_count);
                }).catch((error) => {
                  console.warn('Could not open notifications:', error);
                });
              }}
              unreadNotificationCount={unreadNotificationCount}
              onOpenAuth={() => setShowAuthModal(true)}
              onOpenAuthPage={handleOpenAuthPage}
              onLogout={handleLogout}
              theme={theme}
              onToggleTheme={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
            />
          </div>
        </div>
      </header>


      {/* Main Layout */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* 💻 DESKTOP PLATFORM SIDE MENU (Persistent & Collapsible) */}
        {isSidebarOpen && (
          <aside className={`nav-drawer nav-drawer-desktop hidden md:block shrink-0 w-64 lg:w-72 border-r select-none z-30 transition-all duration-300 ${
            theme === 'light' 
              ? 'bg-white/95 border-slate-200/90 text-slate-800 shadow-sm' 
              : 'bg-[#0c0c0e]/95 border-slate-800/80 text-slate-200 shadow-xl'
          } backdrop-blur-md overflow-y-auto p-3.5 h-[calc(100vh-61px)] sticky top-[61px]`}>
            <div className="space-y-5">
              {[
                {
                  section: 'PLATFORM',
                  items: [
                    { id: 'home', label: 'Home Feed', icon: Compass },
                    { id: 'community', label: 'Circles', icon: MessageSquareHeart },
                    { id: 'discover', label: 'Discover Ministries', icon: Building2, badge: 'EXPLORE', badgeStyle: 'bg-pink-600 text-white font-black' },
                    { id: 'history', label: 'Watch History', icon: History, badge: watchHistory.length > 0 ? `${watchHistory.length}` : undefined, badgeStyle: 'bg-amber-500/20 text-amber-500 dark:text-amber-400 border border-amber-500/30' },
                    ...(!userSession.isLoggedIn ? [
                      { id: 'auth', label: 'Kingdom Login', icon: ShieldCheck, badge: 'SECURE', badgeStyle: 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold' }
                    ] : []),
                    { id: 'profile', label: 'My Profile', icon: User, badge: 'YOU', badgeStyle: 'bg-pink-600 text-white font-bold' },
                  ],
                },
                {
                  section: 'WORSHIP & MEDIA',
                  items: [
                    { id: 'live', label: 'Live Broadcasts', icon: Tv, badge: 'LIVE', badgeStyle: 'bg-red-600 text-white font-bold' },
                    { id: 'radio', label: '24/7 Gospel Radio', icon: RadioIcon, badge: '24/7', badgeStyle: 'bg-pink-600 text-white font-bold' },
                    { id: 'schedule', label: 'Church Service Times', icon: Calendar, badge: 'TIMES', badgeStyle: 'bg-amber-400 text-slate-950 font-black' },
                  ],
                },
                {
                  section: 'MINISTRY & CREATOR',
                  items: [
                    { id: 'create', label: 'Creator Studio', icon: RadioTower, badge: 'STUDIO', badgeStyle: 'bg-gradient-to-r from-red-600 to-amber-500 text-white font-black' },
                    { id: 'giving', label: 'Kingdom Giving & Offering', icon: DollarSign, badge: 'SUPPORT', badgeStyle: 'bg-emerald-600 text-white font-black' },
                  ],
                },
                {
                  section: 'SUPPORT',
                  items: [
                    { id: 'feedback', label: 'Send Feedback', icon: MessageSquarePlus },
                  ],
                },
              ].map((grp) => (
                <div key={grp.section} className="space-y-1.5">
                  <span className="menu-section flex items-center gap-2 px-2 pb-1 text-[10px] font-black uppercase tracking-[0.2em] text-amber-600/80 dark:text-amber-400/70 after:h-px after:flex-1 after:bg-gradient-to-r after:from-amber-500/30 after:to-transparent">
                    {grp.section}
                  </span>
                  <div className="space-y-1">
                    {grp.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = item.id === 'create' 
                        ? activeTab === 'create' 
                        : item.id === 'profile'
                        ? activeTab === 'profile'
                        : item.id === 'auth'
                        ? activeTab === 'auth'
                        : item.id === 'community'
                        ? activeTab === 'community'
                        : item.id === 'history'
                        ? activeTab === 'history'
                        : item.id === 'discover'
                        ? activeTab === 'discover'
                        : (activeTab === 'platform' && (
                            (item.id === 'home' && selectedCategory === 'All') || 
                            (item.id === 'live' && (selectedCategory === 'Live' || selectedCategory === 'Live Worship')) ||
                            (item.id === 'schedule' && selectedCategory === 'Church Schedules') ||
                            (item.id === 'podcasts' && selectedCategory === 'Podcasts') ||
                            (item.id === 'radio' && selectedCategory === '24/7 Gospel Radio')
                          ));

                      return (
                        <button
                          key={item.id}
                          onClick={() => {
                            if (item.id === 'create') {
                              openProtectedTab('create');
                              setIsPipDocked(false);
                              setActiveVideo(null);
                            } else if (item.id === 'profile') {
                              openProtectedTab('profile');
                            } else if (item.id === 'auth') {
                              handleOpenAuthPage('signin');
                            } else if (item.id === 'community') {
                              setActiveTab('community');
                              setIsPipDocked(false);
                              setActiveVideo(null);
                            } else if (item.id === 'settings') {
                              if (userSession.isLoggedIn) setShowSettingsModal(true);
                              else handleOpenAuthPage('signin');
                            } else if (item.id === 'history') {
                              openProtectedTab('history');
                            } else if (item.id === 'discover') {
                              setActiveTab('discover');
                              setIsPipDocked(false);
                              setActiveVideo(null);
                            } else if (item.id === 'giving') {
                              handleOpenGiving();
                            } else if (item.id === 'feedback') {
                              setShowFeedbackModal(true);
                            } else if (item.id === 'home') {
                              handleNavigateHome();
                            } else {
                              if (item.id === 'following' && !userSession.isLoggedIn) {
                                handleOpenAuthPage('signin');
                                return;
                              }
                              setActiveTab('platform');
                              setIsPipDocked(false);
                              setActiveVideo(null);
                              setSearchQuery('');
                              setSelectedCategory(
                                item.id === 'radio' ? '24/7 Gospel Radio' :
                                item.id === 'podcasts' ? 'Podcasts' :
                                item.id === 'schedule' ? 'Church Schedules' :
                                item.id === 'live' ? 'Live Worship' : 'All'
                              );
                            }
                          }}
                          className={`menu-item ${isActive ? "menu-item-active" : ""} relative w-full flex items-center gap-3 pl-3 pr-2.5 py-2 rounded-xl text-[13px] font-semibold transition-all duration-200 group ${
                            isActive
                              ? 'bg-gradient-to-r from-amber-100 to-amber-50/40 dark:from-amber-500/25 dark:to-amber-500/5 text-amber-950 dark:text-amber-200 shadow-sm ring-1 ring-amber-300/70 dark:ring-amber-500/30'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/90 dark:hover:bg-white/5 hover:text-slate-950 dark:hover:text-white hover:translate-x-0.5'
                          }`}
                        >
                          {isActive && <span className="menu-accent absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-gradient-to-b from-amber-400 to-orange-500" />}
                          <span className={`menu-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                            isActive
                              ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-md shadow-amber-500/30'
                              : 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 group-hover:bg-amber-100 dark:group-hover:bg-amber-500/15 group-hover:text-amber-600 dark:group-hover:text-amber-300'
                          }`}>
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="flex-1 truncate text-left">{item.label}</span>
                          {item.badge && (
                            <span className={`menu-badge px-1.5 py-0.5 rounded-md text-[9px] tracking-wide shrink-0 ${item.badgeStyle || 'bg-amber-500 text-slate-950 font-extrabold'}`}>
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <hr className="border-slate-200 dark:border-slate-800 my-2" />

              {/* Followed Ministries */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-2">
                  <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                    Followed Ministries ({subscribedChannels.length})
                  </span>
                </div>
                <div className="space-y-1">
                  {subscriptionChannels.map((ch) => (
                    <div
                      key={ch.name}
                      onClick={() => openChannelProfile(ch.name)}
                      className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 cursor-pointer text-xs text-slate-700 dark:text-slate-300 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img src={ch.avatar} alt={ch.name} className="w-6 h-6 rounded-full object-cover shrink-0" />
                        <span className="font-medium truncate">{ch.name}</span>
                      </div>
                      {ch.liveNow && <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse shrink-0" />}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        )}

        {/* 📱 MOBILE SLIDE-OUT DRAWER SIDEBAR (Accessible via hamburger on mobile) */}
        <AnimatePresence>
          {isSidebarOpen && (
            <div className="md:hidden fixed inset-0 z-50 flex select-none">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsSidebarOpen(false)}
                className="fixed inset-0 bg-black/80 backdrop-blur-sm"
              />
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className={`nav-drawer nav-drawer-mobile relative w-80 max-w-[85vw] border-r h-full flex flex-col justify-between p-4 z-10 overflow-y-auto shadow-2xl ${
                  theme === 'light' ? 'bg-white text-slate-800 border-slate-200' : 'bg-[#0c0c0e] text-slate-200 border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                    <GospreadLogo
                      size="sm"
                      badgeText="Platform"
                      badgeVariant="gold"
                      onClick={() => setIsSidebarOpen(false)}
                    />
                    <button
                      onClick={() => setIsSidebarOpen(false)}
                      className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-5 py-4">
                    {[
                      {
                        section: 'PLATFORM',
                        items: [
                          { id: 'home', label: 'Home Feed', icon: Compass },
                          { id: 'community', label: 'Circles', icon: MessageSquareHeart },
                          { id: 'discover', label: 'Discover Ministries', icon: Building2, badge: 'EXPLORE', badgeStyle: 'bg-pink-600 text-white font-black' },
                          { id: 'history', label: 'Watch History', icon: History, badge: watchHistory.length > 0 ? `${watchHistory.length}` : undefined, badgeStyle: 'bg-amber-500/20 text-amber-500 dark:text-amber-400 border border-amber-500/30' },
                          ...(!userSession.isLoggedIn ? [
                            { id: 'auth', label: 'Kingdom Login', icon: ShieldCheck, badge: 'SECURE', badgeStyle: 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold' }
                          ] : []),
                          { id: 'profile', label: 'My Profile', icon: User, badge: 'YOU', badgeStyle: 'bg-pink-600 text-white font-bold' },
                        ],
                      },
                      {
                        section: 'WORSHIP & MEDIA',
                        items: [
                          { id: 'live', label: 'Live Broadcasts', icon: Tv, badge: 'LIVE', badgeStyle: 'bg-red-600 text-white font-bold' },
                          { id: 'radio', label: '24/7 Gospel Radio', icon: RadioIcon, badge: '24/7', badgeStyle: 'bg-pink-600 text-white font-bold' },
                          { id: 'schedule', label: 'Church Service Times', icon: Calendar, badge: 'TIMES', badgeStyle: 'bg-amber-400 text-slate-950 font-black' },
                        ],
                      },
                      {
                        section: 'MINISTRY & CREATOR',
                        items: [
                          { id: 'create', label: 'Creator Studio', icon: RadioTower, badge: 'STUDIO', badgeStyle: 'bg-gradient-to-r from-red-600 to-amber-500 text-white font-black' },
                          { id: 'giving', label: 'Kingdom Giving & Offering', icon: DollarSign, badge: 'SUPPORT', badgeStyle: 'bg-emerald-600 text-white font-black' },
                        ],
                      },
                      {
                        section: 'SUPPORT',
                        items: [
                          { id: 'feedback', label: 'Send Feedback', icon: MessageSquarePlus },
                        ],
                      },
                    ].map((grp) => (
                      <div key={grp.section} className="space-y-1.5">
                        <span className="menu-section flex items-center gap-2 px-2 pb-1 text-[10px] font-black uppercase tracking-[0.2em] text-amber-600/80 dark:text-amber-400/70 after:h-px after:flex-1 after:bg-gradient-to-r after:from-amber-500/30 after:to-transparent">
                          {grp.section}
                        </span>
                        <div className="space-y-1">
                          {grp.items.map((item) => {
                            const Icon = item.icon;
                            const isActive = item.id === 'create' 
                              ? activeTab === 'create' 
                              : item.id === 'profile'
                              ? activeTab === 'profile'
                              : item.id === 'auth'
                              ? activeTab === 'auth'
                              : item.id === 'community'
                              ? activeTab === 'community'
                              : item.id === 'history'
                              ? activeTab === 'history'
                              : item.id === 'discover'
                              ? activeTab === 'discover'
                              : (activeTab === 'platform' && (
                                  (item.id === 'home' && selectedCategory === 'All') || 
                                  (item.id === 'live' && (selectedCategory === 'Live' || selectedCategory === 'Live Worship')) ||
                                  (item.id === 'schedule' && selectedCategory === 'Church Schedules') ||
                                  (item.id === 'podcasts' && selectedCategory === 'Podcasts') ||
                                  (item.id === 'radio' && selectedCategory === '24/7 Gospel Radio')
                                ));

                            return (
                              <button
                                key={item.id}
                                onClick={() => {
                                  setIsSidebarOpen(false);
                                  if (item.id === 'create') {
                                    openProtectedTab('create');
                                    setIsPipDocked(false);
                                    setActiveVideo(null);
                                  } else if (item.id === 'profile') {
                                    openProtectedTab('profile');
                                  } else if (item.id === 'auth') {
                                    handleOpenAuthPage('signin');
                                  } else if (item.id === 'community') {
                                    setActiveTab('community');
                                    setIsPipDocked(false);
                                    setActiveVideo(null);
                                  } else if (item.id === 'settings') {
                                    if (userSession.isLoggedIn) setShowSettingsModal(true);
                                    else handleOpenAuthPage('signin');
                                  } else if (item.id === 'history') {
                                    openProtectedTab('history');
                                  } else if (item.id === 'discover') {
                                    setActiveTab('discover');
                                    setIsPipDocked(false);
                                    setActiveVideo(null);
                                  } else if (item.id === 'giving') {
                                    handleOpenGiving();
                                  } else if (item.id === 'feedback') {
                                    setShowFeedbackModal(true);
                                  } else if (item.id === 'home') {
                                    handleNavigateHome();
                                  } else {
                                    if (item.id === 'following' && !userSession.isLoggedIn) {
                                      handleOpenAuthPage('signin');
                                      return;
                                    }
                                    setActiveTab('platform');
                                    setIsPipDocked(false);
                                    setActiveVideo(null);
                                    setSearchQuery('');
                                    setSelectedCategory(
                                      item.id === 'radio' ? '24/7 Gospel Radio' :
                                      item.id === 'podcasts' ? 'Podcasts' :
                                      item.id === 'schedule' ? 'Church Schedules' :
                                      item.id === 'live' ? 'Live Worship' : 'All'
                                    );
                                  }
                                }}
                                className={`menu-item ${isActive ? "menu-item-active" : ""} relative w-full flex items-center gap-3 pl-3 pr-2.5 py-2 rounded-xl text-[13px] font-semibold transition-all duration-200 group ${
                                  isActive
                                    ? 'bg-gradient-to-r from-amber-100 to-amber-50/40 dark:from-amber-500/25 dark:to-amber-500/5 text-amber-950 dark:text-amber-200 shadow-sm ring-1 ring-amber-300/70 dark:ring-amber-500/30'
                                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/90 dark:hover:bg-white/5 hover:text-slate-950 dark:hover:text-white hover:translate-x-0.5'
                                }`}
                              >
                                {isActive && <span className="menu-accent absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-gradient-to-b from-amber-400 to-orange-500" />}
                                <span className={`menu-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                                  isActive
                                    ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-md shadow-amber-500/30'
                                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 group-hover:bg-amber-100 dark:group-hover:bg-amber-500/15 group-hover:text-amber-600 dark:group-hover:text-amber-300'
                                }`}>
                                  <Icon className="h-4 w-4" />
                                </span>
                                <span className="flex-1 truncate text-left">{item.label}</span>
                                {item.badge && (
                                  <span className={`menu-badge px-1.5 py-0.5 rounded-md text-[9px] tracking-wide shrink-0 ${item.badgeStyle || 'bg-amber-500 text-slate-950 font-extrabold'}`}>
                                    {item.badge}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}

                    <hr className="border-slate-200 dark:border-slate-800 my-2" />

                    <div className="space-y-2">
                      <div className="flex items-center justify-between px-2">
                        <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                          Followed Ministries ({subscribedChannels.length})
                        </span>
                      </div>
                      <div className="space-y-1">
                        {subscriptionChannels.map((ch) => (
                          <div
                            key={ch.name}
                            onClick={() => {
                              setIsSidebarOpen(false);
                              openChannelProfile(ch.name);
                            }}
                            className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 cursor-pointer text-xs text-slate-700 dark:text-slate-300 transition"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img src={ch.avatar} alt={ch.name} className="w-6 h-6 rounded-full object-cover shrink-0" />
                              <span className="font-medium truncate">{ch.name}</span>
                            </div>
                            {ch.liveNow && <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse shrink-0" />}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Main Body */}
        <main ref={mainContentRef} className="flex-1 min-w-0 overflow-y-auto flex flex-col pb-32 md:pb-16">
          
          {activeTab === 'auth' ? (
            <div className="p-2 sm:p-4 lg:p-6 max-w-7xl w-full mx-auto">
              <AuthPage
                initialMode={initialAuthMode}
                currentUser={userSession}
                onLoginSuccess={(newSession) => {
                  setUserSession(newSession);
                }}
                onLogout={handleLogout}
                onNavigateHome={() => {
                  handleNavigateHome();
                }}
                onNavigateProfile={() => setActiveTab('profile')}
                onAwardXp={(amount, reason) => {
                  setPraiseXp(prev => {
                    const updated = prev + amount;
                    try {
                      localStorage.setItem('gospread_praise_xp', updated.toString());
                    } catch (e) {
                      console.error(e);
                    }
                    return updated;
                  });
                }}
              />
            </div>
          ) : activeTab === 'public-profile' && currentRoute.kind === 'profile' ? (
            <PublicUserProfile
              username={currentRoute.name}
              onBack={handleNavigateHome}
              onPlayVideo={handleSelectVideo}
              onPlayAudio={handlePlayAudioTrack}
            />
          ) : activeTab === 'profile' ? (
            <div className="p-4 lg:p-6 max-w-7xl w-full mx-auto">
              <UserProfilePage
                streakDays={streakDays}
                praiseXp={praiseXp}
                totalGivingAmount={totalGivingAmount}
                savedIds={savedIds}
                onToggleSave={toggleSave}
                onPlayVideo={handleSelectVideo}
                onPlayAudio={handlePlayAudioTrack}
                subscribedChannels={subscribedChannels}
                joinedChurches={joinedChurches}
                churchMemberCounts={churchMemberCounts}
                onSelectChannelModal={openChannelProfile}
                onToggleJoinChurch={handleToggleJoinChurch}
                onToggleSubscribe={toggleSubscribe}
                onOpenGivingModal={handleOpenGiving}
                onOpenPrayerModal={() => setPrayerModalOpen(true)}
                onOpenSettingsModal={() => setShowSettingsModal(true)}
                onOpenCommunity={() => setActiveTab('community')}
                onOpenDiscover={() => setActiveTab('discover')}
                onOpenAuthPage={handleOpenAuthPage}
                currentUser={userSession}
                onUpdateProfile={async (profile) => {
                  const { avatarFile, ...profileFields } = profile;
                  let persistedProfile: Partial<UserSession> = profileFields;
                  const hasApiSession = Boolean(djangoApi.getAccessToken());
                  if (avatarFile && !hasApiSession) {
                    throw new Error('Sign in again to update your profile photo.');
                  }
                  if (hasApiSession) {
                    const nameParts = (profile.fullName || '').trim().split(/\s+/).filter(Boolean);
                    const updated = await djangoApi.updateMe({
                      username: profile.username,
                      first_name: nameParts.slice(0, -1).join(' ') || nameParts[0] || '',
                      last_name: nameParts.length > 1 ? nameParts[nameParts.length - 1] : '',
                      bio: profile.bio,
                      avatar: avatarFile,
                      avatar_url: avatarFile ? undefined : profile.avatarUrl,
                    });
                    if (avatarFile && !updated.avatar_url) {
                      throw new Error('Your profile photo was not saved. Please try uploading it again.');
                    }
                    persistedProfile = {
                      ...profileFields,
                      username: updated.username,
                      fullName: [updated.first_name, updated.last_name].filter(Boolean).join(' ') || updated.username,
                      email: updated.email,
                      bio: updated.bio,
                      avatarUrl: updated.avatar_url,
                      avatar: updated.avatar_url,
                    };
                    const refreshedAvatar = updated.avatar_url || '';
                    setVideoStreams((previous) => previous.map((video) =>
                      video.isOwner ? {
                        ...video,
                        speakerOrArtist: persistedProfile.fullName || updated.username || video.speakerOrArtist,
                        churchOrMinistry: updated.church_name || userSession.churchName || video.churchOrMinistry,
                        channelAvatar: refreshedAvatar,
                      } : video
                    ));
                    setShorts((previous) => previous.map((video) =>
                      video.isOwner ? {
                        ...video,
                        speakerOrArtist: persistedProfile.fullName || updated.username || video.speakerOrArtist,
                        churchOrMinistry: updated.church_name || userSession.churchName || video.churchOrMinistry,
                        channelAvatar: refreshedAvatar,
                      } : video
                    ));
                    setActiveVideo((previous) => previous?.isOwner
                      ? { ...previous, channelAvatar: refreshedAvatar }
                      : previous);
                  }
                  setUserSession((previous) => {
                    const next = { ...previous, ...persistedProfile };
                    try {
                      localStorage.setItem('gospread_user_session', JSON.stringify(next));
                    } catch (error) {
                      console.error('Could not persist updated user session:', error);
                    }
                    return next;
                  });
                }}
              />
            </div>
          ) : activeTab === 'community' ? (
            <div className="p-2 sm:p-4 lg:p-6 max-w-7xl w-full mx-auto">
              <FellowshipCommunityHub
                userSession={userSession}
                streakDays={streakDays}
                praiseXp={praiseXp}
                onAwardXp={(amount, reason) => {
                  setPraiseXp(prev => {
                    const updated = prev + amount;
                    try {
                      localStorage.setItem('gospread_praise_xp', updated.toString());
                    } catch (e) {
                      console.error(e);
                    }
                    return updated;
                  });
                }}
                onOpenGiving={handleOpenGiving}
                onRequireAuth={() => handleOpenAuthPage('signin')}
                selectedPostId={selectedCommunityPostId}
                onOpenUserProfile={openUserProfile}
              />
            </div>
          ) : activeTab === 'history' ? (
            <div className="p-4 lg:p-6 max-w-7xl w-full mx-auto">
              <WatchHistoryView
                watchHistory={watchHistory}
                onSelectVideo={handleSelectVideo}
                onRemoveItem={removeFromWatchHistory}
                onClearHistory={clearWatchHistory}
                onToggleSave={toggleSave}
                savedIds={savedIds}
                onNavigateHome={() => {
                  handleNavigateHome();
                }}
                onDownloadVideo={handleOpenDownloadModal}
              />
            </div>
          ) : activeTab === 'discover' ? (
            <DiscoverMinistriesHub
              subscribedChannels={subscribedChannels}
              joinedChurches={joinedChurches}
              churchMemberCounts={churchMemberCounts}
              onToggleJoinChurch={handleToggleJoinChurch}
              onToggleFollow={toggleSubscribe}
              bellSettings={bellSettings}
              onChangeBellSetting={handleBellChange}
              onSelectChannelModal={openChannelProfile}
              onOpenMinistry={openMinistry}
              onOpenUserProfile={openUserProfile}
              onOpenGivingModal={handleOpenGiving}
              onSelectVideo={handleSelectVideo}
              onPlayAudioTrack={handlePlayAudioTrack}
              allVideos={videoStreams}
              allAudio={audioQueue}
              streakDays={streakDays}
              praiseXp={praiseXp}
              currentUser={userSession}
            />
          ) : activeTab === 'create' ? (
            <div className="w-full">
              {/* Distinct Creator World Portal Header */}
              <div className={`creator-studio-header border-b px-4 sm:px-6 py-3 flex items-center justify-between gap-4 transition-colors ${
                theme === 'light'
                  ? 'bg-white/95 backdrop-blur-md border-slate-200 shadow-xs'
                  : 'bg-stone-950 border-stone-800/80'
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl border transition-colors ${
                    theme === 'light'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-600'
                      : 'bg-gradient-to-br from-red-600/30 to-amber-500/20 border-red-500/40 text-red-400'
                  }`}>
                    <RadioTower className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        theme === 'light'
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : 'bg-red-950/80 text-red-400 border-red-800/60'
                      }`}>
                        CREATOR WORLD
                      </span>
                      <span className={`text-[11px] hidden sm:inline ${
                        theme === 'light' ? 'text-slate-600 font-medium' : 'text-stone-400'
                      }`}>
                        Broadcast & Ministry Studio
                      </span>
                    </div>
                    <h2 className={`text-sm font-bold mt-0.5 ${
                      theme === 'light' ? 'text-slate-900' : 'text-white'
                    }`}>
                      Kingdom Broadcasting Studio
                    </h2>
                  </div>
                </div>

                <button
                  onClick={handleNavigateHome}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer ${
                    theme === 'light'
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
                      : 'bg-stone-900 hover:bg-stone-800 text-amber-400 border border-stone-700'
                  }`}
                >
                  <Compass className="w-4 h-4" />
                  <span>Return to Viewer Experience</span>
                </button>
              </div>

              <CreatePage 
                currentUser={userSession}
                initialAction={initialStudioAction}
                initialUploadSource={initialUploadSource}
                onPublishSuccess={handlePublishSuccess}
                onMediaDeleted={handleMediaDeleted}
                onLiveCreated={handleLiveCreated}
                onLiveEnded={handleLiveEnded}
                onLivePlaybackUpdated={handleLivePlaybackUpdated}
                onRequireAuth={() => handleOpenAuthPage('signin')}
                onCancel={handleNavigateHome}
                theme={theme}
              />
            </div>
          ) : activeTab === 'generated' ? (
            /* Visual Artwork Showcase */
            <div className="max-w-6xl w-full mx-auto px-4 py-6 flex flex-col items-center gap-6">
              <div className="relative group w-full bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
                <div className="relative aspect-video w-full overflow-hidden bg-slate-950 flex items-center justify-center">
                  <img
                    src={youtubeGospelImg}
                    alt="YouTube Gospel Streaming UI Mockup"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain object-center"
                  />
                  <button
                    onClick={() => setIsFullscreen(true)}
                    className="absolute bottom-4 right-4 bg-slate-900/90 hover:bg-slate-800 text-slate-200 p-2.5 rounded-xl border border-slate-700 backdrop-blur-md transition shadow-lg flex items-center gap-2 text-xs font-medium"
                  >
                    <Maximize2 className="w-4 h-4" />
                    <span>Expand Artwork</span>
                  </button>
                </div>
              </div>

              <div className="w-full flex items-center justify-between bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 bg-red-600/20 text-red-400 border border-red-500/30 rounded-lg text-xs font-bold">
                    YouTube Gospel Layout
                  </span>
                  <span className="text-xs text-slate-400">Dark Mode UI Design Mockup</span>
                </div>

                <button
                  onClick={() => setActiveTab('platform')}
                  className="py-2 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1.5 transition"
                >
                  <span>Launch Live Stream</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (activeVideo && !isPipDocked) ? (
            /* Watch Theater Mode */
            <div className="relative w-full">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-40 blur-3xl"
              style={{
                backgroundImage: `url(${activeVideo.thumbnail})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                maskImage: 'linear-gradient(to bottom, black, transparent)',
                WebkitMaskImage: 'linear-gradient(to bottom, black, transparent)',
              }}
            />
            <div className="relative max-w-[1400px] w-full mx-auto p-2.5 sm:p-4 lg:p-6 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-4 sm:gap-6">
              
              {/* Left Main Player */}
              <div className="space-y-4 min-w-0">
                <div className="rounded-2xl sm:rounded-3xl overflow-hidden ring-1 ring-white/10 shadow-[0_30px_80px_-20px_rgba(245,158,11,0.35)]">
                <VideoPlayer
                  video={activeVideo}
                  isPlaying={isVideoPlaying}
                  onTogglePlay={() => setIsVideoPlaying(!isVideoPlaying)}
                  isMuted={isVideoMuted}
                  onToggleMute={() => setIsVideoMuted(!isVideoMuted)}
                  onOpenGivingModal={handleOpenGiving}
                  onOpenFullscreen={() => setIsFullscreen(true)}
                  onTogglePip={() => setIsPipDocked(!isPipDocked)}
                  onDownloadVideo={handleOpenDownloadModal}
                  onPlaybackStarted={handlePlaybackStarted}
                  onPlaybackProgress={handlePlaybackProgress}
                />
                </div>

                {/* Video Info */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeVideo.isLive && (
                      <span className="flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-white shadow-lg shadow-red-600/40">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Live now
                      </span>
                    )}
                    {activeVideo.viewersCount ? (
                      <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-amber-300">
                        {activeVideo.viewersCount} {activeVideo.isLive ? 'watching with you' : 'watched'}
                      </span>
                    ) : null}
                  </div>
                  <h1 className="text-xl sm:text-3xl font-black text-white leading-tight tracking-tight">
                    {activeVideo.title}
                  </h1>
                </div>

                {activeVideo.isLive && (
                  <LiveViewerTrendSparkline video={activeVideo} isLive={activeVideo.isLive} />
                )}

                {/* Channel Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4 rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur">
                  <div className="flex items-center gap-2.5">
                    <ChannelAvatar
                      src={activeVideo.channelAvatar}
                      name={activeVideo.speakerOrArtist || activeVideo.churchOrMinistry}
                      onClick={() => openChannelProfile(activeVideo.churchOrMinistry)}
                      className="w-11 h-11 rounded-full object-cover cursor-pointer ring-2 ring-amber-400/70 hover:ring-amber-300 transition"
                      title="View channel profile"
                    />
                    <div>
                      <h3 
                        onClick={() => openChannelProfile(activeVideo.churchOrMinistry)}
                        className="text-sm font-bold text-white flex items-center gap-1 cursor-pointer hover:text-amber-400 transition"
                      >
                        {activeVideo.speakerOrArtist || activeVideo.churchOrMinistry}
                        <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                      </h3>
                      {followerCounts[activeVideo.churchOrMinistry] > 0 && (
                        <p className="text-[11px] text-slate-400">
                          {(followerCounts[activeVideo.churchOrMinistry] / 1000).toFixed(1)}K followers
                        </p>
                      )}
                    </div>

                    {/* Follow / Following Button */}
                    <div className="flex items-center gap-1.5 ml-2">
                      <button
                        onClick={() => toggleSubscribe(activeVideo.churchOrMinistry)}
                        className={`px-5 py-2 rounded-full text-xs font-black transition flex items-center gap-1.5 active:scale-95 ${
                          subscribedChannels.includes(activeVideo.churchOrMinistry)
                            ? 'bg-white/10 hover:bg-white/15 text-slate-200 border border-white/15'
                            : 'bg-gradient-to-r from-red-600 to-rose-500 hover:brightness-110 text-white shadow-lg shadow-red-600/40'
                        }`}
                      >
                        {subscribedChannels.includes(activeVideo.churchOrMinistry) ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>

                      {/* Notification Bell Icon when Following */}
                      {subscribedChannels.includes(activeVideo.churchOrMinistry) && (
                        <button
                          onClick={() => {
                            const current = bellSettings[activeVideo.churchOrMinistry] || 'all';
                            const next = current === 'all' ? 'personalized' : current === 'personalized' ? 'none' : 'all';
                            handleBellChange(activeVideo.churchOrMinistry, next);
                          }}
                          className="p-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
                          title="Notification preference (Click to toggle)"
                        >
                          {(bellSettings[activeVideo.churchOrMinistry] || 'all') === 'all' && <BellRing className="w-3.5 h-3.5 text-amber-400" />}
                          {(bellSettings[activeVideo.churchOrMinistry] || 'all') === 'personalized' && <Bell className="w-3.5 h-3.5 text-slate-300" />}
                          {(bellSettings[activeVideo.churchOrMinistry] || 'all') === 'none' && <BellOff className="w-3.5 h-3.5 text-slate-500" />}
                        </button>
                      )}
                    </div>
                  </div>

                  {activeVideo.description?.trim() && (
                    <p className="basis-full text-xs text-slate-300 leading-relaxed whitespace-pre-line pt-1">
                      {activeVideo.description}
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <div className="flex items-center bg-slate-800/80 rounded-full border border-slate-700/50">
                      <button
                        onClick={() => toggleLike(activeVideo.id)}
                        className={`flex items-center gap-1 px-3 py-1.5 text-xs font-bold transition border-r border-slate-700/80 ${
                          likedVideos.includes(activeVideo.id) ? 'text-red-500' : 'text-slate-300'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span>{activeVideo.likesCount}</span>
                      </button>
                      <button className="px-2.5 py-1.5 text-slate-300">
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Sow Seed / Tithe Button for this video creator */}
                    <button
                      onClick={() => handleOpenGiving({
                        id: `video-${activeVideo.id}`,
                        name: activeVideo.churchOrMinistry,
                        avatar: activeVideo.channelAvatar,
                        type: 'church',
                        categoryTitle: `Support ${activeVideo.speakerOrArtist}`
                      })}
                      className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 active:scale-95 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/40 transition"
                      title="Sow Seed or Give Tithe to this Ministry"
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>Sow Seed</span>
                    </button>

                    <button
                      onClick={() => toggleSave(activeVideo.id)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-800/80 text-xs text-slate-300 font-bold border border-slate-700/50 hover:bg-slate-700 transition"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>{savedIds.includes(activeVideo.id) ? 'Saved' : 'Save'}</span>
                    </button>

                    <button
                      onClick={() => {
                        setSharingVideo(activeVideo);
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-800/80 text-xs text-slate-300 font-bold border border-slate-700/50 hover:bg-slate-700 transition"
                      title="Share Video"
                    >
                      <Share2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Share</span>
                    </button>

                    <button
                      onClick={() => handleOpenDownloadModal(activeVideo)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-800/80 text-xs text-slate-300 font-bold border border-slate-700/50 hover:bg-slate-700 transition"
                      title="Download Video & Audio for Offline Listening"
                    >
                      <Download className="w-3.5 h-3.5 text-amber-400" />
                      <span>Download</span>
                    </button>
                  </div>
                </div>

                {/* Reactions + Description */}
                <FloatingReactions />
                <div className="bg-white/[0.04] border border-white/10 p-4 rounded-2xl text-xs text-slate-300 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-white text-xs">
                    <span>{activeVideo.viewsText || `${activeVideo.viewersCount} watching`}</span>
                    <span>•</span>
                    <span>{activeVideo.date}</span>
                  </div>
                  <p className="line-clamp-3 leading-relaxed text-sm">{activeVideo.description}</p>
                </div>
              </div>

              {/* Right Sidebar: Chat & Up Next */}
              <div className="space-y-5 min-w-0">
                {/* Live Chat */}
                <LiveChatPanel
                  chatMessages={chatMessages}
                  onSendMessage={handleSendChatMessage}
                  onToggleReaction={handleToggleReaction}
                  onOpenGiving={handleOpenGiving}
                  activeVideo={activeVideo}
                />

                <UpNextRail
                  videos={videoStreams.filter(v => v.id !== activeVideo.id)}
                  onSelect={handleSelectVideo}
                />
              </div>

            </div>
            </div>
          ) : (
            /* Media Centric Grid Page */
            <div className="p-3 sm:p-4 lg:p-6 space-y-6 max-w-7xl w-full mx-auto">
              
              {/* Category Filter Pills (shown when filtering by category or searching) */}
              {(selectedCategory !== 'All' || searchQuery.trim() !== '') && (
                <div className="flex w-full min-w-0 flex-nowrap items-center gap-2 overflow-x-auto overscroll-x-contain touch-pan-x pb-1 py-1 scrollbar-none">
                  {categories.map((cat) => {
                    const Icon = cat.icon;
                    const isSelected = selectedCategory === cat.label;
                    return (
                      <button
                        key={cat.label}
                        onClick={() => {
                          if (cat.label === 'Discover Ministries') {
                            setActiveTab('discover');
                            setActiveVideo(null);
                          } else if (cat.label === 'Following' && !userSession.isLoggedIn) {
                            handleOpenAuthPage('signin');
                          } else {
                            setSelectedCategory(cat.label);
                            if (activeTab !== 'platform') setActiveTab('platform');
                          }
                        }}
                        className={`px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 shrink-0 min-h-[40px] sm:min-h-[34px] ${
                          isSelected
                            ? 'bg-white text-slate-950 shadow-md ring-2 ring-white/20'
                            : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 active:bg-slate-600'
                        }`}
                      >
                        <span>{cat.label}</span>
                        {cat.count !== undefined && cat.count > 0 && (
                          <span className={`px-2 py-0.5 rounded-full text-[10px] sm:text-[9px] font-black ${
                            isSelected ? 'bg-slate-950 text-white' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          }`}>
                            {cat.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 🎙️ PODCASTS & AUDIO HUB VIEW */}
              {(selectedCategory === 'Podcasts' || selectedCategory === '24/7 Gospel Radio') && (
                <AudioPodcastHub
                  currentTrack={currentAudio}
                  isPlaying={isAudioPlaying}
                  onPlayTrack={handlePlayAudioTrack}
                  onAddToQueue={handleAddToAudioQueue}
                  queuedTrackIds={audioQueue.map((t) => t.id)}
                  isLoggedIn={userSession.isLoggedIn}
                  onRequireAuth={() => handleOpenAuthPage('signin')}
                  onOpenGivingModal={handleOpenGiving}
                  onOpenChannelProfile={openChannelProfile}
                  activeAudioSpace={activeAudioSpace}
                  isCurrentUserHost={isActiveAudioSpaceHost}
                  onManageAudioSpace={() => handleCreateMenuSelect('audio_space')}
                  autoJoinAudioSpace={autoJoinAudioSpace}
                  onAutoJoinHandled={() => setAutoJoinAudioSpace(false)}
                  onJoinAudioSpace={() => {
                    setSelectedCategory('Podcasts');
                    setAutoJoinAudioSpace(true);
                  }}
                />
              )}

              {/* 📅 CHURCH SCHEDULES SPECIAL SECTION (RESPONSIVE TABLE & CARD TIMETABLE) */}
              {selectedCategory === 'Church Schedules' && (
                <ChurchScheduleTimetable
                  onSelectChannelModal={openChannelProfile}
                  onWatchLiveService={(churchName) => {
                    const match = videoStreams.find(v => 
                      v.churchOrMinistry.toLowerCase().includes(churchName.toLowerCase()) || 
                      v.speakerOrArtist.toLowerCase().includes(churchName.toLowerCase()) ||
                      v.isLive
                    );
                    if (match) {
                      handleSelectVideo(match);
                    }
                  }}
                  theme={theme}
                />
              )}
              {selectedCategory === 'Following' && (
                <div className="space-y-6">
                  <div className="bg-gradient-to-r from-slate-900 via-amber-950/30 to-slate-900 border border-amber-500/20 p-4 sm:p-5 rounded-3xl space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-bold text-white flex items-center gap-2">
                          <UserCheck className="w-4 h-4 text-amber-400" /> Your Followed Gospel Channels ({subscribedChannels.length})
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">Direct updates from ministries and creators you follow</p>
                      </div>
                    </div>

                    {/* Single-column on mobile, multi-column on tablet and desktop */}
                    {subscriptionChannels.length === 0 ? (
                      <div className="p-8 rounded-2xl bg-slate-900/40 border border-dashed border-slate-800 text-center space-y-2">
                        <UserCheck className="w-6 h-6 text-slate-600 mx-auto" />
                        <p className="text-xs font-semibold text-slate-300">No Channels Available</p>
                        <p className="text-[11px] text-slate-500 max-w-sm mx-auto">Verified gospel channels and ministries will appear here once connected.</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-3">
                        {subscriptionChannels.map((ch) => {
                          const isFollowed = subscribedChannels.includes(ch.name);
                          return (
                            <motion.div
                              key={ch.name}
                              whileHover={{ scale: 1.02, y: -2, boxShadow: "0 15px 30px -5px rgba(245, 158, 11, 0.2)" }}
                              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                              className={`p-3.5 sm:p-3 rounded-2xl border transition flex flex-row sm:flex-col items-center justify-between sm:justify-start text-left sm:text-center gap-3 relative ${
                                isFollowed ? 'bg-slate-900/90 border-amber-500/30' : 'bg-slate-900/40 border-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-3 sm:flex-col sm:gap-2 flex-1 min-w-0">
                                <motion.img
                                  src={ch.avatar}
                                  alt={ch.name}
                                  whileHover={{ scale: 1.15 }}
                                  transition={{ type: 'spring', stiffness: 300, damping: 15 }}
                                  onClick={() => openChannelProfile(ch.name)}
                                  className="w-13 h-13 sm:w-12 sm:h-12 rounded-full object-cover cursor-pointer ring-2 ring-slate-700 hover:ring-amber-400 transition shrink-0"
                                />
                                <div className="overflow-hidden min-w-0">
                                  <h4
                                    onClick={() => openChannelProfile(ch.name)}
                                    className="text-xs sm:text-xs font-bold text-white truncate cursor-pointer hover:text-amber-400"
                                  >
                                    {ch.name}
                                  </h4>
                                  <p className="text-[11px] sm:text-[10px] text-slate-400 mt-0.5">
                                    {followerCounts[ch.name] > 0
                                      ? `${(followerCounts[ch.name] / 1000).toFixed(1)}K followers`
                                      : 'Followers unavailable'}
                                  </p>
                                </div>
                              </div>

                              <button
                                onClick={() => toggleSubscribe(ch.name)}
                                className={`px-4 py-2 sm:w-full sm:py-1.5 rounded-xl text-xs sm:text-[10px] font-bold transition flex items-center justify-center gap-1.5 shrink-0 min-h-[40px] sm:min-h-[32px] ${
                                  isFollowed
                                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 active:bg-slate-600'
                                    : 'bg-red-600 text-white hover:bg-red-500 active:bg-red-700'
                                }`}
                              >
                                {isFollowed ? <UserCheck className="w-3.5 h-3.5 text-emerald-400" /> : <UserPlus className="w-3.5 h-3.5" />}
                                <span>{isFollowed ? 'Following' : 'Follow'}</span>
                              </button>
                            </motion.div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 🌟 KINGDOM EXPERIENCE HOME FEED (What's happening NOW -> What to watch -> Who to follow -> How to grow) */}
              {selectedCategory === 'All' && searchQuery.trim() === '' && (
                <KingdomHomeFeed
                  videoStreams={videoStreams}
                  audioQueue={audioQueue}
                  currentAudio={currentAudio}
                  isAudioPlaying={isAudioPlaying}
                  onSelectVideo={handleSelectVideo}
                  onPlayAudioTrack={handlePlayAudioTrack}
                  subscribedChannels={subscribedChannels}
                  onToggleFollow={toggleSubscribe}
                  onOpenChannelModal={openChannelProfile}
                  onOpenDailyPromise={() => setShowPromiseModal(true)}
                  onOpenPrayerModal={() => setPrayerModalOpen(true)}
                  onNavigateTab={(tab) => {
                    setActiveTab(tab);
                    setActiveVideo(null);
                  }}
                  onOpenAudioSpace={() => handleCreateMenuSelect('audio_space')}
                  followerCounts={followerCounts}
                  userSession={userSession}
                  onOpenAuthPage={handleOpenAuthPage}
                  onOpenShorts={(shortId) => {
                    setSelectedShortId(shortId || null);
                    setShowShortsModal(true);
                  }}
                  shorts={shorts}
                  watchHistory={watchHistory}
                  onRemoveWatchHistory={removeFromWatchHistory}
                  activeAudioSpace={activeAudioSpace}
                  onJoinAudioSpace={() => {
                    // If the current user is the host, take them back to their Creator Studio
                    if (
                      activeAudioSpace &&
                      userSession?.isLoggedIn &&
                      activeAudioSpace.hostId &&
                      String(activeAudioSpace.hostId) === String(userSession.id)
                    ) {
                      handleCreateMenuSelect('audio_space');
                    } else {
                      setSelectedCategory('Podcasts');
                      setAutoJoinAudioSpace(true);
                    }
                  }}
                />
              )}

              {/* 24/7 Gospel Radio Visual Hero Card (When category is selected or searched) */}
              {currentAudio && (selectedCategory === '24/7 Gospel Radio') && (
                <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-red-950/80 via-slate-900 to-slate-950 border border-red-900/40 p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-4 sm:gap-6 shadow-2xl">
                  <div className="flex items-center gap-3.5 sm:gap-5 w-full md:w-auto">
                    <div className="relative w-18 h-18 sm:w-20 sm:h-20 rounded-2xl overflow-hidden shrink-0 ring-2 ring-red-500/40 shadow-xl group cursor-pointer" onClick={() => handlePlayAudioTrack(currentAudio)}>
                      <img src={currentAudio.coverUrl || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80'} alt={currentAudio.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Radio className="w-7 h-7 sm:w-8 sm:h-8 text-white animate-pulse" />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-red-600 text-white font-extrabold text-[9px] rounded uppercase tracking-wider">
                          24/7 Gospel Radio
                        </span>
                        {isAudioPlaying && (
                          <div className="flex items-end gap-0.5 h-3">
                            <span className="w-0.5 bg-red-500 animate-bounce h-2" />
                            <span className="w-0.5 bg-red-500 animate-bounce h-3 delay-75" />
                            <span className="w-0.5 bg-red-500 animate-bounce h-1.5 delay-150" />
                          </div>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-white mt-1 truncate">{currentAudio.title}</h3>
                      <p className="text-xs text-slate-400 truncate">{currentAudio.artistOrPreacher}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => handlePlayAudioTrack(currentAudio)}
                    className="w-full md:w-auto px-6 py-3 sm:py-2.5 rounded-2xl sm:rounded-full bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition min-h-[44px]"
                  >
                    {isAudioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                    <span>{isAudioPlaying ? 'Pause Stream' : 'Listen Live'}</span>
                  </button>
                </div>
              )}

              {/* Dedicated Filtered Video & Audio Lists (Shown when user searches or picks specific categories other than All) */}
              {(selectedCategory !== 'All' || searchQuery.trim() !== '') && selectedCategory !== 'Podcasts' && selectedCategory !== 'Church Schedules' && selectedCategory !== 'Following' && (
                selectedCategory === 'Live' || selectedCategory === 'Live Worship' ? (
                  <LiveBroadcastsHub
                    videoStreams={videoStreams}
                    audioSpaces={activeAudioSpaces}
                    searchQuery={searchQuery}
                    onSelectVideo={handleSelectVideo}
                    onJoinAudioSpace={(space) => {
                      setActiveAudioSpace(space);
                      localStorage.setItem('gospread_active_audio_space', JSON.stringify(space));
                      const url = new URL(window.location.href);
                      url.searchParams.set('audio_space', space.roomName);
                      window.history.replaceState({}, '', url);
                      // Route host back to their studio; everyone else goes to Podcasts listener
                      if (
                        userSession?.isLoggedIn &&
                        space.hostId &&
                        String(space.hostId) === String(userSession.id)
                      ) {
                        handleCreateMenuSelect('audio_space');
                      } else {
                        setSelectedCategory('Podcasts');
                        setAutoJoinAudioSpace(true);
                      }
                    }}
                  />
                ) : <>
                  {/* Audio Tracks Strip (Only for Music/Radio category or search) */}
                  {(selectedCategory === 'Worship Music' || selectedCategory === '24/7 Gospel Radio') && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                          <Music className="w-4 h-4 text-amber-400" /> Praise & Worship Audio Tracks
                        </h2>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-3">
                        {audioQueue.map((track) => (
                          <motion.div
                            key={track.id}
                            whileHover={{ scale: 1.02, y: -2 }}
                            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                            onClick={() => handlePlayAudioTrack(track)}
                            className={`p-3 sm:p-2.5 rounded-2xl border transition cursor-pointer group flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 ${
                              currentAudio?.id === track.id && isAudioPlaying
                                ? 'bg-red-950/40 border-red-600 shadow-md shadow-red-900/20'
                                : 'bg-slate-900/80 border-slate-800 hover:border-slate-700 active:bg-slate-850'
                            }`}
                          >
                            <div className="flex items-center gap-3 sm:flex-col sm:items-stretch sm:gap-0 flex-1 min-w-0">
                              <div className="relative w-14 h-14 sm:w-full sm:aspect-square rounded-xl overflow-hidden sm:mb-2 shrink-0 bg-slate-950">
                                <img src={track.coverUrl || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80'} alt={track.title} className="w-full h-full object-cover group-hover:scale-105 transition" />
                                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                                  <div className="w-9 h-9 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg">
                                    <Play className="w-4 h-4 fill-white ml-0.5" />
                                  </div>
                                </div>
                              </div>

                              <div className="overflow-hidden min-w-0">
                                <h4 className="text-xs sm:text-xs font-bold text-white truncate group-hover:text-amber-300 transition">{track.title}</h4>
                                <p className="text-[11px] sm:text-[10px] text-slate-400 truncate mt-0.5">{track.artistOrPreacher}</p>
                              </div>
                            </div>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePlayAudioTrack(track);
                              }}
                              className={`sm:hidden w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition ${
                                currentAudio?.id === track.id && isAudioPlaying
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-slate-800 text-slate-200 active:bg-red-600 active:text-white'
                              }`}
                              title="Play audio track"
                            >
                              {currentAudio?.id === track.id && isAudioPlaying ? (
                                <Pause className="w-4 h-4 fill-slate-950" />
                              ) : (
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              )}
                            </button>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Visual Main Stream Grid */}
                  <div className="space-y-4 sm:space-y-3">
                    {searchQuery.trim() !== '' && (
                      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-4 flex-wrap">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold shrink-0">
                            <Search className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                              Search results for <span className="text-amber-400 font-mono font-bold">"{searchQuery}"</span>
                            </h3>
                            <p className="text-[10px] text-slate-400">
                              Showing {filteredVideos.length} matching video streams and sermons
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => setSearchQuery('')}
                          className="px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold border border-slate-700 transition flex items-center gap-1.5 shrink-0 min-h-[36px]"
                        >
                          <X className="w-3.5 h-3.5 text-amber-400" />
                          <span>Clear Search</span>
                        </button>
                      </div>
                    )}

                    <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                      <Tv className="w-4 h-4 text-red-500" /> {selectedCategory === 'All' ? 'Video Streams & Sermons' : `${selectedCategory} Streams`}
                    </h2>

                    {filteredVideos.length === 0 ? (
                      <div className="py-12 px-4 text-center rounded-3xl bg-slate-900/60 border border-slate-800 space-y-3">
                        <div className="w-12 h-12 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center mx-auto text-amber-400">
                          <Search className="w-6 h-6" />
                        </div>
                        <h3 className="text-base font-bold text-white">
                          {searchQuery.trim() ? `No video streams match "${searchQuery}"` : `No broadcasts currently in "${selectedCategory}"`}
                        </h3>
                        <p className="text-xs text-slate-400 max-w-md mx-auto">
                          Try adjusting your query, checking spelling, or resetting your filter category to find divine worship broadcasts.
                        </p>
                        <div className="flex items-center justify-center gap-2 pt-2 flex-wrap">
                          <button
                            onClick={() => setSearchQuery('')}
                            className="px-4 py-2.5 sm:py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-full transition shadow-md min-h-[40px]"
                          >
                            Clear Search Query
                          </button>
                          <button
                            onClick={() => {
                              setSearchQuery('');
                              setSelectedCategory('All');
                            }}
                            className="px-4 py-2.5 sm:py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-full transition min-h-[40px]"
                          >
                            Reset All Filters
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                        {filteredVideos.map((video) => (
                          <StreamingVideoCard
                            key={video.id}
                            video={video}
                            onSelect={handleSelectVideo}
                            onOpenChannel={openChannelProfile}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

            </div>
          )}
          {(isActiveAudioSpaceHost || isAudioSpaceStudioVisible) && (
            <div className={isAudioSpaceStudioVisible
              ? `creator-studio-portal max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6 ${theme === 'light' ? 'text-slate-900' : 'text-white'}`
              : 'contents'}>
              <AudioSpaceStudio
                currentUser={userSession}
                ministryName={userSession.creatorType === 'creator'
                  ? userSession.username || userSession.fullName || 'Your Ministry'
                  : userSession.ministryName || userSession.churchName || 'Your Ministry'}
                activeAudioSpace={activeAudioSpace}
                isVisible={isAudioSpaceStudioVisible}
                onBack={() => setInitialStudioAction('choose')}
                onSpaceChange={handleAudioSpaceChange}
              />
            </div>
          )}
        </main>
      </div>

      {/* 🔴 ADVANCED MEDIA AUDIO PLAYER */}
      {currentAudio && (
        <AudioPodcastPlayer
          currentTrack={currentAudio}
          isPlaying={isAudioPlaying}
          onTogglePlay={() => setIsAudioPlaying(!isAudioPlaying)}
          isMuted={isAudioMuted}
          onToggleMute={() => setIsAudioMuted(!isAudioMuted)}
          audioQueue={audioQueue}
          onSelectTrackFromQueue={handlePlayAudioTrack}
          onOpenGivingModal={handleOpenGiving}
        />
      )}

      {/* Prayer Request Modal */}
      <AnimatePresence>
        {prayerModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-[#181818] border border-slate-800 rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white text-xs flex items-center gap-1.5">
                  <Heart className="w-4 h-4 text-red-500" /> Prayer Request
                </span>
                <button onClick={() => setPrayerModalOpen(false)} className="text-slate-400 hover:text-white">✕</button>
              </div>

              {prayerSubmitted ? (
                <div className="py-4 text-center space-y-1">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                  <p className="text-xs font-bold text-white">Prayer Request Submitted</p>
                </div>
              ) : (
                <form onSubmit={handleSubmitPrayer} className="space-y-3">
                  <textarea
                    rows={3}
                    value={prayerText}
                    onChange={(e) => setPrayerText(e.target.value)}
                    placeholder="Enter your prayer request..."
                    className="w-full bg-[#0f0f0f] text-xs text-white p-2.5 rounded-xl border border-slate-700 focus:outline-none"
                    required
                  />
                  <button type="submit" className="w-full py-2 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-xl">
                    Submit Prayer
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fullscreen player */}
      <AnimatePresence>
        {isFullscreen && activeVideo && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black p-4 flex flex-col items-center justify-center"
          >
            <button
              onClick={() => setIsFullscreen(false)}
              className="absolute top-6 right-6 px-4 py-2 bg-slate-800 text-white rounded-xl text-xs font-bold z-10"
            >
              Close
            </button>
            <div className="w-full max-w-6xl">
              <VideoPlayer
                video={activeVideo}
                isPlaying={isVideoPlaying}
                onTogglePlay={() => setIsVideoPlaying(!isVideoPlaying)}
                isMuted={isVideoMuted}
                onToggleMute={() => setIsVideoMuted(!isVideoMuted)}
                onOpenGivingModal={handleOpenGiving}
                onOpenFullscreen={() => setIsFullscreen(false)}
                onDownloadVideo={handleOpenDownloadModal}
                onPlaybackStarted={handlePlaybackStarted}
                onPlaybackProgress={handlePlaybackProgress}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <NotificationCenterModal
        isOpen={showNotificationCenter}
        notifications={notifications}
        unreadCount={unreadNotificationCount}
        onClose={() => setShowNotificationCenter(false)}
        onMarkRead={async (notificationId) => {
          const previousNotifications = notifications;
          const previousUnreadCount = unreadNotificationCount;
          const target = notifications.find(item => item.id === notificationId);
          if (!target || target.is_read) return;

          setNotifications(items => items.map(item => item.id === notificationId ? { ...item, is_read: true } : item));
          setUnreadNotificationCount(count => Math.max(0, count - 1));
          try {
            await djangoApi.markNotificationRead(notificationId);
          } catch (error) {
            console.warn('Could not mark notification read:', error);
            try {
              const inbox = await djangoApi.getNotifications();
              setNotifications(inbox.notifications);
              setUnreadNotificationCount(inbox.unread_count);
            } catch (refreshError) {
              console.warn('Could not refresh notifications after mark-read failure:', refreshError);
              setNotifications(previousNotifications);
              setUnreadNotificationCount(previousUnreadCount);
            }
            setFollowToast('Could not mark notification as read. Please try again.');
            window.setTimeout(() => setFollowToast(null), 3500);
          }
        }}
        onMarkAllRead={async () => {
          const previousNotifications = notifications;
          const previousUnreadCount = unreadNotificationCount;
          setNotifications(items => items.map(item => ({ ...item, is_read: true })));
          setUnreadNotificationCount(0);
          try {
            await djangoApi.markAllNotificationsRead();
          } catch (error) {
            console.warn('Could not mark notifications read:', error);
            try {
              const inbox = await djangoApi.getNotifications();
              setNotifications(inbox.notifications);
              setUnreadNotificationCount(inbox.unread_count);
            } catch (refreshError) {
              console.warn('Could not refresh notifications after mark-all failure:', refreshError);
              setNotifications(previousNotifications);
              setUnreadNotificationCount(previousUnreadCount);
            }
            setFollowToast('Could not mark notifications as read. Please try again.');
            window.setTimeout(() => setFollowToast(null), 3500);
          }
        }}
        onOpenNotification={(notification) => {
          setShowNotificationCenter(false);
          if (notification.link) {
            navigateTo(notification.link);
          }
        }}
      />

      {/* 🔔 Follow Notification Toast */}
      <AnimatePresence>
        {followToast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-16 right-6 z-50 bg-slate-900 border border-amber-500/40 px-4 py-2.5 rounded-2xl shadow-2xl text-xs font-bold text-amber-300 flex items-center gap-2 backdrop-blur-md"
          >
            <BellRing className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{followToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 💳 Giving & Blessing Toast Notification */}
      <AnimatePresence>
        {givingToast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900 border border-emerald-500/50 px-5 py-3 rounded-2xl shadow-2xl text-xs font-bold text-emerald-300 flex items-center gap-2.5 backdrop-blur-md"
          >
            <DollarSign className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{givingToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 🏛️ Channel Profile Modal */}
      {selectedChannelModal && (
        <ChannelProfileModal
          channelName={selectedChannelModal}
          channelAvatar={getChannelAvatar(selectedChannelModal)}
          followerCount={followerCounts[selectedChannelModal] || 0}
          isFollowed={subscribedChannels.includes(selectedChannelModal)}
          isJoined={joinedChurches.some(c => c.toLowerCase() === selectedChannelModal.toLowerCase())}
          memberCount={churchMemberCounts[selectedChannelModal] || 0}
          onToggleJoinChurch={handleToggleJoinChurch}
          bellSetting={bellSettings[selectedChannelModal] || 'all'}
          onToggleFollow={toggleSubscribe}
          onChangeBellSetting={handleBellChange}
          onOpenGivingModal={handleOpenGiving}
          onClose={handleNavigateHome}
          onSelectVideo={handleSelectVideo}
          onPlayAudioTrack={handlePlayAudioTrack}
          allVideos={videoStreams}
          allAudio={audioQueue}
        />
      )}

      {/* 📢 Dual Dispatch Join Church Notification Toast */}
      <AnimatePresence>
        {dualJoinNotification && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-20 right-6 z-50 max-w-md w-full bg-slate-950 border-2 border-amber-500/80 p-4 rounded-3xl shadow-2xl space-y-2.5 backdrop-blur-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <Church className="w-4 h-4" />
                </span>
                <h4 className="text-xs font-black text-white uppercase tracking-wider">
                  Dual Dispatch Notification Sent!
                </h4>
              </div>
              <button
                onClick={() => setDualJoinNotification(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="p-2 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{dualJoinNotification.userNotice}</span>
              </div>

              <div className="p-2 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-300 font-mono text-[10px] flex items-start gap-2">
                <Bell className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>{dualJoinNotification.churchNotice}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 💳 Kingdom Giving & Payment Modal */}
      <FeedbackModal
        isOpen={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
        defaultEmail={userSession.isLoggedIn ? userSession.email : ''}
        theme={theme}
      />

      {showGivingModal && (
        <GivingModal
          target={givingModalTarget}
          onClose={() => setShowGivingModal(false)}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}

      {/* 🔥 Daily Streak & Gamification Modal */}
      {showStreakModal && (
        <DailyStreakModal
          streakDays={streakDays}
          praiseXp={praiseXp}
          onClose={() => setShowStreakModal(false)}
          onClaimDailyReward={handleClaimDailyReward}
        />
      )}

      {/* ✨ Daily Rhema Promise Card Modal */}
      {showPromiseModal && (
        <DailyPromiseModal
          onClose={() => setShowPromiseModal(false)}
        />
      )}

      {/* ⚡ Grace Shorts Video Modal */}
      {showShortsModal && (
        <GraceShortsModal
          onClose={() => {
            setShowShortsModal(false);
            setSelectedShortId(null);
          }}
          onOpenGivingModal={handleOpenGiving}
          initialShortId={selectedShortId || undefined}
          shorts={shorts}
        />
      )}

      {/* ⚙️ User Account & Spiritual Preferences Modal */}
      <AccountSettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        userSession={userSession}
        onUpdateUserSession={(newSession) => setUserSession(prev => {
          const next = { ...prev, ...newSession };
          try {
            localStorage.setItem('gospread_user_session', JSON.stringify(next));
          } catch (error) {
            console.error('Could not persist updated user session:', error);
          }
          setVideoStreams(current => current.map(video => video.isOwner ? {
            ...video,
            speakerOrArtist: next.fullName || next.username || video.speakerOrArtist,
            churchOrMinistry: next.churchName || next.ministryName || video.churchOrMinistry,
            channelAvatar: next.avatarUrl || next.avatar || video.channelAvatar,
          } : video));
          setShorts(current => current.map(short => short.isOwner ? {
            ...short,
            speakerOrArtist: next.fullName || next.username || short.speakerOrArtist,
            churchOrMinistry: next.churchName || next.ministryName || short.churchOrMinistry,
            channelAvatar: next.avatarUrl || next.avatar || short.channelAvatar,
          } : short));
          return next;
        })}
        streakDays={streakDays}
        praiseXp={praiseXp}
        theme={theme}
        onToggleTheme={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
      />

      {/* 🔐 Auth & JWT Session Modal */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        currentUser={userSession}
        onLoginSuccess={(newSession) => setUserSession(newSession)}
        onNavigateHome={() => {
          setShowAuthModal(false);
          handleNavigateHome();
        }}
        onLogout={handleLogout}
        onOpenFullAuthPage={handleOpenAuthPage}
      />

      {/* 📥 Video & Audio Downloader Modal */}
      <VideoDownloadModal
        isOpen={showDownloadModal}
        onClose={() => setShowDownloadModal(false)}
        video={downloadingVideo || activeVideo}
        onPlayVideo={(v) => {
          handleSelectVideo(v);
          setActiveTab('platform');
        }}
      />
      <VideoShareDialog video={sharingVideo} onClose={() => setSharingVideo(null)} />

      {/* 📺 Picture-in-Picture Floating Window when browsing Profile, History, or when docked */}
      {activeVideo && (activeTab !== 'platform' || isPipDocked) && (
        <PictureInPictureWindow
          video={activeVideo}
          isPlaying={isVideoPlaying}
          onTogglePlay={() => setIsVideoPlaying(!isVideoPlaying)}
          isMuted={isVideoMuted}
          onToggleMute={() => setIsVideoMuted(!isVideoMuted)}
          onExpand={() => {
            setActiveTab('platform');
            setIsPipDocked(false);
          }}
          onClose={() => {
            setActiveVideo(null);
            setIsPipDocked(false);
          }}
          activeTab={activeTab}
        />
      )}

      {/* 📱 Mobile Fixed Bottom Navigation Bar */}
      <MobileBottomNav
        activeTab={activeTab}
        onNavigate={handleMobileNavigation}
        selectedCategory={selectedCategory}
        watchHistoryCount={watchHistory.length}
        onOpenShorts={() => setShowShortsModal(true)}
        onOpenGiving={() => handleOpenGiving()}
      />

    </div>
  );
}
