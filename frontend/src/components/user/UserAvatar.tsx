import { useMemo } from 'react';
import { avatarIndexForSeed, userAvatarSeed } from '@/lib/userAvatar';
import { cn } from '@/lib/cn';

export const USER_AVATAR_VARIANT_COUNT = 12;

type AnimalKind =
  | 'cat'
  | 'dog'
  | 'rabbit'
  | 'bear'
  | 'fox'
  | 'owl'
  | 'panda'
  | 'penguin'
  | 'frog'
  | 'chick'
  | 'koala'
  | 'deer';

type AnimalVariant = {
  kind: AnimalKind;
  bg: string;
  body: string;
  accent: string;
  feature: string;
};

/** Low-sat flat animals synced with app; fixed per seed. */
const VARIANTS: AnimalVariant[] = [
  { kind: 'cat', bg: '#E4DFD6', body: '#C9B8A6', accent: '#8A7360', feature: '#2A2A2A' },
  { kind: 'dog', bg: '#E8E0D4', body: '#D2B48C', accent: '#A67C52', feature: '#2A2A2A' },
  { kind: 'rabbit', bg: '#EDE4EA', body: '#F0D9E0', accent: '#C99AAA', feature: '#2A2A2A' },
  { kind: 'bear', bg: '#E6DFD4', body: '#B8956E', accent: '#8A6A45', feature: '#2A2A2A' },
  { kind: 'fox', bg: '#EDE2D6', body: '#D4A574', accent: '#C47A4A', feature: '#2A2A2A' },
  { kind: 'owl', bg: '#E2E4DC', body: '#C4B89A', accent: '#7A7058', feature: '#2A2A2A' },
  { kind: 'panda', bg: '#E6E8EA', body: '#F2F2F2', accent: '#3A3A3A', feature: '#2A2A2A' },
  { kind: 'penguin', bg: '#DCE4EA', body: '#3D4650', accent: '#F0E6D8', feature: '#2A2A2A' },
  { kind: 'frog', bg: '#DCE8DE', body: '#8FBF8A', accent: '#5F8F5A', feature: '#2A2A2A' },
  { kind: 'chick', bg: '#EFE8D6', body: '#E8D07A', accent: '#D4A84A', feature: '#2A2A2A' },
  { kind: 'koala', bg: '#E2E2E4', body: '#A8A8B0', accent: '#7A7A84', feature: '#2A2A2A' },
  { kind: 'deer', bg: '#E8E0D6', body: '#C9A882', accent: '#8F6E4A', feature: '#2A2A2A' },
];

