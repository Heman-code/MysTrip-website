import { test } from "node:test";
import assert from "node:assert/strict";
import { checkContent } from "./check";
import { fill, withArticle, locationVars } from "./fill";
import { getLocation } from "./locations";

test("content has no errors (Bible structure, placeholders, grammar)", () => {
  const { errors } = checkContent();
  assert.deepEqual(errors, [], errors.map((e) => `${e.where} [${e.rule}] ${e.detail}`).join("\n"));
});

test("fill: capitalised placeholder, unknown placeholder throws", () => {
  assert.equal(fill("{Street} is empty", { street: "the beach road" }), "The beach road is empty");
  assert.throws(() => fill("{stret}", { street: "x" }), /Unknown placeholder \{stret\}/);
});

test("fill: host pronouns follow the location", () => {
  const meghalaya = locationVars(getLocation("meghalaya")!);
  assert.equal(fill("{He} hasn't moved", meghalaya), "She hasn't moved");
  const goa = locationVars(getLocation("goa")!);
  assert.equal(fill("on {his} belt", goa), "on his belt");
});

test("withArticle", () => {
  assert.equal(withArticle("electric kettle"), "an electric kettle");
  assert.equal(withArticle("torch"), "a torch");
  assert.equal(withArticle("nothing at all"), "nothing at all");
});

test("regression: the Bible's original templates read wrong once filled", () => {
  // These are why street/landmark/ride carry their own article (see locations.ts).
  const DOUBLE = /\b(the|a|an) (the|a|an)\b/i;
  const v = (id: string) => locationVars(getLocation(id)!);
  assert.match(fill("Take the {ride}", v("udaipur")), DOUBLE);
  assert.match(fill("at the {landmark} gate", v("jaisalmer")), DOUBLE);
  assert.match(fill("The {street} is empty", v("goa")), DOUBLE);
  assert.doesNotMatch(fill("{Street} is empty", v("goa")), DOUBLE);
});
