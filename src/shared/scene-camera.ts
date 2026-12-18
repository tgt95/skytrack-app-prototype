/** Shared default view for 3D world and mission scenes. */
export const DEFAULT_3D_CAMERA_HEADING_DEG = 315;
export const DEFAULT_3D_CAMERA_ELEVATION_DEG = 35.3;

export const DEFAULT_3D_CAMERA_HEADING_RAD = (DEFAULT_3D_CAMERA_HEADING_DEG * Math.PI) / 180;
export const DEFAULT_3D_CAMERA_PITCH_RAD = (-DEFAULT_3D_CAMERA_ELEVATION_DEG * Math.PI) / 180;

/** Camera offset from the scene target, matching the true isometric front-right view. */
export const DEFAULT_3D_CAMERA_OFFSET = { x: 36.3, y: -36.3, z: 36.3 } as const;

/** Same heading normalized for the World Editor's signed orbit-angle convention. */
export const DEFAULT_3D_CAMERA_ORBIT_HEADING_RAD = -Math.PI / 4;
