import React from 'react';
import { ShieldCheck, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import gospreadLogoImg from '../assets/images/gospread_logo_1788335418034.jpg';

export interface GivingTarget {
  id: string;
  name: string;
  avatar?: string;
  type: 'platform' | 'church' | 'artiste' | 'creator';
  categoryTitle?: string;
}

interface GivingModalProps {
  target?: GivingTarget | null;
  onClose: () => void;
  onPaymentSuccess: (amount: number, targetName: string, givingType: string) => void;
}

export default function GivingModal({ target, onClose }: GivingModalProps) {
  const recipient: GivingTarget = target || {
    id: 'platform-global',
    name: 'Gospread-Web (Gospel TV)',
    avatar: 'https://images.unsplash.com/photo-1510511459019-5dda7724fd87?auto=format&fit=crop&w=120&q=80',
    type: 'platform',
    categoryTitle: 'Kingdom Broadcasting & Partner Pass'
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 font-sans">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          className="relative w-full max-w-lg"
        >
          <button
            onClick={onClose}
            className="absolute -top-12 right-0 p-2 rounded-full text-slate-300 hover:text-white bg-slate-900/60 hover:bg-slate-800 transition z-20"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative overflow-hidden rounded-3xl bg-white border border-slate-100 p-6 sm:p-8 text-center shadow-2xl">
            <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-amber-400 via-orange-500 to-amber-300" />

            <div className="mx-auto mb-5 w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-amber-300 p-0.5 shadow-lg shadow-amber-500/20">
              <div className="w-full h-full rounded-[14px] bg-slate-950 p-1">
                <img
                  src={gospreadLogoImg}
                  alt="Gospread"
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-[11px] object-cover"
                />
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-black uppercase tracking-[0.18em]">
              <Sparkles className="w-3.5 h-3.5" />
              Coming Soon
            </span>

            <h2 className="mt-4 text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
              Secure Giving Is Almost Here
            </h2>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600 max-w-md mx-auto">
              We are preparing a safe and reliable payment gateway for Gospread.
              Mobile money and card giving will be available here soon.
            </p>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-left">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">For your protection</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Payments are currently paused. Please do not enter card details or mobile money PINs while this feature is marked Coming Soon.
                  </p>
                </div>
              </div>
            </div>

            {recipient.name && (
              <p className="mt-5 text-xs font-semibold text-slate-500">
                Preparing giving for <span className="text-slate-800">{recipient.name}</span>
              </p>
            )}

            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full sm:w-auto px-8 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-sm shadow-lg transition"
            >
              Got It
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
