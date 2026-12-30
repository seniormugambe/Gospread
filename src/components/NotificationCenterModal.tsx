import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, BellRing, Bookmark, CalendarDays, CheckCheck, Heart, MessageCircle, Newspaper, UserPlus, X } from 'lucide-react';
import { GospreadNotification } from '../services/djangoApi';

interface NotificationCenterModalProps {
  isOpen: boolean;
  notifications: GospreadNotification[];
  unreadCount: number;
  onClose: () => void;
  onMarkRead: (notificationId: number) => void;
  onMarkAllRead: () => void;
  onOpenNotification: (notification: GospreadNotification) => void;
}

const NotificationIcon = ({ kind }: { kind: GospreadNotification['kind'] }) => {
  if (kind === 'live_started') return <BellRing className="w-4 h-4 text-amber-400" />;
  if (kind === 'event') return <CalendarDays className="w-4 h-4 text-sky-400" />;
  if (kind === 'new_content') return <Newspaper className="w-4 h-4 text-emerald-400" />;
  if (kind === 'daily_digest' || kind === 'weekly_digest') return <Newspaper className="w-4 h-4 text-violet-400" />;
  if (kind === 'social_like') return <Heart className="w-4 h-4 text-rose-400" />;
  if (kind === 'comment') return <MessageCircle className="w-4 h-4 text-sky-400" />;
  if (kind === 'prayer') return <BellRing className="w-4 h-4 text-amber-400" />;
  if (kind === 'follow') return <UserPlus className="w-4 h-4 text-emerald-400" />;
  if (kind === 'bookmark') return <Bookmark className="w-4 h-4 text-violet-400" />;
  return <Bell className="w-4 h-4 text-slate-400" />;
};

const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  notifications,
  unreadCount,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onOpenNotification,
}) => (
  <AnimatePresence>
    {isOpen && (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[80] flex items-start justify-center sm:justify-end p-0 sm:p-4 bg-black/50 backdrop-blur-sm"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <motion.section
          initial={{ opacity: 0, y: -12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.98 }}
          className="w-full sm:w-[390px] sm:max-h-[calc(100dvh-2rem)] h-full sm:h-auto bg-[#121214] border border-slate-800 sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col"
        >
          <header className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-white">Notifications</h2>
              <p className="text-[10px] text-slate-400">{unreadCount} unread</p>
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="p-2 rounded-xl text-slate-400 hover:text-amber-300 hover:bg-slate-800"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-4 h-4" />
                </button>
              )}
              <button type="button" onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800" title="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          <div className="overflow-y-auto p-2 space-y-1">
            {notifications.length === 0 ? (
              <div className="py-16 text-center">
                <Bell className="w-8 h-8 mx-auto text-slate-600 mb-3" />
                <p className="text-xs font-bold text-slate-300">No notifications yet</p>
                <p className="text-[11px] text-slate-500 mt-1">Follow ministries to receive live and new-content alerts.</p>
              </div>
            ) : notifications.map((notification) => (
              <button
                type="button"
                key={notification.id}
                onClick={() => {
                  onMarkRead(notification.id);
                  onOpenNotification(notification);
                }}
                className={`w-full text-left p-3 rounded-2xl border transition flex gap-3 ${
                  notification.is_read
                    ? 'border-transparent hover:bg-slate-900/70'
                    : 'border-amber-500/20 bg-amber-500/[0.07] hover:bg-amber-500/[0.12]'
                }`}
              >
                <div className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                  <NotificationIcon kind={notification.kind} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white">{notification.title}</p>
                  {notification.body && <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{notification.body}</p>}
                  <p className="text-[10px] text-slate-500 mt-1">
                    {notification.church ? `${notification.church} · ` : ''}
                    {new Date(notification.created_at).toLocaleString()}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </motion.section>
      </motion.div>
    )}
  </AnimatePresence>
);

export default NotificationCenterModal;
