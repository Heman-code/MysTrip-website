import { test } from "node:test";
import assert from "node:assert/strict";
import { validateProfile, normaliseWhatsapp, normaliseRegistrationNo, isPrizeProfile, MUJ_COLLEGE } from "./profile";

const muj = { fullName: "Asha Verma", whatsapp: "98765 43210", isMuj: true, studyYear: 2, branch: "Computer Science", registrationNo: "229 301 234" };

test("whatsapp: accepts common Indian formats, rejects others", () => {
  for (const v of ["9876543210", "+91 98765 43210", "091-9876543210".replace("091-", "0"), "919876543210", "(987) 654-3210"])
    assert.equal(normaliseWhatsapp(v), "+919876543210", v);
  for (const v of ["12345", "5876543210", "+1 415 555 0101", "98765432101", "", null, 9876543210, "98765abcde"])
    assert.equal(normaliseWhatsapp(v), null, String(v));
});

test("registration number: uppercase, spaces removed, needs digits", () => {
  assert.equal(normaliseRegistrationNo(" 229 301-234 "), "229301234");
  assert.equal(normaliseRegistrationNo("23fe10cse00123"), "23FE10CSE00123");
  for (const v of ["ABCDEFG", "12345", "1234<script>", "x".repeat(25), "", 229301234]) assert.equal(normaliseRegistrationNo(v), null, String(v));
});

test("MUJ student: all fields required and cleaned", () => {
  const r = validateProfile(muj);
  assert.ok(r.ok);
  assert.deepEqual(r.value, { fullName: "Asha Verma", whatsapp: "+919876543210", college: MUJ_COLLEGE, studyYear: 2, branch: "Computer Science", registrationNo: "229301234" });
  assert.ok(isPrizeProfile(r.value));
  const bad = validateProfile({ ...muj, studyYear: 9, branch: "", registrationNo: "abc" });
  assert.ok(!bad.ok);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["branch", "registrationNo", "studyYear"]);
});

test("non-MUJ player: MUJ fields are ignored, never stored, not prize-eligible", () => {
  const r = validateProfile({ fullName: "Rohan", whatsapp: "9876543210", isMuj: false, college: "IIT Delhi", studyYear: 3, registrationNo: "229301234" });
  assert.ok(r.ok);
  assert.equal(r.value.college, "IIT Delhi");
  assert.equal(r.value.studyYear, null);
  assert.equal(r.value.registrationNo, null);
  assert.ok(!isPrizeProfile(r.value));
  const r2 = validateProfile({ fullName: "Rohan", whatsapp: "9876543210", isMuj: false, college: MUJ_COLLEGE });
  assert.ok(r2.ok && !isPrizeProfile(r2.value), "typing the MUJ name without a reg no doesn't make you eligible");
});

test("names with digits or Indian scripts are fine", () => {
  for (const fullName of ["Asha Verma 2", "आशा वर्मा", "D'Souza", "A. K. Singh"]) assert.ok(validateProfile({ ...muj, fullName }).ok, fullName);
});

test("rejects junk: links, markup, emoji, wrong types, missing MUJ answer", () => {
  for (const fullName of ["https://evil.in", "<b>x</b>", "A", "😀😀", "x".repeat(61), 42])
    assert.ok(!validateProfile({ ...muj, fullName }).ok, String(fullName));
  assert.ok(!validateProfile({ ...muj, branch: "<img src=x>" }).ok);
  const r = validateProfile({ fullName: "Asha", whatsapp: "9876543210" });
  assert.ok(!r.ok && "isMuj" in r.errors);
});