function AnimalSvg({ variant, size }: { variant: AnimalVariant; size: number }) {
  const { kind, bg, body, accent, feature } = variant;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <circle cx={32} cy={32} r={32} fill={bg} />

      {kind === 'cat' ? (
        <>
          <path d="M18 28 L14 14 L26 22 Z" fill={body} />
          <path d="M46 28 L50 14 L38 22 Z" fill={body} />
          <circle cx={32} cy={36} r={16} fill={body} />
          <ellipse cx={32} cy={40} rx={3} ry={2.2} fill={accent} />
          <circle cx={25} cy={34} r={2} fill={feature} />
          <circle cx={39} cy={34} r={2} fill={feature} />
          <path
            d="M32 40 L28 44 M32 40 L36 44"
            stroke={feature}
            strokeWidth={1.2}
            strokeLinecap="round"
          />
        </>
      ) : null}

      {kind === 'dog' ? (
        <>
          <ellipse cx={16} cy={34} rx={7} ry={10} fill={accent} />
          <ellipse cx={48} cy={34} rx={7} ry={10} fill={accent} />
          <circle cx={32} cy={36} r={16} fill={body} />
          <ellipse cx={32} cy={41} rx={7} ry={5.5} fill={accent} />
          <circle cx={25} cy={33} r={2} fill={feature} />
          <circle cx={39} cy={33} r={2} fill={feature} />
          <ellipse cx={32} cy={40} rx={2.2} ry={1.6} fill={feature} />
          <path
            d="M30 44 Q32 46 34 44"
            stroke={feature}
            strokeWidth={1.3}
            fill="none"
            strokeLinecap="round"
          />
        </>
      ) : null}

      {kind === 'rabbit' ? (
        <>
          <ellipse cx={22} cy={16} rx={5} ry={13} fill={body} />
          <ellipse cx={42} cy={16} rx={5} ry={13} fill={body} />
          <ellipse cx={22} cy={16} rx={2.4} ry={8} fill={accent} />
          <ellipse cx={42} cy={16} rx={2.4} ry={8} fill={accent} />
          <circle cx={32} cy={38} r={15} fill={body} />
          <circle cx={25} cy={36} r={2} fill={feature} />
          <circle cx={39} cy={36} r={2} fill={feature} />
          <ellipse cx={32} cy={42} rx={2.4} ry={1.8} fill={accent} />
          <path d="M29 45 Q32 47 35 45" stroke={feature} strokeWidth={1.2} fill="none" />
        </>
      ) : null}

      {kind === 'bear' ? (
        <>
          <circle cx={18} cy={22} r={8} fill={body} />
          <circle cx={46} cy={22} r={8} fill={body} />
          <circle cx={18} cy={22} r={4} fill={accent} />
          <circle cx={46} cy={22} r={4} fill={accent} />
          <circle cx={32} cy={36} r={16} fill={body} />
          <ellipse cx={32} cy={41} rx={7} ry={5} fill="#E8D4BE" />
          <circle cx={25} cy={33} r={2.1} fill={feature} />
          <circle cx={39} cy={33} r={2.1} fill={feature} />
          <ellipse cx={32} cy={40} rx={2.4} ry={1.8} fill={feature} />
        </>
      ) : null}

      {kind === 'fox' ? (
        <>
          <path d="M16 30 L12 12 L28 24 Z" fill={body} />
          <path d="M48 30 L52 12 L36 24 Z" fill={body} />
          <path d="M18 28 L14 16 L24 22 Z" fill={accent} opacity={0.55} />
          <path d="M46 28 L50 16 L40 22 Z" fill={accent} opacity={0.55} />
          <circle cx={32} cy={36} r={16} fill={body} />
          <path d="M22 42 L32 50 L42 42 Z" fill="#F2E6D8" />
          <circle cx={25} cy={34} r={2} fill={feature} />
          <circle cx={39} cy={34} r={2} fill={feature} />
          <ellipse cx={32} cy={40} rx={2.2} ry={1.6} fill={feature} />
        </>
      ) : null}

      {kind === 'owl' ? (
        <>
          <path d="M20 22 L16 10 L28 18 Z" fill={accent} />
          <path d="M44 22 L48 10 L36 18 Z" fill={accent} />
          <circle cx={32} cy={36} r={16} fill={body} />
          <circle cx={24} cy={34} r={7} fill="#F4EFE4" />
          <circle cx={40} cy={34} r={7} fill="#F4EFE4" />
          <circle cx={24} cy={34} r={2.6} fill={feature} />
          <circle cx={40} cy={34} r={2.6} fill={feature} />
          <path d="M30 42 L32 46 L34 42 Z" fill={accent} />
        </>
      ) : null}

      {kind === 'panda' ? (
        <>
          <circle cx={18} cy={22} r={8} fill={accent} />
          <circle cx={46} cy={22} r={8} fill={accent} />
          <circle cx={32} cy={36} r={16} fill={body} />
          <ellipse cx={23} cy={34} rx={6} ry={7} fill={accent} />
          <ellipse cx={41} cy={34} rx={6} ry={7} fill={accent} />
          <circle cx={23} cy={34} r={2.2} fill="#F8F8F8" />
          <circle cx={41} cy={34} r={2.2} fill="#F8F8F8" />
          <circle cx={23} cy={34} r={1.1} fill={feature} />
          <circle cx={41} cy={34} r={1.1} fill={feature} />
          <ellipse cx={32} cy={42} rx={2.4} ry={1.8} fill={accent} />
        </>
      ) : null}

      {kind === 'penguin' ? (
        <>
          <ellipse cx={18} cy={40} rx={5} ry={8} fill={accent} />
          <ellipse cx={46} cy={40} rx={5} ry={8} fill={accent} />
          <circle cx={32} cy={34} r={16} fill={body} />
          <ellipse cx={32} cy={38} rx={10} ry={12} fill={accent} />
          <circle cx={25} cy={30} r={2.2} fill="#F8F8F8" />
          <circle cx={39} cy={30} r={2.2} fill="#F8F8F8" />
          <circle cx={25} cy={30} r={1.1} fill={feature} />
          <circle cx={39} cy={30} r={1.1} fill={feature} />
          <path d="M28 36 L32 40 L36 36 Z" fill="#E0A060" />
        </>
      ) : null}

      {kind === 'frog' ? (
        <>
          <circle cx={22} cy={24} r={8} fill={body} />
          <circle cx={42} cy={24} r={8} fill={body} />
          <circle cx={22} cy={24} r={3.2} fill="#F4F8F2" />
          <circle cx={42} cy={24} r={3.2} fill="#F4F8F2" />
          <circle cx={22} cy={24} r={1.6} fill={feature} />
          <circle cx={42} cy={24} r={1.6} fill={feature} />
          <ellipse cx={32} cy={40} rx={16} ry={14} fill={body} />
          <path
            d="M24 42 Q32 48 40 42"
            stroke={accent}
            strokeWidth={1.6}
            fill="none"
            strokeLinecap="round"
          />
          <ellipse cx={26} cy={38} rx={2.5} ry={1.6} fill={accent} opacity={0.5} />
          <ellipse cx={38} cy={38} rx={2.5} ry={1.6} fill={accent} opacity={0.5} />
        </>
      ) : null}

      {kind === 'chick' ? (
        <>
          <circle cx={32} cy={36} r={16} fill={body} />
          <path d="M28 18 L32 10 L36 18 Z" fill={accent} />
          <circle cx={25} cy={34} r={2.2} fill={feature} />
          <circle cx={39} cy={34} r={2.2} fill={feature} />
          <path d="M29 40 L32 43 L35 40 Z" fill="#E09050" />
          <ellipse cx={14} cy={38} rx={4} ry={3} fill={accent} />
          <ellipse cx={50} cy={38} rx={4} ry={3} fill={accent} />
        </>
      ) : null}

      {kind === 'koala' ? (
        <>
          <circle cx={14} cy={28} r={11} fill={body} />
          <circle cx={50} cy={28} r={11} fill={body} />
          <circle cx={14} cy={28} r={5} fill={accent} />
          <circle cx={50} cy={28} r={5} fill={accent} />
          <circle cx={32} cy={36} r={16} fill={body} />
          <ellipse cx={32} cy={40} rx={7} ry={5} fill="#D8D8DE" />
          <circle cx={25} cy={33} r={2} fill={feature} />
          <circle cx={39} cy={33} r={2} fill={feature} />
          <ellipse cx={32} cy={39} rx={2.2} ry={1.6} fill={feature} />
        </>
      ) : null}

      {kind === 'deer' ? (
        <>
          <path
            d="M20 24 L16 10 M16 10 L12 14 M16 10 L20 12"
            stroke={accent}
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M44 24 L48 10 M48 10 L52 14 M48 10 L44 12"
            stroke={accent}
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
          <circle cx={32} cy={36} r={16} fill={body} />
          <ellipse cx={32} cy={42} rx={6} ry={4.5} fill="#E8D4BE" />
          <circle cx={25} cy={33} r={2} fill={feature} />
          <circle cx={39} cy={33} r={2} fill={feature} />
          <ellipse cx={32} cy={40} rx={2} ry={1.5} fill={feature} />
          <ellipse cx={18} cy={40} rx={3} ry={4} fill={accent} opacity={0.35} />
          <ellipse cx={46} cy={40} rx={3} ry={4} fill={accent} opacity={0.35} />
        </>
      ) : null}
    </svg>
  );
}

export function UserAvatar({
  seed,
  user,
  size = 36,
  className,
}: {
  seed?: string | null;
  user?: {
    id?: string | null;
    email?: string | null;
    phone?: string | null;
    username?: string | null;
  } | null;
  size?: number;
  className?: string;
}) {
  const resolvedSeed = seed?.trim() || userAvatarSeed(user);
  const index = useMemo(
    () => avatarIndexForSeed(resolvedSeed, USER_AVATAR_VARIANT_COUNT),
    [resolvedSeed],
  );
  const variant = VARIANTS[index] ?? VARIANTS[0]!;

  return (
    <span
      className={cn('inline-flex shrink-0 overflow-hidden rounded-full', className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label="avatar"
    >
      <AnimalSvg variant={variant} size={size} />
    </span>
  );
}
