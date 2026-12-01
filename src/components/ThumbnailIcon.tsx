import React from 'react';

interface ThumbnailIconProps {
  kind:
    | 'artStyle'
    | 'hair'
    | 'eye'
    | 'eyebrow'
    | 'mouth'
    | 'top'
    | 'bottom'
    | 'shoe'
    | 'pattern'
    | 'accessory';
  id: string;
  accent?: string;
}

export const ThumbnailIcon: React.FC<ThumbnailIconProps> = ({ kind, id, accent = '#2563EB' }) => {
  if (kind === 'artStyle') {
    if (id === 'voxel') {
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
          <rect x="8" y="6" width="20" height="20" stroke="currentColor" strokeWidth="1.8" fill={accent} fillOpacity="0.16" />
          <rect x="13" y="13" width="3" height="3" fill="currentColor" />
          <rect x="20" y="13" width="3" height="3" fill="currentColor" />
          <rect x="14" y="20" width="8" height="2" fill="currentColor" />
          <rect x="10" y="26" width="16" height="6" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
        <path d="M18 4C25 4 29 9 29 16C29 23 24 28 18 30C12 28 7 23 7 16C7 9 11 4 18 4Z" stroke="currentColor" strokeWidth="1.7" fill={accent} fillOpacity="0.16" />
        <path d="M12 15C13.5 13.8 15.2 13.8 16.2 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M19.8 15C21 13.8 22.8 13.8 24 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M14 22C16 24 20 24 22 22" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'eye') {
    return (
      <svg viewBox="0 0 40 24" className="w-8 h-5" fill="none" aria-hidden="true">
        {id === 'pixel' ? (
          <>
            <rect x="6" y="7" width="10" height="8" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.2" />
            <rect x="10" y="8" width="5" height="6" fill={accent} />
            <rect x="11" y="9" width="2.5" height="4" fill="#111" />
            <rect x="24" y="7" width="10" height="8" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.2" />
            <rect x="25" y="8" width="5" height="6" fill={accent} />
            <rect x="26" y="9" width="2.5" height="4" fill="#111" />
          </>
        ) : id === 'minimal' ? (
          <>
            <ellipse cx="12" cy="12" rx="2.6" ry="3.6" fill="currentColor" />
            <ellipse cx="28" cy="12" rx="2.6" ry="3.6" fill="currentColor" />
          </>
        ) : id === 'button' ? (
          <>
            <circle cx="12" cy="12" r="5" fill="currentColor" />
            <circle cx="10.5" cy="10.5" r="0.9" fill="#FFF" />
            <circle cx="13.5" cy="13.5" r="0.9" fill="#FFF" />
            <circle cx="28" cy="12" r="5" fill="currentColor" />
            <circle cx="26.5" cy="10.5" r="0.9" fill="#FFF" />
            <circle cx="29.5" cy="13.5" r="0.9" fill="#FFF" />
          </>
        ) : id === 'half_closed' ? (
          <>
            <ellipse cx="12" cy="13" rx="5" ry="3.2" fill="#FFF" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="12" cy="13.5" r="2.2" fill={accent} />
            <line x1="6" y1="10.5" x2="18" y2="10.5" stroke="currentColor" strokeWidth="1.8" />
            <ellipse cx="28" cy="13" rx="5" ry="3.2" fill="#FFF" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="28" cy="13.5" r="2.2" fill={accent} />
            <line x1="22" y1="10.5" x2="34" y2="10.5" stroke="currentColor" strokeWidth="1.8" />
          </>
        ) : id === 'determined' ? (
          <>
            <ellipse cx="12" cy="13" rx="4.8" ry="3.8" fill="#FFF" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="12.5" cy="13" r="2.3" fill={accent} />
            <line x1="6" y1="8" x2="17.5" y2="11" stroke="currentColor" strokeWidth="2" />
            <ellipse cx="28" cy="13" rx="4.8" ry="3.8" fill="#FFF" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="27.5" cy="13" r="2.3" fill={accent} />
            <line x1="34" y1="8" x2="22.5" y2="11" stroke="currentColor" strokeWidth="2" />
          </>
        ) : (
          <>
            <ellipse cx="12" cy="12" rx={id === 'large_cartoon' ? 5.6 : 4.8} ry={id === 'anime' ? 6.2 : 5.2} fill="#FFF" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="12" cy="12.4" r={id === 'anime' ? 3.2 : 2.6} fill={accent} />
            <circle cx="12" cy="12.5" r="1.4" fill="#111" />
            <circle cx="10.8" cy="10.6" r="1" fill="#FFF" />
            <ellipse cx="28" cy="12" rx={id === 'large_cartoon' ? 5.6 : 4.8} ry={id === 'anime' ? 6.2 : 5.2} fill="#FFF" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="28" cy="12.4" r={id === 'anime' ? 3.2 : 2.6} fill={accent} />
            <circle cx="28" cy="12.5" r="1.4" fill="#111" />
            <circle cx="26.8" cy="10.6" r="1" fill="#FFF" />
          </>
        )}
      </svg>
    );
  }

  if (kind === 'mouth') {
    return (
      <svg viewBox="0 0 36 20" className="w-7 h-4" fill="none" aria-hidden="true">
        {id === 'smile' && <path d="M9 8C12 14 24 14 27 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
        {id === 'grin' && (
          <>
            <path d="M8 7H28C26 14 10 14 8 7Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.8" />
            <line x1="11" y1="9" x2="25" y2="9" stroke="currentColor" strokeWidth="1.3" />
          </>
        )}
        {id === 'open_happy' && (
          <path d="M9 6H27C26 16 10 16 9 6Z" fill={accent} fillOpacity="0.25" stroke="currentColor" strokeWidth="1.8" />
        )}
        {id === 'neutral' && <line x1="11" y1="10" x2="25" y2="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
        {id === 'smirk' && <path d="M10 11C15 12 22 10 26 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
        {id === 'sad' && <path d="M10 14C14 8 22 8 26 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
        {id === 'angry' && <path d="M10 13L18 9L26 13Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.8" />}
        {(id === 'surprised' || id === 'comic_o') && (
          <ellipse cx="18" cy="10" rx="4" ry={id === 'comic_o' ? 5.5 : 4.2} fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.8" />
        )}
      </svg>
    );
  }

  if (kind === 'hair') {
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
        <circle cx="18" cy="20" r="8.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.4" />
        {id === 'bald' && <path d="M13 13C15 11.5 17 11.5 19 12" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />}
        {id === 'short_crop' && <path d="M9.5 18C9.5 10 26.5 10 26.5 18C23 15 13 15 9.5 18Z" fill="currentColor" />}
        {id === 'side_part' && <path d="M9 19C9 10 27 10 27 18C22 14 15 12 11 19Z" fill="currentColor" />}
        {id === 'spiky' && <path d="M9 18L11 9L15 13L18 6L21 13L25 9L27 18Z" fill="currentColor" />}
        {id === 'bob' && <path d="M8 25C8 10 28 10 28 25L25 25C25 16 11 16 11 25Z" fill="currentColor" />}
        {id === 'long_straight' && <path d="M8 31C8 10 28 10 28 31L24.5 31C24.5 16 11.5 16 11.5 31Z" fill="currentColor" />}
        {id === 'long_curly' && <path d="M8 30C6 25 10 22 8 17C6 12 11 9 14 11C17 7 22 8 23 11C28 9 31 14 28 18C30 23 26 25 28 30C24 27 22 29 20 26C18 29 15 27 14 25C12 28 9 27 8 30Z" fill="currentColor" />}
        {id === 'short_curly' && <path d="M9 20C7 16 10 13 12 14C13 9 18 9 19 12C24 9 28 13 26 17C29 20 25 23 23 21C20 24 16 22 15 20C12 23 9 22 9 20Z" fill="currentColor" />}
        {id === 'single_braid' && (
          <>
            <path d="M11 16C11 9 25 9 25 16Z" fill="currentColor" />
            <line x1="18" y1="16" x2="18" y2="31" stroke="currentColor" strokeWidth="3" strokeDasharray="3 1.5" strokeLinecap="round" />
          </>
        )}
        {id === 'pixie' && <path d="M9 19L11 11L15 14L18 7L22 13L27 10L27 19C22 15 14 14 9 19Z" fill="currentColor" />}
        {id === 'lob' && <path d="M8 25C8 11 28 11 28 25L25 25C25 17 11 17 11 25Z" fill="currentColor" />}
        {id === 'shag' && <path d="M8 24L10 14L13 17L15 9L19 15L23 10L26 17L29 23L25 21L22 26L18 22L14 27L11 22Z" fill="currentColor" />}
        {id === 'wolf_cut' && <path d="M8 27L10 15L14 18L17 8L21 16L25 11L28 18L30 27L26 24L23 29L19 24L15 29L12 23Z" fill="currentColor" />}
        {id === 'buzz_cut' && <path d="M10 18C10 11 26 11 26 18C22 15 14 15 10 18Z" fill="currentColor" fillOpacity="0.75" />}
        {id === 'quiff' && <path d="M9 19C10 10 18 7 27 11C24 8 17 9 14 12C17 10 21 11 23 14C18 13 13 15 9 19Z" fill="currentColor" />}
        {id === 'fauxhawk' && <path d="M10 20C10 13 14 11 18 11C22 11 26 13 26 20L22 17L18 20L14 17Z" fill="currentColor" />}
        {id === 'cornrows' && <path d="M10 18C10 10 26 10 26 18Z" fill="currentColor" />}
        {id === 'locs' && <path d="M10 18C10 10 26 10 26 18Z" fill="currentColor" />}
        {id === 'space_buns' && <><circle cx="9" cy="8" r="4.5" fill="currentColor" /><circle cx="27" cy="8" r="4.5" fill="currentColor" /><path d="M10 19C10 12 26 12 26 19Z" fill="currentColor" /></>}
        {id === 'half_updo' && <><circle cx="18" cy="8" r="4.5" fill="currentColor" /><path d="M9 28C9 12 27 12 27 28L24 28C24 17 12 17 12 28Z" fill="currentColor" /></>}
        {id === 'wavy_shoulder' && <path d="M7.5 28C8.5 10 27.5 10 28.5 28C26 26 24.5 28 24 25C23 16 13 16 12 25C11.5 28 9.5 26 7.5 28Z" fill="currentColor" />}
        {id === 'curly_afro' && (
          <>
            <circle cx="18" cy="13" r="6" fill="currentColor" />
            <circle cx="11" cy="16" r="5" fill="currentColor" />
            <circle cx="25" cy="16" r="5" fill="currentColor" />
          </>
        )}
        {id === 'ponytail' && (
          <>
            <path d="M10 18C10 10 26 10 26 18Z" fill="currentColor" />
            <path d="M25 14C30 14 31 22 28 28" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
          </>
        )}
        {id === 'high_bun' && (
          <>
            <circle cx="18" cy="8.5" r="4.5" fill="currentColor" />
            <path d="M10 18C10 11 26 11 26 18Z" fill="currentColor" />
          </>
        )}
        {id === 'twin_buns' && (
          <>
            <circle cx="10" cy="10" r="4" fill="currentColor" />
            <circle cx="26" cy="10" r="4" fill="currentColor" />
            <path d="M10 18C10 11 26 11 26 18Z" fill="currentColor" />
          </>
        )}
        {id === 'braids' && (
          <>
            <path d="M10 18C10 10 26 10 26 18Z" fill="currentColor" />
            <line x1="10" y1="18" x2="9" y2="30" stroke="currentColor" strokeWidth="3" strokeDasharray="3 1.5" strokeLinecap="round" />
            <line x1="26" y1="18" x2="27" y2="30" stroke="currentColor" strokeWidth="3" strokeDasharray="3 1.5" strokeLinecap="round" />
          </>
        )}
        {id === 'mohawk' && <rect x="15.5" y="5" width="5" height="10" rx="2" fill="currentColor" />}
        {id === 'pompadour' && <path d="M10 17C10 8 25 6 27 14C22 14 14 14 10 17Z" fill="currentColor" />}
        {id === 'undercut' && <path d="M11 16C11 9 25 9 25 15Z" fill="currentColor" />}
      </svg>
    );
  }

  if (kind === 'top') {
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
        {id === 'dress' ? (
          <>
            <path d="M13 6H23L25 14L29 29H7L11 14L13 6Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.18" />
            <line x1="11.5" y1="15" x2="24.5" y2="15" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.65" />
          </>
        ) : id === 'dress_long' ? (
          <>
            <path d="M13 5H23L25 13L30 32H6L11 13L13 5Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.18" />
            <line x1="11.5" y1="14" x2="24.5" y2="14" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.7" />
            <path d="M14 14L11 32M22 14L25 32" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.35" />
          </>
        ) : id === 'tank' ? (
          <path d="M13 8L15 12H21L23 8H26V29H10V8H13Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.16" />
        ) : id === 'coat' || id === 'tunic' ? (
          <path d="M12 7H24L30 13L27 17L24 14V31H12V14L9 17L6 13L12 7Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.16" />
        ) : id === 'jacket' || id === 'vest' ? (
          <>
            <path d="M12 8H24L29 14L26 18L24 16V29H12V16L10 18L7 14L12 8Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.16" />
            <line x1="18" y1="10" x2="18" y2="29" stroke="currentColor" strokeWidth="1.5" />
          </>
        ) : id === 'hoodie' ? (
          <>
            <path d="M12 9H24L30 15L27 19L24 16V29H12V16L9 19L6 15L12 9Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.16" />
            <path d="M13 9C14 5.5 22 5.5 23 9" stroke="currentColor" strokeWidth="1.5" />
            <rect x="14" y="21" width="8" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.2" />
          </>
        ) : (
          <path d="M12 8H24L30 14L27 18L24 15V29H12V15L9 18L6 14L12 8Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.16" />
        )}
      </svg>
    );
  }

  if (kind === 'bottom') {
    const isSkirt = id.includes('skirt');
    const isShort = id === 'shorts';
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
        {isSkirt ? (
          <path
            d={id === 'skirt_short' ? 'M12 8H24L28 22H8L12 8Z' : 'M12 7H24L29 30H7L12 7Z'}
            stroke="currentColor"
            strokeWidth="1.6"
            fill={accent}
            fillOpacity="0.16"
          />
        ) : isShort ? (
          <path d="M11 8H25L27 21H20L18 16L16 21H9L11 8Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.16" />
        ) : (
          <path d="M11 7H25L26 30H20L18 17L16 30H10L11 7Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.16" />
        )}
      </svg>
    );
  }

  if (kind === 'shoe') {
    return (
      <svg viewBox="0 0 36 28" className="w-7 h-5" fill="none" aria-hidden="true">
        {id === 'barefoot' ? (
          <path d="M10 18C12 13 24 13 27 19C25 22 12 22 10 18Z" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2" />
        ) : id === 'boots' || id === 'combat_boots' || id === 'high_tops' ? (
          <path d="M9 5H17V15L27 17V22H9V5Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.16" />
        ) : (
          <path d="M8 12H16L20 15L28 17V22H8V12Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.16" />
        )}
      </svg>
    );
  }

  if (kind === 'pattern') {
    return (
      <svg viewBox="0 0 28 28" className="w-6 h-6 rounded-sm" fill="none" aria-hidden="true">
        <rect x="1" y="1" width="26" height="26" rx="2" fill={accent} fillOpacity="0.18" stroke="currentColor" strokeOpacity="0.3" />
        {id === 'stripes_h' && (
          <>
            <line x1="2" y1="8" x2="26" y2="8" stroke="currentColor" strokeWidth="2.2" />
            <line x1="2" y1="15" x2="26" y2="15" stroke="currentColor" strokeWidth="2.2" />
            <line x1="2" y1="22" x2="26" y2="22" stroke="currentColor" strokeWidth="2.2" />
          </>
        )}
        {id === 'stripes_v' && (
          <>
            <line x1="8" y1="2" x2="8" y2="26" stroke="currentColor" strokeWidth="2.2" />
            <line x1="15" y1="2" x2="15" y2="26" stroke="currentColor" strokeWidth="2.2" />
            <line x1="22" y1="2" x2="22" y2="26" stroke="currentColor" strokeWidth="2.2" />
          </>
        )}
        {id === 'plaid' && (
          <>
            <line x1="9" y1="2" x2="9" y2="26" stroke="currentColor" strokeWidth="2" strokeOpacity="0.6" />
            <line x1="19" y1="2" x2="19" y2="26" stroke="currentColor" strokeWidth="2" strokeOpacity="0.6" />
            <line x1="2" y1="9" x2="26" y2="9" stroke="currentColor" strokeWidth="2" strokeOpacity="0.6" />
            <line x1="2" y1="19" x2="26" y2="19" stroke="currentColor" strokeWidth="2" strokeOpacity="0.6" />
          </>
        )}
        {id === 'dots' && (
          <>
            <circle cx="8" cy="8" r="2.2" fill="currentColor" />
            <circle cx="20" cy="8" r="2.2" fill="currentColor" />
            <circle cx="14" cy="15" r="2.2" fill="currentColor" />
            <circle cx="8" cy="21" r="2.2" fill="currentColor" />
            <circle cx="20" cy="21" r="2.2" fill="currentColor" />
          </>
        )}
        {id === 'emblem' && <polygon points="14,6 21,14 14,22 7,14" fill="currentColor" fillOpacity="0.65" />}
        {id === 'denim' && (
          <>
            <line x1="2" y1="10" x2="10" y2="2" stroke="currentColor" strokeOpacity="0.45" />
            <line x1="2" y1="20" x2="20" y2="2" stroke="currentColor" strokeOpacity="0.45" />
            <line x1="8" y1="26" x2="26" y2="8" stroke="currentColor" strokeOpacity="0.45" />
          </>
        )}
        {id === 'camo' && (
          <>
            <ellipse cx="9" cy="10" rx="5" ry="3.5" fill="currentColor" fillOpacity="0.45" />
            <ellipse cx="19" cy="18" rx="6" ry="4" fill="currentColor" fillOpacity="0.6" />
          </>
        )}
        {id === 'knit' && (
          <>
            <path d="M5 8L8 13L11 8M11 8L14 13L17 8M17 8L20 13L23 8" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.7" />
            <path d="M5 16L8 21L11 16M11 16L14 21L17 16M17 16L20 21L23 16" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.45" />
          </>
        )}
        {id === 'leather' && (
          <>
            <ellipse cx="10" cy="11" rx="5" ry="3" fill="currentColor" fillOpacity="0.24" />
            <ellipse cx="19" cy="18" rx="4" ry="2.4" fill="currentColor" fillOpacity="0.32" />
            <path d="M4 22C9 17 18 16 24 20" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.4" />
          </>
        )}
        {id === 'handpainted' && (
          <>
            <ellipse cx="9" cy="10" rx="4" ry="2.6" fill="currentColor" fillOpacity="0.22" />
            <ellipse cx="18" cy="16" rx="4.6" ry="2.8" fill="currentColor" fillOpacity="0.26" />
            <ellipse cx="12" cy="21" rx="3" ry="2" fill="currentColor" fillOpacity="0.18" />
          </>
        )}
        {id === 'herringbone' && (
          <path d="M4 22L10 8M10 8L14 18M14 18L18 8M18 8L24 22" stroke="currentColor" strokeWidth="2" strokeOpacity="0.6" strokeLinejoin="round" />
        )}
        {id === 'houndstooth' && (
          <>
            <path d="M5 5H13V11H9V15H5Z" fill="currentColor" fillOpacity="0.55" />
            <path d="M15 15H23V21H19V25H15Z" fill="currentColor" fillOpacity="0.55" />
            <path d="M15 5H19V9H23V13H15Z" fill="currentColor" fillOpacity="0.3" />
          </>
        )}
        {id === 'gingham' && (
          <>
            <rect x="3" y="3" width="22" height="22" fill="none" />
            <rect x="3" y="3" width="6" height="22" fill="currentColor" fillOpacity="0.22" />
            <rect x="15" y="3" width="6" height="22" fill="currentColor" fillOpacity="0.22" />
            <rect x="3" y="3" width="22" height="6" fill="currentColor" fillOpacity="0.22" />
            <rect x="3" y="15" width="22" height="6" fill="currentColor" fillOpacity="0.22" />
          </>
        )}
        {id === 'chevron' && (
          <path d="M3 18L8 10L13 18L18 10L23 18M3 24L8 16L13 24L18 16L23 24" stroke="currentColor" strokeWidth="2" strokeOpacity="0.6" fill="none" />
        )}
        {id === 'argyle' && (
          <>
            <path d="M3 9L14 3L25 9L14 15ZM3 19L14 13L25 19L14 25Z" stroke="currentColor" strokeWidth="1.1" strokeOpacity="0.5" fill="currentColor" fillOpacity="0.12" />
            <path d="M3 19L14 25L25 19" stroke="currentColor" strokeWidth="1.1" strokeOpacity="0.5" />
          </>
        )}
        {id === 'floral' && (
          <>
            <circle cx="10" cy="11" r="2.2" fill="currentColor" fillOpacity="0.55" />
            <circle cx="10" cy="6.5" r="1.8" fill="currentColor" fillOpacity="0.4" />
            <circle cx="14.5" cy="11" r="1.8" fill="currentColor" fillOpacity="0.4" />
            <circle cx="10" cy="15.5" r="1.8" fill="currentColor" fillOpacity="0.4" />
            <circle cx="19" cy="20" r="2" fill="currentColor" fillOpacity="0.5" />
          </>
        )}
        {id === 'stars' && (
          <>
            <path d="M9 4L10.6 8.2L15 8.4L11.6 11.2L12.6 15.5L9 13L5.4 15.5L6.4 11.2L3 8.4L7.4 8.2Z" fill="currentColor" fillOpacity="0.6" transform="translate(4 2) scale(0.82)" />
            <path d="M9 4L10.6 8.2L15 8.4L11.6 11.2L12.6 15.5L9 13L5.4 15.5L6.4 11.2L3 8.4L7.4 8.2Z" fill="currentColor" fillOpacity="0.4" transform="translate(1 12) scale(0.6)" />
          </>
        )}
        {id === 'marble' && (
          <>
            <path d="M3 8C8 6 10 12 14 10C18 8 20 14 25 12" stroke="currentColor" strokeWidth="1.8" strokeOpacity="0.55" fill="none" />
            <path d="M3 18C7 15 10 21 15 18C19 15.5 21 21 25 19" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.35" fill="none" />
            <path d="M3 23C8 21 12 24 17 22C20 21 22 23 25 22" stroke="currentColor" strokeWidth="1" strokeOpacity="0.25" fill="none" />
          </>
        )}
        {id === 'tie_dye' && (
          <>
            <circle cx="14" cy="14" r="10" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2.4" fill="none" />
            <circle cx="14" cy="14" r="6.4" stroke="currentColor" strokeOpacity="0.5" strokeWidth="2.8" fill="none" />
            <circle cx="14" cy="14" r="2.6" fill="currentColor" fillOpacity="0.6" />
          </>
        )}
        {id === 'circuit' && (
          <>
            <path d="M4 8H12V16H20M20 16H24M8 22H16V16M12 8V4" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.6" fill="none" />
            <circle cx="12" cy="8" r="1.8" fill="currentColor" fillOpacity="0.7" />
            <circle cx="20" cy="16" r="1.8" fill="currentColor" fillOpacity="0.7" />
            <circle cx="16" cy="22" r="1.8" fill="currentColor" fillOpacity="0.5" />
          </>
        )}
        {id === 'pinstripe' && (
          <>
            <line x1="7" y1="2" x2="7" y2="26" stroke="currentColor" strokeWidth="1" strokeOpacity="0.55" />
            <line x1="14" y1="2" x2="14" y2="26" stroke="currentColor" strokeWidth="1" strokeOpacity="0.55" />
            <line x1="21" y1="2" x2="21" y2="26" stroke="currentColor" strokeWidth="1" strokeOpacity="0.55" />
          </>
        )}
        {id === 'terrazzo' && (
          <>
            <path d="M6 8L10 6L12 10L8 12Z" fill="currentColor" fillOpacity="0.45" />
            <path d="M17 7L21 9L19 13L15 11Z" fill="currentColor" fillOpacity="0.3" />
            <path d="M7 18L12 17L13 21L9 23Z" fill="currentColor" fillOpacity="0.35" />
            <path d="M17 18L21 17L23 21L18 23Z" fill="currentColor" fillOpacity="0.5" />
          </>
        )}
      </svg>
    );
  }

  if (kind === 'accessory') {
    return (
      <svg viewBox="0 0 32 24" className="w-7 h-5" fill="none" aria-hidden="true">
        {id === 'none' && (
          <path d="M10 12H22M12 8L20 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.45" />
        )}
        {id === 'cap' && (
          <path d="M7 15C7 9 13 6 19 8C22 9 24 12 24 15H28L25 17H7V15Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.2" />
        )}
        {id === 'beanie' && (
          <>
            <path d="M9 17C9 10 23 10 23 17H9Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.2" />
            <rect x="8" y="15" width="16" height="3.5" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="16" cy="7.5" r="2.2" fill="currentColor" />
          </>
        )}
        {id === 'fedora' && (
          <>
            <path d="M5 17H27" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M10 17L12 8L16 10L20 8L22 17Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.2" />
          </>
        )}
        {id === 'cowboy_hat' && (
          <>
            <path d="M4 14C6 18 11 18.5 16 18.5C21 18.5 26 18 28 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M10 17L12 7L16 9.5L20 7L22 17Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
            <circle cx="16" cy="14.5" r="1.4" fill="currentColor" />
          </>
        )}
        {id === 'bucket_hat' && (
          <>
            <path d="M10 7H22L23.5 14H8.5L10 7Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
            <path d="M8.5 14L5 19H27L23.5 14" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.14" strokeLinejoin="round" />
          </>
        )}
        {id === 'beret' && (
          <>
            <path d="M7 15C7 9 25 8 25 14C25 17 20 18 14 18C9 18 7 17 7 15Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.2" />
            <path d="M16 9L18 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </>
        )}
        {id === 'wizard_hat' && (
          <>
            <path d="M4 18H28" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M9 18L16 4L23 8L20 11L23 18Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.2" />
          </>
        )}
        {id === 'helmet' && (
          <>
            <path d="M8 18V12C8 7.5 11.5 5 16 5C20.5 5 24 7.5 24 12V18H20V14H12V18H8Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.2" />
            <line x1="11" y1="12" x2="21" y2="12" stroke="currentColor" strokeWidth="1.5" />
          </>
        )}
        {id === 'crown' && (
          <path d="M7 18L6 8L12 13L16 6L20 13L26 8L25 18H7Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.24" />
        )}
        {id === 'headband' && (
          <path d="M8 17C8 9 24 9 24 17" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        )}
        {id === 'headphones' && (
          <>
            <path d="M8 14V12C8 7.5 11.5 5 16 5C20.5 5 24 7.5 24 12V14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <rect x="6" y="12.5" width="4" height="7" rx="1.8" stroke="currentColor" strokeWidth="1.4" fill={accent} fillOpacity="0.28" />
            <rect x="22" y="12.5" width="4" height="7" rx="1.8" stroke="currentColor" strokeWidth="1.4" fill={accent} fillOpacity="0.28" />
          </>
        )}
        {id === 'round_glasses' && (
          <>
            <circle cx="11" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.14" />
            <circle cx="21" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.14" />
            <line x1="15.2" y1="12" x2="16.8" y2="12" stroke="currentColor" strokeWidth="1.5" />
          </>
        )}
        {(id === 'square_glasses' || id === 'sunglasses') && (
          <>
            <rect x="6" y="8" width="8.5" height="7" rx="1.4" stroke="currentColor" strokeWidth="1.6" fill={id === 'sunglasses' ? 'currentColor' : accent} fillOpacity={id === 'sunglasses' ? '0.65' : '0.14'} />
            <rect x="17.5" y="8" width="8.5" height="7" rx="1.4" stroke="currentColor" strokeWidth="1.6" fill={id === 'sunglasses' ? 'currentColor' : accent} fillOpacity={id === 'sunglasses' ? '0.65' : '0.14'} />
            <line x1="14.5" y1="11" x2="17.5" y2="11" stroke="currentColor" strokeWidth="1.6" />
          </>
        )}
        {id === 'aviators' && (
          <>
            <path d="M6 9H14.5L13.5 15.5C12.5 17 8 17 7 15L6 9Z" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.45" />
            <path d="M17.5 9H26L25 15C24 17 19.5 17 18.5 15.5L17.5 9Z" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.45" />
            <line x1="13" y1="8.2" x2="19" y2="8.2" stroke="currentColor" strokeWidth="1.4" />
            <line x1="14.5" y1="10.6" x2="17.5" y2="10.6" stroke="currentColor" strokeWidth="1.3" />
          </>
        )}
        {id === 'goggles' && (
          <>
            <circle cx="11" cy="12" r="4.4" stroke="currentColor" strokeWidth="2.2" fill={accent} fillOpacity="0.25" />
            <circle cx="21" cy="12" r="4.4" stroke="currentColor" strokeWidth="2.2" fill={accent} fillOpacity="0.25" />
            <line x1="4" y1="12" x2="6.6" y2="12" stroke="currentColor" strokeWidth="1.8" />
            <line x1="25.4" y1="12" x2="28" y2="12" stroke="currentColor" strokeWidth="1.8" />
          </>
        )}
        {id === 'visor' && (
          <path d="M6 10C11 8 21 8 26 10V15C21 16.5 11 16.5 6 15V10Z" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.3" />
        )}
        {id === 'monocle' && (
          <>
            <circle cx="16" cy="10.5" r="4.8" stroke="currentColor" strokeWidth="1.7" fill={accent} fillOpacity="0.16" />
            <path d="M20.5 12C22 15 21 18 19 20" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2 1.5" />
          </>
        )}
        {id === 'eyepatch' && (
          <>
            <line x1="5" y1="6" x2="27" y2="15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M10 9.5C10 8 18 8 18 10.5C18 14.5 16 17 14 17C11.5 17 10 14 10 9.5Z" fill={accent} fillOpacity="0.55" stroke="currentColor" strokeWidth="1.5" />
          </>
        )}
        {id === 'scarf' && (
          <>
            <rect x="8" y="6" width="16" height="5" rx="2.5" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.24" />
            <path d="M18 11V20H22V11" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.2" />
          </>
        )}
        {(id === 'necklace' || id === 'choker') && (
          <>
            <path d="M8 7C10 15 22 15 24 7" stroke="currentColor" strokeWidth={id === 'choker' ? '2.4' : '1.5'} />
            <polygon points="16,13 18.5,16.5 16,20 13.5,16.5" fill={accent} stroke="currentColor" strokeWidth="1.2" />
          </>
        )}
        {id === 'chain_gold' && (
          <>
            <path d="M7 7C9.5 16.5 22.5 16.5 25 7" stroke="currentColor" strokeWidth="3" strokeDasharray="3 1.4" strokeLinecap="round" />
            <rect x="14" y="14.5" width="4" height="5" rx="1" fill={accent} stroke="currentColor" strokeWidth="1.2" />
          </>
        )}
        {id === 'collar_spikes' && (
          <>
            <rect x="7" y="9.5" width="18" height="5" rx="2" fill={accent} fillOpacity="0.25" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10 9.5L11 6.5L12 9.5M15 9.5L16 6.5L17 9.5M20 9.5L21 6.5L22 9.5" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          </>
        )}
        {id === 'tie' && (
          <path d="M14 5H18L17 9L19 18L16 21L13 18L15 9L14 5Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.24" />
        )}
        {id === 'bowtie' && (
          <>
            <path d="M7 7L15 12L7 17V7Z" fill={accent} fillOpacity="0.26" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M25 7L17 12L25 17V7Z" fill={accent} fillOpacity="0.26" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            <rect x="14.2" y="10" width="3.6" height="4" rx="1" fill="currentColor" />
          </>
        )}
        {id === 'bandana' && (
          <path d="M7 8H25L16 19L7 8Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.24" />
        )}
        {id === 'backpack' && (
          <>
            <rect x="9" y="6" width="14" height="14" rx="3" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.2" />
            <rect x="12" y="13" width="8" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.2" />
            <path d="M13 6V4.5H19V6" stroke="currentColor" strokeWidth="1.4" />
          </>
        )}
        {id === 'cape' && (
          <path d="M11 6H21L26 20H6L11 6Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
        )}
        {id === 'satchel' && (
          <>
            <path d="M9 5L22 15" stroke="currentColor" strokeWidth="1.6" />
            <rect x="14" y="12" width="10" height="8" rx="1.6" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.24" />
          </>
        )}
        {id === 'quiver' && (
          <>
            <path d="M10 19L18 7L22 9L14 21Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
            <path d="M19 6L22 3M21 7L24 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </>
        )}
        {id === 'katana' && (
          <>
            <line x1="8" y1="20" x2="22" y2="6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="18.5" y1="5.5" x2="22.5" y2="9.5" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="21.5" y1="6.5" x2="25" y2="3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        {id === 'jetpack' && (
          <>
            <rect x="9" y="6" width="5" height="11" rx="2.2" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
            <rect x="18" y="6" width="5" height="11" rx="2.2" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
            <line x1="14" y1="11" x2="18" y2="11" stroke="currentColor" strokeWidth="2" />
            <path d="M10 17L11.5 21L13 17M19 17L20.5 21L22 17" stroke="currentColor" strokeWidth="1.3" />
          </>
        )}
        {id === 'wings_mini' && (
          <>
            <path d="M15 13C11 6 5 6 5 11C5 15 10 18 15 16" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
            <path d="M17 13C21 6 27 6 27 11C27 15 22 18 17 16" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
          </>
        )}
        {id === 'demon_wings' && (
          <>
            <path d="M15 14L8 5L4 12C7 12.5 8.5 14 9 16.5C11.5 15 13 15.5 15 16.5" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.28" strokeLinejoin="round" />
            <path d="M17 14L24 5L28 12C25 12.5 23.5 14 23 16.5C20.5 15 19 15.5 17 16.5" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.28" strokeLinejoin="round" />
          </>
        )}
        {(id === 'gloves' || id === 'fingerless') && (
          <path d="M11 20V11C11 9.5 13 9.5 13 11V13H14V8C14 6.8 16 6.8 16 8V12H17V8.5C17 7.3 19 7.3 19 8.5V12.5H20V10C20 9 21.8 9 21.8 10V17C21.8 19 20 20 18 20H11Z" stroke="currentColor" strokeWidth="1.4" fill={accent} fillOpacity="0.22" />
        )}
        {id === 'watch' && (
          <>
            <rect x="13" y="4" width="6" height="16" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
            <circle cx="16" cy="12" r="4.5" fill={accent} fillOpacity="0.24" stroke="currentColor" strokeWidth="1.5" />
            <path d="M16 10V12L17.6 13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </>
        )}
        {id === 'bracelets' && (
          <>
            <ellipse cx="16" cy="10" rx="7" ry="3.2" stroke="currentColor" strokeWidth="1.6" />
            <ellipse cx="16" cy="15" rx="7" ry="3.2" stroke="currentColor" strokeWidth="1.6" fill={accent} fillOpacity="0.2" />
          </>
        )}
        {id === 'bracers' && (
          <>
            <path d="M10 5H22L20 19H12L10 5Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.24" />
            <line x1="11" y1="9.5" x2="21" y2="9.5" stroke="currentColor" strokeWidth="1.5" />
            <line x1="11.5" y1="14.5" x2="20.5" y2="14.5" stroke="currentColor" strokeWidth="1.5" />
          </>
        )}
        {id === 'mask_surgical' && (
          <>
            <path d="M8 9H24L22 18H10L8 9Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.24" />
            <line x1="11" y1="12.5" x2="21" y2="12.5" stroke="currentColor" strokeWidth="1.2" />
            <line x1="11.5" y1="15.5" x2="20.5" y2="15.5" stroke="currentColor" strokeWidth="1.2" />
          </>
        )}
        {id === 'bandana_mask' && (
          <path d="M6 8H26L16 20L6 8Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.28" strokeLinejoin="round" />
        )}
        {id === 'cyber_mask' && (
          <>
            <path d="M7 9L16 7L25 9L22 18L16 20L10 18L7 9Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.24" />
            <circle cx="10.5" cy="14" r="2" stroke="currentColor" strokeWidth="1.3" />
            <circle cx="21.5" cy="14" r="2" stroke="currentColor" strokeWidth="1.3" />
          </>
        )}
        {id === 'gas_mask' && (
          <>
            <ellipse cx="16" cy="12" rx="6" ry="5.5" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
            <circle cx="9" cy="15.5" r="3" fill={accent} fillOpacity="0.35" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="23" cy="15.5" r="3" fill={accent} fillOpacity="0.35" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="16" cy="13.5" r="2.2" stroke="currentColor" strokeWidth="1.3" />
          </>
        )}
        {id === 'oni_mask' && (
          <>
            <path d="M7 8L16 10L25 8L22 18L16 20L10 18L7 8Z" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.28" strokeLinejoin="round" />
            <path d="M11 16L12.5 12.5L14 16M18 16L19.5 12.5L21 16" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          </>
        )}
        {id === 'studs' && (
          <>
            <circle cx="11" cy="12" r="2.8" fill={accent} stroke="currentColor" strokeWidth="1.4" />
            <circle cx="21" cy="12" r="2.8" fill={accent} stroke="currentColor" strokeWidth="1.4" />
          </>
        )}
        {id === 'hoops' && (
          <>
            <circle cx="11" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.7" />
            <circle cx="21" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.7" />
          </>
        )}
        {id === 'drops' && (
          <>
            <polygon points="11,8 14,14 11,19 8,14" fill={accent} fillOpacity="0.3" stroke="currentColor" strokeWidth="1.4" />
            <polygon points="21,8 24,14 21,19 18,14" fill={accent} fillOpacity="0.3" stroke="currentColor" strokeWidth="1.4" />
          </>
        )}
        {id === 'ear_cuff' && (
          <>
            <path d="M13 6C9 6 8 9 8 12C8 15 9 18 13 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="7" y1="9.5" x2="11" y2="9.5" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
            <line x1="7" y1="12.5" x2="11" y2="12.5" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="19" cy="12" r="2.2" fill={accent} stroke="currentColor" strokeWidth="1.3" />
          </>
        )}
        {id === 'feather_earrings' && (
          <>
            <path d="M11 6C13.5 9.5 13.5 15.5 11 19.5C8.5 15.5 8.5 9.5 11 6Z" fill={accent} fillOpacity="0.32" stroke="currentColor" strokeWidth="1.3" />
            <path d="M21 6C23.5 9.5 23.5 15.5 21 19.5C18.5 15.5 18.5 9.5 21 6Z" fill={accent} fillOpacity="0.32" stroke="currentColor" strokeWidth="1.3" />
          </>
        )}
        {id === 'classic' && (
          <>
            <rect x="5" y="9" width="22" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
            <rect x="13" y="8" width="6" height="8" rx="1" stroke="currentColor" strokeWidth="1.6" fill="#FFFFFF" fillOpacity="0.3" />
          </>
        )}
        {id === 'utility' && (
          <>
            <rect x="5" y="9" width="22" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.4" fill={accent} fillOpacity="0.22" />
            <rect x="7" y="10" width="5" height="7" rx="1" fill={accent} fillOpacity="0.35" stroke="currentColor" strokeWidth="1.3" />
            <rect x="20" y="10" width="5" height="7" rx="1" fill={accent} fillOpacity="0.35" stroke="currentColor" strokeWidth="1.3" />
            <rect x="14" y="8.5" width="4" height="6" rx="0.8" stroke="currentColor" strokeWidth="1.4" />
          </>
        )}
        {id === 'sash' && (
          <>
            <rect x="5" y="8.5" width="22" height="5.5" rx="2.2" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.24" />
            <path d="M18 14L21 20M16 14L17 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </>
        )}
        {id === 'chain_belt' && (
          <>
            <rect x="5" y="8.5" width="22" height="5" rx="1.4" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
            <path d="M9 13.5C12 19 20 19 23 13.5" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.2 1.4" />
          </>
        )}
        {id === 'holster_belt' && (
          <>
            <rect x="5" y="8" width="22" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.5" fill={accent} fillOpacity="0.22" />
            <path d="M7 13H12L11 20H8L7 13Z" fill={accent} fillOpacity="0.35" stroke="currentColor" strokeWidth="1.3" />
            <path d="M20 13H25L24 20H21L20 13Z" fill={accent} fillOpacity="0.35" stroke="currentColor" strokeWidth="1.3" />
          </>
        )}
      </svg>
    );
  }

  // Generic crisp glyph for eyebrows
  return (
    <svg viewBox="0 0 28 20" className="w-6 h-4" fill="none" aria-hidden="true">
      <path
        d={
          id === 'arched'
            ? 'M4 13Q14 4 24 13'
            : id === 'angry'
            ? 'M4 7L24 14'
            : id === 'worried'
            ? 'M4 14L24 7'
            : 'M4 11Q14 8 24 11'
        }
        stroke="currentColor"
        strokeWidth={id === 'thick' ? '3.4' : id === 'thin' ? '1.3' : '2.2'}
        strokeLinecap="round"
      />
    </svg>
  );
};
