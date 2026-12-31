import geomagnetism from 'geomagnetism';

/**
 * Magnetic declination (degrees, East positive) from the World Magnetic Model WMM2025,
 * computed on the device: no network needed. true azimuth = magnetic azimuth + declination.
 * The model is valid until late 2029; after that the newest bundled model is still used.
 */
export function magneticDeclination(latitude: number, longitude: number, date = new Date()): number {
  return geomagnetism.model(date).point([latitude, longitude]).decl;
}

export function magneticToTrue(magneticAzimuth: number, declination: number): number {
  return (((magneticAzimuth + declination) % 360) + 360) % 360;
}
