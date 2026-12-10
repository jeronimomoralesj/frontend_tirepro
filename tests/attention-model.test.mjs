import test from "node:test";
import assert from "node:assert/strict";
import { readAlert, readAttention, verifyFleetSession, groupRows } from "../src/app/dashboard/attention/model.ts";

const companyId = "fleet-a";
const at = "2026-12-10T16:00:00.000Z";
const make = (id, priority = "critical", extra = {}) => ({
  id, companyId, alertLevel: priority, vehicleId: "vehicle-1", vehicle: { placa: "UNIT-7" },
  posicion: 2, placa: "SER-" + id, vidaActual: "nueva", lastInspeccionDate: at,
  inspecciones: [{ id: "insp-" + id, fecha: at, tireId: id }], ...extra,
});
const page = (data, total = data.length, offset = 0) => ({ data, total, offset });

test("only server-confirmed fleet plans and admin role enable assignment", () => {
  assert.deepEqual(verifyFleetSession({ id: "a", companyId, role: "admin", company: { id: companyId, plan: "pro" } }), { companyId, allowAssign: true });
  assert.deepEqual(verifyFleetSession({ id: "a", companyId, role: "technician", company: { id: companyId, plan: "pro" } }), { companyId, allowAssign: false });
  assert.equal(verifyFleetSession({ id: "a", companyId, role: "viewer", company: { id: companyId, plan: "pro" } }), null);
  assert.equal(verifyFleetSession({ id: "a", companyId, role: "admin", company: { id: "other", plan: "pro" } }), null);
});

test("reads persisted priority only and does not link fabricated/stale inspections", () => {
  assert.equal(readAlert(make("z"), "critical", companyId).inspectionId, "insp-z");
  assert.equal(readAlert(make("z", "critical", { lastInspeccionDate: "2026-12-11", projectedAlertLevel: "ok" }), "critical", companyId).inspectionId, null);
  assert.equal(readAlert(make("z", "critical", { inspecciones: [{ id: "other", tireId: "different", fecha: at }] }), "critical", companyId).inspectionId, null);
  assert.equal(readAlert(make("z", "critical", { vehicleId: null }), "critical", companyId), null);
  assert.equal(readAlert(make("z", "critical", { vidaActual: "fin" }), "critical", companyId), null);
  assert.throws(() => readAlert(make("z", "warning", { companyId: "other" }), "warning", companyId));
});

test("groups genuine persisted flags by priority or mounted vehicle", async () => {
  const rows = await readAttention(companyId, async (priority) => page([make(priority, priority)]));
  assert.deepEqual(rows.map(r => r.priority), ["critical", "warning"]);
  assert.equal(groupRows(rows, "priority").length, 2);
  assert.equal(groupRows(rows, "vehicle").length, 1);
});

test("discards every result if a later page fails, totals drift, or the offset repeats records", async () => {
  await assert.rejects(readAttention(companyId, async (p, offset) => {
    if (p === "warning") return page([]);
    if (offset) throw Error("HTTP 503");
    return page([make("a")], 2);
  }), /503/);
  await assert.rejects(readAttention(companyId, async (p, offset) => {
    if (p === "warning") return page([]);
    return offset ? page([make("b")], 3, 1) : page([make("a")], 2);
  }), /Incomplete/);
  await assert.rejects(readAttention(companyId, async (p, offset) => {
    if (p === "warning") return page([]);
    return page([make("a")], 2, offset);
  }), /Duplicate/);
  assert.deepEqual(await readAttention(companyId, async () => page([])), []);
});
