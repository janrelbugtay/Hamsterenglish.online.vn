import { parseOptionContent } from './mediaAndPresets';

export interface PreviewMediaCandidate {
  url: string;
  isGif: boolean;
  isStickerOrIcon: boolean;
  isTransparentCutout: boolean;
  source: 'question' | 'option' | 'cover';
}

export interface ExtractedGamePreviewMedia {
  hasMedia: boolean;
  primaryUrl: string | null;
  isGif: boolean;
  candidates: PreviewMediaCandidate[];
  gifCount: number;
  imageCount: number;
}

const VIDEO_OR_AUDIO_EXT_RE = /\.(mp4|webm|mov|m4v|avi|mkv|mp3|wav|ogg|m4a)(\?|#|$)/i;
const WEBPAGE_VIDEO_HOST_RE = /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|dailymotion\.com)\b/i;
const TEMPLATE_CARD_ART_RE = /^\/images\/[a-z0-9-]+-card(-v\d+)?\.(jpg|jpeg|png|webp)(\?.*)?$/i;

/**
 * Determines whether a media URL points to an animated GIF (or animated GIPHY/Tenor asset).
 */
export function isGifMediaUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  const lower = trimmed.toLowerCase();

  if (lower.startsWith('data:image/gif')) return true;

  // Strip query and hash for extension inspection
  const pathOnly = lower.split(/[?#]/)[0];
  if (pathOnly.endsWith('.gif')) return true;

  // Explicit GIF format query params (Unsplash, Cloudinary, Imgix, GIPHY, etc.)
  if (/[?&](fm|format|ext|type)=gif(&|$)/i.test(lower)) return true;

  // Common animated GIF CDN hosts (GIPHY, Tenor, Gfycat, Klipy)
  const isGifHost =
    lower.includes('giphy.com') ||
    lower.includes('media.tenor.com') ||
    lower.includes('c.tenor.com') ||
    lower.includes('tenor.com/view/') ||
    lower.includes('gfycat.com') ||
    lower.includes('klipy.com');

  if (isGifHost) {
    // GIPHY/Tenor static preview stills sometimes end in _s.gif or .jpg/.png
    const isStaticStill =
      pathOnly.endsWith('_s.gif') ||
      pathOnly.endsWith('.jpg') ||
      pathOnly.endsWith('.jpeg') ||
      pathOnly.endsWith('.png');
    if (!isStaticStill) return true;
  }

  if (pathOnly.includes('/gifs/') || pathOnly.includes('/gif/')) {
    return !pathOnly.endsWith('.jpg') && !pathOnly.endsWith('.jpeg') && !pathOnly.endsWith('.png');
  }

  return false;
}

/**
 * Detects GIPHY animated stickers specifically (transparent backgrounds) vs full-frame GIFs.
 */
function isGiphyStickerUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (!lower.includes('giphy.com')) return false;
  if (lower.includes('sticker') || lower.includes('/stickers/')) return true;
  // GIPHY v1 URLs encode `ct=s` inside the base64 `v1.` token for stickers (vs `ct=g` for GIFs)
  try {
    const match = url.match(/v1\.([A-Za-z0-9_-]+)/);
    if (match && match[1]) {
      const decoded = atob(match[1].replace(/-/g, '+').replace(/_/g, '/'));
      if (decoded.includes('ct=s') || decoded.includes('stickers')) return true;
    }
  } catch {
    // Ignore malformed base64 tokens
  }
  return false;
}

/**
 * Detects tiny emoji/icon assets (like 72x72 Twemoji) so full photos, illustrations,
 * and real GIFs can be prioritized above them.
 */
