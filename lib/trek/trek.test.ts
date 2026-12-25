import test from "node:test";
import assert from "node:assert/strict";
import { ageOn, money, payOptions, PROMISES, TREK, validateTrekForm, type PaymentLike } from "./trek";

const before = TREK.balanceDue - 1;
const p = (kind: PaymentLike["kind"], status: PaymentLike["status"]): PaymentLike => ({ kind, status, amount: kind === "full" ? 14999 : kind === "deposit" ? 4000 : 10999 });

test("the two parts add up to the price", () => assert.equal(TREK.deposit + TREK.balance, TREK.price));

test("only verified payments count as paid", () => {
  assert.deepEqual(money([p("deposit", "pending")]), { paid: 0, checking: 4000, due: 14999, state: "unpaid" });
  assert.equal(money([p("deposit", "verified")]).state, "part");
  assert.equal(money([p("deposit", "verified"), p("balance", "pending")]).due, 10999);
  assert.equal(money([p("deposit", "verified"), p("balance", "verified")]).state, "full");
  assert.equal(money([p("full", "verified")]).state, "full");
  assert.equal(money([p("full", "rejected")]).state, "unpaid");
});

test("what can be paid next", () => {
  assert.deepEqual(payOptions([], before), ["deposit", "full"]);
  assert.deepEqual(payOptions([], TREK.balanceDue), ["full"]);
  assert.deepEqual(payOptions([p("deposit", "pending")], before), ["balance"]);
  assert.deepEqual(payOptions([p("deposit", "verified")], TREK.balanceDue + 1), ["balance"]);
  assert.deepEqual(payOptions([p("deposit", "rejected")], before), ["deposit", "full"]);
  assert.deepEqual(payOptions([p("deposit", "verified"), p("balance", "pending")], before), []);
  assert.deepEqual(payOptions([p("full", "pending")], before), []);
});

const good = {
  fullName: "Diya Sharma", whatsapp: "98765 43210", registrationNo: "23fe10cse00123", studyYear: "3", branch: "CSE", dateOfBirth: "2006-01-22",
  gender: "Female", bloodGroup: "O+", guardianName: "R. Sharma", guardianPhone: "9876501234", experience: "day", fitness: "ready",
  hasCondition: false, medicalNotes: "", allergies: "", gear: ["Trekking poles", "Jetpack"], gearNotes: "", promises: PROMISES.map((x) => x.key),
};

test("form validation", () => {
  const ok = validateTrekForm(good);
  assert.ok(ok.ok);
  assert.equal(ok.value.whatsapp, "+919876543210");
  assert.deepEqual(ok.value.gear, ["Trekking poles"]);
  const bad = (patch: object) => { const r = validateTrekForm({ ...good, ...patch }); return r.ok ? [] : Object.keys(r.errors); };
  assert.deepEqual(bad({ guardianPhone: "+91 98765 43210" }), ["guardianPhone"]);
  assert.deepEqual(bad({ guardianPhone: "+971 50 123 4567" }), []);
  assert.deepEqual(bad({ hasCondition: true }), ["medicalNotes"]);
  assert.deepEqual(bad({ hasCondition: undefined }), ["hasCondition"]);
  assert.deepEqual(bad({ promises: PROMISES.slice(1).map((x) => x.key) }), ["promises"]);
  assert.deepEqual(bad({ dateOfBirth: "2006-02-31" }), ["dateOfBirth"]);
  assert.deepEqual(bad({ experience: "toString" }), ["experience"]);
  assert.ok(!validateTrekForm({}).ok);
});

test("age on departure day", () => {
  assert.equal(ageOn("2009-01-22", "2027-01-22"), 18);
  assert.equal(ageOn("2009-01-23", "2027-01-22"), 17);
});
