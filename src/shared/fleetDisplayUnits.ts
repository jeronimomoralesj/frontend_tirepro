/**
 * Presentation contract: existing records are stored in km, mm and PSI.
 * A company is USD only after the server verifies its complete money history
 * (and write paths). Locale controls language, never currency or eligibility.
 */
export const US_FLEET_DISPLAY_PROFILE = "us-usd-imperial";
export const LEGACY_FLEET_DISPLAY_PROFILE = "legacy-cop-metric";
const KM_PER_MILE = 1.609344;
const MM_PER_INCH = 25.4;

export function resolveFleetDisplayProfile(expectedCompanyId: string, data: unknown) {
  if (!expectedCompanyId || !data || typeof data !== "object") return null;
  const { companyId, fleetDisplayProfile } = data as Record<string, unknown>;
  if (companyId !== expectedCompanyId) return null;
  return fleetDisplayProfile === US_FLEET_DISPLAY_PROFILE ||
    fleetDisplayProfile === LEGACY_FLEET_DISPLAY_PROFILE ? fleetDisplayProfile : null;
}

export const kilometersToMiles = (km: number) => km / KM_PER_MILE;
export const millimetersToThirtySecondsOfInch = (mm: number) => mm * 32 / MM_PER_INCH;
export const costPerKilometerToCostPerMile = (rate: number) => rate * KM_PER_MILE;

export function createUsdFormatters(locale: string) {
  return {
    // Currency code avoids ambiguity with COP where both locales use "$".
    money: new Intl.NumberFormat(locale, { style: "currency", currency: "USD", currencyDisplay: "code" }),
    compactMoney: new Intl.NumberFormat(locale, { style: "currency", currency: "USD", currencyDisplay: "code", notation: "compact", maximumFractionDigits: 1 }),
    rate: new Intl.NumberFormat(locale, { style: "currency", currency: "USD", currencyDisplay: "code", minimumFractionDigits: 2, maximumFractionDigits: 4 }),
  };
}
