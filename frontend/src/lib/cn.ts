import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merge Tailwind classes; later entries win conflicts */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
