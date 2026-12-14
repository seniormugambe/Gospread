import React, { useState, useEffect } from 'react';
import {
  Play,
  Pause,
  Radio,
  Music,
  Plus,
  Check,
  Search,
  Sparkles,
  Volume2,
  DollarSign,
  Clock,
  BookOpen,
  Headphones,
  TrendingUp,
  Star,
  Download,
  Share2,
  Bookmark,
  Layers,
  Loader2,
  Waves,
  X,
  MicOff,
  Mic
} from 'lucide-react';
import { motion } from 'motion/react';
import { AudioTrack } from '../data/gospelData';
import { djangoApi } from '../services/djangoApi';
import { GivingTarget } from './GivingModal';
import { ActiveAudioSpace } from './AudioSpaceStudio';
import { Room, RoomEvent, RemoteParticipant, RemoteTrack, Track, ParticipantEvent } from 'livekit-client';
import AudioSpaceRoomTools from './AudioSpaceRoomTools';
import { buildShareUrl } from '../lib/invites';

interface AudioPodcastHubProps {
  currentTrack?: AudioTrack | null;
  isPlaying: boolean;
  onPlayTrack: (track: AudioTrack) => void;
  onAddToQueue: (track: AudioTrack) => void;
  queuedTrackIds: string[];
  isLoggedIn: boolean;
  onRequireAuth: () => void;
  onOpenGivingModal: (target: GivingTarget) => void;
  onOpenChannelProfile?: (channelName: string) => void;
  activeAudioSpace?: ActiveAudioSpace | null;
  isCurrentUserHost?: boolean;
  onManageAudioSpace?: () => void;
  onJoinAudioSpace?: () => void;
  autoJoinAudioSpace?: boolean;
  onAutoJoinHandled?: () => void;
}

