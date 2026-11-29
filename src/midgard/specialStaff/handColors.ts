/**
 * Temporary Phase F3 hand colors — presentation only, not Song data.
 */

export const SPECIAL_STAFF_LEFT_HAND_COLOR = '#185C37';
export const SPECIAL_STAFF_RIGHT_HAND_COLOR = '#502568';
export const SPECIAL_STAFF_INTRO_COLOR = '#000000';

export type SpecialStaffHand = 'left' | 'right';

export function specialStaffHandColor(hand: SpecialStaffHand): string {
  return hand === 'left' ? SPECIAL_STAFF_LEFT_HAND_COLOR : SPECIAL_STAFF_RIGHT_HAND_COLOR;
}
