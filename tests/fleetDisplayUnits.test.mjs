import assert from "node:assert/strict";
import test from "node:test";
import {
  costPerKilometerToCostPerMile,
  createUsdFormatters,
  resolveFleetDisplayProfile,
  kilometersToMiles,
  millimetersToThirtySecondsOfInch,
} from "../src/shared/fleetDisplayUnits.ts";

test("only exact, explicit profile for matching company is accepted", () => {
  const us = { companyId: "pilot", fleetDisplayProfile: "us-usd-imperial" };
  const legacy = { companyId: "legacy", fleetDisplayProfile: "legacy-cop-metric" };
  assert.equal(resolveFleetDisplayProfile("pilot", us), "us-usd-imperial");
  assert.equal(resolveFleetDisplayProfile("legacy", legacy), "legacy-cop-metric");
  assert.equal(resolveFleetDisplayProfile("legacy", us), null);
  assert.equal(resolveFleetDisplayProfile("", { ...us, companyId: "" }), null);
  assert.equal(resolveFleetDisplayProfile("pilot", { id: "pilot", fleetDisplayProfile: "us-usd-imperial" }), null);
  assert.equal(resolveFleetDisplayProfile("pilot", { companyId: "pilot", country: "US", lang: "en" }), null);
  assert.equal(resolveFleetDisplayProfile("pilot", { companyId: "pilot", fleetDisplayProfile: "US" }), null);
  assert.equal(resolveFleetDisplayProfile("pilot", null), null);
});

test("exact distance and tread conversions; per-unit denominator direction", () => {
  assert.equal(kilometersToMiles(1.609344), 1);
  assert.ok(Math.abs(kilometersToMiles(160.9344) - 100) < 1e-9);
  assert.equal(millimetersToThirtySecondsOfInch(25.4), 32);
  assert.equal(millimetersToThirtySecondsOfInch(3.175), 4);
  assert.ok(Math.abs(costPerKilometerToCostPerMile(0.1) - 0.1609344) < 1e-9);
});

test("USD label is canonical across locales, and subcent rates retain up to four decimals", () => {
  for (const locale of ["en-US", "es-CO"]) {
    const usd = createUsdFormatters(locale);
    assert.ok(usd.money.formatToParts(1250).some(({ type, value }) => type === "currency" && value === "USD"));
    assert.ok(usd.rate.formatToParts(0.00067).some(({ type, value }) => type === "fraction" && value === "0007"));
  }
});
