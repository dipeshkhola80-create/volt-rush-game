// Two-way highway layout: 4 lanes (0..3, left to right as seen from the start).
// Two lanes carry traffic in the player's direction, two carry oncoming traffic.
// Set DRIVE_LEFT = true for left-hand traffic (India/UK style): your lanes become the left pair.
export const DRIVE_LEFT = false;
export const LANE_W = 3.6, LANES = 4;
export const SAME_LANES = DRIVE_LEFT ? [0, 1] : [2, 3];        // same direction as the player
export const ONCOMING_LANES = DRIVE_LEFT ? [2, 3] : [0, 1];    // coming towards the player
export const SIDE = DRIVE_LEFT ? -1 : 1;                       // sign of x on the player's own side of the centre line
export const LX = l => (l - (LANES - 1) / 2) * LANE_W;         // lane centre x
export const START_X = SIDE * LANE_W / 2;                      // start in the inner lane of the player's side
export const outerLane = set => set.reduce((a, b) => (Math.abs(a - 1.5) > Math.abs(b - 1.5) ? a : b));
