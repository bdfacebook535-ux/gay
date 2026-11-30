import React, { useCallback, useEffect, useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { CmsPage as CmsPageType } from '../types/shokh';

export const CmsPage: React.FC<{ slug: string }> = ({ slug }) => {
  const { apiFetch, navigate, subscribeDbEvents } = useStore();
  const [page, setPage] = useState<CmsPageType | null>(null);
  const [loading, setLoading] = useState(true);

  const loadPage = useCallback(
    (silent = false) => {
      if (!silent) setLoading(true);
      apiFetch<CmsPageType>(`/api/pages/${slug}`)
        .then(setPage)
        .catch(() => setPage(null))
        .finally(() => {
          if (!silent) setLoading(false);
        });
    },
    [apiFetch, slug]
  );

  useEffect(() => {
    loadPage(false);
  }, [loadPage]);

  useEffect(() => {
    return subscribeDbEvents((ev) => {
      if (ev.type === 'db:change' && ev.entity === 'content') {
        loadPage(true);
      }
    });
  }, [loadPage, subscribeDbEvents]);

  if (loading) {
    return <main className="max-w-3xl mx-auto px-4 py-16 text-sm text-[#5A6C64]">Loading page...</main>;
  }

  if (!page) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#081C15]">Page not found</h1>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-4 px-5 py-2.5 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E]"
        >
          Return Home
        </button>
      </main>
    );
  }

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-8 py-14">
      <div className="bg-white border border-[#DFE4DF] rounded-2xl p-8 sm:p-10">
        <p className="text-xs font-semibold tracking-[0.18em] text-[#C8102E] uppercase">SHOKH INFORMATION</p>
        <h1 className="mt-2 text-3xl font-bold text-[#081C15]">{page.title}</h1>
        <div className="mt-6 text-sm text-[#2D3F38] leading-7 whitespace-pre-line">{page.content}</div>

        {slug === 'contact' && (
          <div className="mt-8 p-5 rounded-xl bg-[#F7F6F1] border border-[#DFE4DF] flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#006A4E]">Direct Bangladesh Support</p>
              <p className="text-sm font-medium text-[#10201A] mt-1">
                WhatsApp & Hotline: <span className="font-mono-num">+880 1601-378598 (01601378598)</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="tel:+8801601378598"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#006A4E] text-[#006A4E] text-xs font-medium hover:bg-[#006A4E] hover:text-white transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call 01601378598</span>
              </a>
              <a
                href="https://wa.me/8801601378598?text=Hello%20SHOKH%20Bangladesh%20Support."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#006A4E] text-white text-xs font-medium hover:bg-[#C8102E] transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp 01601378598</span>
              </a>
            </div>
          </div>
        )}

        <p className="mt-8 pt-4 border-t border-[#EFECE4] text-xs text-[#8A9A92] font-mono-num">
          Last updated: {page.updatedAt.slice(0, 10)}
        </p>
      </div>
    </main>
  );
};