export default function AudioPodcastHub({
  currentTrack,
  isPlaying,
  onPlayTrack,
  onAddToQueue,
  queuedTrackIds,
  isLoggedIn,
  onRequireAuth,
  onOpenGivingModal,
  onOpenChannelProfile,
  activeAudioSpace,
  isCurrentUserHost = false,
  onManageAudioSpace,
  onJoinAudioSpace,
  autoJoinAudioSpace = false,
  onAutoJoinHandled,
}: AudioPodcastHubProps) {
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [audioList, setAudioList] = useState<AudioTrack[]>([]);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioSource, setAudioSource] = useState<'library' | 'curated' | null>(null);
  const [downloadedIds, setDownloadedIds] = useState<string[]>([]);
  const [isJoiningAudioSpace, setIsJoiningAudioSpace] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [listenAnonymously, setListenAnonymously] = useState(false);
  const [audioSpaceError, setAudioSpaceError] = useState('');
  const [participantCount, setParticipantCount] = useState(0);
  const [localRole, setLocalRole] = useState<'host' | 'cohost' | 'speaker' | 'listener'>('listener');
  const [remoteParticipants, setRemoteParticipants] = useState<{ identity: string; name: string; isSpeaking: boolean }[]>([]);
  const [isLocalSpeaking, setIsLocalSpeaking] = useState(false);
  const listenerRoomRef = React.useRef<Room | null>(null);
  const audioElementsRef = React.useRef<HTMLAudioElement[]>([]);
  const attachedTrackSidsRef = React.useRef(new Set<string>());
  const watchedParticipantsRef = React.useRef(new WeakSet<RemoteParticipant>());
  const hostIdentity = activeAudioSpace?.hostId
    ? `user-${activeAudioSpace.hostId}`
    : remoteParticipants.find(participant => participant.name === activeAudioSpace?.hostName)?.identity;
  const isHostSpeaking = Boolean(hostIdentity && remoteParticipants.some(
    participant => participant.identity === hostIdentity && participant.isSpeaking
  ));

  const subCategories = ['All', 'Podcast', '24/7 Gospel Radio', 'Audio Sermon', 'Devotional', 'Praise & Worship'];

  useEffect(() => () => {
    listenerRoomRef.current?.disconnect();
    listenerRoomRef.current = null;
    audioElementsRef.current.forEach(el => el.remove());
    audioElementsRef.current = [];
    attachedTrackSidsRef.current.clear();
  }, []);

  // Auto-join when navigated here via "Join conversation" from home/feed
  useEffect(() => {
    if (autoJoinAudioSpace && activeAudioSpace?.roomName) {
      onAutoJoinHandled?.();
      if (!isCurrentUserHost) setShowJoinModal(true);
    }
    // joinAudioSpace is stable (defined below) — intentionally omitting it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoJoinAudioSpace, activeAudioSpace?.roomName, isCurrentUserHost]);

  const [isConnectedToSpace, setIsConnectedToSpace] = useState(false);
  const [isAudioBlocked, setIsAudioBlocked] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);

  const syncParticipantCount = (room: Room) => {
    setParticipantCount(room.remoteParticipants.size + 1);
    setIsLocalSpeaking(room.localParticipant.isSpeaking);
    setRemoteParticipants(Array.from(room.remoteParticipants.values(), participant => ({
      identity: participant.identity,
      name: participant.name || participant.identity,
      isSpeaking: participant.isSpeaking,
    })));
  };

  const watchRemoteParticipant = (participant: RemoteParticipant) => {
    if (watchedParticipantsRef.current.has(participant)) return;
    watchedParticipantsRef.current.add(participant);
    participant.on(ParticipantEvent.IsSpeakingChanged, isSpeaking => {
      setRemoteParticipants(current => current.map(item =>
        item.identity === participant.identity ? { ...item, isSpeaking } : item
      ));
    });
  };

  const leaveAudioSpace = () => {
    // Disconnect any existing room and clean up attached audio elements
    if (listenerRoomRef.current) {
      listenerRoomRef.current.disconnect();
      listenerRoomRef.current = null;
    }
    audioElementsRef.current.forEach(el => el.remove());
    audioElementsRef.current = [];
    setIsConnectedToSpace(false);
    setParticipantCount(0);
    setIsLocalSpeaking(false);
    setRemoteParticipants([]);
    setLocalRole('listener');
    setShowJoinModal(false);
    setIsAudioBlocked(false);
    setIsReconnecting(false);
  };

  const shareAudioSpace = async () => {
    if (!activeAudioSpace) return;
    const url = new URL(buildShareUrl(window.location.pathname));
    url.searchParams.set('audio_space', activeAudioSpace.roomName);
    const shareData = {
      title: activeAudioSpace.title,
      text: activeAudioSpace.topic || 'Join this live Audio Space',
      url: url.toString(),
    };
    try {
      if (navigator.share) await navigator.share(shareData);
      else await navigator.clipboard.writeText(url.toString());
    } catch {
      // The native share sheet may be dismissed; no error is needed.
    }
  };

  useEffect(() => {
    if (!activeAudioSpace) {
      leaveAudioSpace();
      setShowJoinModal(false);
      return;
    }
    if (isCurrentUserHost) {
      leaveAudioSpace();
      return;
    }

    if (listenerRoomRef.current && listenerRoomRef.current.name !== activeAudioSpace.roomName) {
      leaveAudioSpace();
    }
    if (!isConnectedToSpace) setShowJoinModal(true);
  }, [activeAudioSpace?.roomName, isCurrentUserHost]);

  const joinAudioSpace = async () => {
    if (isCurrentUserHost) {
      onManageAudioSpace?.();
      return;
    }
    if (!isLoggedIn) {
      onRequireAuth();
      return;
    }
    if (!activeAudioSpace?.roomName || isJoiningAudioSpace) return;

    // If already connected to this same room, do nothing
    if (listenerRoomRef.current?.state === 'connected' && listenerRoomRef.current?.name === activeAudioSpace.roomName) {
      setIsConnectedToSpace(true);
      return;
    }

    // Disconnect any previous room before starting a new connection
    leaveAudioSpace();

    setAudioSpaceError('');
    setIsJoiningAudioSpace(true);
    try {
      const tokenData = await djangoApi.createAudioSpaceToken(activeAudioSpace.roomName);
      setLocalRole(tokenData.role);
      const room = new Room();
      room.localParticipant.on(ParticipantEvent.IsSpeakingChanged, setIsLocalSpeaking);

      const playTrack = (track: RemoteTrack) => {
        if (track.kind !== Track.Kind.Audio) return;
        if (attachedTrackSidsRef.current.has(track.sid)) return;
        const element = track.attach();
        element.autoplay = true;
        document.body.appendChild(element);
        audioElementsRef.current.push(element);
        attachedTrackSidsRef.current.add(track.sid);
        void element.play().catch(() => setIsAudioBlocked(true));
      };

      room.on(RoomEvent.TrackSubscribed, (track) => playTrack(track));
      room.on(RoomEvent.AudioPlaybackStatusChanged, enabled => setIsAudioBlocked(!enabled));
      room.on(RoomEvent.ParticipantConnected, participant => {
        watchRemoteParticipant(participant);
        syncParticipantCount(room);
      });
      room.on(RoomEvent.ParticipantDisconnected, () => syncParticipantCount(room));
      room.on(RoomEvent.ActiveSpeakersChanged, () => syncParticipantCount(room));
      room.on(RoomEvent.Reconnecting, () => setIsReconnecting(true));
      room.on(RoomEvent.Reconnected, () => {
        setIsReconnecting(false);
        setAudioSpaceError('');
        syncParticipantCount(room);
      });

      room.on(RoomEvent.Disconnected, () => {
        if (listenerRoomRef.current === room) {
          listenerRoomRef.current = null;
          audioElementsRef.current.forEach(el => el.remove());
          audioElementsRef.current = [];
          attachedTrackSidsRef.current.clear();
          setIsReconnecting(false);
          setIsConnectedToSpace(false);
          setParticipantCount(0);
          setIsLocalSpeaking(false);
          setRemoteParticipants([]);
          setLocalRole('listener');
          setAudioSpaceError('The live connection was lost. Tap Join Live Room to reconnect.');
        }
      });

      await room.connect(tokenData.server_url, tokenData.participant_token);

      room.remoteParticipants.forEach(participant => {
        watchRemoteParticipant(participant);
        participant.trackPublications.forEach(publication => {
          if (publication.track) playTrack(publication.track);
        });
      });
      try {
        await room.startAudio();
        setIsAudioBlocked(false);
      } catch {
        setIsAudioBlocked(true);
      }
      syncParticipantCount(room);

      listenerRoomRef.current = room;
      setIsConnectedToSpace(true);
      setShowJoinModal(false);
      onJoinAudioSpace?.();
    } catch (error) {
      leaveAudioSpace();
      setAudioSpaceError(error instanceof Error ? error.message : 'Could not join this Audio Space.');
    } finally {
      setIsJoiningAudioSpace(false);
    }
  };

  useEffect(() => {
    let active = true;
    const fetchAudio = async () => {
      setIsLoadingAudio(true);
      try {
        const djangoTracks = await djangoApi.getAudioTracks(selectedSubCategory === 'All' ? undefined : selectedSubCategory);
        if (active && djangoTracks && djangoTracks.length > 0) {
          setAudioList(djangoTracks);
          setAudioSource('library');
          setIsLoadingAudio(false);
          return;
        }
      } catch (e) {
        console.warn('[Audio] Backend track fetch notice:', e);
      }

      if (active) {
        setAudioList([]);
        setAudioSource('curated');
        setIsLoadingAudio(false);
      }
    };

    fetchAudio();
    return () => { active = false; };
  }, [searchQuery, selectedSubCategory]);

  const handleDownload = (trackId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (downloadedIds.includes(trackId)) return;
    setDownloadedIds((prev) => [...prev, trackId]);
  };

  const filteredTracks = audioList.filter((track) => {
    const matchesCategory = selectedSubCategory === 'All' || track.category === selectedSubCategory;
    const matchesSearch =
      track.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      track.artistOrPreacher.toLowerCase().includes(searchQuery.toLowerCase()) ||
      track.albumOrSeries.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const featuredTrack = audioList.find((t) => t.category === 'Podcast') || audioList[0];
  const joinModal = activeAudioSpace && showJoinModal && !isConnectedToSpace ? (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 px-3 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${activeAudioSpace.title} Audio Space`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setShowJoinModal(false);
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="relative max-h-[calc(100vh-3rem)] w-full max-w-[620px] overflow-y-auto rounded-[28px] border border-slate-800 bg-[#171719] shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => setShowJoinModal(false)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-slate-800 hover:text-white"
            aria-label="Close Audio Space"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={shareAudioSpace}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-slate-800 hover:text-white"
            aria-label="Share Audio Space"
          >
            <Share2 className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 pb-5 sm:px-7 sm:pb-7">
          <div className="mb-5 min-h-[44px] text-center text-sm font-black leading-snug text-sky-300 sm:text-base">
            {activeAudioSpace.topic || activeAudioSpace.title}
            {activeAudioSpace.ministryName && (
              <span className="ml-1 text-slate-400">· {activeAudioSpace.ministryName}</span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4">
            <div className="flex min-w-0 flex-col items-center text-center">
              <div className="relative mb-2">
                <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-slate-500 bg-slate-800 text-xl font-black text-slate-100 sm:h-[72px] sm:w-[72px]">
                  {activeAudioSpace.hostName.slice(0, 1).toUpperCase()}
                </div>
                <Check className="absolute -right-1 bottom-0 h-4 w-4 rounded-full bg-sky-400 p-[2px] text-slate-950" />
              </div>
              <p className="w-full truncate text-xs font-black text-white">{activeAudioSpace.hostName}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">Host</p>
            </div>

            {remoteParticipants.slice(0, 11).map((participant, index) => (
              <div key={participant.identity} className="flex min-w-0 flex-col items-center text-center">
                <div className="relative mb-2">
                  <div className={`flex h-16 w-16 items-center justify-center rounded-full border-2 text-xl font-black transition-all duration-200 sm:h-[72px] sm:w-[72px] ${
                    participant.isSpeaking
                      ? 'border-emerald-700 bg-emerald-100 text-emerald-950 shadow-[0_0_20px_rgba(52,211,153,0.3)] ring-4 ring-emerald-600/20 dark:border-emerald-400 dark:bg-emerald-500/25 dark:text-emerald-50 dark:shadow-[0_0_20px_rgba(52,211,153,0.45)] dark:ring-emerald-400/20'
                      : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-gradient-to-br dark:from-slate-700 dark:to-slate-900 dark:text-white'
                  }`}>
                    {participant.name.slice(0, 1).toUpperCase()}
                  </div>
                  {participant.isSpeaking ? (
                    <span aria-label="Speaking" className="absolute -right-1 bottom-0 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-200 text-emerald-950 shadow-lg dark:bg-emerald-400 dark:text-slate-950">
                      <Mic className="h-3 w-3" />
                    </span>
                  ) : index < 2 ? (
                    <Check className="absolute -right-1 bottom-0 h-4 w-4 rounded-full bg-sky-400 p-[2px] text-slate-950" />
                  ) : null}
                </div>
                <p className="w-full truncate text-xs font-black text-white">{participant.name}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">{index < 2 ? 'Co-host' : 'Speaker'}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 border-t border-slate-800 pt-4 text-center">
            <p className="text-sm font-black text-white">
              {Math.max(participantCount - 1, 0)} other {participantCount - 1 === 1 ? 'listener' : 'listeners'}
            </p>
          </div>

          <label className="mt-5 flex cursor-pointer items-center justify-between rounded-2xl px-1 py-2">
            <div>
              <p className="text-sm font-bold text-slate-200">Listen anonymously</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Join without displaying your profile name</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={listenAnonymously}
              onClick={() => setListenAnonymously(value => !value)}
              className={`relative h-7 w-12 rounded-full transition ${listenAnonymously ? 'bg-fuchsia-500' : 'bg-slate-700'}`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${listenAnonymously ? 'left-6' : 'left-1'}`} />
            </button>
          </label>

          <div className="mt-4 text-center text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <MicOff className="h-4 w-4" />
              Your mic will be off to start
            </span>
          </div>

          {audioSpaceError && (
            <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-bold text-rose-300">
              {audioSpaceError}
            </p>
          )}

          <button
            type="button"
            onClick={joinAudioSpace}
            disabled={isJoiningAudioSpace}
            className="mt-4 flex w-full items-center justify-center rounded-full bg-fuchsia-600 px-5 py-3.5 text-sm font-black text-white transition hover:bg-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isJoiningAudioSpace ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Connecting…</>
            ) : (
              'Start listening'
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  ) : null;

  if (activeAudioSpace) {
    return (
      <>
        {joinModal}
        <div className="space-y-6 pb-28">
        {isConnectedToSpace ? (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border-2 border-fuchsia-500/40 bg-gradient-to-br from-fuchsia-950/70 via-slate-900 to-slate-950 p-6 sm:p-8 shadow-2xl space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30 text-[10px] font-black uppercase flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-fuchsia-400 animate-ping" />
                    <span>LIVE AUDIO ROOM</span>
                  </span>
                  <span className="text-xs text-slate-400 font-mono">{activeAudioSpace.ministryName}</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-white">{activeAudioSpace.title}</h1>
                {activeAudioSpace.topic && <p className="text-xs text-slate-300 mt-1">{activeAudioSpace.topic}</p>}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={leaveAudioSpace}
                  className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-black transition shadow-lg shadow-rose-600/30 cursor-pointer"
                >
                  Leave Space
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center py-6 space-y-4">
              {isReconnecting && (
                <p role="status" className="rounded-full border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-xs font-black text-amber-200">
                  Reconnecting to the live room...
                </p>
              )}
              <div className="relative">
                {isHostSpeaking && (
                  <>
                    <span className="absolute -inset-3 rounded-full bg-fuchsia-500/20 animate-pulse" />
                    <span className="absolute -inset-6 rounded-full bg-fuchsia-500/10 animate-ping" />
                  </>
                )}
                <div className={`relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 bg-slate-900 transition-all duration-300 sm:h-28 sm:w-28 ${
                  isHostSpeaking
                    ? 'border-fuchsia-400 shadow-[0_0_30px_rgba(217,70,239,0.55)]'
                    : 'border-slate-700 shadow-none'
                }`}>
                  <span className="text-3xl font-black text-fuchsia-300">{activeAudioSpace.hostName.slice(0, 1).toUpperCase()}</span>
                </div>
                <span className="absolute bottom-0 right-0 px-2 py-0.5 rounded-full bg-fuchsia-500 text-white text-[9px] font-black uppercase shadow">HOST</span>
              </div>

              <div className="text-center">
                <h3 className="text-base font-bold text-white">{activeAudioSpace.hostName}</h3>
                <p className="text-xs text-slate-400">{activeAudioSpace.ministryName}</p>
              </div>

              <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3.5 py-1.5 rounded-full border border-emerald-500/20">
                <Waves className="w-4 h-4 animate-bounce" />
                <span>Host is broadcasting audio live</span>
              </div>
              {isAudioBlocked && (
                <button
                  type="button"
                  onClick={() => void listenerRoomRef.current?.startAudio().then(() => setIsAudioBlocked(false)).catch(() => setIsAudioBlocked(true))}
                  className="rounded-full border border-amber-400/50 bg-amber-500/10 px-4 py-2 text-xs font-black text-amber-200"
                >
                  Tap to enable host audio
                </button>
              )}
            </div>

            <div className="bg-slate-950/60 rounded-2xl border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>Connected Participants</span>
                <span className="text-fuchsia-400 font-mono">{participantCount} total</span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <div className={`flex items-center gap-2 border px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                    isLocalSpeaking
                      ? 'border-emerald-700 bg-emerald-100 text-emerald-950 shadow-[0_0_14px_rgba(52,211,153,0.18)] dark:border-emerald-400/70 dark:bg-emerald-500/15 dark:text-emerald-100'
                      : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}>
                    {isLocalSpeaking
                      ? <Mic className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                    : <span className="w-2 h-2 rounded-full bg-slate-500" />}
                    <span>You ({isLocalSpeaking ? 'Speaking' : localRole === 'host' ? 'Host' : localRole === 'cohost' ? 'Co-host' : localRole === 'speaker' ? 'Speaker' : 'Listening'})</span>
                </div>
                {remoteParticipants.map(participant => (
                  <div key={participant.identity} className={`flex items-center gap-2 border px-3 py-1.5 rounded-full text-xs transition-all ${
                    participant.isSpeaking
                        ? 'border-emerald-700 bg-emerald-100 text-emerald-950 shadow-[0_0_14px_rgba(52,211,153,0.18)] dark:border-emerald-400/70 dark:bg-emerald-500/15 dark:text-emerald-100'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300'
                  }`}>
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-black ${
                        participant.isSpeaking ? 'bg-emerald-200 text-emerald-950 dark:bg-emerald-400 dark:text-slate-950' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}>
                      {participant.isSpeaking ? <Mic className="h-3.5 w-3.5" /> : participant.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span>{participant.name}</span>
                  </div>
                ))}
              </div>
            </div>
            <AudioSpaceRoomTools
              room={listenerRoomRef.current}
              roomName={activeAudioSpace.roomName}
              canManage={localRole === 'host' || localRole === 'cohost'}
              isHost={localRole === 'host'}
              onRoleChange={role => setLocalRole(role)}
            />
          </motion.div>
        ) : (
          <div className="w-full rounded-2xl border border-fuchsia-400/40 bg-gradient-to-r from-fuchsia-950/70 via-slate-900 to-slate-900 p-4 shadow-lg shadow-fuchsia-950/20">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-fuchsia-300">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-fuchsia-400" />
                  Live Audio Space
                </div>
                <h2 className="truncate text-sm font-black text-white">{activeAudioSpace.title}</h2>
                <p className="mt-1 truncate text-xs text-slate-400">Hosted by {activeAudioSpace.hostName} · {activeAudioSpace.ministryName}</p>
              </div>

              <button
                type="button"
                onClick={isCurrentUserHost ? onManageAudioSpace : () => setShowJoinModal(true)}
                disabled={isJoiningAudioSpace}
                className="shrink-0 rounded-full bg-fuchsia-500 hover:bg-fuchsia-400 px-5 py-2.5 text-xs font-black text-white transition cursor-pointer shadow-lg shadow-fuchsia-500/20"
              >
                {isJoiningAudioSpace ? 'Connecting...' : isCurrentUserHost ? 'Manage in Creator Studio' : 'Join Live Room'}
              </button>
            </div>
          </div>
        )}
        {audioSpaceError && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-bold text-rose-300">{audioSpaceError}</p>}
        </div>
      </>
    );
  }

  return (
    <>
      {joinModal}
      <div className="space-y-6 pb-28">
      {/* 🎙️ LIVE AUDIO ROOM STAGE FOR CONNECTED LISTENERS & ATTENDEES */}
      {activeAudioSpace && (
        isConnectedToSpace ? (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border-2 border-fuchsia-500/40 bg-gradient-to-br from-fuchsia-950/70 via-slate-900 to-slate-950 p-6 sm:p-8 shadow-2xl space-y-6"
          >
            {/* Room Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30 text-[10px] font-black uppercase flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-fuchsia-400 animate-ping" />
                    <span>LIVE AUDIO ROOM</span>
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    {activeAudioSpace.ministryName}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-white">
                  {activeAudioSpace.title}
                </h1>
                {activeAudioSpace.topic && <p className="text-xs text-slate-300 mt-1">{activeAudioSpace.topic}</p>}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={leaveAudioSpace}
                  className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-black transition shadow-lg shadow-rose-600/30 cursor-pointer"
                >
                  Leave Space
                </button>
              </div>
            </div>

            {/* Stage Grid: Host & Active Speaker */}
            <div className="flex flex-col items-center justify-center py-6 space-y-4">
              {isReconnecting && (
                <p role="status" className="rounded-full border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-xs font-black text-amber-200">
                  Reconnecting to the live room...
                </p>
              )}
              <div className="relative">
                <span className="absolute -inset-3 rounded-full bg-fuchsia-500/20 animate-pulse" />
                <span className="absolute -inset-6 rounded-full bg-fuchsia-500/10 animate-ping" />
                <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-fuchsia-400 bg-slate-900 flex items-center justify-center shadow-2xl overflow-hidden">
                  <span className="text-3xl font-black text-fuchsia-300">
                    {activeAudioSpace.hostName.slice(0, 1).toUpperCase()}
                  </span>
                </div>
                <span className="absolute bottom-0 right-0 px-2 py-0.5 rounded-full bg-fuchsia-500 text-white text-[9px] font-black uppercase shadow">
                  HOST
                </span>
              </div>

              <div className="text-center">
                <h3 className="text-base font-bold text-white">{activeAudioSpace.hostName}</h3>
                <p className="text-xs text-slate-400">{activeAudioSpace.ministryName}</p>
              </div>

              <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3.5 py-1.5 rounded-full border border-emerald-500/20">
                <Waves className="w-4 h-4 animate-bounce" />
                <span>Host is broadcasting audio live</span>
              </div>
              {isAudioBlocked && (
                <button
                  type="button"
                  onClick={() => void listenerRoomRef.current?.startAudio().then(() => setIsAudioBlocked(false)).catch(() => setIsAudioBlocked(true))}
                  className="rounded-full border border-amber-400/50 bg-amber-500/10 px-4 py-2 text-xs font-black text-amber-200"
                >
                  Tap to enable host audio
                </button>
              )}
            </div>

            {/* Connected Attendees & Listeners Grid */}
            <div className="bg-slate-950/60 rounded-2xl border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
                <span>Connected Participants</span>
                <span className="text-fuchsia-400 font-mono">{participantCount} total participants</span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <div className={`flex items-center gap-2 border px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                  isLocalSpeaking
                    ? 'border-emerald-700 bg-emerald-100 text-emerald-950 shadow-[0_0_14px_rgba(52,211,153,0.18)] dark:border-emerald-400/70 dark:bg-emerald-500/15 dark:text-emerald-100'
                    : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}>
                  {isLocalSpeaking
                    ? <Mic className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                    : <span className="w-2 h-2 rounded-full bg-slate-500" />}
                  <span>You ({isLocalSpeaking ? 'Speaking' : localRole === 'host' ? 'Host' : localRole === 'cohost' ? 'Co-host' : localRole === 'speaker' ? 'Speaker' : 'Listening'})</span>
                </div>
                {remoteParticipants.map(participant => (
                  <div key={participant.identity} className={`flex items-center gap-2 border px-3 py-1.5 rounded-full text-xs transition-all ${
                    participant.isSpeaking
                      ? 'border-emerald-700 bg-emerald-100 text-emerald-950 shadow-[0_0_14px_rgba(52,211,153,0.18)] dark:border-emerald-400/70 dark:bg-emerald-500/15 dark:text-emerald-100'
                      : 'border-slate-300 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300'
                  }`}>
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-black ${
                      participant.isSpeaking ? 'bg-emerald-200 text-emerald-950 dark:bg-emerald-400 dark:text-slate-950' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}>
                      {participant.isSpeaking ? <Mic className="h-3.5 w-3.5" /> : participant.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span>{participant.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        ) : (
          <div className="w-full rounded-2xl border border-fuchsia-400/40 bg-gradient-to-r from-fuchsia-950/70 via-slate-900 to-slate-900 p-4 shadow-lg shadow-fuchsia-950/20">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-fuchsia-300">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-fuchsia-400" />
                  Live Audio Space
                </div>
                <h2 className="truncate text-sm font-black text-white">{activeAudioSpace.title}</h2>
                <p className="mt-1 truncate text-xs text-slate-400">
                  Hosted by {activeAudioSpace.hostName} · {activeAudioSpace.ministryName}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowJoinModal(true)}
                disabled={isJoiningAudioSpace}
                className="shrink-0 rounded-full bg-fuchsia-500 hover:bg-fuchsia-400 px-5 py-2.5 text-xs font-black text-white transition cursor-pointer shadow-lg shadow-fuchsia-500/20"
              >
                {isJoiningAudioSpace ? 'Connecting...' : 'Join Live Room'}
              </button>
            </div>
          </div>
        )
      )}
      {audioSpaceError && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-bold text-rose-300">{audioSpaceError}</p>}
      {/* 🚀 FEATURED PODCAST BANNER */}
      {featuredTrack ? (
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-amber-950/80 via-slate-900 to-slate-950 border border-amber-500/30 p-6 sm:p-8 shadow-2xl">
          <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
          
          <div className="relative z-10 flex flex-col md:flex-row items-center gap-6">
            <div className="relative shrink-0 group">
              <img
                src={featuredTrack.coverUrl || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80'}
                alt={featuredTrack.title}
                referrerPolicy="no-referrer"
                className="w-36 h-36 sm:w-44 sm:h-44 rounded-2xl object-cover border-2 border-amber-500/40 shadow-2xl group-hover:scale-105 transition duration-300"
              />
              {currentTrack && currentTrack.id === featuredTrack.id && isPlaying && (
                <div className="absolute inset-0 bg-black/40 rounded-2xl flex items-center justify-center gap-1">
                  <span className="w-1 bg-amber-400 h-6 rounded-full animate-bounce" />
                  <span className="w-1 bg-amber-300 h-8 rounded-full animate-bounce [animation-delay:0.15s]" />
                  <span className="w-1 bg-amber-400 h-5 rounded-full animate-bounce [animation-delay:0.3s]" />
                </div>
              )}
            </div>

            <div className="space-y-3 text-center md:text-left flex-1">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                <span className="px-3 py-1 rounded-full bg-amber-500 text-slate-950 font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-md">
                  <Sparkles className="w-3 h-3" /> Featured Kingdom Podcast
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-800/80 text-amber-300 border border-slate-700 text-[10px] font-mono">
                  Ep. {featuredTrack.episodeNumber || 42} • S{featuredTrack.seasonNumber || 3}
                </span>
                <span className="text-amber-400 text-xs font-bold flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400" /> {featuredTrack.rating || 4.9} (12.4K Ratings)
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-black text-white font-serif leading-tight">
                {featuredTrack.title}
              </h1>

              <p className="text-xs text-slate-300 line-clamp-2 max-w-2xl leading-relaxed">
                {featuredTrack.lyricsOrNotes}
              </p>

              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
                <button
                  onClick={() => onPlayTrack(featuredTrack)}
                  className="px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-2 transition shadow-xl shadow-amber-500/20 transform hover:scale-105"
                >
                  {currentTrack && currentTrack.id === featuredTrack.id && isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-slate-950" />
                      <span>Pause Listening</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-slate-950 ml-0.5" />
                      <span>Start Listening</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => onAddToQueue(featuredTrack)}
                  className="px-4 py-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 flex items-center gap-1.5 transition"
                >
                  {queuedTrackIds.includes(featuredTrack.id) ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span>In Queue</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Add to Queue</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => onOpenGivingModal({
                    id: `podcast-${featuredTrack.id}`,
                    name: featuredTrack.artistOrPreacher,
                    avatar: featuredTrack.channelAvatar,
                    type: 'church',
                    categoryTitle: `Support ${featuredTrack.artistOrPreacher}`
                  })}
                  className="px-4 py-2.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 font-bold text-xs flex items-center gap-1 transition"
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>Sow Seed</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* 🔍 SEARCH & CATEGORY FILTERS */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 scrollbar-none">
          {subCategories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedSubCategory(cat)}
              className={`px-4 py-2 rounded-full text-xs font-bold transition whitespace-nowrap ${
                selectedSubCategory === cat
                  ? 'bg-amber-500 text-slate-950 font-extrabold shadow-md'
                  : 'bg-[#181818] text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Search Bar */}
        <div className="relative w-full sm:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search audio sermons, podcasts..."
            className="w-full bg-[#181818] text-xs text-white pl-9 pr-3 py-2 rounded-full border border-slate-800 focus:outline-none focus:border-amber-500 transition"
          />
        </div>
      </div>

      {/* 🎧 AUDIO TRACKS GRID */}
      {audioSource && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-bold ${
            'border-slate-700 bg-slate-900 text-slate-400'
          }`}>
            <Music className="h-3.5 w-3.5" />
            <span>{audioSource === 'library' ? 'Gospread audio library' : 'Curated Gospread audio'}</span>
          </div>
        </div>
      )}
      {isLoadingAudio && filteredTracks.length === 0 ? (
        <div className="p-12 text-center text-slate-400 space-y-3">
          <Loader2 className="w-8 h-8 text-amber-400 animate-spin mx-auto" />
          <p className="text-xs font-semibold">Loading Kingdom Audio Streams...</p>
        </div>
      ) : filteredTracks.length === 0 ? (
        <div className="p-12 text-center text-slate-400 space-y-3 rounded-2xl bg-[#14151a] border border-slate-800/80">
          <Music className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-xs font-semibold text-slate-300">No Kingdom audio tracks or podcasts found</p>
          <p className="text-[11px] text-slate-500 max-w-sm mx-auto">Try adjusting your search keywords or switching categories to explore audio tracks.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTracks.map((track) => {
            const isCurrent = currentTrack ? currentTrack.id === track.id : false;
            const isCurrentPlaying = isCurrent && isPlaying;
            const isInQueue = queuedTrackIds.includes(track.id);
            const isSaved = downloadedIds.includes(track.id);

            return (
              <motion.div
                key={track.id}
                whileHover={{ scale: 1.02, y: -3, boxShadow: "0 15px 30px -5px rgba(245, 158, 11, 0.15)" }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className={`p-4 rounded-2xl bg-[#14151a] border transition group flex flex-col justify-between ${
                  isCurrent ? 'border-amber-500/80 shadow-xl shadow-amber-500/10' : 'border-slate-800/80 hover:border-amber-500/50'
                }`}
              >
                <div className="space-y-3">
                  {/* Artwork & Header Badges */}
                  <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-950">
                    <img
                      src={track.coverUrl || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80'}
                      alt={track.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300 opacity-90"
                    />

                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent flex items-end p-3 justify-between">
                      <span className="px-2.5 py-0.5 rounded-full bg-black/80 text-amber-300 text-[10px] font-bold border border-amber-500/30 backdrop-blur-md">
                        {track.category}
                      </span>

                      {track.isLiveRadio ? (
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[9px] font-black uppercase flex items-center gap-1 animate-pulse">
                          <span className="w-1.5 h-1.5 rounded-full bg-white" /> LIVE
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-black/80 text-slate-300 text-[10px] font-mono backdrop-blur-md">
                          {track.duration}
                        </span>
                      )}
                    </div>

                    {/* Play Button Overlay */}
                    <button
                      onClick={() => onPlayTrack(track)}
                      className="absolute inset-0 m-auto w-12 h-12 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition transform hover:scale-110 shadow-2xl"
                    >
                      {isCurrentPlaying ? (
                        <Pause className="w-6 h-6 fill-slate-950" />
                      ) : (
                        <Play className="w-6 h-6 fill-slate-950 ml-0.5" />
                      )}
                    </button>

                    {/* Animated Equalizer Visualizer Badge on Playing Track */}
                    {isCurrentPlaying && (
                      <div className="absolute top-3 right-3 px-2 py-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black flex items-center gap-1 shadow-lg">
                        <Waves className="w-3 h-3 animate-pulse" />
                        <span>PLAYING</span>
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-white line-clamp-2 leading-snug group-hover:text-amber-300 transition">
                      {track.title}
                    </h3>
                    <p className="text-xs text-amber-400/90 font-medium truncate">
                      {track.artistOrPreacher}
                    </p>
                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                      {track.lyricsOrNotes}
                    </p>
                  </div>
                </div>

                {/* Bottom Action Footer */}
                <div className="pt-3 mt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onPlayTrack(track)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition ${
                        isCurrentPlaying
                          ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                          : 'bg-slate-800 text-white hover:bg-amber-500 hover:text-slate-950'
                      }`}
                    >
                      {isCurrentPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5 fill-current" />
                          <span>Playing</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          <span>Listen</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => onAddToQueue(track)}
                      className={`p-1.5 rounded-full border text-xs transition ${
                        isInQueue
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                      title={isInQueue ? 'In Queue' : 'Add to Queue'}
                    >
                      {isInQueue ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      onClick={(e) => handleDownload(track.id, e)}
                      className={`p-1.5 rounded-full border text-xs transition ${
                        isSaved
                          ? 'bg-amber-500/20 border-amber-500 text-amber-400'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                      title={isSaved ? 'Downloaded MP3' : 'Download for Offline Listening'}
                    >
                      {isSaved ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <button
                    onClick={() => onOpenGivingModal({
                      id: `audio-${track.id}`,
                      name: track.artistOrPreacher,
                      avatar: track.channelAvatar,
                      type: 'church',
                      categoryTitle: `Sow Seed for ${track.artistOrPreacher}`
                    })}
                    className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-bold hover:bg-emerald-500/20 transition flex items-center gap-1"
                  >
                    <DollarSign className="w-3 h-3" />
                    <span>Sow Seed</span>
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
      </div>
    </>
  );
}
