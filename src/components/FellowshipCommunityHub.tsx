import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Sparkles,
  Flame,
  Share2,
  Bookmark,
  Send,
  Plus,
  Church,
  BookOpen,
  Search,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Award,
  Globe,
  Eye,
  X,
  Smile,
  ShieldCheck,
  Check,
  TrendingUp,
  HandHeart,
  HelpCircle,
  Copy,
  ExternalLink,
  ChevronRight,
  Filter,
  Users,
  User,
  Clock,
  ArrowUpRight,
  Quote,
  SlidersHorizontal,
  FlameKindling,
  Download,
  Image as ImageIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserSession } from './AuthModal';
import { CommunityCommentApi, CommunityPostApi, djangoApi } from '../services/djangoApi';
import { communityPostPath, updatePageMetadata } from '../lib/routes';
import { shareWithInvite } from '../lib/invites';

export type PostCategory = 'all' | 'testimony' | 'prayer' | 'reflection' | 'discussion';

export interface CommunityComment {
  id: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  authorRole: string;
  content: string;
  createdAt: string;
  amensCount: number;
  hasAmened?: boolean;
}

export interface CommunityPost {
  id: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  authorRole: string;
  authorChurch: string;
  category: 'testimony' | 'prayer' | 'reflection' | 'discussion';
  title?: string;
  content: string;
  scriptureReference?: string;
  scriptureText?: string;
  imageUrl?: string;
  audioSnippetDuration?: string;
  audioSnippetTitle?: string;
  createdAt: string;
  amensCount: number;
  prayersCount: number;
  gloryCount: number;
  sharesCount: number;
  comments: CommunityComment[];
  isAnonymous?: boolean;
  hasAmened?: boolean;
  hasPrayed?: boolean;
  hasGlory?: boolean;
  hasBookmarked?: boolean;
  tags: string[];
  recentIntercessors?: string[];
}

const POPULAR_SCRIPTURE_SUGGESTIONS = [
  { ref: 'Psalm 23:1', text: '“The Lord is my shepherd; I shall not want.”' },
  { ref: 'Psalm 91:1-2', text: '“He who dwells in the secret place of the Most High shall abide under the shadow of the Almighty.”' },
  { ref: 'Psalm 103:2-3', text: '“Bless the Lord, O my soul, and forget not all His benefits: Who forgives all your iniquities, Who heals all your diseases...”' },
  { ref: 'Isaiah 40:31', text: '“Those who wait on the Lord shall renew their strength; they shall mount up with wings like eagles.”' },
  { ref: 'Jeremiah 29:11', text: '“For I know the thoughts that I think toward you, says the Lord, thoughts of peace and not of evil, to give you a future and a hope.”' },
  { ref: 'Philippians 4:6-7', text: '“Be anxious for nothing, but in everything by prayer and supplication, with thanksgiving, let your requests be made known to God...”' },
  { ref: 'Romans 8:28', text: '“And we know that all things work together for good to those who love God, to those who are the called according to His purpose.”' },
  { ref: 'Matthew 18:19', text: '“Again I say to you that if two of you agree on earth concerning anything that they ask, it will be done for them by My Father in heaven.”' }
];

const POPULAR_PRAYER_TOPICS = [
  { tag: '#HealingMiracles', count: 'Active altar', isHot: true },
  { tag: '#CampusRevival', count: 'Active altar', isHot: true },
  { tag: '#FamilyRestoration', count: 'Active altar', isHot: false },
  { tag: '#FinancialBreakthrough', count: 'Active altar', isHot: false },
  { tag: '#MissionsAndOutreach', count: 'Active altar', isHot: false },
];

const getPostQuote = (content: string) => {
  const text = content.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  if (text.length <= 220) return text;

  const excerpt = text.slice(0, 220);
  const sentenceEnd = Math.max(
    excerpt.lastIndexOf('. '),
    excerpt.lastIndexOf('! '),
    excerpt.lastIndexOf('? ')
  );

  return sentenceEnd > 80 ? `${excerpt.slice(0, sentenceEnd + 1).trim()}...` : `${excerpt.trim()}...`;
};

const wrapCanvasText = (
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 8
) => {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';

  words.forEach(word => {
    const testLine = line ? `${line} ${word}` : word;
    if (context.measureText(testLine).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = testLine;
    }
  });

  if (line) lines.push(line);
  return lines.slice(0, maxLines);
};

interface FellowshipCommunityHubProps {
  userSession: UserSession;
  streakDays: number;
  praiseXp: number;
  onAwardXp?: (amount: number, reason: string) => void;
  onOpenGiving?: () => void;
  onRequireAuth: () => void;
  onOpenUserProfile: (username: string) => void;
  selectedPostId?: string | null;
}

