import React, { useState, useReducer, FormEvent, useEffect, useRef } from 'react';
import { 
  Building2, 
  Music2, 
  Mic, 
  Video, 
  CheckCircle2, 
  Sparkles, 
  ArrowRight,
  Info,
  Globe,
  Mail,
  Phone,
  MapPin,
  ShieldCheck,
  UserCheck,
  Radio,
  FileText,
  DollarSign,
  Heart,
  Music,
  Share2,
  Copy,
  Plus,
  Play,
  BarChart3,
  MessageSquare,
  Key,
  ExternalLink,
  Settings,
  Check,
  Landmark,
  CreditCard,
  Wallet,
  Trash2,
  Clock,
  Compass,
  Calendar,
  Layers,
  ChevronDown,
  ChevronUp,
  Link as LinkIcon,
  Coffee,
  Navigation,
  X,
  Tv,
  Users,
  UploadCloud,
  RadioTower,
  Bell,
  ArrowLeft,
  CalendarDays,
  Send,
  HelpCircle,
  Film,
  Tag,
  BookOpen,
  ListOrdered,
  AlertCircle,
  Loader2,
  Wifi,
  CheckCheck,
  Image as ImageIcon,
  Wand2,
  Globe2,
  Lock,
  Link2,
  ShieldAlert,
  Save,
  FileCheck,
  Baby,
  Layers as LayersIcon,
  Eye,
  EyeOff,
  Cpu,
  MonitorPlay,
  Youtube,
  Sliders,
  TrendingUp,
  Activity,
  Zap,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { VideoStream, ChurchLocation, SocialLink, registerChurchProfile } from '../data/gospelData';
import {
  djangoApi,
  type CreatorAnalyticsApi,
  type CreatorAnalyticsRange,
  type PendingSermonUpload,
  type ScheduledLiveStreamApi,
  type LiveStreamScheduleType,
  UPLOAD_SESSION_LIMIT_CODE,
  getApiErrorCode,
} from '../services/djangoApi';
import CreateShortPanel from './CreateShortPanel';
import { UserSession } from './AuthModal';
import LiveBroadcastRoom from './LiveBroadcastRoom';
import LiveControlRoom from './LiveControlRoom';
import LiveRecordingVODModal, { RecordedStreamData } from './LiveRecordingVODModal';
import KingdomStudioSections from './KingdomStudioSections';
import { extractVideoFrames } from '../utils/extractVideoFrames';
import { renderGospelThumbnailDataUrl } from '../utils/gospelThumbnailCanvas';
import { isAudioFile, isVideoFile } from '../utils/mediaFiles';
import {
  createInitialBroadcastWorkflowState,
  createInitialUploadWorkflowState,
  createStateSetter,
  initialStudioNavigation,
  StudioNavigationContext,
  studioNavigationReducer,
  stateUpdateReducer,
  type BroadcastWorkflowState,
  type UploadWorkflowState,
} from './creatorStudioState';

export type CreatorCategory = 'Church' | 'Artiste' | 'Creator' | 'Radio';
export type StudioAction = 'choose' | 'upload' | 'audio_upload' | 'short' | 'live' | 'audio_space' | 'schedule' | 'live_control_room' | 'dashboard' | 'content' | 'analytics' | 'community' | 'giving' | 'settings';
export type UploadStep = 'select' | 'uploading' | 'details' | 'thumbnail' | 'visibility' | 'publish';
export type UploadMode = 'device' | 'url' | 'youtube';
export type LiveBroadcastType = 'Sunday Service' | 'Bible Study' | 'Prayer' | 'Worship' | 'Conference' | 'Other';

export interface AiThumbnailPreset {
  id: string;
  name: string;
  description: string;
  bgImage: string;
  overlayGradient: string;
  accentColor: string;
  badgeBg: string;
}

const AI_PRESET_ACCENT_RGB: Record<string, string> = {
  cathedral_gold: '251, 191, 36',
  prophetic_fire: '248, 113, 113',
  peaceful_sunrise: '125, 211, 252',
  modern_bold: '110, 231, 183',
};

function formatUploadFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function formatUploadSpeed(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '';
  if (bytesPerSecond >= 1024 * 1024) {
    return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`;
  }
  return `${(bytesPerSecond / 1024).toFixed(0)} KB/s`;
}

function scheduledDateToIso(date: string, time: string, timezoneLabel: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const timeZone = timezoneLabel.split(' ')[0];
  const target = Date.UTC(year, month - 1, day, hour, minute);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  let candidate = target;

  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(candidate)).map(part => [part.type, Number(part.value)]),
    );
    const represented = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
    candidate += target - represented;
  }

  const finalParts = Object.fromEntries(
    formatter.formatToParts(new Date(candidate)).map(part => [part.type, Number(part.value)]),
  );
  if (
    finalParts.year !== year || finalParts.month !== month || finalParts.day !== day
    || finalParts.hour !== hour || finalParts.minute !== minute
  ) {
    throw new Error('The selected local time does not exist in this timezone. Choose another time.');
  }
  return new Date(candidate).toISOString();
}

function scheduledInputForTimezone(isoString: string, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(isoString))
      .map(part => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

export const AI_THUMBNAIL_PRESETS: AiThumbnailPreset[] = [
  {
    id: 'cathedral_gold',
    name: 'Cathedral Gold & Light',
    description: 'Warm sanctuary beams, gold typography, majestic atmosphere',
    bgImage: 'https://images.unsplash.com/photo-1510511459019-5dda7724fd87?auto=format&fit=crop&w=1200&q=80',
    overlayGradient: 'from-amber-950/90 via-black/60 to-black/90',
    accentColor: 'text-amber-300',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-500/30'
  },
  {
    id: 'prophetic_fire',
    name: 'Prophetic Fire & Power',
    description: 'Deep crimson revival glow, bold modern display title',
    bgImage: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1200&q=80',
    overlayGradient: 'from-red-950/90 via-black/60 to-black/90',
    accentColor: 'text-red-400',
    badgeBg: 'bg-red-500/20 text-red-300 border-red-500/30'
  },
  {
    id: 'peaceful_sunrise',
    name: 'Peaceful Sunrise & Grace',
    description: 'Early morning mountain dawn, serene covenant aesthetic',
    bgImage: 'https://images.unsplash.com/photo-1504052434569-70ad5836ab65?auto=format&fit=crop&w=1200&q=80',
    overlayGradient: 'from-blue-950/90 via-black/60 to-black/90',
    accentColor: 'text-sky-300',
    badgeBg: 'bg-blue-500/20 text-blue-300 border-blue-500/30'
  },
  {
    id: 'modern_bold',
    name: 'Modern Minimalist Gospel',
    description: 'High-contrast studio dark, bold serif typography card',
    bgImage: 'https://images.unsplash.com/photo-1519834785169-98be25ec3f84?auto=format&fit=crop&w=1200&q=80',
    overlayGradient: 'from-slate-950/95 via-slate-900/80 to-black/95',
    accentColor: 'text-emerald-300',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
  }
];

export interface CreatePageProps {
  currentUser?: UserSession;
  initialAction?: StudioAction;
  initialUploadSource?: UploadMode;
  onPublishSuccess: (newStream: VideoStream) => void;
  onMediaDeleted?: (id: string) => void;
  onLiveCreated?: (newStream: VideoStream, replacedId?: string) => void;
  onLiveEnded?: (streamId: string) => void;
  onLivePlaybackUpdated?: (streamId: string, playbackUrl: string) => void;
  onRequireAuth?: () => void;
  onCancel: () => void;
  theme?: 'light' | 'dark';
}

interface PrayerRequest {
  id: string;
  name: string;
  request: string;
  time: string;
  prayedCount: number;
  status: 'Pending' | 'Prayed';
}

// 💳 Payout Account Data Structure
export interface PayoutAccountItem {
  id: string;
  label: string;
  type: 'Direct Bank Wire' | 'Mobile Money (M-Pesa / MTN)' | 'Stripe Connect' | 'PayPal Business' | 'Cash App / Zelle' | 'Crypto Giving (USDC/USDT)';
  currency: 'USD ($)' | 'GBP (£)' | 'EUR (€)' | 'NGN (₦)' | 'KES (KSh)' | 'GHS (GH₵)' | 'ZAR (R)' | 'CAD ($)' | 'AUD ($)';
  accountHolder: string;
  bankOrProvider: string;
  accountNumber: string;
  routingOrSwift: string;
  isPrimary: boolean;
}

// ⛪ Church Campus / Location Structure
export interface ChurchCampusItem {
  id: string;
  campusName: string;
  campusType: 'Main Sanctuary' | 'Branch Campus' | 'Youth Center' | 'International Fellowship' | 'Online Streaming Campus';
  address: string;
  city: string;
  stateOrRegion: string;
  country: string;
  zipCode: string;
  serviceTimes: string;
  leadPastor: string;
  phone: string;
  email: string;
  googleMapsUrl: string;
  isMain: boolean;
}

// 🌐 Predefined Social Media Links Structure
export interface SocialPlatformRow {
  id: string;
  platform: 'tiktok' | 'substack' | 'twitter' | 'linkedin' | 'facebook' | 'instagram' | 'medium' | 'revue' | 'youtube' | 'buymeacoffee' | 'spotify' | 'telegram' | 'whatsapp' | 'website' | 'custom';
  name: string;
  prefix: string;
  suffix?: string;
  placeholder: string;
  username: string;
  customPrefix?: string;
  customLabel?: string;
}

const CREATOR_TYPE_CONFIG: Record<CreatorCategory, {
  label: string;
  badge: string;
  icon: any;
  color: string;
  badgeColor: string;
}> = {
  Church: {
    label: 'Church / Ministry',
    badge: 'Ministry Account',
    icon: Building2,
    color: 'text-amber-400',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  },
  Artiste: {
    label: 'Gospel Artiste',
    badge: 'Artiste Account',
    icon: Music2,
    color: 'text-red-400',
    badgeColor: 'bg-red-500/20 text-red-300 border-red-500/30',
  },
  Creator: {
    label: 'Gospel Creator',
    badge: 'Creator Account',
    icon: Mic,
    color: 'text-blue-400',
    badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  },
  Radio: {
    label: 'Gospel Media / Radio',
    badge: 'Radio & Media Account',
    icon: Radio,
    color: 'text-emerald-400',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  }
};

export default function CreatePage({ 
  currentUser, 
  initialAction = 'choose',
  initialUploadSource = 'device',
  onPublishSuccess, 
  onMediaDeleted,
  onLiveCreated,
  onLiveEnded,
  onLivePlaybackUpdated,
  onRequireAuth,
  onCancel,
  theme = 'dark'
}: CreatePageProps) {
  const isLight = theme === 'light';
  // Current studio action mode: 'choose' | 'upload' | 'live' | 'schedule' | 'live_control_room' | 'dashboard' | 'content' | 'analytics' | 'community' | 'giving' | 'settings'
  const [studioAction, setStudioAction] = useState<StudioAction>(initialAction);
  const isStandaloneAudioUpload = studioAction === 'audio_upload';
  const [uploadMode, setUploadMode] = useState<UploadMode>(initialUploadSource);

  const [studioNavigation, dispatchStudioNavigation] = useReducer(
    studioNavigationReducer,
    initialStudioNavigation,
  );
  const { studioNavTab, contentSubTab, liveSubTab, communitySubTab } = studioNavigation;
  const setStudioNavTab = (value: typeof studioNavTab) =>
    dispatchStudioNavigation({ type: 'set-tab', value });
  const setContentSubTab = (value: typeof contentSubTab) =>
    dispatchStudioNavigation({ type: 'set-content-subtab', value });
  const setLiveSubTab = (value: typeof liveSubTab) =>
    dispatchStudioNavigation({ type: 'set-live-subtab', value });
  const setCommunitySubTab = (value: typeof communitySubTab) =>
    dispatchStudioNavigation({ type: 'set-community-subtab', value });

  // Sync props if initialAction/initialUploadSource changes
  useEffect(() => {
    if (initialAction) {
      if (['dashboard', 'content', 'analytics', 'community', 'giving', 'settings'].includes(initialAction)) {
        setStudioNavTab(initialAction as any);
        setStudioAction('choose');
      } else if (initialAction === 'schedule') {
        setStudioAction('schedule');
        setStudioNavTab('schedule_hub');
      } else if (initialAction === 'live' || initialAction === 'live_control_room') {
        setStudioAction(initialAction);
        setStudioNavTab('live_hub');
      } else if (initialAction === 'audio_space') {
        setStudioAction('audio_space');
      } else if (initialAction === 'short') {
        setStudioAction('short');
      } else if (initialAction === 'upload') {
        setStudioAction('upload');
      } else if (initialAction === 'audio_upload') {
        setStudioAction('audio_upload');
        setUploadMode('device');
      } else {
        setStudioAction('choose');
        setStudioNavTab('overview');
      }
    }
  }, [initialAction]);

  useEffect(() => {
    if (initialUploadSource) setUploadMode(initialUploadSource);
  }, [initialUploadSource]);

  // VOD modal state for recording publish
  const [activeVODModalData, setActiveVODModalData] = useState<RecordedStreamData | null>(null);

  // External Import fields
  const [youtubeImportUrl, setYoutubeImportUrl] = useState('');
  const [videoDirectUrl, setVideoDirectUrl] = useState('');
  const [externalImportError, setExternalImportError] = useState<string | null>(null);

  // Derive profile directly from currentUser session
  const initialCategory: CreatorCategory = (currentUser?.creatorType === 'artiste' ? 'Artiste' :
    currentUser?.creatorType === 'creator' ? 'Creator' :
    currentUser?.creatorType === 'radio' ? 'Radio' : 'Church');

  const [selectedCategory, setSelectedCategory] = useState<CreatorCategory>(initialCategory);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [createdStream, setCreatedStream] = useState<VideoStream | null>(null);
  const [activePortalTab, setActivePortalTab] = useState<'overview' | 'broadcast' | 'campuses' | 'socials' | 'payouts' | 'prayers'>('overview');
  const [copiedKey, setCopiedKey] = useState(false);

  // Active Ministry / Account Details
  const ministryName = currentUser?.creatorType === 'creator'
    ? currentUser.username || currentUser.fullName || 'Your Ministry'
    : currentUser?.ministryName || currentUser?.churchName || 'Your Ministry';
  const ownerName = currentUser?.fullName || currentUser?.username || 'Account Owner';
  const ownerUsername = currentUser?.username || ownerName;
  const avatarUrl = currentUser?.avatarUrl || currentUser?.avatar || '';
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Common Fields
  const [contactEmail, setContactEmail] = useState(currentUser?.email || '');
  const [phoneNumber, setPhoneNumber] = useState('');

  // -------------------------------------------------------------
  // 📤 Video and audio upload workflow state
  // -------------------------------------------------------------
  const [uploadState, dispatchUploadState] = useReducer(
    stateUpdateReducer<UploadWorkflowState>,
    { ownerName, ministryName },
    ({ ownerName: name, ministryName: ministry }) =>
      createInitialUploadWorkflowState(name, ministry),
  );
  const {
    uploadStep,
    selectedFile,
    selectedMediaFile,
    isDragging,
    uploadProgressPercent,
    uploadedBytes,
    totalBytes,
    uploadSpeed,
    isRealUploadInProgress,
    extractedFrames,
    isExtractingFrames,
    frameExtractError,
    uploadTitle,
    uploadDescription,
    uploadSpeaker,
    uploadMinistry,
    uploadCategory,
    tagsInput,
    uploadScripture,
    keyTakeaways,
    newTakeawayInput,
    uploadThumbnail,
    thumbnailMode,
    selectedFrameIndex,
    selectedAiPresetId,
    aiOverlayTitle,
    aiOverlaySpeaker,
    aiOverlayMinistry,
    aiOverlayVerse,
    isAiGenerating,
    aiAppliedSuccess,
    customThumbnailInput,
    videoVisibility,
    audienceKidsOption,
    isFaithPolicyConfirmed,
    isCopyrightConfirmed,
    publishActionOption,
    publishScheduledDate,
    publishScheduledTime,
    publishScheduledTimezone,
    publishNotifyFollowers,
  } = uploadState;
  const [pendingUploadSessions, setPendingUploadSessions] = useState<PendingSermonUpload[]>([]);
  const [pendingUploadSessionsLoading, setPendingUploadSessionsLoading] = useState(false);
  const [pendingUploadSessionsError, setPendingUploadSessionsError] = useState<string | null>(null);
  const [discardingUploadId, setDiscardingUploadId] = useState<string | null>(null);
  // Message of the last error that was the backend's unfinished-upload limit (matched by error code, not text).
  const [uploadLimitMessage, setUploadLimitMessage] = useState<string | null>(null);
  const [resumeUploadId, setResumeUploadId] = useState<string | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const resumeSessionRef = useRef<PendingSermonUpload | null>(null);
  const createUploadStateSetter = createStateSetter<UploadWorkflowState>();
  const setUploadStep = createUploadStateSetter(dispatchUploadState, 'uploadStep');
  const setSelectedFile = createUploadStateSetter(dispatchUploadState, 'selectedFile');
  const setSelectedMediaFile = createUploadStateSetter(dispatchUploadState, 'selectedMediaFile');
  const setIsDragging = createUploadStateSetter(dispatchUploadState, 'isDragging');
  const setUploadProgressPercent = createUploadStateSetter(dispatchUploadState, 'uploadProgressPercent');
  const setUploadedBytes = createUploadStateSetter(dispatchUploadState, 'uploadedBytes');
  const setTotalBytes = createUploadStateSetter(dispatchUploadState, 'totalBytes');
  const setUploadSpeed = createUploadStateSetter(dispatchUploadState, 'uploadSpeed');
  const setIsRealUploadInProgress = createUploadStateSetter(dispatchUploadState, 'isRealUploadInProgress');
  const setExtractedFrames = createUploadStateSetter(dispatchUploadState, 'extractedFrames');
  const setIsExtractingFrames = createUploadStateSetter(dispatchUploadState, 'isExtractingFrames');
  const setFrameExtractError = createUploadStateSetter(dispatchUploadState, 'frameExtractError');
  const setUploadTitle = createUploadStateSetter(dispatchUploadState, 'uploadTitle');
  const setUploadDescription = createUploadStateSetter(dispatchUploadState, 'uploadDescription');
  const setUploadSpeaker = createUploadStateSetter(dispatchUploadState, 'uploadSpeaker');
  const setUploadMinistry = createUploadStateSetter(dispatchUploadState, 'uploadMinistry');
  const setUploadCategory = createUploadStateSetter(dispatchUploadState, 'uploadCategory');
  const setTagsInput = createUploadStateSetter(dispatchUploadState, 'tagsInput');
  const setUploadScripture = createUploadStateSetter(dispatchUploadState, 'uploadScripture');
  const setKeyTakeaways = createUploadStateSetter(dispatchUploadState, 'keyTakeaways');
  const setNewTakeawayInput = createUploadStateSetter(dispatchUploadState, 'newTakeawayInput');
  const setUploadThumbnail = createUploadStateSetter(dispatchUploadState, 'uploadThumbnail');
  const setThumbnailMode = createUploadStateSetter(dispatchUploadState, 'thumbnailMode');
  const setSelectedFrameIndex = createUploadStateSetter(dispatchUploadState, 'selectedFrameIndex');
  const setSelectedAiPresetId = createUploadStateSetter(dispatchUploadState, 'selectedAiPresetId');
  const setAiOverlayTitle = createUploadStateSetter(dispatchUploadState, 'aiOverlayTitle');
  const setAiOverlaySpeaker = createUploadStateSetter(dispatchUploadState, 'aiOverlaySpeaker');
  const setAiOverlayMinistry = createUploadStateSetter(dispatchUploadState, 'aiOverlayMinistry');
  const setAiOverlayVerse = createUploadStateSetter(dispatchUploadState, 'aiOverlayVerse');
  const setIsAiGenerating = createUploadStateSetter(dispatchUploadState, 'isAiGenerating');
  const setAiAppliedSuccess = createUploadStateSetter(dispatchUploadState, 'aiAppliedSuccess');
  const setCustomThumbnailInput = createUploadStateSetter(dispatchUploadState, 'customThumbnailInput');
  const setVideoVisibility = createUploadStateSetter(dispatchUploadState, 'videoVisibility');
  const setAudienceKidsOption = createUploadStateSetter(dispatchUploadState, 'audienceKidsOption');
  const setIsFaithPolicyConfirmed = createUploadStateSetter(dispatchUploadState, 'isFaithPolicyConfirmed');
  const setIsCopyrightConfirmed = createUploadStateSetter(dispatchUploadState, 'isCopyrightConfirmed');
  const setPublishActionOption = createUploadStateSetter(dispatchUploadState, 'publishActionOption');
  const setPublishScheduledDate = createUploadStateSetter(dispatchUploadState, 'publishScheduledDate');
  const setPublishScheduledTime = createUploadStateSetter(dispatchUploadState, 'publishScheduledTime');
  const setPublishScheduledTimezone = createUploadStateSetter(dispatchUploadState, 'publishScheduledTimezone');
  const setPublishNotifyFollowers = createUploadStateSetter(dispatchUploadState, 'publishNotifyFollowers');
  const [selectedMediaPreviewUrl, setSelectedMediaPreviewUrl] = useState('');
  const isAudioUpload = selectedMediaFile ? isAudioFile(selectedMediaFile) : false;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadSpeedSampleRef = useRef({ lastLoaded: 0, lastTime: 0 });

  useEffect(() => {
    if (!selectedMediaFile) {
      setSelectedMediaPreviewUrl('');
      return;
    }

    const previewUrl = URL.createObjectURL(selectedMediaFile);
    setSelectedMediaPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [selectedMediaFile]);

  const thumbnailFileInputRef = useRef<HTMLInputElement>(null);

  const startUploadWorkflow = (action: 'upload' | 'audio_upload') => {
    setStudioAction(action);
    setUploadMode('device');
    setUploadStep('select');
    setSelectedFile(null);
    setSelectedMediaFile(null);
    setIsFaithPolicyConfirmed(false);
    setIsCopyrightConfirmed(false);
    setUploadThumbnail('');
    setExtractedFrames([]);
    setExternalImportError(null);
  };

  useEffect(() => {
    if (initialAction !== 'upload' && initialAction !== 'audio_upload') return;
    setUploadMode(initialAction === 'audio_upload' ? 'device' : initialUploadSource);
    setUploadStep('select');
    setSelectedFile(null);
    setSelectedMediaFile(null);
    setIsFaithPolicyConfirmed(false);
    setIsCopyrightConfirmed(false);
    setUploadThumbnail('');
    setExtractedFrames([]);
    setExternalImportError(null);
  }, [initialAction, initialUploadSource]);

  const [broadcastState, dispatchBroadcastState] = useReducer(
    stateUpdateReducer<BroadcastWorkflowState>,
    ownerName,
    createInitialBroadcastWorkflowState,
  );
  const {
    liveSetupStep,
    liveMode,
    activeLiveStreamId,
    ivsBroadcastCredentials,
    livePublishError,
    isPublishingLive,
    broadcastType,
    liveTitle,
    liveDescription,
    liveCategory,
    liveSpeaker,
    liveScripture,
    rtmpServerUrl,
    liveStreamKey,
    showStreamKey,
    copiedServer,
    copiedStreamKey,
    isGeneratingCredentials,
    cameraPreviewStream,
    cameraPreviewError,
    activeEncoderTab,
    isLiveSignalDetected,
    enableLiveChat,
    enablePrayerAltar,
    enableGivingOverlay,
    scheduleTitle,
    scheduleSpeaker,
    scheduleDate,
    scheduleTime,
    scheduleTimezone,
    scheduleType,
    scheduleScripture,
    scheduleDescription,
    scheduleThumbnailFile,
    scheduleThumbnailPreviewUrl,
  } = broadcastState;
  const createBroadcastStateSetter = createStateSetter<BroadcastWorkflowState>();
  const setLiveSetupStep = createBroadcastStateSetter(dispatchBroadcastState, 'liveSetupStep');
  const setLiveMode = createBroadcastStateSetter(dispatchBroadcastState, 'liveMode');
  const setActiveLiveStreamId = createBroadcastStateSetter(dispatchBroadcastState, 'activeLiveStreamId');
  const setIvsBroadcastCredentials = createBroadcastStateSetter(dispatchBroadcastState, 'ivsBroadcastCredentials');
  const setLivePublishError = createBroadcastStateSetter(dispatchBroadcastState, 'livePublishError');
  const setIsPublishingLive = createBroadcastStateSetter(dispatchBroadcastState, 'isPublishingLive');
  const setBroadcastType = createBroadcastStateSetter(dispatchBroadcastState, 'broadcastType');
  const setLiveTitle = createBroadcastStateSetter(dispatchBroadcastState, 'liveTitle');
  const setLiveDescription = createBroadcastStateSetter(dispatchBroadcastState, 'liveDescription');
  const setLiveCategory = createBroadcastStateSetter(dispatchBroadcastState, 'liveCategory');
  const setLiveSpeaker = createBroadcastStateSetter(dispatchBroadcastState, 'liveSpeaker');
  const setLiveScripture = createBroadcastStateSetter(dispatchBroadcastState, 'liveScripture');
  const setRtmpServerUrl = createBroadcastStateSetter(dispatchBroadcastState, 'rtmpServerUrl');
  const setLiveStreamKey = createBroadcastStateSetter(dispatchBroadcastState, 'liveStreamKey');
  const setShowStreamKey = createBroadcastStateSetter(dispatchBroadcastState, 'showStreamKey');
  const setCopiedServer = createBroadcastStateSetter(dispatchBroadcastState, 'copiedServer');
  const setCopiedStreamKey = createBroadcastStateSetter(dispatchBroadcastState, 'copiedStreamKey');
  const setIsGeneratingCredentials = createBroadcastStateSetter(dispatchBroadcastState, 'isGeneratingCredentials');
  const setCameraPreviewStream = createBroadcastStateSetter(dispatchBroadcastState, 'cameraPreviewStream');
  const setCameraPreviewError = createBroadcastStateSetter(dispatchBroadcastState, 'cameraPreviewError');
  const setActiveEncoderTab = createBroadcastStateSetter(dispatchBroadcastState, 'activeEncoderTab');
  const setIsLiveSignalDetected = createBroadcastStateSetter(dispatchBroadcastState, 'isLiveSignalDetected');
  const setEnableLiveChat = createBroadcastStateSetter(dispatchBroadcastState, 'enableLiveChat');
  const setEnablePrayerAltar = createBroadcastStateSetter(dispatchBroadcastState, 'enablePrayerAltar');
  const setEnableGivingOverlay = createBroadcastStateSetter(dispatchBroadcastState, 'enableGivingOverlay');
  const setScheduleTitle = createBroadcastStateSetter(dispatchBroadcastState, 'scheduleTitle');
  const setScheduleSpeaker = createBroadcastStateSetter(dispatchBroadcastState, 'scheduleSpeaker');
  const setScheduleDate = createBroadcastStateSetter(dispatchBroadcastState, 'scheduleDate');
  const setScheduleTime = createBroadcastStateSetter(dispatchBroadcastState, 'scheduleTime');
  const setScheduleTimezone = createBroadcastStateSetter(dispatchBroadcastState, 'scheduleTimezone');
  const setScheduleType = createBroadcastStateSetter(dispatchBroadcastState, 'scheduleType');
  const setScheduleScripture = createBroadcastStateSetter(dispatchBroadcastState, 'scheduleScripture');
  const setScheduleDescription = createBroadcastStateSetter(dispatchBroadcastState, 'scheduleDescription');
  const setScheduleThumbnailFile = createBroadcastStateSetter(dispatchBroadcastState, 'scheduleThumbnailFile');
  const setScheduleThumbnailPreviewUrl = createBroadcastStateSetter(dispatchBroadcastState, 'scheduleThumbnailPreviewUrl');

  const pendingLiveVideoRef = useRef<VideoStream | null>(null);
  const cameraPreviewRef = useRef<HTMLVideoElement>(null);

  // 🎛️ STUDIO COCKPIT & QUICK ACTION STATE
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [streamLatencyMode, setStreamLatencyMode] = useState<'ultra_low' | 'low' | 'normal'>('ultra_low');
  const [copiedOverviewRtmp, setCopiedOverviewRtmp] = useState(false);
  const [copiedOverviewKey, setCopiedOverviewKey] = useState(false);
  const [overviewShowKey, setOverviewShowKey] = useState(false);
  const [overviewSimulatedSignal, setOverviewSimulatedSignal] = useState(false);
  const [scheduledPremiereReminded, setScheduledPremiereReminded] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<number | null>(null);
  const [scheduleSubmitError, setScheduleSubmitError] = useState<string | null>(null);
  const [isSubmittingSchedule, setIsSubmittingSchedule] = useState(false);
  const [scheduleRefreshKey, setScheduleRefreshKey] = useState(0);

  // 💳 GIVING & PAYOUT ACCOUNTS STATE
  const [payoutAccounts, setPayoutAccounts] = useState<PayoutAccountItem[]>([]);
  const [payoutLoadError, setPayoutLoadError] = useState<string | null>(null);
  const [payoutLoadAttempt, setPayoutLoadAttempt] = useState(0);
  const [creatorAnalyticsState, setCreatorAnalyticsState] = useState<{
    data: CreatorAnalyticsApi | null;
    range: CreatorAnalyticsRange;
    loading: boolean;
    error: string | null;
    attempt: number;
  }>({
    data: null,
    range: '28d',
    loading: Boolean(currentUser?.isLoggedIn),
    error: null,
    attempt: 0,
  });

  useEffect(() => {
    let active = true;
    if (!currentUser?.isLoggedIn) {
      setCreatorAnalyticsState(state => ({ ...state, data: null, loading: false, error: null }));
      return () => { active = false; };
    }

    setCreatorAnalyticsState(state => ({ ...state, loading: true, error: null }));
    djangoApi.getCreatorAnalytics(creatorAnalyticsState.range).then(data => {
      if (active) setCreatorAnalyticsState(state => ({ ...state, data, loading: false, error: null }));
    }).catch((error: unknown) => {
      if (active) {
        setCreatorAnalyticsState(state => ({
          ...state,
          data: null,
          loading: false,
          error: error instanceof Error
            ? `Creator analytics could not be loaded: ${error.message}`
            : 'Creator analytics could not be loaded. Check your connection and try again.',
        }));
      }
    });
    return () => { active = false; };
  }, [
    currentUser?.id,
    currentUser?.isLoggedIn,
    currentUser?.token,
    creatorAnalyticsState.attempt,
    creatorAnalyticsState.range,
  ]);

  const formatAnalyticsMetric = (value: number | null | undefined) => {
    if (creatorAnalyticsState.loading) return '...';
    if (creatorAnalyticsState.error) return 'Unavailable';
    if (!currentUser?.isLoggedIn) return 'Sign in';
    return value == null ? '--' : value.toLocaleString();
  };
  const formatPlaybackMetric = (value: number | null | undefined) => {
    if (creatorAnalyticsState.loading) return '...';
    if (creatorAnalyticsState.error) return 'Unavailable';
    if (!currentUser?.isLoggedIn) return 'Sign in';
    if (!creatorAnalyticsState.data?.playback_tracking_enabled) return 'Not tracked';
    return value == null ? '--' : value.toLocaleString();
  };
  const formatCreatorWatchHours = () => {
    if (creatorAnalyticsState.loading) return '...';
    if (creatorAnalyticsState.error) return 'Unavailable';
    if (!currentUser?.isLoggedIn) return 'Sign in';
    if (!creatorAnalyticsState.data?.playback_tracking_enabled) return 'Not tracked';
    return `${(creatorAnalyticsState.data.content.watch_hours ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} hrs`;
  };
  const formatCreatorDonations = () => {
    if (creatorAnalyticsState.loading) return '...';
    if (creatorAnalyticsState.error) return 'Unavailable';
    if (!currentUser?.isLoggedIn) return 'Sign in';
    const totals = creatorAnalyticsState.data?.giving.totals_by_currency ?? [];
    return totals.length
      ? totals.map(item => `${item.currency} ${Number(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join(' · ')
      : 'No completed gifts';
  };

  useEffect(() => {
    if (studioNavTab !== 'giving') return;
    let active = true;
    setPayoutLoadError(null);
    djangoApi.getPayoutAccounts().then(rows => {
      if (!active) return;
      setPayoutAccounts(rows.map(row => ({
        id: String(row.id),
        label: row.label,
        type: row.account_type === 'bank' ? 'Direct Bank Wire' : 'Mobile Money (M-Pesa / MTN)',
        currency: row.currency as PayoutAccountItem['currency'],
        accountHolder: row.account_holder,
        bankOrProvider: row.provider,
        accountNumber: row.account_number_masked,
        routingOrSwift: row.routing_or_swift,
        isPrimary: row.is_primary,
      })));
    }).catch((error: unknown) => {
      if (active) {
        setPayoutLoadError(
          error instanceof Error
            ? `Payout accounts could not be loaded: ${error.message}`
            : 'Payout accounts could not be loaded. Check your connection and try again.',
        );
      }
    });
    return () => { active = false; };
  }, [studioNavTab, payoutLoadAttempt]);

  // 🌐 SOCIAL MEDIA CHANNELS STATE
  const [socialRows, setSocialRows] = useState<SocialPlatformRow[]>([]);

  // ⛪ CHURCH CAMPUSES / LOCATIONS
  const [enableCampuses, setEnableCampuses] = useState(false);
  const [churchCampuses, setChurchCampuses] = useState<ChurchCampusItem[]>([]);

  // Prayer Wall Items
  const [prayerRequests, setPrayerRequests] = useState<PrayerRequest[]>([]);
  const [newPrayerInput, setNewPrayerInput] = useState('');
  const [latestSermon, setLatestSermon] = useState<VideoStream | null>(null);

  useEffect(() => {
    let active = true;
    djangoApi.getVideos().then(videos => {
      if (active) setLatestSermon(videos[0] || null);
    }).catch(() => {
      if (active) setLatestSermon(null);
    });
    return () => { active = false; };
  }, []);

  // Keep state synchronized with logged in user session
  useEffect(() => {
    setUploadSpeaker(ownerName);
    setLiveSpeaker(ownerName);
    setScheduleSpeaker(ownerName);
    setUploadMinistry(ministryName);
    setAiOverlaySpeaker(ownerName);
    setAiOverlayMinistry(ministryName);
  }, [ownerName, ownerUsername, ministryName]);

  useEffect(() => {
    if (
      uploadStep !== 'select'
      || (studioAction !== 'upload' && !isStandaloneAudioUpload)
      || (!currentUser?.isLoggedIn && !djangoApi.getAccessToken())
    ) return;

    let active = true;
    setPendingUploadSessionsLoading(true);
    setPendingUploadSessionsError(null);
    djangoApi.getPendingSermonUploads().then(sessions => {
      if (active) setPendingUploadSessions(sessions);
    }).catch((error: unknown) => {
      if (active) {
        setPendingUploadSessionsError(
          error instanceof Error ? error.message : 'Could not load unfinished uploads.',
        );
      }
    }).finally(() => {
      if (active) setPendingUploadSessionsLoading(false);
    });

    return () => { active = false; };
  }, [studioAction, uploadStep, isStandaloneAudioUpload, currentUser?.isLoggedIn]);

  const handleDiscardPendingUpload = async (session: PendingSermonUpload) => {
    const confirmed = window.confirm(
      `Discard the unfinished upload "${session.file_name}"? Its uploaded progress will be deleted.`,
    );
    if (!confirmed) return;

    setDiscardingUploadId(session.upload_id);
    setPendingUploadSessionsError(null);
    try {
      await djangoApi.discardPendingSermonUpload(session.upload_id);
      // Remove it immediately so the user can start another upload without waiting.
      setPendingUploadSessions(current =>
        current.filter(item => item.upload_id !== session.upload_id),
      );

      // Refresh from the server to keep the displayed list and upload limit in sync.
      try {
        const latestSessions = await djangoApi.getPendingSermonUploads();
        setPendingUploadSessions(latestSessions);
      } catch (refreshError) {
        setPendingUploadSessionsError(
          refreshError instanceof Error
            ? `Upload discarded, but the list could not be refreshed: ${refreshError.message}`
            : 'Upload discarded, but the list could not be refreshed.',
        );
      }
    } catch (error) {
      setPendingUploadSessionsError(
        error instanceof Error ? error.message : 'Could not discard the unfinished upload.',
      );
    } finally {
      setDiscardingUploadId(null);
    }
  };

  useEffect(() => {
    setContactEmail(currentUser?.email || '');
  }, [currentUser?.email]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  // Upload runs once after publish — POST /sermons/ with full metadata + media file
  useEffect(() => {
    if (uploadStep !== 'uploading' || isRealUploadInProgress || !selectedMediaFile) return;

    let cancelled = false;
    setIsRealUploadInProgress(true);
    setExternalImportError(null);
    uploadSpeedSampleRef.current = { lastLoaded: 0, lastTime: 0 };
    setUploadSpeed('');

    const isScheduled = publishActionOption === 'schedule';
    const isDraft = publishActionOption === 'save_draft';
    const formattedScheduleText = `${publishScheduledDate} at ${publishScheduledTime} (${publishScheduledTimezone})`;
    const scheduledFor = isScheduled
      ? scheduledDateToIso(publishScheduledDate, publishScheduledTime, publishScheduledTimezone)
      : undefined;

    const mappedApiCategory =
      uploadCategory === 'Sermons' ? 'Sermon'
        : uploadCategory === 'Worship & Praise' ? 'Live Worship'
          : uploadCategory === 'Gospel Music' ? 'Gospel Music'
            : uploadCategory === 'Bible Study' ? 'Bible Study'
              : uploadCategory;

    djangoApi.createSermon(
      {
        title: uploadTitle || selectedFile?.name?.replace(/\.[^/.]+$/, '') || 'Untitled Sermon',
        speaker: ownerName || ownerUsername,
        description: uploadDescription,
        category: mappedApiCategory,
        kind: isAudioFile(selectedMediaFile) ? 'audio' : 'video',
        is_published: !isDraft && !isScheduled,
        scheduled_for: scheduledFor,
        tags: tagsInput.split(',').map(tag => tag.trim()).filter(Boolean),
        scripture_reference: uploadScripture.trim(),
        key_takeaways: keyTakeaways,
        visibility: videoVisibility,
        audience: audienceKidsOption,
        media_file: selectedMediaFile,
        thumbnail_url: uploadThumbnail || undefined,
        resume_upload_id: resumeUploadId || undefined,
      },
      (percent, loaded, total) => {
        if (cancelled) return;
        const now = Date.now();
        const { lastLoaded, lastTime } = uploadSpeedSampleRef.current;
        if (lastTime > 0 && loaded > lastLoaded) {
          const bytesPerSec = (loaded - lastLoaded) / ((now - lastTime) / 1000);
          setUploadSpeed(formatUploadSpeed(bytesPerSec));
        }
        uploadSpeedSampleRef.current = { lastLoaded: loaded, lastTime: now };
        setUploadProgressPercent(percent);
        setUploadedBytes(loaded);
        setTotalBytes(total);
      },
    )
      .then((sermon) => {
        if (cancelled) return;
        setUploadProgressPercent(100);

        const mappedCategory = (uploadCategory === 'Sermons' ? 'Sermon'
          : uploadCategory === 'Worship & Praise' ? 'Live Worship'
            : uploadCategory === 'Gospel Music' ? 'Gospel Music'
              : uploadCategory === 'Bible Study' ? 'Bible Study' : 'Sermon') as VideoStream['category'];

        const visibilityBadgeText = videoVisibility === 'public' ? 'Public' : videoVisibility === 'unlisted' ? 'Unlisted' : 'Private';
        const newVideo = djangoApi.mapSermonToVideoStream(sermon, {
          bibleVerse: uploadScripture || undefined,
          channelAvatar: avatarUrl,
          speaker: ownerName || ownerUsername,
          ministry: ministryName,
          category: mappedCategory,
          viewsText: isScheduled
            ? `Scheduled for ${formattedScheduleText}`
            : isDraft
              ? `Saved draft • ${visibilityBadgeText}`
              : `Published • ${visibilityBadgeText}`,
          dateLabel: isScheduled
            ? formattedScheduleText
            : isDraft
              ? 'Saved in Creator Drafts'
              : 'Published just now',
        });

        setSelectedMediaFile(null);
        setSelectedFile(null);
        setResumeUploadId(null);
        setUploadLimitMessage(null);
        setExtractedFrames([]);
        setUploadProgressPercent(0);
        setUploadedBytes(0);

        setCreatedStream(newVideo);
        setIsSubmitted(true);
      })
      .catch((error) => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : 'Upload failed. Please try again.';
        setUploadLimitMessage(getApiErrorCode(error) === UPLOAD_SESSION_LIMIT_CODE ? message : null);
        setUploadStep('publish');
        setUploadProgressPercent(0);
        setExternalImportError(message);
      })
      .finally(() => {
        if (!cancelled) setIsRealUploadInProgress(false);
      });

    return () => {
      cancelled = true;
      setIsRealUploadInProgress(false);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploadStep]);

  useEffect(() => {
    if (!selectedMediaFile || studioAction !== 'upload' || isAudioFile(selectedMediaFile)) {
      setExtractedFrames([]);
      setIsExtractingFrames(false);
      setFrameExtractError(null);
      return;
    }
    let active = true;
    setIsExtractingFrames(true);
    setFrameExtractError(null);
    extractVideoFrames(selectedMediaFile)
      .then((frames) => {
        if (!active) return;
        setExtractedFrames(frames);
        if (frames.length > 0 && !uploadThumbnail) {
          setUploadThumbnail(frames[0].url);
          setSelectedFrameIndex(0);
        }
      })
      .catch(() => {
        if (active) setFrameExtractError('Could not extract frames from this video. Upload a custom thumbnail instead.');
      })
      .finally(() => {
        if (active) setIsExtractingFrames(false);
      });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMediaFile, studioAction]);

  const handleCopyServerUrl = () => {
    if (!rtmpServerUrl) return;
    navigator.clipboard?.writeText(rtmpServerUrl);
    setCopiedServer(true);
    setTimeout(() => setCopiedServer(false), 2000);
  };

  const handleCopyLiveStreamKey = () => {
    if (!liveStreamKey) return;
    navigator.clipboard?.writeText(liveStreamKey);
    setCopiedStreamKey(true);
    setTimeout(() => setCopiedStreamKey(false), 2000);
  };

  // Handler to progress from Setup Form to Gospread Generated Live Credentials
  const handleStartLiveSetup = async (e: FormEvent) => {
    e.preventDefault();
    prepareGlobalRegistration();
    if (!activeLiveStreamId && !await publishLiveStreamToFeed()) return;
    void startCameraPreview();
    setLiveSetupStep('credentials');
  };

  const handleStartQuickLive = async (e: FormEvent) => {
    e.preventDefault();
    if (!cameraPreviewStream) {
      void startCameraPreview();
      return;
    }
    prepareGlobalRegistration();
    if (await publishLiveStreamToFeed()) setStudioAction('live_control_room');
  };

  const publishLiveStreamToFeed = async (): Promise<boolean> => {
    setLivePublishError('');
    setIsPublishingLive(true);
    const mappedCategory: VideoStream['category'] =
      liveCategory === 'Bible Study' ? 'Bible Study' : 'Live Worship';
    const newVideo: VideoStream = {
      id: `live-${Date.now()}`,
      title: liveTitle || `${broadcastType} — Live Broadcast`,
      speakerOrArtist: liveSpeaker || ownerName,
      churchOrMinistry: ministryName,
      channelAvatar: avatarUrl,
      subscribersCount: '',
      likesCount: '0',
      category: mappedCategory,
      isLive: true,
      viewersCount: 0,
      viewsText: 'Live now',
      thumbnail: 'https://images.unsplash.com/photo-1510511459019-5dda7724fd87?auto=format&fit=crop&w=1200&q=80',
      description: liveDescription,
      bibleVerse: liveScripture || 'Isaiah 40:29-31',
      date: 'Streaming Live Now'
    };

    try {
      const accessToken = djangoApi.getAccessToken() || currentUser?.token;
      if (!accessToken) {
        throw new Error('Your Gospread session is not connected to the API. Sign out and sign back in before starting a shared broadcast.');
      }
      if (!djangoApi.getAccessToken()) djangoApi.setTokens(accessToken);

      const savedStream = await djangoApi.createLiveStream({
        title: newVideo.title,
        description: newVideo.description,
        thumbnail_url: newVideo.thumbnail,
        quality_label: 'Live video',
      });
      setIvsBroadcastCredentials(savedStream);
      setRtmpServerUrl(`rtmps://${savedStream.ingest_endpoint}:443/app`);
      setLiveStreamKey(savedStream.stream_key);
      const persistedVideo = { ...newVideo, id: String(savedStream.id), streamUrl: savedStream.playback_url };
      setActiveLiveStreamId(persistedVideo.id);
      pendingLiveVideoRef.current = persistedVideo;
      return true;
    } catch (error) {
      setLivePublishError(error instanceof Error ? error.message : 'Could not publish the live broadcast.');
      return false;
    } finally {
      setIsPublishingLive(false);
    }
  };

  const handleIvsStreamStarted = () => {
    const pendingVideo = pendingLiveVideoRef.current;
    if (!pendingVideo) return;
    pendingLiveVideoRef.current = null;
    onLiveCreated?.(pendingVideo);
  };

  const startCameraPreview = async () => {
    setCameraPreviewError('');
    try {
      cameraPreviewStream?.getTracks().forEach(track => track.stop());
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setCameraPreviewStream(stream);
      if (cameraPreviewRef.current) {
        cameraPreviewRef.current.srcObject = stream;
      }
    } catch (error) {
      setCameraPreviewError(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Camera and microphone access was denied. Allow access in your browser to preview your camera.'
        : 'This device could not open a camera preview. You can continue with your Studio encoder.'
      );
    }
  };

  useEffect(() => () => {
    cameraPreviewStream?.getTracks().forEach(track => track.stop());
  }, [cameraPreviewStream]);

  const handleCopyStreamKey = () => {
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handlePrayForRequest = (id: string) => {
    setPrayerRequests(prev => prev.map(p => {
      if (p.id === id) {
        return {
          ...p,
          prayedCount: p.prayedCount + 1,
          status: 'Prayed'
        };
      }
      return p;
    }));
  };

  const handleAddInternalPrayer = (e: FormEvent) => {
    e.preventDefault();
    if (!newPrayerInput.trim()) return;
    const newP: PrayerRequest = {
      id: `p-${Date.now()}`,
      name: `${ownerName} (Pastoral Altar)`,
      request: newPrayerInput,
      time: 'Just now',
      prayedCount: 1,
      status: 'Pending'
    };
    setPrayerRequests([newP, ...prayerRequests]);
    setNewPrayerInput('');
  };

  // Convert Socials & Locations for Global Store
  const prepareGlobalRegistration = () => {
    const convertedSocials: SocialLink[] = socialRows
      .filter(r => r.username.trim().length > 0)
      .map(r => ({
        platform: (r.platform === 'custom' || r.platform === 'revue' ? 'website' : r.platform) as any,
        label: r.name,
        url: r.username.startsWith('http') ? r.username : `https://${r.prefix}${r.username}`,
        handle: r.username.startsWith('@') ? r.username : `@${r.username}`,
        followers: 'Official Verified Link',
        isPrimary: true
      }));

    const convertedLocations: ChurchLocation[] = (enableCampuses ? churchCampuses : [])
      .filter(c => c.campusName.trim().length > 0 || c.googleMapsUrl.trim().length > 0)
      .map(c => ({
        id: c.id,
        churchName: ministryName,
        campusName: c.campusName || 'Main Sanctuary',
        isMainCampus: c.isMain,
        address: c.address || 'Sanctuary Campus',
        city: c.city || 'Atlanta',
        stateOrRegion: c.stateOrRegion || 'GA',
        country: c.country || 'USA',
        zipCode: c.zipCode || '',
        leadPastor: c.leadPastor || ownerName,
        phone: c.phone || phoneNumber,
        email: c.email || contactEmail,
        googleMapsUrl: c.googleMapsUrl || `https://maps.google.com/?q=${encodeURIComponent(c.campusName || ministryName)}`,
        serviceTimes: c.serviceTimes ? [c.serviceTimes] : ['Sundays: 9:00 AM & 11:30 AM EST'],
        features: ['Main Sanctuary', 'Google Maps Navigation', 'Prayer Altar', 'Giving Payouts Active'],
        image: avatarUrl
      }));

    registerChurchProfile(ministryName, convertedLocations, convertedSocials);
  };

  // File Selector Handler
  const MAX_MEDIA_SIZE_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB
  const handleFileChosen = (file: File, resumeId: string | null = null) => {
    setResumeUploadId(resumeId);
    setResumeError(null);
    const isAudio = isAudioFile(file);
    if (isStandaloneAudioUpload ? !isAudio : !isVideoFile(file)) {
      setSelectedMediaFile(null);
      setSelectedFile(null);
      setExternalImportError(isStandaloneAudioUpload
        ? 'Please select a supported audio file.'
        : 'Please select a supported video file.');
      return;
    }
    if (file.size <= 0) {
      setSelectedMediaFile(null);
      setSelectedFile(null);
      setExternalImportError('The selected media file is empty.');
      return;
    }
    // Validate file size
    if (file.size > MAX_MEDIA_SIZE_BYTES) {
      setSelectedMediaFile(null);
      setSelectedFile(null);
      const sizeGB = (file.size / (1024 * 1024 * 1024)).toFixed(1);
      setExternalImportError(`File is too large (${sizeGB} GB). Maximum allowed size is 10 GB.`);
      return;
    }
    setExternalImportError(null);

    setSelectedMediaFile(file);
    setIsFaithPolicyConfirmed(false);
    setIsCopyrightConfirmed(false);
    if (isAudio) setThumbnailMode('ai');
    const sizeInGB = (file.size / (1024 * 1024 * 1024)).toFixed(1);
    const sizeFormatted = file.size > 1024 * 1024 * 1024 
      ? `${sizeInGB} GB` 
      : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

    setSelectedFile({
      name: file.name,
      sizeFormatted,
      sizeBytes: file.size,
      type: file.type || (isAudio ? 'audio/mpeg' : 'video/mp4')
    });
    setTotalBytes(file.size);
    setUploadedBytes(0);
    setUploadProgressPercent(0);
    setExtractedFrames([]);
    setUploadThumbnail('');
    setFrameExtractError(null);
    
    // Suggest Title from file name if generic
    const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
    const suggestedTitle = cleanName.length > 3
      ? cleanName.charAt(0).toUpperCase() + cleanName.slice(1)
      : '';
    setUploadTitle(suggestedTitle);
    setAiOverlayTitle(suggestedTitle.toUpperCase());
    setUploadDescription('');
    setUploadScripture('');
    setKeyTakeaways([]);
    setTagsInput('');
    setAiOverlayVerse('');

    // Only require the user to be signed in — the backend auto-provisions a
    // personal channel for any authenticated user on first upload.
    if (!currentUser?.isLoggedIn) {
      setExternalImportError('You must be signed in to upload media.');
      onRequireAuth?.();
      return;
    }

    setUploadStep('details');
  };

  const handleResumePendingUpload = (session: PendingSermonUpload) => {
    resumeSessionRef.current = session;
    setResumeError(null);
    resumeInputRef.current?.click();
  };

  const handleResumeInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    const session = resumeSessionRef.current;
    resumeSessionRef.current = null;
    if (!file || !session) return;
    if (file.name !== session.file_name || file.size !== session.file_size) {
      setResumeError(
        `That file doesn't match "${session.file_name}" (${formatUploadFileSize(session.file_size)}). Choose the original file to resume.`,
      );
      return;
    }
    handleFileChosen(file, session.upload_id);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (file) handleFileChosen(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChosen(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  // Add Key Takeaway
  const handleAddTakeaway = (e: FormEvent) => {
    e.preventDefault();
    if (!newTakeawayInput.trim()) return;
    setKeyTakeaways([...keyTakeaways, newTakeawayInput.trim()]);
    setNewTakeawayInput('');
  };

  const handleRemoveTakeaway = (idx: number) => {
    setKeyTakeaways(keyTakeaways.filter((_, i) => i !== idx));
  };

  // Trigger Custom Thumbnail File Upload
  const handleThumbnailFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const typeByExtension: Record<string, string> = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
    };
    const extensionType = typeByExtension[file.name.split('.').pop()?.toLowerCase() || ''];
    const imageType = file.type === 'image/jpg'
      ? 'image/jpeg'
      : (file.type === 'application/octet-stream' || !file.type ? extensionType : file.type);
    if (!imageType || !['image/jpeg', 'image/png', 'image/webp'].includes(imageType)) {
      setExternalImportError('Choose a JPG, PNG, or WebP thumbnail.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setExternalImportError('Thumbnail images must be 5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === 'string') {
        setExternalImportError(null);
        setUploadThumbnail(event.target.result);
        setThumbnailMode('upload');
      }
    };
    reader.onerror = () => setExternalImportError('Could not read the selected thumbnail.');
    reader.readAsDataURL(imageType === file.type ? file : new Blob([file], { type: imageType }));
  };

  const handleGenerateAiThumbnail = async () => {
    setIsAiGenerating(true);
    setExternalImportError(null);
    try {
      const activePreset = AI_THUMBNAIL_PRESETS.find(p => p.id === selectedAiPresetId) || AI_THUMBNAIL_PRESETS[0];
      const background =
        extractedFrames[selectedFrameIndex]?.url
        || extractedFrames[0]?.url
        || activePreset.bgImage;
      const dataUrl = await renderGospelThumbnailDataUrl({
        backgroundImageUrl: background,
        title: aiOverlayTitle || uploadTitle || 'Sunday Worship Service',
        speaker: aiOverlaySpeaker || uploadSpeaker || ownerName,
        ministry: aiOverlayMinistry || uploadMinistry || ministryName,
        scripture: aiOverlayVerse || uploadScripture,
        accentRgb: AI_PRESET_ACCENT_RGB[activePreset.id],
        aspectRatio: isAudioUpload ? 'square' : 'video',
      });
      setUploadThumbnail(dataUrl);
      setAiAppliedSuccess(true);
      setTimeout(() => setAiAppliedSuccess(false), 3000);
    } catch {
      setExternalImportError(isAudioUpload
        ? 'Could not render cover art. Try a different design or upload a custom image.'
        : 'Could not render artwork. Try a video frame or custom image.');
    } finally {
      setIsAiGenerating(false);
    }
  };

  const validateUploadDetails = (): boolean => {
    if (!selectedMediaFile) {
      setExternalImportError('Choose a media file before continuing.');
      setUploadStep('select');
      return false;
    }
    if (!uploadTitle.trim() || !uploadDescription.trim() || !uploadScripture.trim()) {
      setExternalImportError('Add a title, description, and scripture anchor before continuing.');
      setUploadStep('details');
      return false;
    }
    return true;
  };

  const navigateUploadStep = (step: UploadStep) => {
    if (step === 'select' || step === 'uploading') {
      setUploadStep(step);
      return;
    }
    if (!selectedMediaFile) {
      setExternalImportError('Choose a media file before continuing.');
      setUploadStep('select');
      return;
    }
    if (step !== 'details' && !validateUploadDetails()) return;
    if (step === 'publish' && (!isFaithPolicyConfirmed || !isCopyrightConfirmed)) {
      setExternalImportError('Confirm both the faith guidelines and copyright declarations before continuing.');
      setUploadStep('visibility');
      return;
    }
    setExternalImportError(null);
    setUploadStep(step);
  };

  const retrySelectedMediaUpload = () => {
    if (!validateUploadDetails()) return;
    if (!isFaithPolicyConfirmed || !isCopyrightConfirmed) {
      setExternalImportError('Confirm both the faith guidelines and copyright declarations before uploading.');
      setUploadStep('visibility');
      return;
    }
    setExternalImportError(null);
    setUploadProgressPercent(0);
    setUploadedBytes(0);
    setUploadStep('uploading');
  };

  const handleFinalUploadPublish = (e: FormEvent) => {
    e.preventDefault();
    setExternalImportError(null);

    if (!validateUploadDetails()) return;
    if (!isFaithPolicyConfirmed || !isCopyrightConfirmed) {
      setExternalImportError('Confirm both the faith guidelines and copyright declarations before publishing.');
      setUploadStep('visibility');
      return;
    }

    if (!currentUser?.isLoggedIn) {
      setExternalImportError('You must be signed in to upload media.');
      onRequireAuth?.();
      return;
    }

    const accessToken = djangoApi.getAccessToken() || currentUser.token;
    if (!accessToken) {
      setExternalImportError('Your session is not connected to the Gospread API. Sign in again before uploading media.');
      onRequireAuth?.();
      return;
    }
    if (!djangoApi.getAccessToken()) djangoApi.setTokens(accessToken);

    if (publishActionOption === 'schedule') {
      try {
        if (new Date(scheduledDateToIso(
          publishScheduledDate,
          publishScheduledTime,
          publishScheduledTimezone,
        )).getTime() <= Date.now()) {
          throw new Error('Choose a future publication time.');
        }
      } catch (error) {
        setExternalImportError(
          error instanceof Error ? error.message : 'Choose a valid future publication time.',
        );
        return;
      }
    }

    prepareGlobalRegistration();
    setUploadProgressPercent(0);
    setUploadedBytes(0);
    setUploadStep('uploading');
  };

  // Submit Handler for Action 2: Go Live
  const handleGoLiveSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!activeLiveStreamId && !await publishLiveStreamToFeed()) return;
    // Transition directly to Live Control Room
    setStudioAction('live_control_room');
  };

  // Live Stream ended callback -> Triggers LiveRecordingVODModal
  const handleEndLiveStream = async (data: RecordedStreamData) => {
    if (activeLiveStreamId) {
      try {
        await djangoApi.endLiveStream(activeLiveStreamId);
        onLiveEnded?.(activeLiveStreamId);
      } catch (error) {
        setLivePublishError(error instanceof Error ? error.message : 'Could not stop the IVS broadcast.');
      }
    }
    setActiveLiveStreamId(null);
    setIvsBroadcastCredentials(null);
    setRtmpServerUrl('');
    setLiveStreamKey('');
    setActiveVODModalData(data);
    setStudioAction('choose');
  };

  // Post-VOD publish handler
  const handlePublishRecordedVOD = (vodStream: VideoStream) => {
    setCreatedStream(vodStream);
    setIsSubmitted(true);
    setActiveVODModalData(null);
    onPublishSuccess(vodStream);
  };

  const handleSaveVODDraft = (_draftData: RecordedStreamData) => {
    setActiveVODModalData(null);
    setStudioAction('choose');
  };

  // External Import Handler 1: YouTube
  // NOTE: Server-side YouTube downloading is not yet implemented.
  // We validate the URL and show a clear message rather than faking progress.
  const handleYoutubeImportSubmit = (e: FormEvent) => {
    e.preventDefault();
    setExternalImportError(null);
    const url = youtubeImportUrl.trim();
    if (!url) return;

    // Basic YouTube URL validation
    const ytPattern = /^https?:\/\/(www\.)?(youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[\w-]{8,}/;
    if (!ytPattern.test(url)) {
      setExternalImportError('Please enter a valid YouTube video URL (e.g. https://www.youtube.com/watch?v=...).');
      return;
    }

    setExternalImportError(
      'YouTube import is not yet available. Please download the video first and upload it from your device.',
    );
  };

  // External Import Handler 2: Direct Video URL / Cloud Source
  // NOTE: Remote URL ingestion is not yet implemented on the backend.
  // We validate the URL format and show a clear message instead of faking progress.
  const handleDirectUrlImportSubmit = (e: FormEvent) => {
    e.preventDefault();
    setExternalImportError(null);
    const url = videoDirectUrl.trim();
    if (!url) return;

    // Basic URL + video-extension check
    const urlPattern = /^https?:\/\/.+/;
    if (!urlPattern.test(url)) {
      setExternalImportError('Please enter a valid URL starting with https://');
      return;
    }

    const lowerUrl = url.toLowerCase();
    const hasVideoExt = ['.mp4', '.mov', '.webm', '.mkv', '.avi', '.m3u8'].some(ext => lowerUrl.includes(ext));
    if (!hasVideoExt) {
      setExternalImportError('The URL must point directly to a video file (e.g. .mp4, .mov, .webm).');
      return;
    }

    setExternalImportError(
      'Remote URL ingestion is not yet available. Please download the file and upload it from your device.',
    );
  };

  // Submit Handler for Action 3: Schedule Broadcast
  const handleScheduleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setScheduleSubmitError(null);
    if (!scheduleTitle.trim()) {
      setScheduleSubmitError('Enter a title for this schedule.');
      return;
    }
    if (!scheduleSpeaker.trim()) {
      setScheduleSubmitError('Enter the preacher, presenter, or artiste.');
      return;
    }
    const accessToken = djangoApi.getAccessToken() || currentUser?.token;
    if (!accessToken) {
      setScheduleSubmitError('Sign in before scheduling a broadcast.');
      onRequireAuth?.();
      return;
    }

    try {
      if (!djangoApi.getAccessToken()) djangoApi.setTokens(accessToken);
      const scheduledFor = scheduledDateToIso(scheduleDate, scheduleTime, scheduleTimezone);
      if (new Date(scheduledFor).getTime() <= Date.now()) {
        throw new Error('Choose a future broadcast time.');
      }

      setIsSubmittingSchedule(true);
      prepareGlobalRegistration();
      const payload = {
        title: scheduleTitle.trim(),
        description: scheduleDescription.trim(),
        scheduled_for: scheduledFor,
        schedule_type: scheduleType,
        speaker_name: scheduleSpeaker.trim(),
        scripture_reference: scheduleScripture.trim(),
        schedule_timezone: scheduleTimezone,
        thumbnail_file: scheduleThumbnailFile || undefined,
      };
      const saved = editingScheduleId
        ? await djangoApi.rescheduleLiveStream(editingScheduleId, payload)
        : await djangoApi.createScheduledLiveStream(payload);
      const formattedDateStr = new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: saved.schedule_timezone,
      }).format(new Date(saved.scheduled_for));

      setCreatedStream({
        id: String(saved.id),
        title: saved.title,
        speakerOrArtist: saved.speaker_name || saved.host_name || scheduleSpeaker || ownerName,
        churchOrMinistry: ministryName,
        channelAvatar: saved.channel_avatar || avatarUrl,
        subscribersCount: '',
        likesCount: '0',
        category: 'Live Worship',
        isLive: false,
        duration: 'Scheduled broadcast',
        viewsText: 'Scheduled in Creator Studio',
        thumbnail: saved.thumbnail_url || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1200&q=80',
        description: saved.description,
        bibleVerse: saved.scripture_reference || undefined,
        date: formattedDateStr,
      });
      setScheduleRefreshKey(key => key + 1);
      setIsSubmitted(true);
    } catch (error) {
      setScheduleSubmitError(
        error instanceof Error ? error.message : 'Could not save this broadcast schedule.',
      );
    } finally {
      setIsSubmittingSchedule(false);
    }
  };

  const handleFinishAndWatch = () => {
    if (createdStream) {
      if (studioAction === 'schedule') {
        setIsSubmitted(false);
        setCreatedStream(null);
        setStudioAction('choose');
        setStudioNavTab('schedule_hub');
        return;
      }
      if (publishActionOption === 'publish_now' && videoVisibility === 'public') {
        onPublishSuccess(createdStream);
      } else {
        setIsSubmitted(false);
        setStudioAction('choose');
        setStudioNavTab('content');
      }
    }
  };

  const currentConfig = CREATOR_TYPE_CONFIG[selectedCategory];
  const CurrentIcon = currentConfig.icon;

  // Helpers for Upload UI formatting
  const formattedUploadedGB = (uploadedBytes / (1024 * 1024 * 1024)).toFixed(1);
  const formattedTotalGB = (totalBytes / (1024 * 1024 * 1024)).toFixed(1);
  const renderLivePublishError = () => livePublishError && (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm font-semibold text-rose-300">
      <p>{livePublishError}</p>
      {/session|authentication credentials/i.test(livePublishError) && onRequireAuth && (
        <button type="button" onClick={onRequireAuth} className="rounded-lg border border-rose-400/40 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/10">
          Sign in again
        </button>
      )}
    </div>
  );

  // 🔴 LIVE CONTROL ROOM MODE (FULL-SCREEN PRODUCTION SUITE)
  if (studioAction === 'live_control_room') {
    // Quick Live: device camera and microphone, with no encoder setup.
    if (liveMode === 'quick') {
      return (
        <div className="w-full min-h-screen bg-[#0a0a0a]">
          <LiveBroadcastRoom
              currentUser={currentUser}
              title={liveTitle || `Sunday Worship Celebration — ${ministryName}`}
              description={liveDescription}
              category={selectedCategory}
              speaker={liveSpeaker || ownerName}
              scripture={liveScripture || 'Isaiah 40:31'}
              mode="quick"
              streamId={activeLiveStreamId || undefined}
              initialStream={cameraPreviewStream}
              ivsCredentials={ivsBroadcastCredentials}
              onIvsStarted={handleIvsStreamStarted}
              onEnd={handleEndLiveStream}
              onBack={() => setStudioAction('live')}
          />
          {activeVODModalData && (
            <LiveRecordingVODModal
              currentUser={currentUser}
              recordedData={activeVODModalData}
              onPublishVOD={handlePublishRecordedVOD}
              onSaveDraft={handleSaveVODDraft}
              onClose={() => setActiveVODModalData(null)}
            />
          )}
        </div>
      );
    }

    // Studio Live: Full production control room (OBS/vMix encoder feeds)
    return (
      <div className="w-full min-h-screen bg-[#0a0a0a] px-3 py-5 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <LiveControlRoom
            currentUser={currentUser}
            streamId={activeLiveStreamId}
            broadcastTitle={liveTitle || `Sunday Worship Celebration — ${ministryName}`}
            broadcastType={broadcastType}
            category={selectedCategory}
            speaker={liveSpeaker || ownerName}
            scripture={liveScripture || 'Isaiah 40:31'}
            streamKey={ivsBroadcastCredentials?.stream_key || ''}
            rtmpUrl={ivsBroadcastCredentials ? `rtmps://${ivsBroadcastCredentials.ingest_endpoint}:443/app` : ''}
            ivsCredentials={ivsBroadcastCredentials}
            onIvsStarted={handleIvsStreamStarted}
            onEndStream={handleEndLiveStream}
            onBackToStudio={() => setStudioAction('live')}
          />
        </div>
        {activeVODModalData && (
          <LiveRecordingVODModal
            currentUser={currentUser}
            recordedData={activeVODModalData}
            onPublishVOD={handlePublishRecordedVOD}
            onSaveDraft={handleSaveVODDraft}
            onClose={() => setActiveVODModalData(null)}
          />
        )}
      </div>
    );
  }

  if (studioAction === 'audio_space') {
    return null;
  }

  return (
    <div className={`creator-studio-portal max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6 space-y-6 ${
      isLight ? 'creator-studio-light' : 'creator-studio-dark'
    }`}>
      {studioNavTab === 'overview' && creatorAnalyticsState.error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-950/30 p-4 text-sm text-rose-200">
          <p>{creatorAnalyticsState.error}</p>
          <button
            type="button"
            onClick={() => setCreatorAnalyticsState(state => ({
              ...state,
              data: null,
              loading: true,
              error: null,
              attempt: state.attempt + 1,
            }))}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-rose-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry analytics
          </button>
        </div>
      )}
      
      {/* 👑 RECOGNIZED MINISTRY IDENTITY & STUDIO COMMAND BAR */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900/90 to-amber-950/40 border border-amber-500/30 rounded-3xl p-4 sm:p-6 shadow-2xl relative overflow-hidden backdrop-blur-xl">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 relative z-10">
          
          {/* Left: Ministry Brand Info */}
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              {avatarUrl && !avatarFailed ? (
                <img 
                  src={avatarUrl} 
                  alt={ministryName} 
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl object-cover ring-2 ring-amber-500/60 shadow-2xl" 
                />
              ) : (
                <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl ring-2 ring-amber-500/60 shadow-2xl bg-slate-800 text-amber-400 flex items-center justify-center text-2xl font-black">
                  {(ministryName || 'M').charAt(0).toUpperCase()}
                </div>
              )}
              <span className="absolute -bottom-1 -right-1 p-1 bg-emerald-500 text-slate-950 rounded-full shadow-lg" title="Verified Kingdom Broadcaster">
                <CheckCircle2 className="w-4 h-4" />
              </span>
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight truncate">
                  {ministryName}
                </h1>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1 border ${currentConfig.badgeColor}`}>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {currentConfig.badge}
                </span>
              </div>

              <div className="text-xs text-slate-300 flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-white">{ownerName}</span>
                <span className="text-slate-600">•</span>
                <span className="text-amber-400 font-mono text-[11px]">@{ministryName.toLowerCase().replace(/[^a-z0-9]/g, '')}</span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-400 text-[11px]">Direct HLS/RTMP Transcoder & Cloud Studio</span>
              </div>

              {/* Live Studio Quick Metric Badges */}
              <div className="flex items-center gap-3 pt-1 flex-wrap text-[11px]">
                <div className="flex items-center gap-1 text-slate-300 font-medium">
                  <Users className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-bold text-white">{formatPlaybackMetric(creatorAnalyticsState.data?.content.unique_viewers)}</span> Unique Viewers
                </div>
                <span className="text-slate-700">•</span>
                <div className="flex items-center gap-1 text-slate-300 font-medium">
                  <Film className="w-3.5 h-3.5 text-sky-400" />
                  <span className="font-bold text-white">{formatAnalyticsMetric(creatorAnalyticsState.data?.content.published_content_count)}</span> Published Sermons
                </div>
                <span className="text-slate-700">•</span>
                <div className="flex items-center gap-1 text-slate-300 font-medium">
                  <Compass className="w-3.5 h-3.5 text-purple-400" />
                  <span className="font-bold text-white">{formatCreatorWatchHours()}</span>
                </div>
                <span className="text-slate-700">•</span>
                <div className="flex items-center gap-1 text-slate-300 font-medium">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="font-bold text-emerald-400">{formatCreatorDonations()}</span> Giving
                </div>
              </div>
            </div>
          </div>

          {/* Right: Quick Action Buttons & Exit */}
          <div className="flex items-center gap-2.5 shrink-0 self-stretch sm:self-auto justify-end flex-wrap">
            <button
              onClick={() => {
                setStudioAction('live');
                setLiveSetupStep('setup');
              }}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-black text-xs flex items-center gap-1.5 shadow-lg shadow-red-600/20 transition active:scale-95 cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
              <RadioTower className="w-3.5 h-3.5" />
              <span>Go Live</span>
            </button>

            <button
              onClick={() => setStudioAction('audio_space')}
              className="px-3.5 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black text-xs flex items-center gap-1.5 shadow-lg shadow-fuchsia-600/20 transition active:scale-95 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Audio Space</span>
            </button>

            <button
              onClick={() => setStudioAction('short')}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-black text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Create Short</span>
            </button>

            <button
              onClick={() => {
                startUploadWorkflow('upload');
              }}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition active:scale-95 cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Upload Video</span>
            </button>

            <button
              onClick={() => {
                startUploadWorkflow('audio_upload');
              }}
              className="px-3.5 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black text-xs flex items-center gap-1.5 shadow-lg shadow-fuchsia-600/20 transition active:scale-95 cursor-pointer"
            >
              <Music2 className="w-3.5 h-3.5" />
              <span>Upload Audio</span>
            </button>

            <button
              onClick={() => setStudioAction('live_control_room')}
              className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Open Live Broadcast Control Room"
            >
              <MonitorPlay className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Control Room</span>
            </button>

            <button
              onClick={onCancel}
              className="px-3.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-xs font-bold text-slate-400 hover:text-white transition border border-slate-800 cursor-pointer"
            >
              Exit Studio
            </button>
          </div>
        </div>
      </div>

      {/* 🏛️ KINGDOM CREATOR STUDIO NAVIGATION */}
      {!isSubmitted && studioAction === 'choose' && (
        <div className="flex items-center justify-between gap-3 overflow-x-auto scrollbar-none pb-2 border-b border-slate-800">
          <div className="flex items-center gap-1.5 shrink-0">
            {[
              { id: 'overview', label: 'Overview', icon: RadioTower },
              { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
              { id: 'content', label: 'Content', count: String(latestSermon ? 1 : 0), icon: Film },
              { id: 'live_hub', label: 'Live Hub', badge: 'LIVE', icon: Video },
              { id: 'schedule_hub', label: 'Schedule', icon: Calendar },
              { id: 'analytics', label: 'Analytics', icon: Compass },
              { id: 'community', label: 'Community', count: String(prayerRequests.length), icon: MessageSquare },
              { id: 'giving', label: 'Giving & Partners', icon: DollarSign },
              { id: 'settings', label: 'Ministry Settings', icon: Settings },
            ].map((item) => {
              const ItemIcon = item.icon;
              const isActive = studioNavTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStudioNavTab(item.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <ItemIcon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className={`px-1.5 py-0.2 rounded text-[9px] font-black ${
                      isActive ? 'bg-slate-950 text-amber-400' : 'bg-red-500/20 text-red-400 border border-red-500/30'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                  {item.count && (
                    <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                      isActive ? 'bg-slate-950 text-amber-300' : 'bg-slate-800 text-slate-400'
                    }`}>
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Create Button with Popover Action Menu */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsCreateMenuOpen(!isCreateMenuOpen)}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 text-white font-black text-xs flex items-center gap-1.5 shadow-md shadow-red-600/20 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>Create</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isCreateMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Quick Action Dropdown Menu */}
            <AnimatePresence>
              {isCreateMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  className="absolute right-0 mt-2 w-56 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-1.5 z-50 space-y-1"
                >
                  <button
                    onClick={() => {
                      setIsCreateMenuOpen(false);
                      startUploadWorkflow('upload');
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-slate-200 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
                      <UploadCloud className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold">Upload Video</p>
                      <p className="text-[10px] text-slate-400">Prerecorded sermon or podcast</p>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setIsCreateMenuOpen(false);
                      startUploadWorkflow('audio_upload');
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-slate-200 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-fuchsia-500/20 text-fuchsia-400 flex items-center justify-center">
                      <Music2 className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold">Upload Audio</p>
                      <p className="text-[10px] text-slate-400">Publish a sermon, song, or podcast</p>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setIsCreateMenuOpen(false);
                      setStudioAction('short');
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-slate-200 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
                      <Zap className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold">Create Short</p>
                      <p className="text-[10px] text-slate-400">Vertical Gospel Nugget, up to 60s</p>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setIsCreateMenuOpen(false);
                      setStudioAction('live');
                      setLiveSetupStep('setup');
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-slate-200 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-red-500/20 text-red-400 flex items-center justify-center">
                      <RadioTower className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold">Go Live Broadcast</p>
                      <p className="text-[10px] text-slate-400">Stream live Sunday service</p>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setIsCreateMenuOpen(false);
                      setStudioAction('audio_space');
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-slate-200 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-fuchsia-500/20 text-fuchsia-400 flex items-center justify-center"><Mic className="w-4 h-4" /></div>
                    <div><p className="font-bold">Start Audio Space</p><p className="text-[10px] text-slate-400">Host a voice-first room</p></div>
                  </button>

                  <button
                    onClick={() => {
                      setIsCreateMenuOpen(false);
                      setStudioAction('schedule');
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-slate-200 hover:text-white flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center">
                      <CalendarDays className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold">Schedule Premiere</p>
                      <p className="text-[10px] text-slate-400">Set future countdown event</p>
                    </div>
                  </button>

                  <div className="pt-1 border-t border-slate-800">
                    <button
                      onClick={() => {
                        setIsCreateMenuOpen(false);
                        setStudioAction('live_control_room');
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-amber-300 flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
                        <MonitorPlay className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold">Live Control Room</p>
                        <p className="text-[10px] text-slate-400">Open production switcher suite</p>
                      </div>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* RENDER MODULAR STUDIO SECTIONS WHEN NOT IN OVERVIEW */}
      {!isSubmitted && studioAction === 'choose' && studioNavTab !== 'overview' && (
        <StudioNavigationContext.Provider value={{ state: studioNavigation, dispatch: dispatchStudioNavigation }}>
          <KingdomStudioSections
            currentUser={currentUser}
            creatorAnalytics={creatorAnalyticsState.data}
            analyticsLoading={creatorAnalyticsState.loading}
            analyticsError={creatorAnalyticsState.error}
            analyticsTimeRange={creatorAnalyticsState.range}
            onAnalyticsTimeRangeChange={range => setCreatorAnalyticsState(state => ({
              ...state,
              data: null,
              range,
              loading: true,
              error: null,
            }))}
            onRetryAnalytics={() => setCreatorAnalyticsState(state => ({
              ...state,
              data: null,
              loading: true,
              error: null,
              attempt: state.attempt + 1,
            }))}
            ministryName={ministryName}
            ownerName={ownerName}
            avatarUrl={avatarUrl}
            payoutAccounts={payoutAccounts}
            payoutLoadError={payoutLoadError}
            onRetryPayoutLoad={() => setPayoutLoadAttempt(attempt => attempt + 1)}
            churchCampuses={churchCampuses}
            socialRows={socialRows}
            prayerRequests={prayerRequests}
            onPrayForRequest={handlePrayForRequest}
            theme={theme}
            onAddPrayerRequest={(req) => {
              setPrayerRequests(prev => [
                { id: `pr-${Date.now()}`, name: ownerName, request: req, time: 'Just now', status: 'Pending', prayedCount: 0 },
                ...prev
              ]);
            }}
            onTriggerUpload={() => {
              startUploadWorkflow('upload');
            }}
            onTriggerAudioUpload={() => {
              startUploadWorkflow('audio_upload');
            }}
            onTriggerShort={() => setStudioAction('short')}
            onTriggerGoLive={() => {
              setStudioAction('live');
              setLiveSetupStep('setup');
            }}
            onTriggerAudioSpace={() => setStudioAction('audio_space')}
            onEnterLiveControlRoom={() => {
              setStudioAction('live_control_room');
            }}
            scheduleRefreshKey={scheduleRefreshKey}
            onTriggerSchedule={(scheduledItem) => {
              setIsSubmitted(false);
              setCreatedStream(null);
              setScheduleSubmitError(null);
              if (scheduledItem) {
                const localTime = scheduledInputForTimezone(
                  scheduledItem.scheduled_for,
                  scheduledItem.schedule_timezone,
                );
                setEditingScheduleId(scheduledItem.id);
                setScheduleTitle(scheduledItem.title);
                setScheduleSpeaker(scheduledItem.speaker_name || scheduledItem.host_name);
                setScheduleDate(localTime.date);
                setScheduleTime(localTime.time);
                setScheduleTimezone(scheduledItem.schedule_timezone);
                setScheduleType(scheduledItem.schedule_type);
                setScheduleScripture(scheduledItem.scripture_reference);
                setScheduleDescription(scheduledItem.description);
                setScheduleThumbnailFile(null);
                setScheduleThumbnailPreviewUrl(scheduledItem.thumbnail_url || '');
              } else {
                setEditingScheduleId(null);
                const nextScheduleDate = new Date();
                nextScheduleDate.setDate(nextScheduleDate.getDate() + 3);
                setScheduleTitle('');
                setScheduleSpeaker(ownerName);
                setScheduleDate(nextScheduleDate.toISOString().split('T')[0]);
                setScheduleTime('19:00');
                setScheduleTimezone('Africa/Kampala');
                setScheduleType('live_broadcast');
                setScheduleScripture('');
                setScheduleDescription('');
                setScheduleThumbnailFile(null);
                setScheduleThumbnailPreviewUrl('');
              }
              setStudioAction('schedule');
            }}
            onMediaDeleted={onMediaDeleted}
            onInspectRecordingVOD={(rec) => {
              setActiveVODModalData(rec);
            }}
          />
        </StudioNavigationContext.Provider>
      )}

      {/* 🚀 STEP 1: WHAT DO YOU WANT TO DO? (ADVANCED CREATOR STUDIO COCKPIT OVERVIEW) */}
      {!isSubmitted && studioAction === 'choose' && studioNavTab === 'overview' && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Cockpit Headline */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                <span>Creator Studio Cockpit</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold uppercase">
                  Production Ready
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Broadcast God's word globally with real-time RTMP ingest, automated transcoding, and congregation altar tools.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setStudioAction('live_control_room')}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 border border-amber-500/30 text-xs font-bold transition flex items-center gap-2 shadow-sm"
              >
                <MonitorPlay className="w-4 h-4" />
                <span>Open Control Room</span>
              </button>
            </div>
          </div>

          {/* Three Big Hero Action Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-4 sm:gap-5">
            
            {/* OPTION 1: 📤 UPLOAD VIDEO */}
            <motion.button
              whileHover={{ scale: 1.015, y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                startUploadWorkflow('upload');
              }}
              className="p-6 rounded-3xl bg-gradient-to-b from-[#1c1c1c] via-[#161616] to-[#101010] border border-slate-800 hover:border-amber-500/60 transition-all text-left group shadow-xl flex flex-col justify-between h-full relative overflow-hidden cursor-pointer"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center group-hover:bg-amber-500 group-hover:text-slate-950 transition-colors shadow-lg">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px] font-bold uppercase tracking-wider">
                    Direct Transcode
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-white group-hover:text-amber-300 transition-colors flex items-center gap-2">
                    <span>📤 Upload Video</span>
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Upload a prerecorded sermon, worship concert, or testimony video directly from your device.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Multi-bitrate 4K & 1080p60 transcode</span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Video metadata and thumbnail design tools</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs font-bold text-amber-400 group-hover:text-amber-300">
                <span>Start Video Upload</span>
                <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.015, y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                startUploadWorkflow('audio_upload');
              }}
              className="p-6 rounded-3xl bg-gradient-to-b from-[#1c1c1c] via-[#161616] to-[#101010] border border-slate-800 hover:border-fuchsia-500/60 transition-all text-left group shadow-xl flex flex-col justify-between h-full relative overflow-hidden cursor-pointer"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-fuchsia-500/20 text-fuchsia-400 flex items-center justify-center group-hover:bg-fuchsia-500 group-hover:text-white transition-colors shadow-lg">
                    <Music2 className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-fuchsia-500/10 text-fuchsia-300 border border-fuchsia-500/20 text-[10px] font-bold uppercase tracking-wider">
                    Audio Library
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-white group-hover:text-fuchsia-300 transition-colors">
                    Upload Audio
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Publish sermons, worship music, devotionals, and podcasts to the Audio Hub.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Audio-only file selection and playback preview</span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Dedicated cover art and Audio Hub publishing</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs font-bold text-fuchsia-300 group-hover:text-fuchsia-200">
                <span>Start Audio Upload</span>
                <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </motion.button>

            {/* OPTION: ⚡ GOSPEL NUGGET (SHORT) */}
            <motion.button
              whileHover={{ scale: 1.015, y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setStudioAction('short')}
              className="p-6 rounded-3xl bg-gradient-to-b from-[#1c1c1c] via-[#161616] to-[#101010] border border-slate-800 hover:border-amber-500/60 transition-all text-left group shadow-xl flex flex-col justify-between h-full relative overflow-hidden cursor-pointer"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center group-hover:bg-amber-500 group-hover:text-slate-950 transition-colors shadow-lg">
                    <Zap className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-bold uppercase tracking-wider">
                    Up to 60s
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-white group-hover:text-amber-300 transition-colors">
                    <span>⚡ Create Short</span>
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Post a vertical Gospel Nugget with a caption, a quick word of hope for the feed.
                  </p>
                </div>
              </div>
              <div className="mt-6 pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs font-bold text-amber-400 group-hover:text-amber-300">
                <span>Create Gospel Nugget</span>
                <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </motion.button>

            {/* OPTION 2: 🔴 GO LIVE */}
            <motion.button
              whileHover={{ scale: 1.015, y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setStudioAction('live');
                setLiveSetupStep('setup');
              }}
              className="p-6 rounded-3xl bg-gradient-to-b from-[#1c1c1c] via-[#161616] to-[#101010] border border-slate-800 hover:border-red-500/60 transition-all text-left group shadow-xl flex flex-col justify-between h-full relative overflow-hidden cursor-pointer"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-red-500/20 text-red-400 flex items-center justify-center group-hover:bg-red-500 group-hover:text-white transition-colors shadow-lg">
                    <RadioTower className="w-6 h-6 animate-pulse" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                    Real-Time RTMP
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-white group-hover:text-red-300 transition-colors flex items-center gap-2">
                    <span>🔴 Go Live</span>
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Broadcast a live Sunday service, healing crusade, prayer altar, or live church event in real time.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>OBS Studio, vMix & Hardware encoder support</span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Live congregation intercession altar & real-time chat</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs font-bold text-red-400 group-hover:text-red-300">
                <span>Setup Live Broadcast</span>
                <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </motion.button>

            {/* OPTION 3: 🎙️ AUDIO SPACE */}
            <motion.button
              whileHover={{ scale: 1.015, y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setStudioAction('audio_space')}
              className="p-6 rounded-3xl bg-gradient-to-b from-[#1c1c1c] via-[#161616] to-[#101010] border border-slate-800 hover:border-fuchsia-500/60 transition-all text-left group shadow-xl flex flex-col justify-between h-full relative overflow-hidden cursor-pointer"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-fuchsia-500/20 text-fuchsia-400 flex items-center justify-center group-hover:bg-fuchsia-500 group-hover:text-white transition-colors shadow-lg">
                    <Mic className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-fuchsia-500/10 text-fuchsia-300 border border-fuchsia-500/20 text-[10px] font-bold uppercase tracking-wider">
                    Voice-first
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-white group-hover:text-fuchsia-300 transition-colors flex items-center gap-2">
                    <span>🎙️ Audio Space</span>
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Host a live voice conversation for prayer, Bible study, Q&amp;A, or ministry updates.
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /><span>Browser microphone host controls</span></div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /><span>Listeners and co-hosts when connected</span></div>
                </div>
              </div>
              <div className="mt-6 pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs font-bold text-fuchsia-400 group-hover:text-fuchsia-300"><span>Start Audio Space</span><ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" /></div>
            </motion.button>

            {/* OPTION 4: 📅 SCHEDULE */}
            <motion.button
              whileHover={{ scale: 1.015, y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setStudioAction('schedule')}
              className="p-6 rounded-3xl bg-gradient-to-b from-[#1c1c1c] via-[#161616] to-[#101010] border border-slate-800 hover:border-blue-500/60 transition-all text-left group shadow-xl flex flex-col justify-between h-full relative overflow-hidden cursor-pointer"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center group-hover:bg-blue-500 group-hover:text-white transition-colors shadow-lg">
                    <CalendarDays className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[10px] font-bold uppercase tracking-wider">
                    Future Premiere
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-white group-hover:text-blue-300 transition-colors flex items-center gap-2">
                    <span>📅 Schedule</span>
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Prepare a future video premiere or schedule an upcoming live broadcast for your congregation.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Countdown page & congregation reminders</span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Pre-service prayer wall & partner commitments</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs font-bold text-blue-400 group-hover:text-blue-300">
                <span>Schedule Broadcast</span>
                <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </motion.button>

          </div>

          {/* 📡 LIVE BROADCAST INGEST & ENCODER HEALTH MONITOR */}
          <div className="p-5 sm:p-6 rounded-3xl bg-[#151515] border border-slate-800 shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                    <span>RTMP Stream Ingest & Broadcast Monitor</span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Connect OBS Studio, vMix, or ATEM switcher to your private high-throughput cloud ingest.
                  </p>
                </div>
              </div>
            </div>

            {/* Ingest Credentials Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Server URL */}
              <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-bold flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-amber-400" />
                    Stream URL (RTMPS)
                  </span>
                  <span className="text-[10px] text-emerald-400 font-bold">Encrypted TLS</span>
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
                  <span className="text-xs font-mono text-slate-200 truncate">{rtmpServerUrl || 'Generated when a broadcast starts'}</span>
                  <button
                    disabled={!rtmpServerUrl}
                    onClick={() => {
                      navigator.clipboard.writeText(rtmpServerUrl);
                      setCopiedOverviewRtmp(true);
                      setTimeout(() => setCopiedOverviewRtmp(false), 2000);
                    }}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    {copiedOverviewRtmp ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span className="text-[10px]">{copiedOverviewRtmp ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* Stream Key */}
              <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-bold flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-amber-400" />
                    Stream Key (Keep Private)
                  </span>
                  <button
                    onClick={() => setOverviewShowKey(!overviewShowKey)}
                    className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer font-semibold"
                  >
                    {overviewShowKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{overviewShowKey ? 'Hide' : 'Reveal'}</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
                  <span className="text-xs font-mono text-amber-400 truncate">
                    {liveStreamKey ? overviewShowKey ? liveStreamKey : '••••••••••••••••••••••••' : 'Generated when a broadcast starts'}
                  </span>
                  <button
                    disabled={!liveStreamKey}
                    onClick={() => {
                      navigator.clipboard.writeText(liveStreamKey);
                      setCopiedOverviewKey(true);
                      setTimeout(() => setCopiedOverviewKey(false), 2000);
                    }}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    {copiedOverviewKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span className="text-[10px]">{copiedOverviewKey ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

            </div>

            {/* Latency Mode Selector & Quick Action Bar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pt-2 border-t border-slate-800/80 gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-400">Stream Latency:</span>
                {[
                  { id: 'ultra_low', label: 'Ultra-Low (1.5s)', desc: 'Best for live prayer & altar call' },
                  { id: 'low', label: 'Low Latency (3s)', desc: 'Recommended for Sunday worship' },
                  { id: 'normal', label: 'Standard (15s)', desc: 'Maximum playback stability' }
                ].map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => setStreamLatencyMode(mode.id as any)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      streamLatencyMode === mode.id
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                    title={mode.desc}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  onClick={() => setStudioAction('live_control_room')}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-red-600/20 transition cursor-pointer"
                >
                  <MonitorPlay className="w-3.5 h-3.5" />
                  <span>Launch Live Control Room</span>
                </button>
              </div>
            </div>

          </div>

          {/* 📊 CHANNEL PERFORMANCE PULSE & KPI GRID */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="p-4 sm:p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold">Lifetime Playback Sessions</span>
                <Eye className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-white">{formatPlaybackMetric(creatorAnalyticsState.data?.content.lifetime_playback_sessions)}</p>
              <span className="text-[11px] text-slate-400">Across all recorded sessions on public sermons</span>
            </div>

            <div className="p-4 sm:p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold">Sermon Watch Hours</span>
                <Compass className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-white">{formatCreatorWatchHours()}</p>
              <span className="text-[11px] text-slate-400">Accepted play time over {creatorAnalyticsState.range}</span>
            </div>

            <div className="p-4 sm:p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold">Completed Donations</span>
                <DollarSign className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-xl sm:text-2xl font-black text-emerald-400">{formatCreatorDonations()}</p>
              <span className="text-[11px] text-slate-400">Completed donations, grouped by currency</span>
            </div>

            <div className="p-4 sm:p-5 rounded-3xl bg-[#161616] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-bold">Intercession Altar</span>
                <Heart className="w-4 h-4 text-rose-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-rose-400">{prayerRequests.length.toLocaleString()}</p>
              <div className="flex items-center gap-1 text-[11px] text-slate-400">
                <span>Prayer requests in this studio session</span>
              </div>
            </div>
          </div>

          {/* DUAL SPOTLIGHT GRID: LATEST SERMON + LIVE PRAYER ALTAR STREAM */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            
            {/* Spotlight 1: Latest Published Sermon Performance */}
            <div className="p-5 sm:p-6 rounded-3xl bg-[#151515] border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Film className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm sm:text-base font-bold text-white">Latest Sermon Spotlight</h3>
                </div>
                <button
                  onClick={() => {
                    setStudioNavTab('content');
                    setContentSubTab('videos');
                  }}
                  className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                >
                  <span>View All in Library</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {latestSermon ? (
                <>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-slate-900/80 p-4 rounded-2xl border border-slate-800">
                    <div className="relative shrink-0 w-full sm:w-44 aspect-video rounded-xl overflow-hidden bg-slate-950">
                      {latestSermon.thumbnail && <img src={latestSermon.thumbnail} alt={latestSermon.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />}
                      {latestSermon.duration && <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">{latestSermon.duration}</span>}
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <h4 className="text-sm font-bold text-white line-clamp-2">{latestSermon.title}</h4>
                      <p className="text-xs text-slate-400">{latestSermon.bibleVerse || latestSermon.category} • Published {latestSermon.date}</p>
                      <div className="flex items-center gap-3 pt-1 text-xs">
                        <span className="text-white font-bold">{latestSermon.viewsText || '0 views'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                    <span>Published content from Django</span>
                    <span className="text-emerald-400 font-bold flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" />Live data</span>
                  </div>
                </>
              ) : (
                <div className="p-8 text-center rounded-2xl bg-slate-900/80 border border-slate-800 text-sm text-slate-400">
                  No published sermons are available for this ministry yet.
                </div>
              )}
            </div>

            {/* Spotlight 2: Live Congregation Prayer Altar Stream */}
            <div className="p-5 sm:p-6 rounded-3xl bg-[#151515] border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-rose-400" />
                  <h3 className="text-sm sm:text-base font-bold text-white">Live Prayer Altar Stream</h3>
                </div>
                <button
                  onClick={() => {
                    setStudioNavTab('community');
                    setCommunitySubTab('prayers');
                  }}
                  className="text-xs font-bold text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                >
                  <span>Open Altar Wall</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2.5">
                {prayerRequests.slice(0, 3).map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800/80 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{req.name}</span>
                        <span className="text-[10px] text-slate-500">{req.time}</span>
                      </div>
                      <p className="text-xs text-slate-300 line-clamp-2">
                        "{req.request}"
                      </p>
                    </div>

                    <button
                      onClick={() => handlePrayForRequest(req.id)}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400/40" />
                      <span>Amen ({req.prayedCount})</span>
                    </button>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-slate-500 text-center">
                Intercessory prayers synced across mobile app, web stream, and sanctuary display.
              </p>
            </div>

          </div>


        </motion.div>
      )}

      {!isSubmitted && studioAction === 'short' && (
        <CreateShortPanel
          isSignedIn={Boolean(currentUser?.isLoggedIn || djangoApi.getAccessToken())}
          username={currentUser?.username || ''}
          fullName={currentUser?.fullName || ''}
          onRequireAuth={onRequireAuth}
          onBack={() => setStudioAction('choose')}
          onPublished={onPublishSuccess}
        />
      )}

      {/* 📤 VIDEO AND AUDIO UPLOAD WORKFLOWS */}
      {!isSubmitted && (studioAction === 'upload' || isStandaloneAudioUpload) && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Sub-header Navigation */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-slate-800 pb-3 gap-3">
            <div className="flex items-center gap-4">
              <button
                onClick={() => {
                  setStudioAction('choose');
                  setUploadStep('select');
                }}
                className="text-xs font-bold text-slate-400 hover:text-white flex items-center gap-1.5 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Creator Options</span>
              </button>
              {isStandaloneAudioUpload && (
                <div>
                  <h2 className="text-sm font-black text-white">Audio Upload Studio</h2>
                  <p className="text-[11px] text-slate-400">Publish audio to the Audio Hub</p>
                </div>
              )}
            </div>

            {/* Stepper Indicator */}
            {uploadStep === 'select' || uploadStep === 'uploading' ? (
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase flex items-center gap-1.5 ${
                  uploadStep === 'select' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                  'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                }`}>
                  {uploadStep === 'select' && <span>Step 1: Select {isStandaloneAudioUpload ? 'Audio' : 'Video'}</span>}
                  {uploadStep === 'uploading' && <span>Uploading to Gospread ({uploadProgressPercent}%)</span>}
                </span>
              </div>
            ) : (
              /* Media selection is step 1; upload progress is its substate. */
              <div className="flex items-center gap-1.5 bg-[#121212] p-1 rounded-2xl border border-slate-800 text-[11px] font-bold overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => navigateUploadStep('details')}
                  className={`px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
                    uploadStep === 'details'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>2. {isStandaloneAudioUpload ? 'Audio Details' : 'Details'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateUploadStep('thumbnail')}
                  className={`px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
                    uploadStep === 'thumbnail'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>3. {isStandaloneAudioUpload ? 'Cover Art' : 'Thumbnail'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateUploadStep('visibility')}
                  className={`px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
                    uploadStep === 'visibility'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>4. Visibility</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateUploadStep('publish')}
                  className={`px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
                    uploadStep === 'publish'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>5. Publish</span>
                </button>
              </div>
            )}
          </div>

          {externalImportError && uploadStep !== 'select' && uploadStep !== 'uploading' && (
            <div role="alert" className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-300 flex flex-wrap items-center justify-between gap-3">
              <span>{externalImportError}</span>
              {uploadLimitMessage !== null && externalImportError === uploadLimitMessage && (
                <button
                  type="button"
                  onClick={() => setUploadStep('select')}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-bold transition"
                >
                  Manage unfinished uploads
                </button>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════
              STEP 1: SELECT MEDIA / IMPORT SOURCE
             ══════════════════════════════════════════════════════════ */}
          {uploadStep === 'select' && (
            <div className="space-y-6">
              {(pendingUploadSessionsLoading
                || pendingUploadSessionsError
                || pendingUploadSessions.length > 0
                || (selectedMediaFile && selectedFile)) && (
                <section
                  aria-labelledby="pending-uploads-heading"
                  className="rounded-2xl bg-[#181818] border border-slate-800 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 id="pending-uploads-heading" className="text-sm font-bold text-white">
                        Unfinished uploads
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Choose Resume and pick the original file to continue where it stopped, or discard uploads you no longer need to free a slot.
                      </p>
                    </div>
                    {pendingUploadSessionsLoading && (
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" aria-label="Loading uploads" />
                    )}
                  </div>

                  {pendingUploadSessionsError && (
                    <p role="alert" className="text-xs text-rose-300">
                      Could not manage unfinished uploads: {pendingUploadSessionsError}
                    </p>
                  )}
                  {resumeError && (
                    <p role="alert" className="text-xs text-rose-300">{resumeError}</p>
                  )}
                  <input
                    ref={resumeInputRef}
                    type="file"
                    accept={isStandaloneAudioUpload
                      ? "audio/*,.aac,.flac,.m4a,.mp3,.oga,.ogg,.opus,.wav"
                      : "video/*,.3g2,.3gp,.avi,.m4v,.mkv,.mov,.mp4,.mpeg,.mpg,.ogv,.webm"}
                    onChange={handleResumeInputChange}
                    className="hidden"
                  />

                  {pendingUploadSessions.map(session => {
                    const fileSize = Math.max(0, Number(session.file_size) || 0);
                    const receivedSize = Math.max(0, Number(session.received_size) || 0);
                    const progressPercent = fileSize > 0
                      ? Math.min(100, Math.round((receivedSize / fileSize) * 100))
                      : 0;
                    return (
                      <div
                        key={session.upload_id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#0f0f0f] border border-slate-800 p-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{session.file_name}</p>
                          <p className="text-[11px] text-slate-400 mt-1">
                            {formatUploadFileSize(session.received_size)} of {formatUploadFileSize(session.file_size)} uploaded
                            {' · '}{progressPercent}%
                          </p>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleResumePendingUpload(session)}
                            disabled={discardingUploadId !== null}
                            className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50 transition"
                          >
                            Resume
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDiscardPendingUpload(session)}
                            disabled={discardingUploadId !== null}
                            className="px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold disabled:opacity-50 transition"
                          >
                            {discardingUploadId === session.upload_id ? 'Discarding…' : 'Discard upload'}
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {selectedMediaFile && selectedFile && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-500/5 border border-amber-500/20 p-3">
                      <p className="text-xs text-slate-300">
                        Ready to retry <span className="font-semibold text-white">{selectedFile.name}</span>
                      </p>
                      <button
                        type="button"
                        onClick={retrySelectedMediaUpload}
                        disabled={pendingUploadSessionsLoading || discardingUploadId !== null}
                        className="shrink-0 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50 transition"
                      >
                        Retry this upload
                      </button>
                    </div>
                  )}
                </section>
              )}
              
              {/* Source Tabs Header */}
              {!isStandaloneAudioUpload && <div className="flex items-center justify-center sm:justify-start gap-2 bg-[#121212] p-1.5 rounded-2xl border border-slate-800 w-full sm:w-fit">
                <button
                  type="button"
                  onClick={() => setUploadMode('device')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                    uploadMode === 'device'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Upload from device</span>
                </button>

                <button
                  type="button"
                  onClick={() => setUploadMode('url')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                    uploadMode === 'url'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Link2 className="w-4 h-4" />
                  <span>Import video URL</span>
                </button>

                <button
                  type="button"
                  onClick={() => setUploadMode('youtube')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                    uploadMode === 'youtube'
                      ? 'bg-red-600 text-white font-black shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Youtube className="w-4 h-4" />
                  <span>Import YouTube</span>
                </button>
              </div>}

              {/* TAB 1: DEVICE UPLOAD */}
              {uploadMode === 'device' && (
                <>
                  {/* Drag and Drop Zone */}
                  <div
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-3xl p-8 sm:p-14 text-center transition-all cursor-pointer relative overflow-hidden flex flex-col items-center justify-center min-h-[300px] ${
                      isDragging
                        ? 'border-amber-400 bg-amber-500/10 scale-[1.01]'
                        : 'border-slate-700 bg-gradient-to-b from-[#181818] to-[#111111] hover:border-amber-500/60 hover:bg-[#1c1c1c]'
                    }`}
                  >
                    {/* Hidden File Input */}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={isStandaloneAudioUpload
                        ? "audio/*,.aac,.flac,.m4a,.mp3,.oga,.ogg,.opus,.wav"
                        : "video/*,.3g2,.3gp,.avi,.m4v,.mkv,.mov,.mp4,.mpeg,.mpg,.ogv,.webm"}
                      onChange={handleFileInputChange}
                      className="hidden"
                    />

                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-4 shadow-xl ring-8 ring-amber-500/5 group-hover:scale-105 transition-transform">
                      <UploadCloud className="w-8 h-8 sm:w-10 sm:h-10 animate-bounce" />
                    </div>

                    <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                      {isStandaloneAudioUpload ? 'Upload an audio file' : 'Upload a video file'}
                    </h3>
                    
                    <p className="text-xs sm:text-sm text-slate-400 mt-1.5 max-w-md">
                      {isStandaloneAudioUpload
                        ? 'Drag & drop an audio file here, or click to browse from your computer or phone'
                        : 'Drag & drop a video file here, or click to browse from your computer or phone'}
                    </p>

                    <div className="mt-6">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          fileInputRef.current?.click();
                        }}
                        className="px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-xl shadow-amber-500/20 transition cursor-pointer"
                      >
                        <Film className="w-4 h-4" />
                        <span>{isStandaloneAudioUpload ? 'Select Audio File' : 'Select Video File'}</span>
                      </button>
                    </div>

                    <p className="text-[11px] font-medium text-slate-500 mt-5 flex items-center gap-2">
                      <span>{isStandaloneAudioUpload ? 'Audio: MP3, M4A, WAV, OGG, FLAC' : 'Video: MP4, MOV, WebM, MKV'}</span> • <span>Up to 10 GB</span>
                    </p>

                    {/* Direct Upload Secure Architecture Notice */}
                    <div className="mt-4 px-3.5 py-1.5 rounded-full bg-slate-900/90 border border-slate-800 text-[10px] text-slate-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Resumable upload — data is sent in verified chunks to Gospread</span>
                    </div>
                  </div>

                  {/* Device upload validation / pre-flight error */}
                  {externalImportError && uploadMode === 'device' && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/30 flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <p className="text-xs text-rose-300 font-semibold leading-relaxed">{externalImportError}</p>
                    </motion.div>
                  )}

                </>
              )}

              {/* TAB 2: DIRECT VIDEO URL / CLOUD STORAGE IMPORT */}
              {uploadMode === 'url' && (
                <div className="bg-[#181818] border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                      <Link2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-white">
                        Import from Direct Video URL
                      </h3>
                      <p className="text-xs text-slate-400">
                        Paste a direct URL to an MP4, HLS/m3u8, Dropbox, Google Drive, or Cloudflare Stream video asset.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleDirectUrlImportSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        Direct Video Source URL <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="url"
                        required
                        value={videoDirectUrl}
                        onChange={(e) => { setVideoDirectUrl(e.target.value); setExternalImportError(null); }}
                        placeholder="https://storage.googleapis.com/ministry-media/sundayservice_1080p.mp4"
                        className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-amber-400 rounded-2xl px-4 py-3 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none font-mono"
                      />
                    </div>

                    <div className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-500/20 text-xs text-amber-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>Remote URL ingestion is <strong>not yet available</strong>. Please download the video and upload it from your device instead.</span>
                    </div>

                    {externalImportError && uploadMode === 'url' && (
                      <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>{externalImportError}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setUploadMode('device')}
                        className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                      >
                        Back to Device Upload
                      </button>

                      <button
                        type="submit"
                        className="px-6 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-amber-500/20 transition cursor-pointer"
                      >
                        <span>Validate URL</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 3: YOUTUBE VIDEO IMPORT */}
              {uploadMode === 'youtube' && (
                <div className="bg-[#181818] border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-red-600/20 text-red-500 flex items-center justify-center">
                      <Youtube className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-white">
                        Import YouTube Video
                      </h3>
                      <p className="text-xs text-slate-400">
                        Paste a YouTube video link to import your church sermon, praise session, or podcast into Gospread.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleYoutubeImportSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        YouTube Video URL <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="url"
                        required
                        value={youtubeImportUrl}
                        onChange={(e) => { setYoutubeImportUrl(e.target.value); setExternalImportError(null); }}
                        placeholder="https://www.youtube.com/watch?v=sermon_id or https://youtu.be/..."
                        className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-red-500 rounded-2xl px-4 py-3 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none font-mono"
                      />
                    </div>

                    <div className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-500/20 text-xs text-amber-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>YouTube direct import is <strong>not yet available</strong>. Please download the video first and upload it from your device.</span>
                    </div>

                    {externalImportError && uploadMode === 'youtube' && (
                      <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>{externalImportError}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setUploadMode('device')}
                        className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                      >
                        Back to Device Upload
                      </button>

                      <button
                        type="submit"
                        className="px-6 py-2.5 rounded-full bg-red-600 hover:bg-red-500 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-red-600/20 transition cursor-pointer"
                      >
                        <Youtube className="w-4 h-4" />
                        <span>Check URL</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                </div>
              )}

            </div>
          )}

          {/* ══════════════════════════════════════════════════════════
              STEP 2: UPLOAD PROGRESS (RESUMABLE DIRECT UPLOAD)
             ══════════════════════════════════════════════════════════ */}
          {uploadStep === 'uploading' && selectedFile && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-[#181818] border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                    {isAudioUpload
                      ? <Music2 className="w-6 h-6 animate-pulse" />
                      : <Film className="w-6 h-6 animate-pulse" />}
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-white truncate max-w-sm sm:max-w-md">
                      Uploading {selectedFile.name}
                    </h3>
                    <p className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                      <span className="text-amber-300 font-mono font-bold">{uploadProgressPercent}%</span>
                      <span>•</span>
                      <span>{formattedUploadedGB} GB / {formattedTotalGB} GB</span>
                      <span>•</span>
                      <span className="text-slate-500">{uploadSpeed}</span>
                    </p>
                  </div>
                </div>

                <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold uppercase flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Encrypted
                </span>
              </div>

              {/* Graphical Progress Bar */}
              <div className="space-y-2">
                <div className="w-full bg-slate-900 h-4 rounded-full overflow-hidden p-0.5 border border-slate-800">
                  <motion.div 
                    className="bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-400 h-full rounded-full transition-all duration-300"
                    style={{ width: `${uploadProgressPercent}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
                  <span>Uploading media chunks to Gospread…</span>
                  <span className="font-bold text-white">{uploadProgressPercent}%</span>
                </div>
              </div>

              {/* Connection & Resumable Safeguards info */}
              <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 text-xs text-slate-300 space-y-2">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Resumable Upload</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Progress and your upload session are saved for 24 hours. After a browser restart, choose the same file again to continue from the last confirmed chunk; you can update its details before retrying.
                </p>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setUploadStep('select');
                    setSelectedFile(null);
                    setSelectedMediaFile(null);
                    setUploadProgressPercent(0);
                    setUploadedBytes(0);
                    setExternalImportError(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
                  disabled={isRealUploadInProgress}
                >
                  Cancel Upload
                </button>

                {isRealUploadInProgress && (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                    <span>Uploading to server…</span>
                  </div>
                )}
              </div>

              {/* Upload failure banner with retry */}
              {externalImportError && !isRealUploadInProgress && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 text-xs text-rose-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                    <span className="font-semibold leading-relaxed">{externalImportError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setExternalImportError(null);
                      setUploadProgressPercent(0);
                      setUploadedBytes(0);
                      setIsRealUploadInProgress(false);
                      setUploadStep('publish');
                    }}
                    className="shrink-0 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Try Again
                  </button>
                </motion.div>
              )}
            </motion.div>
          )}

          {/* ══════════════════════════════════════════════════════════
              STEP 2: MEDIA DETAILS & GOSPEL-SPECIFIC METADATA
             ══════════════════════════════════════════════════════════ */}
          {uploadStep === 'details' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <div className="space-y-6">
                
                {/* Section 1: Tell us about the media */}
                <div className="bg-[#181818] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <FileText className="w-4 h-4 text-amber-400" />
                      {isAudioUpload ? 'Tell us about your audio' : 'Tell us about your video'}
                    </h3>
                    <span className="text-[11px] text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                      Step 2 of 5
                    </span>
                  </div>

                  {/* Title */}
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Title <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={uploadTitle}
                      onChange={(e) => {
                        setUploadTitle(e.target.value);
                        setAiOverlayTitle(e.target.value.toUpperCase());
                        setExternalImportError(null);
                      }}
                      placeholder={isAudioUpload ? 'Sunday sermon — Walking by Faith' : 'Sunday Worship Service — Walking by Faith'}
                      className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-amber-400 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Description <span className="text-red-400">*</span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={uploadDescription}
                      onChange={(e) => {
                        setUploadDescription(e.target.value);
                        setExternalImportError(null);
                      }}
                      placeholder={isAudioUpload ? 'Share details about this sermon, song, or podcast...' : "Join us for today's worship service..."}
                      className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-amber-400 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none resize-none"
                    />
                  </div>

                  {/* Author */}
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">Author</label>
                    <input
                      type="text"
                      value={uploadSpeaker}
                      readOnly
                      title="Your full name is credited on this upload"
                      className="w-full cursor-not-allowed opacity-80 bg-[#0f0f0f] border border-slate-700 rounded-2xl px-4 py-2.5 text-xs text-white focus:outline-none"
                    />
                  </div>

                  {/* Category & Tags Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">Category</label>
                      <select
                        value={uploadCategory}
                        onChange={(e) => setUploadCategory(e.target.value as any)}
                        className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-amber-400 rounded-2xl px-4 py-2.5 text-xs text-white focus:outline-none"
                      >
                        <option value="Sermons">Sermons</option>
                        <option value="Worship & Praise">Worship & Praise</option>
                        <option value="Bible Study">Bible Study</option>
                        <option value="Gospel Music">Gospel Music</option>
                        <option value="Youth & Family">Youth & Family</option>
                        <option value="Healing & Miracles">Healing & Miracles</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">Tags (comma separated)</label>
                      <input
                        type="text"
                        value={tagsInput}
                        onChange={(e) => setTagsInput(e.target.value)}
                        placeholder="faith, prayer, worship, sunday-service"
                        className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-amber-400 rounded-2xl px-4 py-2.5 text-xs text-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Render Tags as Badges */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    {tagsInput.split(',').map((tag, idx) => {
                      const trimmed = tag.trim();
                      if (!trimmed) return null;
                      return (
                        <span key={idx} className="px-2.5 py-0.5 rounded-full bg-slate-800 text-amber-300 text-[10px] font-mono font-bold flex items-center gap-1">
                          <Tag className="w-2.5 h-2.5 text-slate-400" />
                          #{trimmed}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Section 2: Gospel Advantage — Scripture & Key Takeaways */}
                <div className="bg-[#181818] border border-amber-500/30 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-amber-400" />
                      Scripture Anchor & Biblical Revelation
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {isAudioUpload
                        ? 'Add scripture and key takeaways to help listeners connect with the message.'
                        : 'Help your global audience connect sermon takeaways directly to the Word of God.'}
                    </p>
                  </div>

                  {/* Scripture Input */}
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Scripture Anchor <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={uploadScripture}
                      onChange={(e) => {
                        setUploadScripture(e.target.value);
                        setAiOverlayVerse(e.target.value.toUpperCase());
                        setExternalImportError(null);
                      }}
                      placeholder="Isaiah 40:31"
                      className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-amber-400 rounded-2xl px-4 py-2.5 text-xs text-amber-300 font-bold placeholder-slate-500 focus:outline-none"
                    />
                  </div>

                  {/* Key Takeaways */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-300">
                      Key Takeaways for Believers
                    </label>

                    {/* Existing Key Takeaways list */}
                    <div className="space-y-2">
                      {keyTakeaways.map((takeaway, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3 rounded-2xl bg-[#0f0f0f] border border-slate-800 text-xs text-slate-200">
                          <div className="flex items-center gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span>{takeaway}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveTakeaway(idx)}
                            className="text-slate-500 hover:text-red-400 p-1 transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Add Takeaway Input */}
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={newTakeawayInput}
                        onChange={(e) => setNewTakeawayInput(e.target.value)}
                        placeholder="Add another key takeaway point..."
                        className="flex-1 bg-[#0f0f0f] border border-slate-700 focus:border-amber-400 rounded-2xl px-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (newTakeawayInput.trim()) {
                              setKeyTakeaways([...keyTakeaways, newTakeawayInput.trim()]);
                              setNewTakeawayInput('');
                            }
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={(e) => handleAddTakeaway(e)}
                        className="px-4 py-2 rounded-2xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs flex items-center gap-1 transition shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Navigation Bar */}
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadStep('select');
                      setSelectedFile(null);
                      setSelectedMediaFile(null);
                      setExtractedFrames([]);
                      setUploadThumbnail('');
                    }}
                    className="px-4 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                  >
                    Start Over
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateUploadStep('thumbnail')}
                    className="px-8 py-3 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-xl shadow-amber-500/20 transition cursor-pointer"
                  >
                    <span>Next: {isAudioUpload ? 'Audio Cover Art' : 'Video Thumbnail'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

              </div>
            </motion.div>
          )}

          {/* ══════════════════════════════════════════════════════════
              STEP 5: MEDIA COVER ART
             ══════════════════════════════════════════════════════════ */}
          {uploadStep === 'thumbnail' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <div className="bg-[#181818] border border-slate-800 rounded-3xl p-5 sm:p-7 space-y-6">
                
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-4">
                  <div>
                    <h3 className="text-base font-black text-white flex items-center gap-2">
                      <ImageIcon className="w-5 h-5 text-amber-400" />
                      {isAudioUpload ? 'Audio Cover Art' : 'Video Thumbnail'}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {isAudioUpload
                        ? 'Select or design cover art for your audio upload.'
                        : 'Select or generate an engaging high-contrast thumbnail for your gospel video.'}
                    </p>
                  </div>
                  <span className="text-[11px] text-amber-400 font-bold bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20 self-start sm:self-auto">
                    Step 3 of 5
                  </span>
                </div>

                {/* 1. Media Preview */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300">
                    {isAudioUpload ? 'Audio Preview & Cover Art' : 'Video Preview & Active Thumbnail Card'}
                  </label>
                  <div className={`${isAudioUpload ? 'min-h-28' : 'aspect-video'} relative max-w-xl mx-auto rounded-3xl overflow-hidden border-2 border-amber-500/40 shadow-2xl bg-black flex items-center justify-center p-4`}>
                    {isAudioUpload ? (
                      <div className="flex w-full flex-col items-center gap-3">
                        {uploadThumbnail && (
                          <img
                            src={uploadThumbnail}
                            alt={`${uploadTitle || selectedFile?.name || 'Audio'} cover art`}
                            className="h-36 w-36 rounded-xl object-cover shadow-lg"
                          />
                        )}
                        <audio
                          src={selectedMediaPreviewUrl || undefined}
                          controls
                          preload="metadata"
                          aria-label={`Preview: ${uploadTitle || selectedFile?.name || 'uploaded audio'}`}
                          className="w-full"
                        />
                      </div>
                    ) : (
                      <video
                        src={selectedMediaPreviewUrl || undefined}
                        poster={uploadThumbnail || undefined}
                        controls
                        playsInline
                        preload="metadata"
                        aria-label={`Preview: ${uploadTitle || selectedFile?.name || 'uploaded video'}`}
                        className="h-full w-full object-contain"
                      />
                    )}
                  </div>
                  <p className="max-w-xl mx-auto text-[11px] text-slate-400">
                    {isAudioUpload
                      ? 'Use the player controls to preview your audio and choose its cover art.'
                      : 'The selected thumbnail appears before playback. Use the player controls to preview your video.'}
                  </p>
                </div>

                {/* 2. Thumbnail Selector Tabs */}
                <div className="space-y-4 pt-2">
                  <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#0f0f0f] border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setThumbnailMode('ai')}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                        thumbnailMode === 'ai'
                          ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <Wand2 className="w-4 h-4" />
                      <span>{isAudioUpload ? 'Design Cover Art' : 'Design a Thumbnail'}</span>
                    </button>

                    {!isAudioUpload && <button
                      type="button"
                      onClick={() => setThumbnailMode('frames')}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                        thumbnailMode === 'frames'
                          ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <Film className="w-4 h-4" />
                      <span>🎞️ Extract from Video</span>
                    </button>}

                    <button
                      type="button"
                      onClick={() => setThumbnailMode('upload')}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                        thumbnailMode === 'upload'
                          ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <UploadCloud className="w-4 h-4" />
                      <span>📁 Upload Custom</span>
                    </button>
                  </div>

                  {/* TAB 1: THUMBNAIL DESIGN STUDIO */}
                  {thumbnailMode === 'ai' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="p-5 rounded-2xl bg-[#0f0f0f] border border-amber-500/30 space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-amber-400" />
                          <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                            {isAudioUpload ? 'Cover Art Design Studio' : 'Thumbnail Design Studio'}
                          </h4>
                        </div>
                        <span className="text-[10px] text-amber-300 font-mono">
                          {isAudioUpload ? 'Square 1280x1280 audio cover art' : 'Auto-formatted 1280x720 16:9'}
                        </span>
                      </div>

                      {/* Design presets */}
                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                          {isAudioUpload ? 'Choose Cover Art Theme' : 'Choose Sermon Aesthetic Theme'}
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          {AI_THUMBNAIL_PRESETS.map((preset) => {
                            const isSelected = selectedAiPresetId === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  setSelectedAiPresetId(preset.id);
                                  setUploadThumbnail(preset.bgImage);
                                }}
                                className={`p-3 rounded-2xl border text-left transition relative overflow-hidden group cursor-pointer ${
                                  isSelected
                                    ? 'border-amber-400 bg-amber-500/10 ring-2 ring-amber-400/30'
                                    : 'border-slate-800 bg-[#161616] hover:border-slate-700'
                                }`}
                              >
                                <div className={`${isAudioUpload ? 'aspect-square' : 'aspect-video'} w-full rounded-xl overflow-hidden mb-2 relative`}>
                                  <img
                                    src={preset.bgImage}
                                    alt={preset.name}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                  <div className={`absolute inset-0 bg-gradient-to-t ${preset.overlayGradient} flex items-center justify-center p-2`}>
                                    <span className="text-[10px] font-black text-white text-center leading-tight">
                                      {aiOverlayTitle || 'WALKING BY FAITH'}
                                    </span>
                                  </div>
                                </div>
                                <h5 className="text-xs font-bold text-white">{preset.name}</h5>
                                <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{preset.description}</p>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Interactive Typography Overlay Customization */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-1">Headline Text</label>
                          <input
                            type="text"
                            value={aiOverlayTitle}
                            onChange={(e) => setAiOverlayTitle(e.target.value)}
                            placeholder="WALKING BY FAITH"
                            className="w-full bg-[#181818] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white uppercase font-bold focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-1">Speaker Subtitle</label>
                          <input
                            type="text"
                            value={aiOverlaySpeaker}
                            onChange={(e) => setAiOverlaySpeaker(e.target.value)}
                            placeholder="Pastor John"
                            className="w-full bg-[#181818] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-1">Ministry Label</label>
                          <input
                            type="text"
                            value={aiOverlayMinistry}
                            onChange={(e) => setAiOverlayMinistry(e.target.value)}
                            placeholder="Grace City Cathedral"
                            className="w-full bg-[#181818] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-1">Scripture Badge</label>
                          <input
                            type="text"
                            value={aiOverlayVerse}
                            onChange={(e) => setAiOverlayVerse(e.target.value)}
                            placeholder="ISAIAH 40:31"
                            className="w-full bg-[#181818] border border-slate-700 rounded-xl px-3 py-2 text-xs text-amber-300 font-bold focus:outline-none focus:border-amber-400"
                          />
                        </div>
                      </div>

                      {/* Generate Action Button */}
                      <div className="flex items-center justify-between pt-2">
                        <span className="text-xs text-slate-400">
                          {aiAppliedSuccess ? (
                            <span className="text-emerald-400 font-bold flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" />
                              {isAudioUpload ? 'Cover art applied to audio preview.' : 'Designed thumbnail applied to video preview.'}
                            </span>
                          ) : (
                            isAudioUpload
                              ? 'Create custom cover art for your audio upload'
                              : 'Custom typographic card rendered with gospel high contrast'
                          )}
                        </span>

                        <button
                          type="button"
                          onClick={handleGenerateAiThumbnail}
                          disabled={isAiGenerating}
                          className="px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg shadow-amber-500/20 transition cursor-pointer"
                        >
                          {isAiGenerating ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Rendering Graphics...</span>
                            </>
                          ) : (
                            <>
                              <Wand2 className="w-4 h-4" />
                              <span>{isAudioUpload ? 'Generate Cover Art' : 'Generate Thumbnail Design'}</span>
                            </>
                          )}
                        </button>
                      </div>

                    </motion.div>
                  )}

                  {/* TAB 2: 🎞️ GENERATE THUMBNAIL FROM VIDEO (EXTRACTED FRAMES) */}
                  {thumbnailMode === 'frames' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="p-5 rounded-2xl bg-[#0f0f0f] border border-slate-800 space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-white flex items-center gap-2">
                          <Film className="w-4 h-4 text-amber-400" />
                          Extracted Video Keyframes
                        </h4>
                        <span className="text-[10px] text-slate-400">
                          Click any high-resolution frame to set as thumbnail
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {extractedFrames.map((frame, idx) => {
                          const isSelected = selectedFrameIndex === idx && uploadThumbnail === frame.url;
                          return (
                            <button
                              key={frame.id}
                              type="button"
                              onClick={() => {
                                setSelectedFrameIndex(idx);
                                setUploadThumbnail(frame.url);
                              }}
                              className={`group text-left rounded-2xl overflow-hidden border-2 transition relative cursor-pointer ${
                                isSelected
                                  ? 'border-amber-400 ring-4 ring-amber-400/20'
                                  : 'border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div className="aspect-video w-full bg-slate-900 relative">
                                <img
                                  src={frame.url}
                                  alt={frame.label}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-black/80 text-[9px] font-mono font-bold text-white">
                                  {frame.time}
                                </span>
                                {isSelected && (
                                  <div className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
                                    <Check className="w-3 h-3 stroke-[3]" />
                                  </div>
                                )}
                              </div>
                              <div className="p-2.5 bg-[#161616]">
                                <p className="text-[11px] font-bold text-white line-clamp-1">{frame.label}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}

                  {/* TAB 3: 📁 UPLOAD CUSTOM THUMBNAIL */}
                  {thumbnailMode === 'upload' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="p-5 rounded-2xl bg-[#0f0f0f] border border-slate-800 space-y-4"
                    >
                      <input
                        ref={thumbnailFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/jpg"
                        onChange={handleThumbnailFileChosen}
                        className="hidden"
                      />

                      <div
                        onClick={() => thumbnailFileInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-700 hover:border-amber-400/60 rounded-2xl p-6 text-center cursor-pointer bg-[#141414] hover:bg-[#181818] transition flex flex-col items-center justify-center"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-3">
                          <UploadCloud className="w-6 h-6" />
                        </div>
                        <h5 className="text-xs font-bold text-white">Select image from computer or phone</h5>
                        <p className="text-[11px] text-slate-400 mt-1">Recommended: 1280x720 (16:9), PNG, JPG, or WebP</p>
                      </div>

                      {/* Direct URL Option */}
                      <div className="pt-2">
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">Or paste custom image URL</label>
                        <div className="flex gap-2">
                          <input
                            type="url"
                            value={customThumbnailInput}
                            onChange={(e) => setCustomThumbnailInput(e.target.value)}
                            placeholder="https://images.unsplash.com/photo-..."
                            className="flex-1 bg-[#161616] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (customThumbnailInput.trim()) {
                                setUploadThumbnail(customThumbnailInput.trim());
                                setCustomThumbnailInput('');
                              }
                            }}
                            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs rounded-xl transition cursor-pointer"
                          >
                            Apply URL
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}

                </div>

                {/* Step 5 Navigation Bar */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setUploadStep('details')}
                    className="px-5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Details</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateUploadStep('visibility')}
                    className="px-8 py-3 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-xl shadow-amber-500/20 transition cursor-pointer"
                  >
                    <span>Next: Audience & Visibility</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

              </div>
            </motion.div>
          )}

          {/* ══════════════════════════════════════════════════════════
              STEP 6: AUDIENCE & VISIBILITY SETTINGS
             ══════════════════════════════════════════════════════════ */}
          {uploadStep === 'visibility' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <div className="bg-[#181818] border border-slate-800 rounded-3xl p-5 sm:p-7 space-y-6">
                
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-4">
                  <div>
                    <h3 className="text-base font-black text-white flex items-center gap-2">
                      <Users className="w-5 h-5 text-amber-400" />
                      Audience & Visibility
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Configure who can view your video and verify faith broadcasting compliance.
                    </p>
                  </div>
                  <span className="text-[11px] text-amber-400 font-bold bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20 self-start sm:self-auto">
                    Step 4 of 5
                  </span>
                </div>

                {/* 1. Visibility Selection */}
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-slate-300">
                    Visibility
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    
                    {/* Public */}
                    <button
                      type="button"
                      onClick={() => setVideoVisibility('public')}
                      className={`p-4 rounded-2xl border text-left transition relative cursor-pointer ${
                        videoVisibility === 'public'
                          ? 'border-emerald-400 bg-emerald-500/10 ring-2 ring-emerald-400/20'
                          : 'border-slate-800 bg-[#121212] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                          <Globe2 className="w-4 h-4" />
                        </div>
                        {videoVisibility === 'public' && (
                          <span className="w-5 h-5 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center font-bold">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>🌍 Public</span>
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {isAudioUpload
                          ? 'Anyone on Gospread worldwide can discover and listen to this audio.'
                          : 'Anyone on Gospread worldwide can search for and watch this video.'}
                      </p>
                    </button>

                    {/* Private */}
                    <button
                      type="button"
                      onClick={() => setVideoVisibility('private')}
                      className={`p-4 rounded-2xl border text-left transition relative cursor-pointer ${
                        videoVisibility === 'private'
                          ? 'border-amber-400 bg-amber-500/10 ring-2 ring-amber-400/20'
                          : 'border-slate-800 bg-[#121212] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                          <Lock className="w-4 h-4" />
                        </div>
                        {videoVisibility === 'private' && (
                          <span className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>🔒 Private</span>
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {isAudioUpload
                          ? 'Only you and authorized pastoral staff can access this audio.'
                          : 'Only you and authorized pastoral staff can view this video.'}
                      </p>
                    </button>

                    {/* Unlisted */}
                    <button
                      type="button"
                      onClick={() => setVideoVisibility('unlisted')}
                      className={`p-4 rounded-2xl border text-left transition relative cursor-pointer ${
                        videoVisibility === 'unlisted'
                          ? 'border-blue-400 bg-blue-500/10 ring-2 ring-blue-400/20'
                          : 'border-slate-800 bg-[#121212] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                          <Link2 className="w-4 h-4" />
                        </div>
                        {videoVisibility === 'unlisted' && (
                          <span className="w-5 h-5 rounded-full bg-blue-500 text-slate-950 flex items-center justify-center font-bold">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>🔗 Unlisted</span>
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        Anyone with the direct link can watch; omitted from search & explore feeds.
                      </p>
                    </button>

                  </div>
                </div>

                {/* 2. Audience & Kids Content */}
                <div className="space-y-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-300">
                      Audience
                    </label>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Is this content intended for children?
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setAudienceKidsOption('all_ages')}
                      className={`p-4 rounded-2xl border text-left transition relative cursor-pointer ${
                        audienceKidsOption === 'all_ages'
                          ? 'border-amber-400 bg-amber-500/10 ring-2 ring-amber-400/20'
                          : 'border-slate-800 bg-[#121212] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                          <Users className="w-4 h-4" />
                        </div>
                        {audienceKidsOption === 'all_ages' && (
                          <span className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-white">
                        No, it is for the General Congregation & All Ages
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Adult sermons, praise & worship concerts, youth service, family gatherings.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAudienceKidsOption('made_for_kids')}
                      className={`p-4 rounded-2xl border text-left transition relative cursor-pointer ${
                        audienceKidsOption === 'made_for_kids'
                          ? 'border-purple-400 bg-purple-500/10 ring-2 ring-purple-400/20'
                          : 'border-slate-800 bg-[#121212] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center">
                          <Baby className="w-4 h-4" />
                        </div>
                        {audienceKidsOption === 'made_for_kids' && (
                          <span className="w-5 h-5 rounded-full bg-purple-500 text-slate-950 flex items-center justify-center font-bold">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-white">
                        Yes, it is Made for Children (Kids Ministry)
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Sunday school lessons, bible animation stories, kids worship songs.
                      </p>
                    </button>
                  </div>
                </div>

                {/* 3. Faith Standards & Copyright Compliance */}
                <div className="p-4 rounded-2xl bg-[#0f0f0f] border border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Content Moderation & Copyright Policy
                  </h4>

                  <label className="flex items-start gap-3 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isFaithPolicyConfirmed}
                      onChange={(e) => {
                        setIsFaithPolicyConfirmed(e.target.checked);
                        setExternalImportError(null);
                      }}
                      className="mt-0.5 rounded border-slate-700 text-amber-500 focus:ring-amber-400"
                    />
                    <span>
                      I confirm this gospel media complies with Gospread faith community guidelines and Christian worship principles.
                    </span>
                  </label>

                  <label className="flex items-start gap-3 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isCopyrightConfirmed}
                      onChange={(e) => {
                        setIsCopyrightConfirmed(e.target.checked);
                        setExternalImportError(null);
                      }}
                      className="mt-0.5 rounded border-slate-700 text-amber-500 focus:ring-amber-400"
                    />
                    <span>
                      I certify that our ministry owns or holds the necessary broadcasting licenses for this sermon, worship recording, or music.
                    </span>
                  </label>
                </div>

                {/* Step 6 Navigation Bar */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setUploadStep('thumbnail')}
                    className="px-5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Thumbnail</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateUploadStep('publish')}
                    className="px-8 py-3 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-xl shadow-amber-500/20 transition cursor-pointer"
                  >
                    <span>Next: Publish Options</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

              </div>
            </motion.div>
          )}

          {/* ══════════════════════════════════════════════════════════
              STEP 7: PUBLISH OPTIONS ([Publish Now] [Schedule] [Save Draft])
             ══════════════════════════════════════════════════════════ */}
          {uploadStep === 'publish' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <form onSubmit={handleFinalUploadPublish} className="bg-[#181818] border border-slate-800 rounded-3xl p-5 sm:p-7 space-y-6">
                
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-4">
                  <div>
                    <h3 className="text-base font-black text-white flex items-center gap-2">
                      <UploadCloud className="w-5 h-5 text-amber-400" />
                      Publish Options
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Choose whether to publish now, schedule a release, or save a draft.
                    </p>
                  </div>
                  <span className="text-[11px] text-amber-400 font-bold bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20 self-start sm:self-auto">
                    Step 5 of 5
                  </span>
                </div>

                {/* 3 Main Action Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  
                  {/* Option 1: 🚀 Publish Now */}
                  <button
                    type="button"
                    onClick={() => setPublishActionOption('publish_now')}
                    className={`p-5 rounded-2xl border text-left transition relative flex flex-col justify-between cursor-pointer ${
                      publishActionOption === 'publish_now'
                        ? 'border-amber-400 bg-amber-500/10 ring-2 ring-amber-400/30'
                        : 'border-slate-800 bg-[#121212] hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center shadow-md">
                          <UploadCloud className="w-5 h-5" />
                        </div>
                        {publishActionOption === 'publish_now' && (
                          <span className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-black text-white">
                        🚀 Publish Now
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Make this media available immediately according to its visibility setting.
                      </p>
                    </div>

                    <div className="mt-4 pt-2 border-t border-slate-800/80 text-[11px] text-amber-300 font-bold">
                      Publish immediately
                    </div>
                  </button>

                  {/* Option 2: 📅 Schedule */}
                  <button
                    type="button"
                    onClick={() => setPublishActionOption('schedule')}
                    className={`p-5 rounded-2xl border text-left transition relative flex flex-col justify-between cursor-pointer ${
                      publishActionOption === 'schedule'
                        ? 'border-blue-400 bg-blue-500/10 ring-2 ring-blue-400/30'
                        : 'border-slate-800 bg-[#121212] hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="w-10 h-10 rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center shadow-md">
                          <Calendar className="w-5 h-5" />
                        </div>
                        {publishActionOption === 'schedule' && (
                          <span className="w-5 h-5 rounded-full bg-blue-500 text-slate-950 flex items-center justify-center font-bold">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-black text-white">
                        📅 Schedule
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {isAudioUpload
                          ? 'Gospread checks scheduled audio when the catalog is requested and publishes it once its release time has arrived.'
                          : 'Gospread checks scheduled videos when the feed is requested and publishes this video once its time has arrived.'}
                      </p>
                    </div>

                    <div className="mt-4 pt-2 border-t border-slate-800/80 text-[11px] text-blue-300 font-bold">
                      Publish at scheduled time
                    </div>
                  </button>

                  {/* Option 3: 💾 Save Draft */}
                  <button
                    type="button"
                    onClick={() => setPublishActionOption('save_draft')}
                    className={`p-5 rounded-2xl border text-left transition relative flex flex-col justify-between cursor-pointer ${
                      publishActionOption === 'save_draft'
                        ? 'border-slate-400 bg-slate-500/10 ring-2 ring-slate-400/30'
                        : 'border-slate-800 bg-[#121212] hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="w-10 h-10 rounded-2xl bg-slate-700 text-slate-300 flex items-center justify-center shadow-md">
                          <Save className="w-5 h-5" />
                        </div>
                        {publishActionOption === 'save_draft' && (
                          <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-950 flex items-center justify-center font-bold">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-black text-white">
                        💾 Save Draft
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Store this media, scripture tags, and notes securely in your Creator Studio.
                      </p>
                    </div>

                    <div className="mt-4 pt-2 border-t border-slate-800/80 text-[11px] text-slate-300 font-bold">
                      Unpublished Studio Draft
                    </div>
                  </button>

                </div>

                {/* Conditional Schedule Fields when Schedule is selected */}
                {publishActionOption === 'schedule' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="p-5 rounded-2xl bg-[#0f0f0f] border border-blue-500/30 space-y-4"
                  >
                    <div className="flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-blue-400" />
                      <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                        {isAudioUpload ? 'Set Audio Release Schedule' : 'Set Premiere Schedule'}
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1">
                          Publish Date <span className="text-red-400">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          value={publishScheduledDate}
                          onChange={(e) => setPublishScheduledDate(e.target.value)}
                          className="w-full bg-[#181818] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1">
                          Publish Time <span className="text-red-400">*</span>
                        </label>
                        <input
                          type="time"
                          required
                          value={publishScheduledTime}
                          onChange={(e) => setPublishScheduledTime(e.target.value)}
                          className="w-full bg-[#181818] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1">
                          Timezone
                        </label>
                        <select
                          value={publishScheduledTimezone}
                          onChange={(e) => setPublishScheduledTimezone(e.target.value)}
                          className="w-full bg-[#181818] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-400"
                        >
                          <option value="Africa/Kampala (EAT - UTC+3)">Africa/Kampala (EAT - UTC+3)</option>
                          <option value="Africa/Lagos (WAT - UTC+1)">Africa/Lagos (WAT - UTC+1)</option>
                          <option value="Africa/Nairobi (EAT - UTC+3)">Africa/Nairobi (EAT - UTC+3)</option>
                          <option value="Africa/Johannesburg (SAST - UTC+2)">Africa/Johannesburg (SAST - UTC+2)</option>
                          <option value="Africa/Accra (GMT - UTC+0)">Africa/Accra (GMT - UTC+0)</option>
                          <option value="America/New_York (EST - UTC-5)">America/New_York (EST - UTC-5)</option>
                          <option value="Europe/London (BST - UTC+1)">Europe/London (BST - UTC+1)</option>
                        </select>
                      </div>
                    </div>

                    {/* Dynamic Scheduled Banner */}
                    <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center gap-2.5 text-xs text-blue-200">
                      <Bell className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>
                        <strong>Upcoming:</strong> {uploadTitle || (isAudioUpload ? 'Audio' : 'Video')} — {publishScheduledDate} at {publishScheduledTime} ({publishScheduledTimezone})
                      </span>
                    </div>

                    <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={publishNotifyFollowers}
                        onChange={(e) => setPublishNotifyFollowers(e.target.checked)}
                        className="rounded border-slate-700 text-blue-500 focus:ring-blue-400"
                      />
                      <span>Alert and notify {ministryName}'s followers 1 hour before premiere countdown starts</span>
                    </label>
                  </motion.div>
                )}

                {/* Final Summary Card */}
                <div className="p-4 rounded-2xl bg-[#0f0f0f] border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {uploadThumbnail ? (
                      <img
                        src={uploadThumbnail}
                        alt={isAudioUpload ? 'Selected audio cover art' : 'Selected video thumbnail'}
                        referrerPolicy="no-referrer"
                        className={`${isAudioUpload ? 'w-16 h-16' : 'w-16 h-11'} rounded-lg object-cover ring-1 ring-slate-700 shrink-0`}
                      />
                    ) : (
                      <div className={`${isAudioUpload ? 'w-16 h-16' : 'w-16 h-11'} rounded-lg bg-slate-800 text-slate-500 ring-1 ring-slate-700 shrink-0 flex items-center justify-center`}>
                        <ImageIcon className="w-5 h-5" />
                      </div>
                    )}
                    <div>
                      <h4 className="text-xs font-bold text-white line-clamp-1">{uploadTitle}</h4>
                      <p className="text-[11px] text-slate-400">{uploadSpeaker} • {uploadMinistry}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] font-mono text-amber-300">{uploadScripture}</span>
                        <span className="text-[10px] text-slate-400">• {videoVisibility.toUpperCase()}</span>
                      </div>
                    </div>
                  </div>

                  <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-800 text-slate-300">
                    {publishActionOption === 'publish_now'
                      ? isAudioUpload ? 'Published Audio' : 'Published Video'
                      : publishActionOption === 'schedule'
                        ? isAudioUpload ? 'Scheduled Release' : 'Scheduled Premiere'
                        : 'Studio Draft'}
                  </span>
                </div>

                {/* Final Navigation & Action Bar */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setUploadStep('visibility')}
                    className="px-5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Visibility</span>
                  </button>

                  <button
                    type="submit"
                    className={`px-8 py-3 rounded-full font-black text-xs sm:text-sm flex items-center gap-2 shadow-xl transition cursor-pointer ${
                      publishActionOption === 'publish_now'
                        ? 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-amber-500/20'
                        : publishActionOption === 'schedule'
                        ? 'bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white shadow-blue-600/20'
                        : 'bg-gradient-to-r from-slate-700 to-slate-800 hover:from-slate-600 hover:to-slate-700 text-white shadow-slate-700/20'
                    }`}
                  >
                    {publishActionOption === 'publish_now' && (
                      <>
                        <UploadCloud className="w-4 h-4" />
                        <span>Publish {isAudioUpload ? 'Audio' : 'Video'} to {ministryName}</span>
                      </>
                    )}
                    {publishActionOption === 'schedule' && (
                      <>
                        <Calendar className="w-4 h-4" />
                        <span>{isAudioUpload ? 'Schedule Audio Release' : 'Schedule Premiere'} for {ministryName}</span>
                      </>
                    )}
                    {publishActionOption === 'save_draft' && (
                      <>
                        <Save className="w-4 h-4" />
                        <span>Save Draft to Creator Studio</span>
                      </>
                    )}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

              </form>
            </motion.div>
          )}

        </motion.div>
      )}

      {/* 🔴 FLOW 2: GO LIVE BROADCAST FORM (PROFESSIONAL RTMP/RTMPS ARCHITECTURE) */}
      {!isSubmitted && studioAction === 'live' && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {renderLivePublishError()}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button type="button" onClick={() => setLiveMode('quick')} className={`rounded-3xl border p-5 text-left transition ${liveMode === 'quick' ? 'border-sky-400 bg-sky-500/10 ring-2 ring-sky-400/20' : 'border-slate-800 bg-[#181818] hover:border-slate-700'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-300 flex items-center justify-center"><Video className="w-5 h-5" /></div>
                <div><h2 className="text-sm font-black text-white">Quick Live</h2><p className="text-[11px] text-slate-400">Use this device camera and microphone</p></div>
              </div>
            </button>
            <button type="button" onClick={() => { setLiveMode('studio'); setLiveSetupStep('setup'); }} className={`rounded-3xl border p-5 text-left transition ${liveMode === 'studio' ? 'border-red-400 bg-red-500/10 ring-2 ring-red-400/20' : 'border-slate-800 bg-[#181818] hover:border-slate-700'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-500/15 text-red-300 flex items-center justify-center"><Radio className="w-5 h-5" /></div>
                <div><h2 className="text-sm font-black text-white">Studio Live</h2><p className="text-[11px] text-slate-400">Connect OBS, vMix, or a hardware encoder</p></div>
              </div>
            </button>
          </div>

          {liveMode === 'quick' && (
            <form onSubmit={handleStartQuickLive} className="bg-[#181818] border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
                <div><h2 className="text-xl sm:text-2xl font-black text-white">START QUICK LIVE</h2><p className="text-xs sm:text-sm text-slate-400 mt-1">Stream directly from your phone or computer with no encoder setup.</p></div>
                <span className="px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/20 text-[10px] font-bold text-sky-300">WEBRTC</span>
              </div>
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,360px)] rounded-3xl border border-sky-500/20 bg-sky-950/10 p-4 sm:p-5">
                <div className="flex flex-col justify-center gap-3">
                  <h3 className="text-sm font-black text-white">Camera and microphone</h3>
                  <p className="text-xs leading-relaxed text-slate-400">Allow browser access, check your framing, then start your live session.</p>
                  <button type="button" onClick={startCameraPreview} className="w-fit inline-flex items-center gap-2 rounded-full bg-sky-500 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-sky-400 transition"><Video className="w-4 h-4" />{cameraPreviewStream ? 'Restart camera preview' : 'Enable camera and mic'}</button>
                  {cameraPreviewStream && <span className="text-[11px] font-bold text-emerald-300">Camera and microphone ready</span>}
                  {cameraPreviewError && <p className="text-xs font-bold text-rose-300">{cameraPreviewError}</p>}
                </div>
                <div className="relative aspect-video overflow-hidden rounded-2xl border border-slate-700 bg-slate-950">{cameraPreviewStream ? <video ref={cameraPreviewRef} autoPlay muted playsInline className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center px-5 text-center text-xs font-bold text-slate-500">Your camera preview will appear here</div>}</div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2"><label className="block text-xs font-bold text-slate-200 mb-1.5">Live title <span className="text-red-400">*</span></label><input required value={liveTitle} onChange={(e) => setLiveTitle(e.target.value)} placeholder="Prayer, worship, or service title" maxLength={100} className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-sky-400 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none" /></div>
                <div><label className="block text-xs font-bold text-slate-200 mb-1.5">Category</label><select value={liveCategory || 'Live Worship'} onChange={(e) => setLiveCategory(e.target.value)} className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-sky-400 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none"><option>Live Worship</option><option>Prayer & Intercession</option><option>Bible Study</option><option>Sunday Service</option><option>Christian Living</option></select></div>
                <div><label className="block text-xs font-bold text-slate-200 mb-1.5">Speaker / host</label><input value={liveSpeaker} onChange={(e) => setLiveSpeaker(e.target.value)} className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-sky-400 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none" /></div>
              </div>
              {renderLivePublishError()}
              <div className="flex items-center justify-between pt-2 border-t border-slate-800"><button type="button" onClick={() => setStudioAction('choose')} className="px-5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition">Cancel</button><button type="submit" disabled={isPublishingLive} className="px-7 py-3.5 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-xl shadow-sky-500/20 transition disabled:opacity-60"><Radio className="w-4 h-4" /><span>{isPublishingLive ? 'Publishing live...' : cameraPreviewStream ? 'Start Quick Live' : 'Enable Camera to Continue'}</span><ArrowRight className="w-4 h-4" /></button></div>
            </form>
          )}

          {liveMode === 'studio' && (
          <>
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <button
              onClick={() => {
                if (liveSetupStep === 'credentials') {
                  setLiveSetupStep('setup');
                } else {
                  setStudioAction('choose');
                }
              }}
              className="text-xs font-bold text-slate-400 hover:text-white flex items-center gap-1.5 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{liveSetupStep === 'credentials' ? 'Back to Broadcast Details' : 'Back to Creator Options'}</span>
            </button>
            <span className="px-2.5 py-1 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 text-[10px] font-bold uppercase flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
              {liveSetupStep === 'setup' ? 'Live Broadcast Setup' : 'Gospread Studio Connection'}
            </span>
          </div>

          {/* ═══════════════════════════════════════════════════════════════
              VIEW A: START A LIVE BROADCAST (METADATA & BROADCAST TYPE)
             ═══════════════════════════════════════════════════════════════ */}
          {liveSetupStep === 'setup' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <form onSubmit={handleStartLiveSetup} className="bg-[#181818] border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-7">
                
                {/* Header Title */}
                <div className="border-b border-slate-800/80 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
                      <span className="w-3.5 h-3.5 rounded-full bg-red-500 animate-pulse inline-block" />
                      START A LIVE BROADCAST
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-1">
                      Configure your gospel service broadcast and preview your camera here. Gospread receives the live feed and manages the viewer experience in-app.
                    </p>
                  </div>
                  <div className="px-3 py-1.5 rounded-2xl bg-slate-900 border border-slate-800 text-[11px] text-amber-300 font-bold self-start sm:self-auto flex items-center gap-1.5">
                    <RadioTower className="w-3.5 h-3.5 text-red-400" />
                    <span>{ministryName}</span>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,360px)] rounded-3xl border border-sky-500/20 bg-sky-950/10 p-4 sm:p-5">
                  <div className="flex flex-col justify-center gap-3">
                    <div className="flex items-center gap-2 text-sky-300">
                      <Video className="h-5 w-5" />
                      <h3 className="text-sm font-black text-white">Phone camera preview</h3>
                    </div>
                    <p className="max-w-xl text-xs leading-relaxed text-slate-400">
                      Check your camera and microphone before connecting your encoder. Your broadcast is managed from Gospread's Live Control Room.
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={startCameraPreview}
                        className="inline-flex items-center gap-2 rounded-full bg-sky-500 px-4 py-2.5 text-xs font-black text-slate-950 transition hover:bg-sky-400"
                      >
                        <Video className="h-4 w-4" />
                        {cameraPreviewStream ? 'Restart camera preview' : 'Enable camera preview'}
                      </button>
                      {cameraPreviewStream && <span className="text-[11px] font-bold text-emerald-300">Camera and microphone ready</span>}
                    </div>
                    {cameraPreviewError && <p className="text-xs font-bold text-rose-300">{cameraPreviewError}</p>}
                  </div>
                  <div className="relative aspect-video overflow-hidden rounded-2xl border border-slate-700 bg-slate-950">
                    {cameraPreviewStream ? (
                      <video ref={cameraPreviewRef} autoPlay muted playsInline className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center px-5 text-center text-xs font-bold text-slate-500">Your camera preview will appear here</div>
                    )}
                  </div>
                </div>

                {/* 1. What are you broadcasting? (Radio Options) */}
                <div className="space-y-3">
                  <label className="block text-xs sm:text-sm font-black text-white uppercase tracking-wider">
                    What are you broadcasting? <span className="text-red-400">*</span>
                  </label>
                  
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    {(['Sunday Service', 'Bible Study', 'Prayer', 'Worship', 'Conference', 'Other'] as LiveBroadcastType[]).map((type) => {
                      const isSelected = broadcastType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => {
                            setBroadcastType(type);
                            // Auto-suggest category & title template
                            if (type === 'Sunday Service') {
                              setLiveCategory('Live Worship');
                              setLiveTitle('Sunday Morning Celebration & Prophetic Worship');
                            } else if (type === 'Bible Study') {
                              setLiveCategory('Bible Study');
                              setLiveTitle('Midweek Word & Discipleship Encounter');
                            } else if (type === 'Prayer') {
                              setLiveCategory('Prayer & Intercession');
                              setLiveTitle('Global Prayer Altar & Midnight Intercession');
                            } else if (type === 'Worship') {
                              setLiveCategory('Live Worship');
                              setLiveTitle('Evening Atmosphere of Anointed Worship');
                            } else if (type === 'Conference') {
                              setLiveCategory('Christian Living');
                              setLiveTitle('Kingdom Awakening Annual Conference');
                            }
                          }}
                          className={`p-3.5 rounded-2xl border text-left transition relative flex flex-col items-start justify-between cursor-pointer ${
                            isSelected
                              ? 'border-red-500 bg-red-500/10 text-white ring-2 ring-red-500/30'
                              : 'border-slate-800 bg-[#121212] text-slate-300 hover:border-slate-700 hover:bg-[#161616]'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full mb-2">
                            <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              isSelected ? 'border-red-500 bg-red-500' : 'border-slate-600'
                            }`}>
                              {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </div>
                            <span className="text-[10px] text-slate-500 font-mono">
                              {type === 'Sunday Service' ? '⛪' :
                               type === 'Bible Study' ? '📖' :
                               type === 'Prayer' ? '🔥' :
                               type === 'Worship' ? '🕊️' :
                               type === 'Conference' ? '🌍' : '🎙️'}
                            </span>
                          </div>
                          <span className="text-xs font-bold leading-tight">
                            {type}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Title Field */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs sm:text-sm font-bold text-slate-200">
                      Title <span className="text-red-400">*</span>
                    </label>
                    <span className="text-[10px] text-slate-400">{liveTitle.length}/100</span>
                  </div>
                  <input
                    type="text"
                    required
                    value={liveTitle}
                    onChange={(e) => setLiveTitle(e.target.value)}
                    placeholder="e.g. Sunday Morning Celebration Service & Prophetic Worship"
                    maxLength={100}
                    className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-red-500 focus:ring-1 focus:ring-red-500 rounded-2xl px-4 py-3 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none transition shadow-inner"
                  />
                </div>

                {/* 3. Description Field */}
                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-bold text-slate-200">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={liveDescription}
                    onChange={(e) => setLiveDescription(e.target.value)}
                    placeholder="Tell your church members and worldwide audience what to expect from today's live service..."
                    className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-red-500 focus:ring-1 focus:ring-red-500 rounded-2xl px-4 py-3 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none transition resize-none shadow-inner"
                  />
                </div>

                {/* 4. Category Dropdown & Preacher/Host */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-slate-200 mb-1.5">
                      Category <span className="text-red-400">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={liveCategory}
                        onChange={(e) => setLiveCategory(e.target.value)}
                        className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-red-500 rounded-2xl px-4 py-3 text-xs sm:text-sm text-white focus:outline-none appearance-none cursor-pointer pr-10"
                      >
                        <option value="Live Worship">Live Worship</option>
                        <option value="Sunday Service">Sunday Service</option>
                        <option value="Bible Study">Bible Study</option>
                        <option value="Prayer & Intercession">Prayer & Intercession</option>
                        <option value="Christian Living">Christian Living & Conference</option>
                        <option value="Gospel Music">Gospel Music Concert</option>
                        <option value="Youth & Ministry">Youth & Young Adults</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-slate-200 mb-1.5">
                      Preacher / Service Host
                    </label>
                    <input
                      type="text"
                      value={liveSpeaker}
                      onChange={(e) => setLiveSpeaker(e.target.value)}
                      placeholder="Senior Pastor John"
                      className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-red-500 rounded-2xl px-4 py-3 text-xs sm:text-sm text-white focus:outline-none shadow-inner"
                    />
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-slate-200 mb-1.5">
                      Scripture Anchor
                    </label>
                    <input
                      type="text"
                      value={liveScripture}
                      onChange={(e) => setLiveScripture(e.target.value)}
                      placeholder="Isaiah 40:29-31"
                      className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-red-500 rounded-2xl px-4 py-3 text-xs sm:text-sm text-amber-300 font-bold focus:outline-none shadow-inner"
                    />
                  </div>
                </div>

                {/* Interactive Live Add-ons */}
                <div className="p-4 rounded-2xl bg-[#121212] border border-slate-800/80 space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Interactive Live Broadcast Features
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enableLiveChat}
                        onChange={(e) => setEnableLiveChat(e.target.checked)}
                        className="rounded text-red-600 focus:ring-red-500"
                      />
                      <span>💬 Live Chat & Amen Reactions</span>
                    </label>

                    <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enablePrayerAltar}
                        onChange={(e) => setEnablePrayerAltar(e.target.checked)}
                        className="rounded text-red-600 focus:ring-red-500"
                      />
                      <span>🔥 Live Prayer Altar Wall</span>
                    </label>

                    <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enableGivingOverlay}
                        onChange={(e) => setEnableGivingOverlay(e.target.checked)}
                        className="rounded text-red-600 focus:ring-red-500"
                      />
                      <span>💳 Tithes & Giving Banner</span>
                    </label>
                  </div>
                </div>

                {/* Primary Action Button: [ Start Live Setup ] */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setStudioAction('choose')}
                    className="px-5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isGeneratingCredentials}
                    className="px-8 py-3.5 rounded-full bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-black text-xs sm:text-sm flex items-center gap-2.5 shadow-xl shadow-red-600/30 transition cursor-pointer"
                  >
                    {isGeneratingCredentials ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Opening camera...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        <span>Start Video Preview</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>

              </form>
            </motion.div>
          )}

          {/* ═══════════════════════════════════════════════════════════════
              VIEW B: VIDEO BROADCAST PREVIEW
             ═══════════════════════════════════════════════════════════════ */}
          {liveSetupStep === 'credentials' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-6"
            >
              {livePublishError && <p role="alert" className="text-sm font-semibold text-rose-300">{livePublishError}</p>}
              <div className="bg-[#181818] border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-7">
                
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <div className="w-3 h-3 rounded-full bg-red-500 animate-ping" />
                      <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight uppercase">
                        VIDEO BROADCAST PREVIEW
                      </h2>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400">
                      Your camera preview and broadcast controls stay in Gospread. Connect your encoder below, then open the Gospread Live Control Room.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-mono font-bold flex items-center gap-1.5">
                      <Wifi className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
                      <span>Gospread ingest ready</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setLiveSetupStep('setup')}
                      className="px-3 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 transition cursor-pointer"
                    >
                      Edit Info
                    </button>
                  </div>
                </div>

                {/* Summary Info Banner */}
                <div className="p-4 rounded-2xl bg-[#121212] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-amber-400">[{broadcastType}]</span>
                      <h3 className="text-sm font-black text-white">{liveTitle}</h3>
                    </div>
                    <p className="text-xs text-slate-400">
                      {liveSpeaker || ownerName} • {ministryName} • {liveCategory}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-black/60 text-slate-400 text-[11px] font-mono border border-slate-800">
                      1080p60 • RTMPS
                    </span>
                  </div>
                </div>

                {/* 🔑 THE CORE ARCHITECTURE: GOSPREAD PROVISIONED RTMP CREDENTIALS */}
                <div className="space-y-5 p-5 sm:p-6 rounded-3xl bg-[#0f0f0f] border-2 border-red-500/30 shadow-2xl">
                  
                  {/* 1. Server URL */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                        <Radio className="w-4 h-4 text-red-400" />
                        Server (RTMPS URL)
                      </label>
                      <span className="text-[11px] text-slate-500">Cloudflare Stream / Gospread Edge</span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="flex-1 bg-[#161616] border border-slate-700 rounded-2xl px-4 py-3 text-xs sm:text-sm font-mono text-amber-300 select-all overflow-x-auto shadow-inner">
                        {rtmpServerUrl}
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyServerUrl}
                        className={`px-5 py-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shrink-0 ${
                          copiedServer
                            ? 'bg-emerald-500 text-slate-950 font-black shadow-lg shadow-emerald-500/20'
                            : 'bg-slate-800 hover:bg-slate-700 text-white'
                        }`}
                      >
                        {copiedServer ? (
                          <>
                            <Check className="w-4 h-4 stroke-[3]" />
                            <span>Server Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>Copy Server</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* 2. Stream Key */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                        <Key className="w-4 h-4 text-amber-400" />
                        Stream Key
                      </label>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setShowStreamKey(!showStreamKey)}
                          className="text-xs text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1.5 transition cursor-pointer"
                        >
                          {showStreamKey ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hide Key</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>👁 Show Key</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="flex-1 bg-[#161616] border border-slate-700 rounded-2xl px-4 py-3 text-xs sm:text-sm font-mono text-slate-200 select-all overflow-x-auto shadow-inner tracking-wider">
                        {showStreamKey ? liveStreamKey : '••••••••••••••••••••••••••••••••••••••••'}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCopyLiveStreamKey}
                          className={`flex-1 sm:flex-none px-5 py-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shrink-0 ${
                            copiedStreamKey
                              ? 'bg-amber-400 text-slate-950 font-black shadow-lg shadow-amber-400/20'
                              : 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold'
                          }`}
                        >
                          {copiedStreamKey ? (
                            <>
                              <Check className="w-4 h-4 stroke-[3]" />
                              <span>Key Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              <span>Copy Stream Key</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                </div>

                {/* 📡 BROADCAST SOFTWARE INTEGRATION GUIDE (OBS, STREAMLABS, VMIX, WIRECAST) */}
                <div className="p-5 rounded-3xl bg-[#121212] border border-slate-800 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                        <Cpu className="w-4 h-4 text-amber-400" />
                        Connect Your Streaming Software
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Put the Gospread server and stream key into your favorite broadcast software:
                      </p>
                    </div>

                    {/* Software Selector Tabs */}
                    <div className="flex items-center gap-1 p-1 bg-black/50 rounded-xl border border-slate-800 self-start sm:self-auto overflow-x-auto">
                      {(['obs', 'streamlabs', 'vmix', 'wirecast', 'hardware'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setActiveEncoderTab(tab)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold uppercase transition cursor-pointer ${
                            activeEncoderTab === tab
                              ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {tab === 'obs' ? 'OBS Studio' :
                           tab === 'streamlabs' ? 'Streamlabs' :
                           tab === 'vmix' ? 'vMix' :
                           tab === 'wirecast' ? 'Wirecast' : 'Hardware (ATEM)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Tab Explanations */}
                  <div className="text-xs text-slate-300 bg-[#161616] border border-slate-800 rounded-2xl p-4 space-y-2">
                    {activeEncoderTab === 'obs' && (
                      <div>
                        <p className="font-bold text-amber-300">How to configure OBS Studio:</p>
                        <ol className="list-decimal list-inside space-y-1 text-slate-400 mt-1">
                          <li>Open OBS Studio and click <strong className="text-white">Settings</strong> &gt; <strong className="text-white">Stream</strong>.</li>
                          <li>Set Service to <strong className="text-white">Custom...</strong></li>
                          <li>Paste the Server: <code className="text-amber-300 font-mono text-[11px] bg-black/50 px-1 py-0.5 rounded">{rtmpServerUrl}</code></li>
                          <li>Paste the Stream Key: <code className="text-amber-300 font-mono text-[11px] bg-black/50 px-1 py-0.5 rounded">••••••••••••••</code></li>
                          <li>Click <strong className="text-white">Apply</strong> and hit <strong className="text-red-400 font-bold">Start Streaming</strong>!</li>
                        </ol>
                      </div>
                    )}

                    {activeEncoderTab === 'streamlabs' && (
                      <div>
                        <p className="font-bold text-amber-300">How to configure Streamlabs Desktop:</p>
                        <ol className="list-decimal list-inside space-y-1 text-slate-400 mt-1">
                          <li>Open Streamlabs &gt; Settings gear &gt; <strong className="text-white">Stream</strong>.</li>
                          <li>Choose <strong className="text-white">Custom Streaming Server</strong>.</li>
                          <li>Paste URL and Stream Key, then start broadcasting.</li>
                        </ol>
                      </div>
                    )}

                    {activeEncoderTab === 'vmix' && (
                      <div>
                        <p className="font-bold text-amber-300">How to configure vMix Live Production:</p>
                        <ol className="list-decimal list-inside space-y-1 text-slate-400 mt-1">
                          <li>Click the gear icon next to <strong className="text-white">Stream</strong> at the bottom of vMix.</li>
                          <li>Select <strong className="text-white">Custom RTMP Server</strong> as the destination.</li>
                          <li>Paste the Gospread RTMPS URL into URL and your Key into Stream Key.</li>
                        </ol>
                      </div>
                    )}

                    {activeEncoderTab === 'wirecast' && (
                      <div>
                        <p className="font-bold text-amber-300">How to configure Telestream Wirecast:</p>
                        <ol className="list-decimal list-inside space-y-1 text-slate-400 mt-1">
                          <li>Go to <strong className="text-white">Output</strong> &gt; <strong className="text-white">Output Settings</strong>.</li>
                          <li>Select <strong className="text-white">RTMP Server</strong> and enter Gospread address & stream key.</li>
                        </ol>
                      </div>
                    )}

                    {activeEncoderTab === 'hardware' && (
                      <div>
                        <p className="font-bold text-amber-300">How to configure Hardware Encoders (Blackmagic ATEM Mini Pro, LiveU, Teradek, Kiloview):</p>
                        <ol className="list-decimal list-inside space-y-1 text-slate-400 mt-1">
                          <li>In your encoder web dashboard or ATEM software control, add a custom RTMP streaming profile.</li>
                          <li>Provide the Gospread RTMPS endpoint and stream key with 1080p (4500-6000 kbps) profile.</li>
                        </ol>
                      </div>
                    )}
                  </div>
                </div>

                {/* Final Launch Broadcast Bar */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-slate-800/80">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span>Start your encoder, then manage the broadcast entirely in Gospread.</span>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setLiveSetupStep('setup')}
                      className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                    >
                      Back
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleGoLiveSubmit()}
                      disabled={isPublishingLive}
                      className="flex-1 sm:flex-none px-8 py-3.5 rounded-full bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-xl shadow-red-600/30 transition cursor-pointer disabled:opacity-60"
                    >
                      <RadioTower className="w-4 h-4" />
                      <span>{isPublishingLive ? 'Publishing live...' : 'Open Gospread Control Room'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

              </div>
            </motion.div>
          )}

          </>
          )}
        </motion.div>
      )}

      {/* 📅 FLOW 3: SCHEDULE BROADCAST / PREMIERE FORM */}
      {!isSubmitted && studioAction === 'schedule' && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Sub-header Navigation */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <button
              onClick={() => {
                setStudioAction('choose');
                setStudioNavTab('schedule_hub');
              }}
              className="text-xs font-bold text-slate-400 hover:text-white flex items-center gap-1.5 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Creator Options</span>
            </button>
            <span className="px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[10px] font-bold uppercase flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Schedule Upcoming Broadcast
            </span>
          </div>

          <form onSubmit={handleScheduleSubmit} className="space-y-6">
            {scheduleSubmitError && (
              <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-3 text-xs font-semibold text-rose-200">
                {scheduleSubmitError}
              </p>
            )}
            <div className="bg-[#181818] border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-blue-400" />
                    Schedule Details
                  </h3>
                  <p className="mt-1 text-[11px] text-slate-400">Choose what will take place and add the essentials.</p>
                </div>
                <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-slate-400">
                  {editingScheduleId ? 'Editing' : 'New schedule'}
                </span>
              </div>

              <fieldset>
                <legend className="mb-2 text-xs font-bold text-slate-300">Scheduled format <span className="text-red-400">*</span></legend>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { value: 'video', label: 'Video', icon: Film, description: 'Recorded release' },
                    { value: 'video_stream', label: 'Video Stream', icon: Video, description: 'Live video' },
                    { value: 'audio_space', label: 'Audio Space', icon: Mic, description: 'Live conversation' },
                    { value: 'live_broadcast', label: 'Live Broadcast', icon: RadioTower, description: 'RTMP service' },
                    { value: 'prerecorded_premiere', label: 'Video Premiere', icon: Play, description: 'Scheduled playback' },
                    { value: 'prayer_summit', label: 'Prayer Summit', icon: Globe2, description: 'Global gathering' },
                  ].map(option => {
                    const OptionIcon = option.icon;
                    const isSelected = scheduleType === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setScheduleType(option.value as LiveStreamScheduleType)}
                        className={`min-h-20 rounded-2xl border p-3 text-left transition ${
                          isSelected
                            ? 'border-blue-400 bg-blue-500/15 ring-1 ring-blue-400/30'
                            : 'border-slate-800 bg-[#0f0f0f] hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <OptionIcon className={`h-4 w-4 ${isSelected ? 'text-blue-300' : 'text-slate-400'}`} />
                          {isSelected && <CheckCircle2 className="h-4 w-4 text-blue-300" />}
                        </div>
                        <span className="mt-2 block text-xs font-black text-white">{option.label}</span>
                        <span className="mt-0.5 block text-[10px] text-slate-400">{option.description}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300">Notice or post image</label>
                    <p className="mt-0.5 text-[10px] text-slate-500">Use as a memo, poster, service notice, or cover image.</p>
                  </div>
                  {scheduleThumbnailPreviewUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleThumbnailFile(null);
                        setScheduleThumbnailPreviewUrl('');
                      }}
                      className="text-[10px] font-bold text-rose-300 hover:text-rose-200"
                    >
                      Remove image
                    </button>
                  )}
                </div>
                <label className="block cursor-pointer overflow-hidden rounded-2xl border border-dashed border-slate-700 bg-[#0f0f0f] transition hover:border-blue-400/60">
                  {scheduleThumbnailPreviewUrl ? (
                    <div className="relative aspect-[16/7] min-h-36">
                      <img
                        src={scheduleThumbnailPreviewUrl}
                        alt="Schedule notice preview"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-3 right-3 rounded-lg bg-slate-950/85 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur">
                        Change image
                      </span>
                    </div>
                  ) : (
                    <div className="flex min-h-36 flex-col items-center justify-center gap-2 px-4 py-6 text-center">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-blue-500/30 bg-blue-500/10 text-blue-300">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-black text-white">Add a notice or poster</span>
                      <span className="text-[10px] text-slate-400">JPG, PNG, GIF, or WebP · Up to 5 MB</span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
                        setScheduleSubmitError('Choose a JPG, PNG, GIF, or WebP image.');
                        event.target.value = '';
                        return;
                      }
                      if (file.size > 5 * 1024 * 1024) {
                        setScheduleSubmitError('The schedule image must be no larger than 5 MB.');
                        event.target.value = '';
                        return;
                      }
                      setScheduleSubmitError(null);
                      setScheduleThumbnailFile(file);
                      const reader = new FileReader();
                      reader.onload = () => setScheduleThumbnailPreviewUrl(typeof reader.result === 'string' ? reader.result : '');
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Schedule title <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={220}
                  value={scheduleTitle}
                  onChange={(e) => setScheduleTitle(e.target.value)}
                  placeholder="e.g. Midweek Word & Power Encounter"
                  className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-blue-400 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                />
                <p className="mt-1 text-right text-[10px] text-slate-500">{scheduleTitle.length}/220</p>
              </div>

              {/* Speaker & Premiere Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Preacher / presenter / artiste <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={150}
                    value={scheduleSpeaker}
                    onChange={(e) => setScheduleSpeaker(e.target.value)}
                    className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-blue-400 rounded-2xl px-4 py-2.5 text-xs text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Foundational scripture</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={scheduleScripture}
                    onChange={(e) => setScheduleScripture(e.target.value)}
                    placeholder="e.g. Romans 8:28"
                    className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-blue-400 rounded-2xl px-4 py-2.5 text-xs text-amber-300 placeholder-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Date & Time Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Broadcast Date</label>
                  <input
                    type="date"
                    required
                    min={new Date().toISOString().split('T')[0]}
                    value={scheduleDate}
                    onChange={(e) => setScheduleDate(e.target.value)}
                    className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-blue-400 rounded-2xl px-4 py-2.5 text-xs text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Service Time</label>
                  <input
                    type="time"
                    required
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-blue-400 rounded-2xl px-4 py-2.5 text-xs text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Timezone</label>
                  <select
                    value={scheduleTimezone}
                    onChange={(e) => setScheduleTimezone(e.target.value)}
                    className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-blue-400 rounded-2xl px-4 py-2.5 text-xs text-white focus:outline-none"
                  >
                    <option value="Africa/Kampala">Kampala (EAT)</option>
                    <option value="Africa/Lagos">Lagos (WAT)</option>
                    <option value="Europe/London">London</option>
                    <option value="America/New_York">New York</option>
                    <option value="America/Los_Angeles">Los Angeles</option>
                  </select>
                </div>
              </div>

              {/* Outline */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-300">Service outline / description</label>
                  <span className="text-[10px] text-slate-500">{scheduleDescription.length}/2000</span>
                </div>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={scheduleDescription}
                  onChange={(e) => setScheduleDescription(e.target.value)}
                  placeholder="Add context for viewers, an agenda, or what they can expect..."
                  className="w-full bg-[#0f0f0f] border border-slate-700 focus:border-blue-400 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none resize-none"
                />
              </div>

              <div className="grid gap-3 rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
                {scheduleThumbnailPreviewUrl && (
                  <img
                    src={scheduleThumbnailPreviewUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-20 w-full rounded-xl object-cover sm:col-span-2"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wider text-blue-300">Schedule preview</p>
                  <p className="mt-1 truncate text-sm font-black text-white">{scheduleTitle.trim() || 'Untitled schedule'}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {scheduleSpeaker.trim() || 'Presenter not set'} · {scheduleDate || 'Date not set'} at {scheduleTime || '--:--'} · {scheduleTimezone}
                  </p>
                  {scheduleScripture.trim() && (
                    <p className="mt-1 text-[11px] font-semibold text-amber-300">{scheduleScripture.trim()}</p>
                  )}
                </div>
                <span className="w-fit rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-[10px] font-bold text-blue-200">
                  {scheduleType.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase())}
                </span>
              </div>

              <p className="flex items-start gap-2 pt-1 text-[11px] leading-relaxed text-slate-500">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>Saving adds this to Creator Studio. You will still start the broadcast manually; automatic follower notifications are not available yet.</span>
              </p>
            </div>

            {/* Submit Bar */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setStudioAction('choose');
                  setStudioNavTab('schedule_hub');
                }}
                className="px-4 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmittingSchedule}
                className="px-6 py-3 rounded-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white font-black text-xs flex items-center gap-2 shadow-xl shadow-blue-600/30 transition cursor-pointer"
              >
                <Calendar className="w-4 h-4" />
                <span>{isSubmittingSchedule ? 'Saving schedule…' : editingScheduleId ? 'Update Broadcast Schedule' : `Schedule Broadcast for ${ministryName}`}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </motion.div>
      )}

      {/* 🎉 POST-PUBLISH PORTAL DASHBOARD (AFTER SUCCESSFUL PUBLICATION) */}
      {isSubmitted && createdStream && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="space-y-6"
        >
          {/* Success Banner */}
          <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-emerald-950/60 border border-emerald-500/40 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 mx-auto flex items-center justify-center ring-4 ring-emerald-500/10">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                {studioAction === 'schedule'
                  ? editingScheduleId ? 'Broadcast schedule updated' : 'Broadcast scheduled'
                  : publishActionOption === 'save_draft'
                  ? 'Draft saved to Creator Studio'
                  : publishActionOption === 'schedule'
                    ? `${createdStream.mediaKind === 'audio' ? 'Audio' : 'Video'} scheduled for ${publishScheduledDate} at ${publishScheduledTime}`
                    : `${createdStream.mediaKind === 'audio' ? 'Audio' : 'Video'} published for ${ministryName}`}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                {studioAction === 'schedule'
                  ? 'The schedule is saved in Creator Studio. The broadcast must still be started manually; follower notifications are not available yet.'
                  : publishActionOption === 'save_draft'
                  ? `This ${createdStream.mediaKind === 'audio' ? 'audio' : 'video'} is saved as an unpublished draft.`
                  : publishActionOption === 'schedule'
                    ? `Gospread will publish it when the feed is requested after its scheduled time. Visibility: ${videoVisibility}.`
                    : `Publication completed. Visibility: ${videoVisibility}.`}
              </p>
            </div>
          </div>

          {/* Published Video Preview Card */}
          <div className="p-5 rounded-3xl bg-[#181818] border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <img 
                src={createdStream.thumbnail} 
                alt={createdStream.title}
                referrerPolicy="no-referrer"
                className="w-20 h-14 rounded-xl object-cover ring-1 ring-slate-700 shrink-0" 
              />
              <div>
                <h4 className="text-sm font-bold text-white line-clamp-1">{createdStream.title}</h4>
                <p className="text-xs text-slate-400 mt-0.5">{createdStream.speakerOrArtist} • {createdStream.churchOrMinistry}</p>
                <div className="flex items-center gap-2 mt-1">
                  {createdStream.bibleVerse && (
                    <span className="text-[10px] font-mono text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                      {createdStream.bibleVerse}
                    </span>
                  )}
                  <span className="text-[10px] text-emerald-400 font-bold">
                    {createdStream.viewsText}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={handleFinishAndWatch}
              className="px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-red-600/20 transition shrink-0 cursor-pointer"
            >
              {studioAction !== 'schedule' && publishActionOption === 'publish_now' && videoVisibility === 'public'
                ? <Play className="w-4 h-4 fill-current" />
                : <ArrowLeft className="w-4 h-4" />}
              <span>
                {studioAction === 'schedule'
                  ? 'View scheduled content'
                  : publishActionOption === 'publish_now' && videoVisibility === 'public'
                  ? createdStream.mediaKind === 'audio' ? 'Listen in Audio Hub' : 'Watch on Feed'
                  : 'Back to Creator Studio'}
              </span>
            </button>
          </div>

          {/* Ministry Portal Navigation Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-800 pb-2 overflow-x-auto scrollbar-none">
            {[
              { id: 'overview', label: 'Studio Overview', icon: BarChart3 },
              { id: 'socials', label: 'Social Channels', icon: Globe },
              { id: 'payouts', label: 'Giving Accounts', icon: DollarSign },
              { id: 'campuses', label: 'Campus Locations', icon: Building2 },
              { id: 'broadcast', label: 'RTMP Stream Keys', icon: Video },
              { id: 'prayers', label: 'Prayer Wall', icon: Heart }
            ].map(tab => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActivePortalTab(tab.id as any)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition whitespace-nowrap ${
                    activePortalTab === tab.id 
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' 
                      : 'bg-slate-900/60 text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <TabIcon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: STUDIO OVERVIEW */}
          {activePortalTab === 'overview' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-[#181818] border border-slate-800 space-y-1">
                <span className="text-[11px] font-bold text-slate-400">Total Viewers Reached</span>
                <p className="text-xl font-black text-white">24,850</p>
                <span className="text-[10px] text-emerald-400">+18% this month</span>
              </div>
              <div className="p-4 rounded-2xl bg-[#181818] border border-slate-800 space-y-1">
                <span className="text-[11px] font-bold text-slate-400">Prayer Requests Prayed</span>
                <p className="text-xl font-black text-white">412</p>
                <span className="text-[10px] text-amber-300">Active intercession altar</span>
              </div>
              <div className="p-4 rounded-2xl bg-[#181818] border border-slate-800 space-y-1">
                <span className="text-[11px] font-bold text-slate-400">Active Payout Channels</span>
                <p className="text-xl font-black text-white">{payoutAccounts.length} Accounts</p>
                <span className="text-[10px] text-emerald-400">Mobile Money & Bank Wires</span>
              </div>
            </div>
          )}

          {/* TAB 2: SOCIAL CHANNELS */}
          {activePortalTab === 'socials' && (
            <div className="bg-[#181818] border border-slate-800 rounded-3xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-amber-400" />
                Verified Social Links for {ministryName}
              </h3>
              <div className="space-y-2">
                {socialRows.map(s => (
                  <div key={s.id} className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between text-xs">
                    <span className="font-bold text-white">{s.name}</span>
                    <span className="font-mono text-amber-400">@{s.username}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: GIVING PAYOUTS */}
          {activePortalTab === 'payouts' && (
            <div className="bg-[#181818] border border-slate-800 rounded-3xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                Active Giving & Seed Payout Destinations ({payoutAccounts.length})
              </h3>
              <div className="space-y-3">
                {payoutAccounts.map(acc => (
                  <div key={acc.id} className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{acc.label}</span>
                        {acc.isPrimary && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[9px] font-bold">PRIMARY</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{acc.type} • {acc.currency} • {acc.bankOrProvider}</p>
                    </div>
                    <span className="text-xs text-emerald-400 font-mono font-bold">Ready</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: CHURCH CAMPUSES */}
          {activePortalTab === 'campuses' && (
            <div className="bg-[#181818] border border-slate-800 rounded-3xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-amber-400" />
                Church Campuses & Worship Sanctuaries ({churchCampuses.length})
              </h3>
              <div className="space-y-3">
                {churchCampuses.map(camp => (
                  <div key={camp.id} className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{camp.campusName}</span>
                        {camp.isMain && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[9px] font-bold">MAIN SANCTUARY</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{camp.address}, {camp.city}, {camp.country}</p>
                    </div>
                    <a
                      href={camp.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Google Maps</span>
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: BROADCAST RTMP KEYS */}
          {activePortalTab === 'broadcast' && (
            <div className="p-6 rounded-3xl bg-[#181818] border border-slate-800 space-y-6">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Video className="w-4 h-4 text-red-400" />
                  Live Broadcasting Credentials & OBS Setup for {ministryName}
                </h3>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">RTMP Server Ingest URL</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value="rtmp://live.gospread.org/app/"
                      className="w-full bg-[#0f0f0f] border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono text-amber-400 focus:outline-none"
                    />
                    <button 
                      onClick={handleCopyStreamKey}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 rounded-xl flex items-center gap-1.5 shrink-0"
                    >
                      {copiedKey ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Secret Stream Key</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={`live_${ministryName.toLowerCase().replace(/[^a-z0-9]/g, '')}_${Date.now()}`}
                      className="w-full bg-[#0f0f0f] border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-300 focus:outline-none"
                    />
                    <button 
                      onClick={handleCopyStreamKey}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 rounded-xl flex items-center gap-1.5 shrink-0"
                    >
                      <Key className="w-4 h-4 text-amber-400" />
                      <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: PRAYER WALL */}
          {activePortalTab === 'prayers' && (
            <div className="p-6 rounded-3xl bg-[#181818] border border-slate-800 space-y-6">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Heart className="w-4 h-4 text-red-500" />
                {ministryName} Prayer Altar Wall
              </h3>

              {/* Add Prayer Input */}
              <form onSubmit={handleAddInternalPrayer} className="flex gap-2">
                <input
                  type="text"
                  value={newPrayerInput}
                  onChange={(e) => setNewPrayerInput(e.target.value)}
                  placeholder="Record an offline prayer request for the pastoral altar..."
                  className="flex-1 bg-[#0f0f0f] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1.5 transition shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Altar Request</span>
                </button>
              </form>

              {/* Prayer Requests List */}
              <div className="space-y-3">
                {prayerRequests.map((prayer) => (
                  <div key={prayer.id} className="p-4 rounded-2xl bg-[#0f0f0f] border border-slate-800 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{prayer.name}</span>
                        <span className="text-[10px] text-slate-500">• {prayer.time}</span>
                        <span className={`px-2 py-0.2 text-[9px] font-bold rounded-full ${
                          prayer.status === 'Prayed' 
                            ? 'bg-emerald-500/20 text-emerald-400' 
                            : 'bg-amber-500/20 text-amber-400'
                        }`}>
                          {prayer.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">{prayer.request}</p>
                    </div>

                    <button
                      onClick={() => handlePrayForRequest(prayer.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shrink-0 ${
                        prayer.status === 'Prayed'
                          ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-red-600 hover:bg-red-500 text-white'
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5 fill-current" />
                      <span>{prayer.status === 'Prayed' ? 'Prayed' : 'Pray Now'} ({prayer.prayedCount})</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Action Footer */}
          <div className="flex items-center justify-between border-t border-slate-800 pt-4">
            <button
              onClick={() => { 
                setIsSubmitted(false); 
                setCreatedStream(null); 
                setStudioAction('choose'); 
                setUploadStep('select');
              }}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
            >
              Back to Studio Actions
            </button>

            <button
              onClick={handleFinishAndWatch}
              className="px-6 py-2.5 rounded-full bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-red-600/20 transition cursor-pointer"
            >
              <span>{studioAction === 'schedule' ? 'Open scheduled content' : 'Watch on Video Player'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}

      {/* 🔴 VOD RECORDING PUBLISH MODAL */}
      {activeVODModalData && (
        <LiveRecordingVODModal
          currentUser={currentUser}
          recordedData={activeVODModalData}
          onPublishVOD={handlePublishRecordedVOD}
          onSaveDraft={handleSaveVODDraft}
          onClose={() => setActiveVODModalData(null)}
        />
      )}

    </div>
  );
}