export function isStickerOrIconUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  const pathOnly = lower.split(/[?#]/)[0];

  if (
    lower.includes('twemoji') ||
    lower.includes('/72x72/') ||
    lower.includes('flaticon.com') ||
    lower.includes('icons8.com') ||
    lower.includes('emoji') ||
    pathOnly.endsWith('.svg')
  ) {
    return true;
  }

  if (isGiphyStickerUrl(url)) {
    return true;
  }

  return false;
}

/**
 * Detects transparent PNG cutouts, pictograms (e.g. ARASAAC, Rawpixel, Wikimedia PNGs),
 * SVGs, and stickers that need a clean bright studio background with `object-contain`
 * instead of dark `object-cover` cropping.
 */
export function isTransparentCutoutUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  const pathOnly = lower.split(/[?#]/)[0];

  if (isStickerOrIconUrl(url)) return true;

  if (
    lower.includes('arasaac.org') ||
    lower.includes('rawpixel.com') ||
    lower.includes('openclipart') ||
    lower.includes('vecteezy') ||
    lower.includes('clipart') ||
    lower.startsWith('data:image/png') ||
    lower.startsWith('data:image/svg') ||
    pathOnly.endsWith('.png') ||
    pathOnly.endsWith('.svg')
  ) {
    return true;
  }

  return false;
}

/**
 * Normalizes and validates a potential image/GIF URL from a question, option, or card field.
 * Also supports `Word|||https://...` encoded strings via `parseOptionContent`.
 */
function extractCleanMediaUrl(raw: unknown): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let candidate = trimmed;

  // Parse `text|||url` format used across editors
  if (trimmed.includes('|||')) {
    const parsed = parseOptionContent(trimmed);
    candidate = parsed.imageUrl ? parsed.imageUrl.trim() : '';
  }

  if (!candidate) return null;

  // Must look like a usable image URL or data URI
  const isAllowedProtocol =
    candidate.startsWith('https://') ||
    candidate.startsWith('http://') ||
    candidate.startsWith('data:image/') ||
    candidate.startsWith('/assets/') ||
    candidate.startsWith('/images/') ||
    candidate.startsWith('blob:');

  if (!isAllowedProtocol) return null;

  // Exclude non-image media files and video webpage links (YouTube/Vimeo)
  if (VIDEO_OR_AUDIO_EXT_RE.test(candidate)) return null;
  if (WEBPAGE_VIDEO_HOST_RE.test(candidate)) return null;

  // Exclude generic static game-mode card art if accidentally saved on a game object
  if (TEMPLATE_CARD_ART_RE.test(candidate)) return null;

  return candidate;
}

interface InternalScoredCandidate extends PreviewMediaCandidate {
  score: number;
  order: number;
}

/**
 * Extracts all question/card pictures and GIFs from a game object.
 * Prioritizes animated GIFs first, then full photos and high-res illustrations,
 * then option pictures, and finally small Twemoji icons.
 */
export function extractGamePreviewMedia(game: any): ExtractedGamePreviewMedia {
  if (!game || typeof game !== 'object') {
    return {
      hasMedia: false,
      primaryUrl: null,
      isGif: false,
      candidates: [],
      gifCount: 0,
      imageCount: 0,
    };
  }

  const seen = new Set<string>();
  const collected: InternalScoredCandidate[] = [];
  let orderCounter = 0;

  const pushUrl = (raw: unknown, source: 'question' | 'option' | 'cover', explicitGifHint = false) => {
    const url = extractCleanMediaUrl(raw);
    if (!url || seen.has(url)) return;
    seen.add(url);

    const isGif = explicitGifHint || isGifMediaUrl(url);
    const isStickerOrIcon = isStickerOrIconUrl(url);
    const isTransparentCutout = isTransparentCutoutUrl(url);

    // Priority tiers (higher = chosen first):
    // 600: Question/card full animated GIF
    // 550: Question/card animated GIF sticker
    // 500: Option/answer full animated GIF
    // 480: Option/answer animated GIF sticker
    // 450: Top-level cover GIF
    // 320: Question/card full photo (JPG/WebP)
    // 290: Question/card high-res illustration/cutout (ARASAAC, Rawpixel, Wikimedia PNG)
    // 250: Top-level cover photo
    // 220: Option/answer full photo (JPG/WebP)
    // 190: Option/answer high-res illustration/cutout
    // 100: Question/card Twemoji/small icon
    //  50: Option/answer Twemoji/small icon
    let score = 0;
    if (isGif) {
      if (source === 'question') score = isStickerOrIcon ? 550 : 600;
      else if (source === 'option') score = isStickerOrIcon ? 480 : 500;
      else score = 450;
    } else if (!isStickerOrIcon) {
      if (source === 'question') score = isTransparentCutout ? 290 : 320;
      else if (source === 'cover') score = 250;
      else score = isTransparentCutout ? 190 : 220;
    } else {
      score = source === 'question' ? 100 : 50;
    }

    collected.push({
      url,
      isGif,
      isStickerOrIcon,
      isTransparentCutout,
      source,
      score,
      order: orderCounter++,
    });
  };

  // Inspect an individual question / card / sentence / universal item
  const scanItem = (item: any) => {
    if (!item || typeof item !== 'object') return;

    // 1. Explicit GIF fields first
    pushUrl(item.gifUrl, 'question', true);
    pushUrl(item.gif, 'question', true);

    // 2. Direct question / card image fields
    pushUrl(item.frontMedia, 'question');
    pushUrl(item.frontImage, 'question');
    pushUrl(item.image, 'question');
    pushUrl(item.imageUrl, 'question');
    pushUrl(item.img, 'question');
    pushUrl(item.mediaUrl, 'question');
    pushUrl(item.media, 'question');
    pushUrl(item.picture, 'question');
    pushUrl(item.photo, 'question');
    pushUrl(item.thumbnail, 'question');
    pushUrl(item.backMedia, 'question');
    pushUrl(item.backImage, 'question');

    // 3. Embedded `Word|||URL` or direct URL inside prompt/front/back text fields
    const promptFields = [
      item.text,
      item.question,
      item.prompt,
      item.front,
      item.frontText,
      item.word,
      item.term,
      item.back,
      item.backText,
      item.definition,
      item.answer,
      item.correctAnswer,
    ];
    for (const f of promptFields) {
      if (typeof f === 'string' && (f.includes('|||') || f.startsWith('http') || f.startsWith('data:image') || f.startsWith('/assets/'))) {
        pushUrl(f, 'question');
      }
    }

    // 4. Option / answer image arrays
    if (Array.isArray(item.optionImages)) {
      for (const optImg of item.optionImages) {
        pushUrl(optImg, 'option');
      }
    }
    if (Array.isArray(item.images)) {
      for (const img of item.images) {
        pushUrl(img, 'question');
      }
    }

    // 5. Options / rawOptions / answers containing embedded media
    const optionArrays = [item.rawOptions, item.options, item.choices];
    for (const arr of optionArrays) {
      if (!Array.isArray(arr)) continue;
      for (const opt of arr) {
        if (typeof opt === 'string') {
          if (opt.includes('|||') || opt.startsWith('http') || opt.startsWith('data:image') || opt.startsWith('/assets/')) {
            pushUrl(opt, 'option');
          }
        } else if (opt && typeof opt === 'object') {
          pushUrl(opt.gifUrl, 'option', true);
          pushUrl(opt.image, 'option');
          pushUrl(opt.imageUrl, 'option');
          pushUrl(opt.mediaUrl, 'option');
          pushUrl(opt.text, 'option');
        }
      }
    }

    if (Array.isArray(item.answers)) {
      for (const ans of item.answers) {
        if (typeof ans === 'string') {
          if (ans.includes('|||') || ans.startsWith('http') || ans.startsWith('data:image')) {
            pushUrl(ans, 'option');
          }
        } else if (ans && typeof ans === 'object') {
          pushUrl(ans.gifUrl, 'option', true);
          pushUrl(ans.image, 'option');
          pushUrl(ans.imageUrl, 'option');
          pushUrl(ans.text, 'option');
        }
      }
    }
  };

  // Scan all possible collections on the game object
  const collections = [
    game.customQuestions,
    game.questions,
    game.cards,
    game.universalItems,
    game.customSentences,
    game.sentences,
    game.items,
    game.pairs,
  ];

  for (const col of collections) {
    if (!Array.isArray(col)) continue;
    const limit = Math.min(col.length, 80);
    for (let i = 0; i < limit; i++) {
      scanItem(col[i]);
    }
  }

  // Also check explicit top-level cover/image fields
  pushUrl(game.gifUrl, 'cover', true);
  pushUrl(game.gif, 'cover', true);
  pushUrl(game.coverImage, 'cover');
  pushUrl(game.thumbnailImage, 'cover');
  pushUrl(game.image, 'cover');
  pushUrl(game.imageUrl, 'cover');

  // Sort by highest priority first, preserving natural item order for ties
  collected.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.order - b.order;
  });

  const candidates: PreviewMediaCandidate[] = collected.map(
    ({ url, isGif, isStickerOrIcon, isTransparentCutout, source }) => ({
      url,
      isGif,
      isStickerOrIcon,
      isTransparentCutout,
      source,
    })
  );

  let gifCount = 0;
  let imageCount = 0;
  for (const c of candidates) {
    if (c.isGif) gifCount++;
    else imageCount++;
  }

  const primary = candidates[0] || null;

  return {
    hasMedia: Boolean(primary),
    primaryUrl: primary ? primary.url : null,
    isGif: primary ? primary.isGif : false,
    candidates,
    gifCount,
    imageCount,
  };
}