export const FellowshipCommunityHub: React.FC<FellowshipCommunityHubProps> = ({
  userSession,
  streakDays,
  praiseXp,
  onAwardXp,
  onOpenGiving,
  onRequireAuth,
  onOpenUserProfile,
  selectedPostId,
}) => {
  const mapComment = (comment: CommunityCommentApi): CommunityComment => ({
    id: String(comment.id),
    authorName: comment.author_name,
    authorHandle: comment.author_handle,
    authorAvatar: comment.author_avatar,
    authorRole: comment.author_role,
    content: comment.content,
    createdAt: new Date(comment.created_at).toLocaleString(),
    amensCount: comment.amens_count,
    hasAmened: comment.has_amened,
  });

  const mapPost = (post: CommunityPostApi): CommunityPost => ({
    id: String(post.id),
    authorName: post.author_name,
    authorHandle: post.author_handle,
    authorAvatar: post.author_avatar,
    authorRole: post.author_role,
    authorChurch: post.author_church,
    category: post.category,
    title: post.title || undefined,
    content: post.content,
    scriptureReference: post.scripture_reference || undefined,
    scriptureText: post.scripture_text || undefined,
    imageUrl: post.image_url || undefined,
    audioSnippetDuration: post.audio_snippet_duration || undefined,
    audioSnippetTitle: post.audio_snippet_title || undefined,
    createdAt: new Date(post.created_at).toLocaleString(),
    amensCount: post.amens_count,
    prayersCount: post.prayers_count,
    gloryCount: post.glory_count,
    sharesCount: post.shares_count,
    comments: post.comments?.map(mapComment) || [],
    isAnonymous: post.is_anonymous,
    hasAmened: post.has_amened,
    hasPrayed: post.has_prayed,
    hasGlory: post.has_glory,
    hasBookmarked: post.has_bookmarked,
    tags: post.tags || [],
  });

  // Posts state initialized cleanly for backend integration
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);

  const [activeCategory, setActiveCategory] = useState<PostCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'popular' | 'prayers'>('recent');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const [prayerNotification, setPrayerNotification] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [activeStorySpotlight, setActiveStorySpotlight] = useState<string | null>(null);
  const [quoteCardPost, setQuoteCardPost] = useState<CommunityPost | null>(null);
  const [quoteCardStyle, setQuoteCardStyle] = useState<'paper' | 'sepia' | 'obsidian'>('paper');
  const quoteCardCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!quoteCardPost || !quoteCardCanvasRef.current) return;

    const canvas = quoteCardCanvasRef.current;
    const context = canvas.getContext('2d');
    if (!context) return;

    canvas.width = 1080;
    canvas.height = 1080;

    const palette = quoteCardStyle === 'sepia'
      ? { background: '#eae0cf', panel: '#faf4e8', text: '#2c2219', muted: '#7d6b57', accent: '#92400e', border: '#b4895c' }
      : quoteCardStyle === 'obsidian'
        ? { background: '#08090d', panel: '#161820', text: '#f4f4f5', muted: '#94a3b8', accent: '#60a5fa', border: '#60a5fa' }
        : { background: '#eef1f6', panel: '#ffffff', text: '#0f172a', muted: '#64748b', accent: '#1d4ed8', border: '#93c5fd' };

    const gradient = context.createRadialGradient(820, 180, 40, 820, 180, 700);
    gradient.addColorStop(0, quoteCardStyle === 'obsidian'
      ? 'rgba(96,165,250,0.22)'
      : quoteCardStyle === 'sepia'
        ? 'rgba(217,179,130,0.38)'
        : 'rgba(147,197,253,0.38)');
    gradient.addColorStop(1, palette.background);
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.fillStyle = palette.panel;
    context.beginPath();
    context.roundRect(70, 70, 940, 940, 48);
    context.fill();

    context.strokeStyle = palette.border;
    context.lineWidth = 12;
    context.beginPath();
    context.roundRect(70, 70, 940, 940, 48);
    context.stroke();

    context.strokeStyle = quoteCardStyle === 'obsidian'
      ? 'rgba(224,242,254,0.42)'
      : 'rgba(255,255,255,0.92)';
    context.lineWidth = 3;
    context.beginPath();
    context.roundRect(82, 82, 916, 916, 40);
    context.stroke();

    context.fillStyle = palette.accent;
    context.font = '700 34px Georgia, serif';
    context.fillText('GOSPREAD  /  CIRCLES', 130, 160);

    context.fillStyle = palette.text;
    context.font = 'italic 54px Georgia, serif';
    const quote = getPostQuote(quoteCardPost.content);
    const quoteLines = wrapCanvasText(context, `"${quote}"`, 820, 10);
    const lineHeight = 72;
    const startY = 300 - ((quoteLines.length - 1) * lineHeight) / 2;
    quoteLines.forEach((line, index) => context.fillText(line, 130, startY + index * lineHeight));

    context.fillStyle = palette.accent;
    context.fillRect(130, 790, 96, 6);
    context.fillStyle = palette.text;
    context.font = '700 30px Arial, sans-serif';
    context.fillText(quoteCardPost.isAnonymous ? 'INTERCESSOR' : quoteCardPost.authorName.toUpperCase(), 130, 850);
    context.fillStyle = palette.muted;
    context.font = '500 24px Arial, sans-serif';
    context.fillText(quoteCardPost.authorHandle.startsWith('@') ? quoteCardPost.authorHandle : `@${quoteCardPost.authorHandle}`, 130, 892);

    context.fillStyle = palette.accent;
    context.font = '700 38px Georgia, serif';
    context.fillText('G', 904, 900);
  }, [quoteCardPost, quoteCardStyle]);

  const handleOpenCreateModal = () => {
    if (!userSession.isLoggedIn) {
      onRequireAuth();
      return;
    }
    setShowCreateModal(true);
  };

  // Dynamic Stories & Heroes computed from real live posts
  const faithStories = React.useMemo(() => {
    return posts.slice(0, 8).map(p => ({
      id: p.id,
      name: p.isAnonymous ? 'Intercessor' : (p.authorName.split(' ')[0] || p.authorName),
      title: p.title || (p.category === 'testimony' ? 'Testimony' : 'Prayer'),
      avatar: p.authorAvatar || 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80',
      type: p.category,
      unread: false,
      tag: p.tags?.[0] || `#${p.category}`
    }));
  }, [posts]);

  const faithHeroes = React.useMemo(() => {
    const map = new Map<string, { name: string; handle: string; avatar: string; prayersSent: number; badge: string; streak: string }>();
    posts.forEach(p => {
      if (!p.isAnonymous && p.authorName) {
        const existing = map.get(p.authorHandle) || {
          name: p.authorName,
          handle: p.authorHandle.startsWith('@') ? p.authorHandle : `@${p.authorHandle}`,
          avatar: p.authorAvatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80',
          prayersSent: 0,
          badge: 'Faithful',
          streak: 'Active'
        };
        existing.prayersSent += (p.prayersCount || 1) + (p.amensCount || 0);
        map.set(p.authorHandle, existing);
      }
    });
    const badges = ['🥇 1st', '🥈 2nd', '🥉 3rd', '⭐ Top'];
    return Array.from(map.values()).slice(0, 4).map((h, i) => ({
      ...h,
      badge: badges[i] || '⭐ Top'
    }));
  }, [posts]);

  // New Post Form State
  const [postCategory, setPostCategory] = useState<'testimony' | 'prayer' | 'reflection' | 'discussion'>('testimony');
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postScripture, setPostScripture] = useState('');
  const [postScriptureText, setPostScriptureText] = useState('');
  const [postImageUrl, setPostImageUrl] = useState('');
  const [postImageFile, setPostImageFile] = useState<File | null>(null);
  const [postImagePreview, setPostImagePreview] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [postTags, setPostTags] = useState('');
  const [activeComposerTab, setActiveComposerTab] = useState<'write' | 'preview'>('write');

  useEffect(() => {
    let mounted = true;
    setLoadingPosts(true);
    djangoApi.getCommunityPosts()
      .then(apiPosts => {
        if (mounted) {
          setPosts(apiPosts.map(mapPost));
        }
      })
      .catch(error => console.warn('[Community] Backend posts fetch notice:', error))
      .finally(() => {
        if (mounted) setLoadingPosts(false);
      });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!selectedPostId || loadingPosts || !posts.some(post => post.id === selectedPostId)) return;
    setExpandedComments(previous => ({ ...previous, [selectedPostId]: true }));
    document.getElementById(`community-post-${selectedPostId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const post = posts.find(item => item.id === selectedPostId);
    if (post) {
      updatePageMetadata({
        title: `${post.title || post.category} | Gospread Community`,
        description: post.content.slice(0, 160),
        path: communityPostPath(post.id),
        image: post.imageUrl || post.authorAvatar,
      });
    }
  }, [loadingPosts, posts, selectedPostId]);

  // Handle Amen Reaction
  const handleToggleAmen = (postId: string) => {
    if (!userSession.isLoggedIn) {
      onRequireAuth();
      return;
    }
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        const hasAmened = !p.hasAmened;
        if (hasAmened && onAwardXp) onAwardXp(5, 'Amen encouragement given');
        return {
          ...p,
          hasAmened,
          amensCount: hasAmened ? p.amensCount + 1 : Math.max(0, p.amensCount - 1),
        };
      }
      return p;
    }));
    void djangoApi.toggleCommunityPost(postId, 'amen').catch(error => console.warn('[Community] Amen was not saved:', error));
  };

  // Handle "I Prayed for You" Reaction
  const handleTogglePrayed = (postId: string) => {
    if (!userSession.isLoggedIn) {
      onRequireAuth();
      return;
    }
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        const hasPrayed = !p.hasPrayed;
        if (hasPrayed) {
          if (onAwardXp) onAwardXp(15, 'Intercessory prayer offered');
          setPrayerNotification(`You stood in faith for ${p.isAnonymous ? 'a brother/sister' : p.authorName}! 🙏 (+15 XP)`);
          setTimeout(() => setPrayerNotification(null), 3500);
        }
        return {
          ...p,
          hasPrayed,
          prayersCount: hasPrayed ? p.prayersCount + 1 : Math.max(0, p.prayersCount - 1),
        };
      }
      return p;
    }));
    void djangoApi.toggleCommunityPost(postId, 'pray').catch(error => console.warn('[Community] Prayer was not saved:', error));
  };

  // Handle Glory to God Reaction
  const handleToggleGlory = (postId: string) => {
    if (!userSession.isLoggedIn) {
      onRequireAuth();
      return;
    }
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        const hasGlory = !p.hasGlory;
        return {
          ...p,
          hasGlory,
          gloryCount: hasGlory ? p.gloryCount + 1 : Math.max(0, p.gloryCount - 1),
        };
      }
      return p;
    }));
    void djangoApi.toggleCommunityPost(postId, 'glory').catch(error => console.warn('[Community] Glory was not saved:', error));
  };

  // Handle Bookmark
  const handleToggleBookmark = (postId: string) => {
    if (!userSession.isLoggedIn) {
      onRequireAuth();
      return;
    }
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        const nextState = !p.hasBookmarked;
        if (nextState) {
          setPrayerNotification("Saved to your Spiritual Journal 📖");
          setTimeout(() => setPrayerNotification(null), 2500);
        }
        return { ...p, hasBookmarked: nextState };
      }
      return p;
    }));
    void djangoApi.toggleCommunityPost(postId, 'bookmark').catch(error => console.warn('[Community] Bookmark was not saved:', error));
  };

  // Submit Comment
  const handleAddComment = (postId: string, quickText?: string) => {
    if (!userSession.isLoggedIn) {
      onRequireAuth();
      return;
    }
    const text = quickText || replyText[postId];
    if (!text || !text.trim()) return;

    const newComment: CommunityComment = {
      id: `c-${Date.now()}`,
      authorName: userSession.fullName || userSession.username || 'Believer',
      authorHandle: userSession.username || 'believer',
      authorAvatar: userSession.avatarUrl || '',
      authorRole: userSession.role || 'Believer',
      content: text.trim(),
      createdAt: 'Just now',
      amensCount: 0,
    };

    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        return {
          ...p,
          comments: [newComment, ...p.comments],
        };
      }
      return p;
    }));

    setReplyText(prev => ({ ...prev, [postId]: '' }));
    setExpandedComments(prev => ({ ...prev, [postId]: true }));
    if (onAwardXp) onAwardXp(10, 'Fellowship encouragement posted');
    void djangoApi.addCommunityComment(postId, text.trim()).then(comment => {
      setPosts(prev => prev.map(post => post.id === postId ? { ...post, comments: [mapComment(comment), ...post.comments] } : post));
    }).catch(error => console.warn('[Community] Comment was not saved:', error));
  };

  const handlePostImageSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      setPrayerNotification('Choose an image file under 5 MB.');
      setTimeout(() => setPrayerNotification(null), 3500);
      return;
    }
    setPostImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setPostImagePreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const clearPostImage = () => {
    setPostImageFile(null);
    setPostImagePreview('');
  };

  // Create Post Submit
  const handleCreatePostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userSession.isLoggedIn) {
      onRequireAuth();
      return;
    }
    if (!postContent.trim()) return;

    const newPost: CommunityPost = {
      id: `post-${Date.now()}`,
      authorName: isAnonymous ? 'Kingdom Intercessor' : (userSession.fullName || userSession.username || 'Believer'),
      authorHandle: isAnonymous ? 'anonymous_believer' : (userSession.username || 'member'),
      authorAvatar: isAnonymous
        ? 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=120&q=80'
        : (userSession.avatarUrl || ''),
      authorRole: isAnonymous ? 'Anonymous Altar Member' : (userSession.role || 'Believer'),
      authorChurch: userSession.churchName || 'Faith Community',
      category: postCategory,
      title: postTitle.trim() || undefined,
      content: postContent.trim(),
      scriptureReference: postScripture.trim() || undefined,
      scriptureText: postScriptureText.trim() || undefined,
      imageUrl: postImagePreview || postImageUrl.trim() || undefined,
      createdAt: 'Just now',
      amensCount: 1,
      prayersCount: postCategory === 'prayer' ? 1 : 0,
      gloryCount: 1,
      sharesCount: 0,
      isAnonymous,
      tags: postTags
        ? postTags.split(' ').map(t => t.startsWith('#') ? t : `#${t}`).filter(Boolean)
        : [`#${postCategory === 'testimony' ? 'PraiseReport' : postCategory === 'prayer' ? 'PrayerAltar' : 'KingdomLiving'}`],
      comments: [],
    };

    setPosts(prev => [newPost, ...prev]);
    void djangoApi.createCommunityPost({
      category: postCategory,
      title: postTitle.trim() || undefined,
      content: postContent.trim(),
      scripture_reference: postScripture.trim() || undefined,
      scripture_text: postScriptureText.trim() || undefined,
      image_url: postImageFile ? undefined : postImageUrl.trim() || undefined,
      image: postImageFile,
      tags: newPost.tags,
      is_anonymous: isAnonymous,
    }).then(savedPost => {
      setPosts(prev => prev.map(post => post.id === newPost.id ? mapPost(savedPost) : post));
    }).catch(error => {
      setPosts(prev => prev.filter(post => post.id !== newPost.id));
      setPrayerNotification(error instanceof Error ? error.message : 'Unable to publish to the fellowship feed.');
      setTimeout(() => setPrayerNotification(null), 3500);
    });
    setShowCreateModal(false);
    
    // Reset Form
    setPostTitle('');
    setPostContent('');
    setPostScripture('');
    setPostScriptureText('');
    setPostImageUrl('');
    clearPostImage();
    setIsAnonymous(false);
    setPostTags('');
    setActiveComposerTab('write');

    if (onAwardXp) onAwardXp(30, 'New testimony / prayer published');
  };

  // Copy Post Link
  const handleCopyLink = async (post: CommunityPost) => {
    const author = post.isAnonymous ? 'a believer' : post.authorName;
    const result = await shareWithInvite({
      title: post.title || `Testimony from ${author} on Gospread`,
      text: `Read ${post.title ? `"${post.title}"` : 'this testimony'} from ${author} and stand in faith together on Gospread.`,
      path: communityPostPath(post.id),
    });
    if (result === 'copied') {
      setCopiedPostId(post.id);
      setTimeout(() => setCopiedPostId(null), 2500);
    } else if (result === 'failed') {
      setPrayerNotification('Could not copy the post link. Please allow clipboard access and try again.');
    }
  };

  // Filtered & Sorted Posts
  const filteredPosts = posts
    .filter(p => {
      const matchesCategory = activeCategory === 'all' || p.category === activeCategory;
      const matchesSearch = !searchQuery.trim() || 
        p.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.title && p.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (p.scriptureReference && p.scriptureReference.toLowerCase().includes(searchQuery.toLowerCase())) ||
        p.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'popular') return (b.amensCount + b.gloryCount) - (a.amensCount + a.gloryCount);
      if (sortBy === 'prayers') return b.prayersCount - a.prayersCount;
      return 0; // Default order
    });

  return (
    <div className="community-workspace w-full max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6 space-y-6">
      
      {/* Toast Notification */}
      <AnimatePresence>
        {prayerNotification && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-amber-500 text-slate-950 font-black text-xs shadow-2xl flex items-center gap-2.5 border border-amber-300 ring-4 ring-amber-500/20"
          >
            <Flame className="w-4 h-4 fill-slate-950 text-slate-950" />
            <span>{prayerNotification}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center justify-between gap-3 px-1">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300">Circles</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Circles</h1>
        </div>
        <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-[10px] font-bold text-emerald-300">
          <Globe className="h-3.5 w-3.5" />
          Global community
        </span>
      </div>

      <section className="rounded-3xl border border-white/[0.08] bg-slate-900/60 p-4 sm:p-5 shadow-xl backdrop-blur-xl">
        <div className="mb-4 flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-white">Voices</h2>
          <span className="text-[11px] text-slate-400">Praise, prayer, and encouragement</span>
        </div>
        <div className="flex items-start gap-4 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={handleOpenCreateModal}
            className="group flex w-16 shrink-0 flex-col items-center gap-2"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-amber-500/60 bg-amber-500/10 text-amber-300 transition group-hover:border-amber-300 group-hover:bg-amber-500/20">
              <Plus className="h-6 w-6" />
            </span>
            <span className="text-center text-[11px] font-semibold text-slate-300">Your voice</span>
          </button>
          {faithStories.map(story => (
            <button
              key={story.id}
              onClick={() => {
                setActiveStorySpotlight(story.id);
                setActiveCategory(story.type);
              }}
              aria-pressed={activeStorySpotlight === story.id}
              className="group flex w-16 shrink-0 flex-col items-center gap-2"
            >
              <span className={`rounded-full p-0.5 transition ${activeStorySpotlight === story.id ? 'bg-amber-400' : 'bg-gradient-to-tr from-amber-500 via-orange-400 to-amber-200 group-hover:scale-105'}`}>
                <img
                  src={story.avatar}
                  alt=""
                  className="h-13 w-13 rounded-full border-2 border-slate-900 object-cover"
                />
              </span>
              <span className="w-full truncate text-center text-[11px] font-semibold text-slate-300">{story.name}</span>
            </button>
          ))}
          {faithStories.length === 0 && (
            <p className="self-center py-3 text-xs text-slate-400">Be the first to share a voice with the community.</p>
          )}
        </div>
      </section>

      <section className="relative overflow-hidden rounded-3xl border border-amber-400/20 bg-gradient-to-r from-amber-500/15 via-slate-900 to-slate-900 p-4 sm:p-5 shadow-xl">
        <div className="pointer-events-none absolute -right-8 -top-12 h-40 w-40 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
              <Flame className="h-6 w-6 fill-amber-300" />
            </span>
            <div>
              <div className="mb-1 flex items-center gap-2">
                <h2 className="text-base font-extrabold text-white">Live Altar</h2>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-300">24/7</span>
              </div>
              <p className="text-xs text-slate-300">Join the community in prayer and stand together in faith.</p>
            </div>
          </div>
          <button
            onClick={() => {
              if (onAwardXp) onAwardXp(10, 'Joined 24/7 Silent Agreement Altar');
              setPrayerNotification('Connected to 24/7 Global Agreement Altar 🙏');
              setTimeout(() => setPrayerNotification(null), 3000);
            }}
            className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-amber-500/15 transition hover:bg-amber-300 active:scale-95"
          >
            <FlameKindling className="h-4 w-4" />
            Join Room
            <span className="text-[10px] font-bold opacity-70">+10 XP</span>
          </button>
        </div>
      </section>

      {/* 🧭 3. NAVIGATION TABS, SORTING & SEARCH BAR */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900/70 p-2.5 rounded-2xl border border-white/[0.08] backdrop-blur-md">
        
        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {[
            { id: 'all', label: 'All Voices', icon: Globe },
            { id: 'testimony', label: '🔥 Miracles & Testimonies' },
            { id: 'prayer', label: '🙏 Prayer Wall' },
            { id: 'reflection', label: '📖 Sermon Word' },
            { id: 'discussion', label: '💬 Discussions' },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveCategory(tab.id as PostCategory);
                  setActiveStorySpotlight(null);
                }}
                className={`relative flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                  isActive
                    ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20 font-black'
                    : 'bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {Icon && <Icon className="w-3.5 h-3.5" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search & Sort Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search the fellowship..."
              className="w-full bg-slate-950/90 border border-slate-700/80 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="bg-slate-950/90 border border-slate-700/80 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-amber-400"
          >
            <option value="recent">⏱️ Newest First</option>
            <option value="popular">🔥 Most Amens</option>
            <option value="prayers">🙏 Most Prayers</option>
          </select>
        </div>
      </div>

      {/* 🏛️ 4. MAIN 2-COLUMN COMMUNITY GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-[210px_minmax(0,700px)_280px] gap-5 xl:gap-6">

        {/* LEFT EDITORIAL RAIL */}
        <aside className="community-left-rail hidden lg:flex">
          <div>
            <div className="community-rail-title">Circles</div>
            <nav className="community-rail-nav" aria-label="Circle filters">
              {[
                { id: 'all', label: 'Everything', icon: Globe },
                { id: 'testimony', label: 'Praise Reports', icon: Flame },
                { id: 'prayer', label: 'Prayer Altar', icon: HandHeart },
                { id: 'reflection', label: 'Sermon Word', icon: BookOpen },
                { id: 'discussion', label: 'Discussions', icon: MessageSquare },
              ].map(tab => {
                const Icon = tab.icon;
                const isActive = activeCategory === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveCategory(tab.id as PostCategory);
                      setActiveStorySpotlight(null);
                    }}
                    className={`community-rail-item ${isActive ? 'active' : ''}`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4" />
                      {tab.label}
                    </span>
                    {isActive && <span className="community-rail-dot" />}
                  </button>
                );
              })}
            </nav>
          </div>

          <div>
            <div className="community-rail-title">Personal Archive</div>
            <nav className="community-rail-nav" aria-label="Personal community views">
              <button type="button" className="community-rail-item" onClick={() => setSortBy('popular')}>
                <span className="flex items-center gap-2"><Award className="h-4 w-4" /> Popular voices</span>
              </button>
              <button
                type="button"
                className="community-rail-item"
                onClick={() => setActiveCategory('prayer')}
              >
                <span className="flex items-center gap-2"><Bookmark className="h-4 w-4" /> Prayer wall</span>
              </button>
            </nav>
          </div>

          <div className="community-shortcut-card">
            <div className="community-rail-title px-0">Community</div>
            <p>Share what God is doing and stand with others in faith.</p>
          </div>
        </aside>
        
        {/* LEFT / CENTER: POST FEED (2 Cols on lg) */}
        <div className="min-w-0 space-y-4">
          
            {/* Quick Inline Composer Trigger */}
          <div className="p-4 rounded-3xl bg-slate-900/60 border border-white/[0.08] backdrop-blur-xl shadow-lg flex items-center gap-3">
            {userSession.avatarUrl ? (
              <img
                src={userSession.avatarUrl}
                alt={userSession.fullName || 'User'}
                className="w-10 h-10 rounded-2xl object-cover ring-2 ring-amber-400 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center justify-center font-bold text-sm shrink-0">
                {userSession.fullName ? userSession.fullName.charAt(0).toUpperCase() : <User className="w-5 h-5" />}
              </div>
            )}
            <button
              onClick={handleOpenCreateModal}
              className="flex-1 bg-slate-950/80 hover:bg-slate-800/80 border border-slate-700/80 rounded-2xl px-4 py-2.5 text-left text-xs text-slate-400 flex items-center justify-between transition group"
            >
              <span>Share a testimony, prayer request, or scripture revelation...</span>
              <Sparkles className="w-4 h-4 text-amber-400 group-hover:scale-110 transition" />
            </button>
          </div>

          {/* Posts List */}
          {filteredPosts.length === 0 ? (
            <div className="text-center py-16 px-4 bg-slate-900/40 rounded-3xl border border-white/[0.06] space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-white">No community posts found</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Be the first to share a praise report or prayer request in this category!
              </p>
              <button
                onClick={handleOpenCreateModal}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
              >
                Create New Post
              </button>
            </div>
          ) : (
            filteredPosts.map((post) => {
              const isCommentsOpen = expandedComments[post.id];
              const isAudioPlaying = playingAudioId === post.id;

              return (
                <motion.div
                  key={post.id}
                  id={`community-post-${post.id}`}
                  layout
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`rounded-3xl bg-slate-900/70 border transition-all duration-300 shadow-xl overflow-hidden backdrop-blur-xl ${
                    selectedPostId === post.id ? 'border-amber-400 ring-2 ring-amber-400/30' : 'border-white/[0.08] hover:border-amber-500/30'
                  }`}
                >
                  {/* Post Header */}
                  <div className="p-4 sm:p-5 pb-3 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        {post.authorAvatar ? (
                          <img
                            src={post.authorAvatar}
                            alt={post.authorName}
                            className="w-11 h-11 rounded-2xl object-cover ring-2 ring-amber-400/80 shadow-md"
                          />
                        ) : (
                          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 text-slate-300 ring-2 ring-amber-400/80">
                            <User className="h-5 w-5" aria-hidden="true" />
                          </span>
                        )}
                        {post.category === 'testimony' && (
                          <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-amber-500 border-2 border-slate-900 flex items-center justify-center text-[10px]">
                            🙌
                          </span>
                        )}
                        {post.category === 'prayer' && (
                          <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-blue-500 border-2 border-slate-900 flex items-center justify-center text-[10px]">
                            🙏
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {post.isAnonymous ? (
                            <h4 className="text-sm font-bold text-white">{post.authorName}</h4>
                          ) : (
                            <button type="button" onClick={() => onOpenUserProfile(post.authorHandle)} className="text-sm font-bold text-white hover:text-amber-300">
                              {post.authorName}
                            </button>
                          )}
                          {!post.isAnonymous && <span className="text-[11px] text-amber-400 font-mono">@{post.authorHandle}</span>}
                          <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700 font-medium">
                            {post.authorRole}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                          <span className="flex items-center gap-1 text-slate-300">
                            <Church className="w-3 h-3 text-amber-400" /> {post.authorChurch}
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-500" /> {post.createdAt}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Category Badge */}
                    <div className="shrink-0">
                      {post.category === 'testimony' && (
                        <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-black uppercase tracking-wider shadow-sm">
                          Praise Report 🙌
                        </span>
                      )}
                      {post.category === 'prayer' && (
                        <span className="px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[10px] font-black uppercase tracking-wider shadow-sm">
                          Prayer Altar 🙏
                        </span>
                      )}
                      {post.category === 'reflection' && (
                        <span className="px-3 py-1 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-black uppercase tracking-wider shadow-sm">
                          Sermon Word 📖
                        </span>
                      )}
                      {post.category === 'discussion' && (
                        <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black uppercase tracking-wider shadow-sm">
                          Discussion 💬
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Post Content Body */}
                  <div className="px-4 sm:px-5 space-y-3.5">
                    {post.title && (
                      <h3 className="text-base sm:text-lg font-black text-white leading-snug tracking-tight">
                        {post.title}
                      </h3>
                    )}

                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                      {post.content}
                    </p>

                    {getPostQuote(post.content) && (
                      <blockquote className="community-quote-card relative overflow-hidden px-4 py-4 sm:px-5 sm:py-5">
                        <Quote className="absolute right-3 top-3 h-10 w-10 opacity-10" aria-hidden="true" />
                        <div className="pr-10">
                          <p className="text-sm sm:text-base font-serif italic leading-relaxed">
                            "{getPostQuote(post.content)}"
                          </p>
                          <footer className="mt-3 flex items-center justify-between gap-3">
                            <span className="text-[10px] font-bold uppercase tracking-[0.14em] opacity-70">
                              {post.isAnonymous ? 'Intercessor' : post.authorName}
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setQuoteCardPost(post)}
                                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold transition hover:opacity-80"
                                title="Create quote image"
                              >
                                <ImageIcon className="h-3 w-3" />
                                Image card
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const quote = `"${getPostQuote(post.content)}" — ${post.isAnonymous ? 'Intercessor' : post.authorName}`;
                                  navigator.clipboard.writeText(quote)
                                    .then(() => setPrayerNotification('Quote copied to clipboard'))
                                    .catch(() => setPrayerNotification('Could not copy the quote'));
                                  setTimeout(() => setPrayerNotification(null), 2500);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold transition hover:opacity-80"
                                title="Copy quote"
                              >
                                <Copy className="h-3 w-3" />
                                Copy quote
                              </button>
                            </div>
                          </footer>
                        </div>
                      </blockquote>
                    )}

                    {/* 📖 Illuminated Scripture Card */}
                    {post.scriptureReference && (
                      <div className="relative p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/30 space-y-2 overflow-hidden shadow-inner">
                        <Quote className="w-8 h-8 text-amber-500/15 absolute right-3 bottom-2 pointer-events-none" />
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                            <BookOpen className="w-4 h-4 text-amber-400" />
                            <span>{post.scriptureReference}</span>
                          </div>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(`${post.scriptureReference}: ${post.scriptureText || ''}`)
                                .then(() => setPrayerNotification(`Copied ${post.scriptureReference} to clipboard 📋`))
                                .catch(() => setPrayerNotification('Could not copy the scripture. Please allow clipboard access and try again.'));
                              setTimeout(() => setPrayerNotification(null), 2500);
                            }}
                            className="text-[10px] text-amber-300/80 hover:text-amber-200 font-bold flex items-center gap-1 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20"
                            title="Copy scripture"
                          >
                            <Copy className="w-3 h-3" /> Copy Verse
                          </button>
                        </div>
                        {post.scriptureText && (
                          <p className="text-xs sm:text-sm text-amber-100 font-serif italic leading-relaxed">
                            {post.scriptureText}
                          </p>
                        )}
                      </div>
                    )}

                    {/* 🎙️ Voice Testimony Audio Player Snippet */}
                    {post.audioSnippetTitle && (
                      <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => setPlayingAudioId(isAudioPlaying ? null : post.id)}
                            className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold hover:bg-amber-400 transition shrink-0"
                          >
                            {isAudioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-slate-950" />}
                          </button>
                          <div>
                            <div className="text-xs font-bold text-white flex items-center gap-1.5">
                              <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                              <span>{post.audioSnippetTitle}</span>
                            </div>
                            <div className="text-[10px] text-slate-400">Audio Testimony • {post.audioSnippetDuration}</div>
                          </div>
                        </div>

                        {/* Animated waveform visualizer */}
                        <div className="flex items-center gap-1 h-5">
                          {[40, 70, 90, 60, 100, 50, 80, 60, 90, 40].map((h, i) => (
                            <span
                              key={i}
                              style={{ height: isAudioPlaying ? `${h}%` : '30%' }}
                              className={`w-1 rounded-full transition-all duration-200 ${
                                isAudioPlaying ? 'bg-amber-400' : 'bg-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Optional High-Resolution Image */}
                    {post.imageUrl && (
                      <div className="community-photo-frame rounded-2xl overflow-hidden border border-slate-800 max-h-80 bg-slate-950 shadow-md">
                        <img
                          src={post.imageUrl}
                          alt="Post Media"
                          className="w-full h-full object-cover hover:scale-105 transition duration-500"
                        />
                      </div>
                    )}

                    {/* Recent Intercessors Avatar Stack */}
                    {post.category === 'prayer' && post.recentIntercessors && post.recentIntercessors.length > 0 && (
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-2">
                          <div className="flex -space-x-2 overflow-hidden">
                            {post.recentIntercessors.map((avatar, idx) => (
                              <img
                                key={idx}
                                src={avatar}
                                alt="Intercessor"
                                className="inline-block h-6 w-6 rounded-full ring-2 ring-slate-900 object-cover"
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-slate-300 font-medium">
                            <strong className="text-amber-400">{post.prayersCount} believers</strong> standing in agreement
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Tags */}
                    {post.tags && post.tags.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        {post.tags.map((tag, idx) => (
                          <button
                            key={idx}
                            onClick={() => setSearchQuery(tag)}
                            className="text-[11px] font-medium text-amber-400/90 hover:text-amber-300 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800 hover:border-amber-500/40 transition"
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Reaction Action Bar */}
                  <div className="mt-4 px-4 sm:px-5 py-3 border-t border-white/[0.08] bg-slate-950/50 flex items-center justify-between gap-2 flex-wrap text-xs">
                    
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                      
                      {/* Amen Button */}
                      <button
                        onClick={() => handleToggleAmen(post.id)}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-bold transition active:scale-95 ${
                          post.hasAmened
                            ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                            : 'bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-amber-400 border border-slate-800'
                        }`}
                        title="Agree in faith (Amen)"
                      >
                        <span className="text-sm">🙌</span>
                        <span>Amen</span>
                        <span className="text-[11px] font-mono opacity-90">({post.amensCount})</span>
                      </button>

                      {/* "I Prayed for You" Intercessory Button */}
                      <button
                        onClick={() => handleTogglePrayed(post.id)}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-bold transition active:scale-95 ${
                          post.hasPrayed
                            ? 'bg-blue-500 text-white shadow-md shadow-blue-500/25'
                            : 'bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-blue-400 border border-slate-800'
                        }`}
                        title="I prayed for this request right now"
                      >
                        <span className="text-sm">🙏</span>
                        <span>{post.hasPrayed ? 'Prayed' : 'I Prayed'}</span>
                        <span className="text-[11px] font-mono opacity-90">({post.prayersCount})</span>
                      </button>

                      {/* Glory to God Button */}
                      <button
                        onClick={() => handleToggleGlory(post.id)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold transition active:scale-95 ${
                          post.hasGlory
                            ? 'bg-pink-500 text-white shadow-md shadow-pink-500/25'
                            : 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-pink-400 border border-slate-800'
                        }`}
                        title="Glory to God"
                      >
                        <Flame className="w-3.5 h-3.5" />
                        <span className="text-[11px] font-mono">{post.gloryCount}</span>
                      </button>

                      {/* Comments Toggle Button */}
                      <button
                        onClick={() => setExpandedComments(prev => ({ ...prev, [post.id]: !prev[post.id] }))}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 font-bold transition"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                        <span>Replies</span>
                        <span className="text-[11px] font-mono opacity-90">({post.comments.length})</span>
                      </button>
                    </div>

                    {/* Secondary Actions */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleToggleBookmark(post.id)}
                        className={`p-2 rounded-xl transition ${
                          post.hasBookmarked
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                            : 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800'
                        }`}
                        title="Save to Spiritual Journal"
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleCopyLink(post)}
                        className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition"
                        title={copiedPostId === post.id ? 'Post link copied' : prayerNotification?.startsWith('Could not copy') ? 'Could not copy post link' : 'Share Testimony'}
                      >
                        {copiedPostId === post.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : prayerNotification?.startsWith('Could not copy') ? <X className="w-3.5 h-3.5 text-red-400" /> : <Share2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Expandable Comments Section */}
                  <AnimatePresence>
                    {isCommentsOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="px-4 sm:px-5 py-4 border-t border-white/[0.08] bg-slate-950/80 space-y-4"
                      >
                        {/* Quick Encouragement Chips */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Quick word:</span>
                          {[
                            'Amen! Standing with you 🙌',
                            'Glory to God! 🔥',
                            'Praying right now 🙏',
                            'God is faithful! ❤️',
                            'By His stripes! 🕊️'
                          ].map((chip, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => handleAddComment(post.id, chip)}
                              className="text-[11px] px-2.5 py-1 rounded-full bg-slate-900 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 border border-slate-800 hover:border-amber-500/40 transition font-medium"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>

                        {/* Reply Input Form */}
                        <div className="flex items-center gap-2">
                          {userSession.avatarUrl ? (
                            <img
                              src={userSession.avatarUrl}
                              alt={userSession.fullName || 'User'}
                              className="w-8 h-8 rounded-xl object-cover ring-1 ring-amber-400 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center justify-center font-bold text-xs shrink-0">
                              {userSession.fullName ? userSession.fullName.charAt(0).toUpperCase() : <User className="w-4 h-4" />}
                            </div>
                          )}
                          <input
                            type="text"
                            value={replyText[post.id] || ''}
                            onChange={(e) => setReplyText({ ...replyText, [post.id]: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleAddComment(post.id);
                              }
                            }}
                            placeholder="Write an encouraging reply or prayer word..."
                            className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 placeholder:text-slate-500 transition"
                          />
                          <button
                            onClick={() => handleAddComment(post.id)}
                            className="p-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition shadow-sm"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Comments List */}
                        {post.comments.length > 0 && (
                          <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                            {post.comments.map((comment) => (
                              <div key={comment.id} className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-1">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <img
                                      src={comment.authorAvatar}
                                      alt={comment.authorName}
                                      className="w-6 h-6 rounded-lg object-cover"
                                    />
                                    <button type="button" onClick={() => onOpenUserProfile(comment.authorHandle)} className="text-xs font-bold text-white hover:text-amber-300">
                                      {comment.authorName}
                                    </button>
                                    <span className="text-[10px] text-amber-400/90 font-mono">@{comment.authorHandle}</span>
                                  </div>
                                  <span className="text-[10px] text-slate-500">{comment.createdAt}</span>
                                </div>
                                <p className="text-xs text-slate-300 pl-8 leading-relaxed">{comment.content}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })
          )}
        </div>

        {/* RIGHT SIDEBAR: COMMUNITY ALTAR WIDGETS */}
        <div className="space-y-5">
          
          {/* 1. MY DISCIPLESHIP WITNESS CARD */}
          <div className="p-5 rounded-3xl bg-slate-900/70 border border-white/[0.08] shadow-xl space-y-4 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> My Kingdom Witness
              </span>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                ACTIVE
              </span>
            </div>

            <div className="flex items-center gap-3">
              {userSession.avatarUrl ? (
                <img
                  src={userSession.avatarUrl}
                  alt={userSession.fullName || userSession.username || 'User'}
                  className="w-12 h-12 rounded-2xl object-cover ring-2 ring-amber-400 shadow-md"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center justify-center font-bold text-base shadow-md">
                  {userSession.fullName ? userSession.fullName.charAt(0).toUpperCase() : <User className="w-6 h-6" />}
                </div>
              )}
              <div>
                <h4 className="text-sm font-bold text-white">{userSession.fullName || userSession.username || 'Believer'}</h4>
                {userSession.username && <p className="text-xs text-amber-400 font-mono">@{userSession.username}</p>}
                <p className="text-[11px] text-slate-400">{userSession.churchName || 'Faith Community'}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 text-center">
                <div className="text-xs font-black text-amber-400 flex items-center justify-center gap-1">
                  <Flame className="w-4 h-4 fill-amber-400" /> {streakDays} Days
                </div>
                <div className="text-[9px] text-slate-400 uppercase font-bold mt-0.5">Grace Streak</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 text-center">
                <div className="text-xs font-black text-amber-300 flex items-center justify-center gap-1">
                  <Sparkles className="w-4 h-4" /> {praiseXp} XP
                </div>
                <div className="text-[9px] text-slate-400 uppercase font-bold mt-0.5">Praise Power</div>
              </div>
            </div>

            <button
              onClick={handleOpenCreateModal}
              className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20 active:scale-95"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Share My Testimony (+30 XP)</span>
            </button>
          </div>

          {/* 2. TRENDING ALTAR TOPICS */}
          <div className="p-5 rounded-3xl bg-slate-900/70 border border-white/[0.08] shadow-xl space-y-3 backdrop-blur-xl">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-400" /> Trending Altar Focuses
            </h4>
            
            <div className="space-y-2">
              {POPULAR_PRAYER_TOPICS.map((topic, i) => (
                <div
                  key={i}
                  onClick={() => setSearchQuery(topic.tag)}
                  className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 cursor-pointer transition group"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-300 group-hover:text-amber-300 transition">
                      {topic.tag}
                    </span>
                    {topic.isHot && (
                      <span className="text-[9px] px-1.5 py-0.2 bg-amber-500/20 text-amber-400 rounded-md font-bold">
                        HOT
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {topic.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 4. FAITHFUL ENCOURAGERS LEADERBOARD */}
          <div className="p-5 rounded-3xl bg-slate-900/70 border border-white/[0.08] shadow-xl space-y-3.5 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-400" /> Faithful Intercessors
              </h4>
              <span className="text-[10px] text-slate-400 font-medium">This Week</span>
            </div>

            <div className="space-y-2.5">
              {faithHeroes.length > 0 ? (
                faithHeroes.map((hero, i) => (
                  <div key={i} className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-950/70 border border-slate-800">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-bold text-amber-400">{hero.badge}</span>
                      <img src={hero.avatar} alt={hero.name} className="w-8 h-8 rounded-xl object-cover ring-1 ring-amber-400" />
                      <div>
                        <h5 className="text-xs font-bold text-white">{hero.name}</h5>
                        <span className="text-[10px] text-slate-400 font-mono">{hero.handle}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                        <span>🙏 {hero.prayersSent}</span>
                      </div>
                      <span className="text-[9px] text-slate-400">{hero.streak}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-4 px-2 text-slate-400 text-xs">
                  Be the first to share testimonies and intercede today!
                </div>
              )}
            </div>
          </div>

          {/* 5. KINGDOM GIVING MINI BANNER */}
          <div className="p-5 rounded-3xl bg-gradient-to-br from-amber-500/15 via-slate-900 to-[#141417] border border-amber-500/30 shadow-xl space-y-3">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold">
              <HandHeart className="w-4 h-4" />
              <span>Sow into Global Missions</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Support audio & video gospel transmission reaching unreached remote regions and hospital ministries.
            </p>
            {onOpenGiving && (
              <button
                onClick={onOpenGiving}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition"
              >
                Tithe & Seed Offering
              </button>
            )}
          </div>

        </div>

      </div>

      {/* 📝 5. MODERN REDESIGNED CREATE POST MODAL WITH SCRIPTURE FINDER & LIVE PREVIEW */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="community-modal-surface relative w-full max-w-2xl bg-[#121318] border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-slate-200"
            >
              {/* Header */}
              <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">Create Kingdom Post</h3>
                    <p className="text-xs text-slate-400">Share your praise report, prayer burden, or scripture reflection</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => setActiveComposerTab('write')}
                      className={`px-3 py-1 rounded-lg font-bold transition ${
                        activeComposerTab === 'write' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Compose
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveComposerTab('preview')}
                      className={`px-3 py-1 rounded-lg font-bold transition ${
                        activeComposerTab === 'preview' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Preview
                    </button>
                  </div>

                  <button
                    onClick={() => setShowCreateModal(false)}
                    className="p-2 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Form Body */}
              <form onSubmit={handleCreatePostSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                
                {activeComposerTab === 'write' ? (
                  <>
                    {/* Select Type */}
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-2">
                        Classification
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          { id: 'testimony', label: '🙌 Praise Report', desc: 'Answered prayer' },
                          { id: 'prayer', label: '🙏 Prayer Altar', desc: 'Seek agreement' },
                          { id: 'reflection', label: '📖 Sermon Word', desc: 'Bible insight' },
                          { id: 'discussion', label: '💬 Discussion', desc: 'Faith dialogue' },
                        ].map(type => (
                          <button
                            key={type.id}
                            type="button"
                            onClick={() => setPostCategory(type.id as any)}
                            className={`p-3 rounded-2xl border text-left transition ${
                              postCategory === type.id
                                ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-md ring-2 ring-amber-400/20'
                                : 'bg-slate-900/90 border-slate-800 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <div className="text-xs font-black">{type.label}</div>
                            <div className="text-[10px] text-slate-400 mt-0.5">{type.desc}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Title */}
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        Headline / Title (Optional)
                      </label>
                      <input
                        type="text"
                        value={postTitle}
                        onChange={(e) => setPostTitle(e.target.value)}
                        placeholder="e.g. Healed from 5-Year Asthma, or Prayer for Campus Mission"
                        className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 transition"
                      />
                    </div>

                    {/* Main Content */}
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        Testimony or Prayer Burden Details *
                      </label>
                      <textarea
                        rows={4}
                        required
                        value={postContent}
                        onChange={(e) => setPostContent(e.target.value)}
                        placeholder="Write what God has done or share your petition for global believers to stand in faith with you..."
                        className="w-full bg-slate-950 border border-slate-700/80 rounded-xl p-3.5 text-xs text-white focus:outline-none focus:border-amber-400 transition"
                      />
                    </div>

                    {/* Scripture Reference Helper Chips */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-300">
                          Scripture Quick-Picker
                        </label>
                        <span className="text-[10px] text-amber-400 font-bold">Tap to auto-insert</span>
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none">
                        {POPULAR_SCRIPTURE_SUGGESTIONS.map((item, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setPostScripture(item.ref);
                              setPostScriptureText(item.text);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-amber-500/20 border border-slate-800 text-[10px] text-amber-300 whitespace-nowrap font-medium transition"
                          >
                            {item.ref}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Photo */}
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        Photo (Optional)
                      </label>
                      {postImagePreview ? (
                        <div className="relative">
                          <img src={postImagePreview} alt="Post attachment preview" className="w-full max-h-56 object-cover rounded-xl border border-slate-700/80" />
                          <button
                            type="button"
                            onClick={clearPostImage}
                            className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-black/70 text-[11px] font-bold text-white hover:bg-black"
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <label className="flex items-center justify-center w-full px-3 py-4 rounded-xl border border-dashed border-slate-700 text-xs text-slate-400 hover:border-amber-400 hover:text-amber-300 cursor-pointer transition">
                          Add a photo (JPG, PNG, WebP or GIF, up to 5 MB)
                          <input type="file" accept="image/*" className="hidden" onChange={handlePostImageSelected} />
                        </label>
                      )}
                    </div>

                    {/* Scripture Reference and Tags */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          Scripture Citation
                        </label>
                        <input
                          type="text"
                          value={postScripture}
                          onChange={(e) => setPostScripture(e.target.value)}
                          placeholder="e.g. Psalm 103:2-3 or Isaiah 40:31"
                          className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          Tags (#miracles #healing)
                        </label>
                        <input
                          type="text"
                          value={postTags}
                          onChange={(e) => setPostTags(e.target.value)}
                          placeholder="#miracles #faith #praise"
                          className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
                        />
                      </div>
                    </div>

                    {/* Scripture Quote Body */}
                    {postScripture && (
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          Scripture Text Quote
                        </label>
                        <textarea
                          rows={2}
                          value={postScriptureText}
                          onChange={(e) => setPostScriptureText(e.target.value)}
                          placeholder="e.g. “Bless the Lord, O my soul, and forget not all His benefits...”"
                          className="w-full bg-slate-950 border border-slate-700/80 rounded-xl p-3 text-xs text-amber-200/90 italic font-serif"
                        />
                      </div>
                    )}

                    {/* Anonymous Prayer Checkbox */}
                    <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                      <div>
                        <h5 className="text-xs font-bold text-white">Post Anonymously</h5>
                        <p className="text-[11px] text-slate-400">Hide your personal identity for sensitive prayer requests.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={isAnonymous}
                        onChange={(e) => setIsAnonymous(e.target.checked)}
                        className="accent-amber-500 w-4 h-4 cursor-pointer"
                      />
                    </div>
                  </>
                ) : (
                  /* 🔍 LIVE PREVIEW TAB */
                  <div className="space-y-4 py-2">
                    <div className="p-4 rounded-3xl bg-slate-900 border border-white/[0.08] space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={isAnonymous ? 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=120&q=80' : (userSession.avatarUrl || 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=80')}
                            alt="Author"
                            className="w-10 h-10 rounded-2xl object-cover ring-2 ring-amber-400"
                          />
                          <div>
                            <div className="text-xs font-bold text-white">
                              {isAnonymous ? 'Kingdom Intercessor' : (userSession.fullName || 'You')}
                            </div>
                            <div className="text-[10px] text-slate-400">Just now • Preview</div>
                          </div>
                        </div>
                        <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold uppercase">
                          {postCategory}
                        </span>
                      </div>

                      {postTitle && <h4 className="text-sm font-bold text-white">{postTitle}</h4>}
                      <p className="text-xs text-slate-300 leading-relaxed">{postContent || '(No content entered yet)'}</p>

                      {(postImagePreview || postImageUrl) && (
                        <img
                          src={postImagePreview || postImageUrl}
                          alt="Attached post image"
                          className="w-full max-h-56 rounded-xl border border-slate-700/80 object-cover"
                        />
                      )}

                      {postScripture && (
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-1">
                          <div className="text-xs font-bold text-amber-400">{postScripture}</div>
                          {postScriptureText && <p className="text-xs text-amber-200 italic font-serif">{postScriptureText}</p>}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Footer Buttons */}
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-[11px] text-amber-400 font-bold flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> +30 Praise XP on publish
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(false)}
                      className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow-md shadow-amber-500/20 transition flex items-center gap-1.5 active:scale-95"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish to Global Feed</span>
                    </button>
                  </div>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {quoteCardPost && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label="Quote image generator"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setQuoteCardPost(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="community-modal-surface w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl border p-4 sm:p-5"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold">Quote image card</h3>
                  <p className="text-xs text-slate-400">Choose a theme and download a 1080 x 1080 PNG.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setQuoteCardPost(null)}
                  className="rounded-full border p-2 transition hover:opacity-80"
                  aria-label="Close quote image generator"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
                <div className="overflow-hidden rounded-2xl border bg-black/10 p-2">
                  <canvas
                    ref={quoteCardCanvasRef}
                    className="block h-auto w-full rounded-xl"
                    aria-label="Generated quote card preview"
                  />
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-xs font-bold">Card theme</label>
                    <div className="grid grid-cols-3 gap-2 md:grid-cols-1">
                      {(['paper', 'sepia', 'obsidian'] as const).map(style => (
                        <button
                          key={style}
                          type="button"
                          onClick={() => setQuoteCardStyle(style)}
                          className={`rounded-xl border px-3 py-2 text-xs font-bold capitalize transition ${
                            quoteCardStyle === style ? 'ring-2 ring-sky-400' : 'hover:opacity-80'
                          }`}
                        >
                          {style}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const canvas = quoteCardCanvasRef.current;
                      if (!canvas) return;
                      canvas.toBlob(blob => {
                        if (!blob) return;
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement('a');
                        link.href = url;
                        link.download = `gospread-quote-${quoteCardPost.id}.png`;
                        link.click();
                        URL.revokeObjectURL(url);
                        setPrayerNotification('Quote image downloaded');
                        setTimeout(() => setPrayerNotification(null), 2500);
                      }, 'image/png');
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-xs font-black text-white shadow-lg transition hover:bg-sky-400"
                  >
                    <Download className="h-4 w-4" />
                    Download PNG
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default FellowshipCommunityHub;
