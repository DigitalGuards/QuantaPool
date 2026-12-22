import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dotForTypedComma,
  normalizeAmount,
  typesDecimalComma,
} from "./amountInput.ts";

void test("one comma is the decimal mark", () => {
  assert.equal(normalizeAmount("1,5"), "1.5");
  assert.equal(normalizeAmount("0,001"), "0.001");
  assert.equal(normalizeAmount("0,0003"), "0.0003");
});

void test("a comma that may group thousands stays, so it is refused", () => {
  for (const text of ["1,000", "10,500", "12,345,678", ",500", "1,000.5"])
    assert.equal(normalizeAmount(text), text);
});

void test("only a comma typed at the end turns into a dot", () => {
  assert.equal(dotForTypedComma("1", "1,", true), "1.");
  assert.equal(dotForTypedComma("1", "1,", false), "1,");
  assert.equal(dotForTypedComma("1000", "1,000", true), "1,000");
  assert.equal(dotForTypedComma("", "1,000", true), "1,000");
});

void test("the language or an iPhone keypad decides", () => {
  assert.equal(typesDecimalComma("nl-NL", "Chrome"), true);
  assert.equal(typesDecimalComma("en-US", "Chrome"), false);
  assert.equal(typesDecimalComma("en-US", "Mozilla/5.0 (iPhone; CPU"), true);
  assert.equal(typesDecimalComma("not a locale", "Chrome"), false);
});
