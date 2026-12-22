import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dotForTypedComma,
  normalizeAmount,
  readTypedAmount,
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

/** The field as it stands after each key, for a page in the given language. */
function type(keys: string, decimalComma: boolean): string {
  let field = "";
  for (const key of keys)
    field = dotForTypedComma(field, field + key, decimalComma);
  return field;
}

void test("1,000 typed key by key never becomes 1", () => {
  for (const text of ["1,000", "12,345", "1,000,000"]) {
    assert.equal(type(text, false), text);
    const read = readTypedAmount(type(text, false));
    assert.equal(read.value, null);
    assert.equal(read.unreadable, true);
  }
  assert.equal(readTypedAmount(type("1,5", false)).value, 15n * 10n ** 17n);
});

void test("a decimal comma turns into a dot while typing", () => {
  assert.equal(type("0,0003", true), "0.0003");
  assert.equal(readTypedAmount("0.0003").value, 3n * 10n ** 14n);
});

void test("an unfinished or zero amount is no error, nonsense is", () => {
  for (const text of ["", "0", "0.", "0,0", "."])
    assert.deepEqual(readTypedAmount(text).unreadable, false);
  for (const text of ["1.2.3", "1,,5", "1.2,3"])
    assert.equal(readTypedAmount(text).unreadable, true);
});
