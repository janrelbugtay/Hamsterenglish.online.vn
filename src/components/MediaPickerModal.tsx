import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  X,
  Loader2,
  Link as LinkIcon,
  Upload,
  Image as ImageIcon,
  Film,
  Sticker,
  Layers,
  Eye,
  Check,
} from 'lucide-react';
import {
  searchStudyMedia,
  searchGifsMultiSource,
  getFeaturedStudyCartoons,
  PhotoSearchResult,
  GifSearchResult,
  normalizeKeyword,
} from '../utils/mediaAndPresets';

interface MediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (mediaUrl: string) => void;
  initialQuery?: string;
  defaultTab?: 'media' | 'photos' | 'giphy' | 'upload';
}

type TopTab = 'media' | 'upload';
type MediaSubTab = 'photos' | 'stickers' | 'giphy';

const MEDIA_SUB_TABS: {
  id: MediaSubTab;
  label: string;
  icon: React.FC<{ size?: number; className?: string }>;
}[] = [
  { id: 'photos', label: 'Photos', icon: ImageIcon },
  { id: 'stickers', label: 'GIPHY Sticker', icon: Sticker },
  { id: 'giphy', label: 'GIPHY', icon: Film },
];

export function MediaPickerModal({
  isOpen,
  onClose,
  onSelect,
  initialQuery = '',
  defaultTab = 'media',
}: MediaPickerModalProps) {
  const [activeTab, setActiveTab] = useState<TopTab>(defaultTab === 'upload' ? 'upload' : 'media');
  const [mediaSubTab, setMediaSubTab] = useState<MediaSubTab>('stickers');
  const [query, setQuery] = useState('');

  const [photoResults, setPhotoResults] = useState<PhotoSearchResult[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const [gifResults, setGifResults] = useState<GifSearchResult[]>([]);
  const [failedUrls, setFailedUrls] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [inspectedItem, setInspectedItem] = useState<PhotoSearchResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  const runPhotoSearch = async (
    searchWord: string,
    nextPage: number = 1,
    append: boolean = false
  ) => {
    const clean = searchWord.trim();
    const seq = ++requestSeqRef.current;

    if (abortRef.current) {
      abortRef.current.abort();
    }

    if (!clean) {
      setPhotoResults(getFeaturedStudyCartoons());
      setPage(1);
      setHasMore(false);
      setIsLoading(false);
      setIsLoadingMore(false);
      setError('');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    setError('');
    if (append) {
      setIsLoadingMore(true);
    } else {
      setIsLoading(true);
    }

    try {
      const response = await searchStudyMedia(clean, {
        mode: 'cartoon_white',
        framing: 'all',
        page: nextPage,
        signal: controller.signal,
      });

      if (controller.signal.aborted || seq !== requestSeqRef.current) return;

      if (append) {
        setPhotoResults((prev) => {
          const seen = new Set(prev.map((item) => item.urls.regular));
          const fresh = response.results.filter((item) => !seen.has(item.urls.regular));
          return [...prev, ...fresh];
        });
      } else {
        setPhotoResults(response.results);
      }
      setPage(response.page);
      setHasMore(response.hasMore);
    } catch (err: any) {
      if (err?.name === 'AbortError' || seq !== requestSeqRef.current) return;
      setError(err?.message || 'Search encountered an issue. Please try another keyword.');
    } finally {
      if (!controller.signal.aborted && seq === requestSeqRef.current) {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    }
  };

  const runGifSearch = async (searchWord: string, mode: 'stickers' | 'gifs') => {
    const clean = searchWord.trim();
    const seq = ++requestSeqRef.current;
    if (abortRef.current) {
      abortRef.current.abort();
    }
    setError('');
    setIsLoading(true);
    try {
      const items = await searchGifsMultiSource(
        clean || 'happy cartoon',
        (partial) => {
          if (seq !== requestSeqRef.current) return;
          setGifResults(partial);
          if (partial.length > 0) setIsLoading(false);
        },
        mode
      );
      if (seq !== requestSeqRef.current) return;
      setGifResults(items);
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      setError(err?.message || 'GIPHY search encountered an issue.');
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  const runActiveMediaSearch = (searchWord: string, subTab: MediaSubTab) => {
    if (subTab === 'photos') {
      runPhotoSearch(searchWord, 1, false);
    } else if (subTab === 'stickers') {
      runGifSearch(searchWord, 'stickers');
    } else {
      runGifSearch(searchWord, 'gifs');
    }
  };

  useEffect(() => {
    if (!isOpen) {
      requestSeqRef.current++;
      if (abortRef.current) abortRef.current.abort();
      setQuery('');
      setPhotoResults([]);
      setGifResults([]);
      setFailedUrls(new Set());
      setError('');
      setLinkUrl('');
      setIsLoading(false);
      setIsLoadingMore(false);
      setInspectedItem(null);
      setPage(1);
      setHasMore(false);
      return;
    }

    const startTopTab: TopTab = defaultTab === 'upload' ? 'upload' : 'media';
    const startSubTab: MediaSubTab = 'stickers';
    setActiveTab(startTopTab);
    setMediaSubTab(startSubTab);
    setInspectedItem(null);

    const cleanedInit = normalizeKeyword(initialQuery) || initialQuery.trim();
    setQuery(cleanedInit);

    if (startTopTab === 'media') {
      runActiveMediaSearch(cleanedInit, startSubTab);
      // Silently warm the Photos cache in the background so switching to Photos is instant
      if (cleanedInit) {
        searchStudyMedia(cleanedInit, {
          mode: 'cartoon_white',
          framing: 'all',
          page: 1,
        }).catch(() => {});
      }
    }
  }, [isOpen, initialQuery, defaultTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && inspectedItem) {
        setInspectedItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, inspectedItem]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runActiveMediaSearch(query, mediaSubTab);
  };

  const handleSwitchTopTab = (tab: TopTab) => {
    setActiveTab(tab);
    setError('');
    if (tab === 'media') {
      runActiveMediaSearch(query, mediaSubTab);
    }
  };

  const handleSwitchMediaSubTab = (nextSub: MediaSubTab) => {
    setMediaSubTab(nextSub);
    setError('');
    runActiveMediaSearch(query, nextSub);
  };

  const handleLoadMore = () => {
    if (!query.trim() || isLoadingMore || !hasMore || mediaSubTab !== 'photos') return;
    runPhotoSearch(query, page + 1, true);
  };

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (linkUrl.trim()) {
      onSelect(linkUrl.trim());
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('File is too large. Please select an image under 5MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        onSelect(event.target.result as string);
      }
    };
    reader.onerror = () => {
      setError('Failed to read file.');
    };
    reader.readAsDataURL(file);
  };

  if (!isOpen) return null;

  const combinedPhotos = photoResults.filter(
    (item) => !failedUrls.has(item.urls.small) && !failedUrls.has(item.urls.regular)
  );

  const displayedGifs = gifResults.filter(
    (g) =>
      !failedUrls.has(g.images.fixed_height_small.url) &&
      !failedUrls.has(g.images.fixed_height.url)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-2 sm:p-4"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="relative bg-white dark:bg-slate-900 w-full max-w-[96vw] xl:max-w-7xl h-[92vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col border border-slate-200 dark:border-slate-700/80">
        {/* Sticky Top Bar: Media | Upload + Close */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900 px-3 py-2.5 shrink-0">
          <div className="grid grid-cols-2 flex-1 max-w-md gap-1.5">
            <button
              type="button"
              onClick={() => handleSwitchTopTab('media')}
              className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                activeTab === 'media'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 border border-slate-200 dark:border-slate-700 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers size={16} />
              <span>Media</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchTopTab('upload')}
              className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                activeTab === 'upload'
                  ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 border border-slate-200 dark:border-slate-700 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Upload size={16} />
              <span>Upload</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            title="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Sticky Search & Sub-Tab Controls (Media Tab) */}
        {activeTab === 'media' && (
          <div className="border-b border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 py-3.5 space-y-3 shrink-0">
            <form onSubmit={handleFormSubmit} className="relative">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  mediaSubTab === 'photos'
                    ? 'Search cartoons & study photos (e.g. apple, classroom, science lab)...'
                    : mediaSubTab === 'stickers'
                      ? 'Search GIPHY Stickers (e.g. apple, happy, classroom, dance)...'
                      : 'Search GIPHY GIFs (e.g. applause, science, happy, run)...'
                }
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl pl-11 pr-28 py-2.5 outline-none focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white font-medium text-sm sm:text-base transition-colors"
                autoFocus
              />
              <Search className="absolute left-3.5 top-3 text-slate-400" size={18} />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    runActiveMediaSearch('', mediaSubTab);
                  }}
                  className="absolute right-24 top-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 cursor-pointer"
                  title="Clear search"
                >
                  <X size={16} />
                </button>
              )}
              <button
                type="submit"
                disabled={isLoading}
                className="absolute right-1.5 top-1.5 bg-blue-600 hover:bg-blue-500 text-white px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                Search
              </button>
            </form>

            {/* Media Sub-Tabs: Photos | GIPHY Sticker (Default) | GIPHY */}
            <div className="flex flex-wrap items-center gap-2">
              {MEDIA_SUB_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = mediaSubTab === tab.id;
                const activeClasses =
                  tab.id === 'stickers'
                    ? 'bg-pink-600 text-white border-pink-600'
                    : tab.id === 'giphy'
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-blue-600 text-white border-blue-600';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSwitchMediaSubTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? activeClasses
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon size={15} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 custom-scrollbar bg-slate-50/70 dark:bg-slate-950/60">
          {activeTab === 'media' && mediaSubTab === 'photos' && (
            <div className="space-y-4">
              {isLoading ? (
                <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse aspect-square"
                    />
                  ))}
                </div>
              ) : error ? (
                <div className="text-red-600 dark:text-red-400 text-center py-12 font-semibold text-sm">
                  {error}
                </div>
              ) : combinedPhotos.length > 0 ? (
                <>
                  <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                    {combinedPhotos.map((photo) => {
                      const displayTitle = photo.title || photo.alt_description || query || 'Image';
                      const dimText =
                        photo.width && photo.height ? `${photo.width}×${photo.height}` : '';
                      const isWhiteCartoon = Boolean(photo.isCartoonPng);

                      return (
                        <div
                          key={photo.id}
                          onClick={() => onSelect(photo.urls.regular)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelect(photo.urls.regular);
                            }
                          }}
                          className={`relative group rounded-xl overflow-hidden border transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 aspect-square border-slate-200 dark:border-slate-700/90 hover:border-blue-500 ${
                            isWhiteCartoon ? 'bg-white' : 'bg-slate-100 dark:bg-slate-800'
                          }`}
                        >
                          <img
                            src={photo.urls.small}
                            alt={displayTitle}
                            referrerPolicy="no-referrer"
                            onError={() => {
                              setFailedUrls((prev) => {
                                const next = new Set(prev);
                                next.add(photo.urls.small);
                                next.add(photo.urls.regular);
                                return next;
                              });
                            }}
                            className={`w-full h-full transition-transform duration-200 group-hover:scale-[1.03] ${
                              isWhiteCartoon ? 'object-contain p-2' : 'object-cover'
                            }`}
                            loading="lazy"
                          />

                          {/* Corner Inspect / Preview Button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectedItem(photo);
                            }}
                            className="absolute top-2 right-2 z-10 p-1.5 rounded-lg bg-slate-950/70 hover:bg-slate-950 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                            title="Preview full size"
                          >
                            <Eye size={14} />
                          </button>

                          {/* Clean Hover Caption & Metadata Overlay */}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/50 to-transparent px-2.5 pb-2 pt-7 opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-between gap-2">
                            <div className="min-w-0 text-left">
                              <p className="text-white text-xs font-semibold truncate">
                                {displayTitle}
                              </p>
                              <p className="text-slate-300 text-[11px] truncate">
                                {[photo.source, dimText].filter(Boolean).join(' · ')}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Load More Pagination Footer */}
                  {hasMore && query.trim() && (
                    <div className="flex justify-center pt-3 pb-2">
                      <button
                        type="button"
                        onClick={handleLoadMore}
                        disabled={isLoadingMore}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {isLoadingMore ? (
                          <>
                            <Loader2 size={15} className="animate-spin text-blue-600" />
                            <span>Loading more results...</span>
                          </>
                        ) : (
                          <span>Load More Results</span>
                        )}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center py-14 text-center gap-3">
                  <p className="text-slate-600 dark:text-slate-300 font-semibold text-sm">
                    {query.trim()
                      ? `No matching photos found for "${query.trim()}". Try another keyword or switch to GIPHY Sticker.`
                      : 'Enter a topic above to search.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'media' && (mediaSubTab === 'stickers' || mediaSubTab === 'giphy') && (
            <div>
              {isLoading ? (
                <div className="grid gap-3.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {Array.from({ length: 15 }).map((_, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse aspect-square"
                    />
                  ))}
                </div>
              ) : error ? (
                <div className="text-red-600 dark:text-red-400 text-center py-12 font-semibold text-sm">
                  {error}
                </div>
              ) : displayedGifs.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
                  {displayedGifs.map((gif) => (
                    <button
                      key={gif.id}
                      type="button"
                      onClick={() => onSelect(gif.images.fixed_height.url)}
                      className={`relative group rounded-xl overflow-hidden aspect-square border border-slate-200 dark:border-slate-800 transition-all cursor-pointer ${
                        mediaSubTab === 'stickers' || gif.isSticker
                          ? 'bg-white hover:border-pink-500 p-2'
                          : 'bg-slate-900 hover:border-purple-500'
                      }`}
                    >
                      <img
                        src={gif.images.fixed_height_small.url}
                        alt={gif.title}
                        referrerPolicy="no-referrer"
                        onError={() => {
                          setFailedUrls((prev) => {
                            const next = new Set(prev);
                            next.add(gif.images.fixed_height_small.url);
                            next.add(gif.images.fixed_height.url);
                            return next;
                          });
                        }}
                        className={`w-full h-full ${
                          mediaSubTab === 'stickers' || gif.isSticker
                            ? 'object-contain p-1'
                            : 'object-cover'
                        }`}
                        loading="lazy"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 to-transparent px-2.5 pb-2 pt-6 opacity-0 group-hover:opacity-100 transition-opacity text-left">
                        <p className="text-white text-xs font-semibold truncate">{gif.title}</p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-slate-500 dark:text-slate-400 text-center py-12 font-medium text-sm">
                  No {mediaSubTab === 'stickers' ? 'GIPHY Stickers' : 'GIFs'} found for &ldquo;{query}&rdquo;. Try another keyword!
                </div>
              )}
            </div>
          )}

          {activeTab === 'upload' && (
            <div className="py-10 flex flex-col items-center justify-center gap-6">
              {error && (
                <div className="bg-red-500/10 text-red-600 dark:text-red-400 text-sm p-3 rounded-xl w-full max-w-md text-center border border-red-500/20">
                  {error}
                </div>
              )}

              <input
                type="file"
                accept="image/png, image/jpeg, image/gif, image/webp, image/svg+xml"
                className="hidden"
                ref={fileInputRef}
                onChange={handleFileUpload}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full max-w-lg border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 bg-white hover:bg-blue-50/50 dark:bg-slate-900 dark:hover:bg-blue-950/20 transition-colors rounded-2xl flex flex-col items-center justify-center gap-3 py-12 cursor-pointer group"
              >
                <div className="w-14 h-14 rounded-full bg-blue-100 dark:bg-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 group-hover:scale-105 transition-transform">
                  <Upload size={26} />
                </div>
                <div className="text-center px-4">
                  <p className="font-bold text-slate-800 dark:text-slate-200">
                    Click to upload an image or GIF from your computer
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    PNG, JPG, GIF, SVG, WebP up to 5MB
                  </p>
                </div>
              </button>

              <form onSubmit={handleLinkSubmit} className="w-full max-w-lg flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <LinkIcon size={13} /> Or Paste Any Image / GIPHY Link
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://example.com/illustration.png"
                    className="flex-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 text-slate-800 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={!linkUrl.trim()}
                    className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-bold rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    Use Link
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Full-Size Inspection Lightbox Overlay */}
        {inspectedItem && (
          <div
            className="absolute inset-0 z-30 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
            onClick={() => setInspectedItem(null)}
          >
            <div
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-3xl max-h-[84vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {inspectedItem.title || inspectedItem.alt_description}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {[
                      inspectedItem.source,
                      inspectedItem.width && inspectedItem.height
                        ? `${inspectedItem.width} × ${inspectedItem.height}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedItem(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Close preview"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 min-h-[260px] flex items-center justify-center p-6 overflow-hidden bg-white">
                <img
                  src={inspectedItem.urls.regular}
                  alt={inspectedItem.title || inspectedItem.alt_description}
                  referrerPolicy="no-referrer"
                  className="max-h-[56vh] max-w-full object-contain rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setInspectedItem(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Back to Results
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(inspectedItem.urls.regular);
                    setInspectedItem(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Check size={15} />
                  <span>Use This Image</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
