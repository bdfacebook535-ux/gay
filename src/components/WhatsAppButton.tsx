import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getWhatsAppUrl } from '../lib/bdData';

export const WhatsAppButton: React.FC = () => {
  const { settings } = useStore();
  const displayNumber = settings.socialLinks?.whatsapp || '01601378598';
  const waHref = getWhatsAppUrl(displayNumber, 'Hello SHOKH Support, I need assistance with an order or product.');

  return (
    <a
      href={waHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat on WhatsApp support ${displayNumber}`}
      className="fixed bottom-5 right-5 z-40 no-print inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[#006A4E] hover:bg-[#00523C] text-white shadow-lg border border-white/15 transition-all duration-200 hover:-translate-y-0.5"
    >
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#D91E36] opacity-75" />
        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#D91E36]" />
      </span>
      <MessageCircle className="w-4 h-4 shrink-0" />
      <div className="flex flex-col leading-none text-left">
        <span className="text-[10px] uppercase tracking-wider text-emerald-100 font-medium">WhatsApp Help</span>
        <span className="text-xs font-mono-num font-semibold">{displayNumber}</span>
      </div>
    </a>
  );
};
