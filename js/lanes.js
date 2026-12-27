// One-way 4-lane highway layout: all 4 lanes (0..3, left to right) carry traffic
// in the same direction as the player (no oncoming / opposite-direction vehicles).
export const DRIVE_LEFT = false;
export const LANE_W = 3.6, LANES = 4;
export const SAME_LANES = [0, 1, 2, 3];                          // all 4 lanes flow in player's direction
export const ONCOMING_LANES = [];                                // zero oncoming lanes
export const SIDE = 1;                                           // forward reference side
export const LX = l => (l - (LANES - 1) / 2) * LANE_W;           // lane centre x (-5.4, -1.8, +1.8, +5.4)
export const START_X = LX(2);                                    // start cleanly centered in lane 2
export const outerLane = set => set.reduce((a, b) => (b > a ? b : a)); // rightmost slow lane (lane 3) for heavy vehicles
