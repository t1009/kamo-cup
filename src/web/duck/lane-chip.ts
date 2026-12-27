/** 枠番の札（色つきの数字）。レースの画面・帯・表で同じものを使う。 */
export const laneChip = (lane: number): string => `<span class="lane l${String(lane)} dot">${String(lane)}</span>`;
