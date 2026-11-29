import type { NAQICategory } from '@/lib/types';
import { getNAQIMeta } from './naqiMeta';

interface CategoryIconProps {
  category: NAQICategory;
  size?: number;
  className?: string;
}

/**
 * Distinct geometric SVG icon per CPCB NAQI tier so color is never the sole
 * carrier of meaning.
 */
export function CategoryIcon({
  category,
  size = 20,
  className,
}: CategoryIconProps) {
  const meta = getNAQIMeta(category);
  const stroke = '#0F172A';
  const fill = meta.accentHex;

  switch (category) {
    case 'Good':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={className}
        >
          <circle cx="12" cy="12" r="9" fill={fill} stroke={stroke} strokeWidth="1.75" />
        </svg>
      );

    case 'Satisfactory':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="4"
            y="4"
            width="16"
            height="16"
            rx="4"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
          />
          <path
            d="M8.5 12.2l2.3 2.3 4.7-4.8"
            fill="none"
            stroke={stroke}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'Moderately Polluted':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={className}
        >
          <polygon
            points="12,3 21,19 3,19"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'Poor':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={className}
        >
          <polygon
            points="12,2.5 21.5,12 12,21.5 2.5,12"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'Very Poor':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={className}
        >
          <polygon
            points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <line x1="12" y1="8" x2="12" y2="13" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="16.2" r="1.1" fill="#FFFFFF" />
        </svg>
      );

    case 'Severe':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={className}
        >
          <polygon
            points="12,2 22,19.5 2,19.5"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <polygon
            points="12,5.8 18.6,17.5 5.4,17.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <line x1="12" y1="9.5" x2="12" y2="13.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="12" cy="15.8" r="1" fill="#FFFFFF" />
        </svg>
      );

    case 'Insufficient Data':
    default:
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={className}
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
            strokeDasharray="3 2.5"
          />
        </svg>
      );
  }
}
