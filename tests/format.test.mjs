import { describe, test, assert } from "./harness.mjs";
import {
  addDays,
  addMonths,
  escapeHTML,
  formatCurrency,
  formatTime,
  initials,
  isISODate,
  weekdayOf,
} from "../scripts/modules/format.mjs";

describe("format", () => {
  test("formatCurrency turns cents into dollars", () => {
    assert.equal(formatCurrency(4500), "$45.00");
    assert.equal(formatCurrency(38400), "$384.00");
    assert.equal(formatCurrency(0), "$0.00");
  });

  test("escapeHTML neutralises markup typed by a user", () => {
    assert.equal(escapeHTML('<img src=x onerror="alert(1)">'), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    assert.equal(escapeHTML(null), "");
  });

  test("isISODate accepts real dates and rejects impossible ones", () => {
    assert.ok(isISODate("2026-12-01"));
    assert.ok(!isISODate("2026-02-31"), "Feb 31 should be invalid");
    assert.ok(!isISODate("12/01/2026"));
    assert.ok(!isISODate(""));
    assert.ok(!isISODate(undefined));
  });

  test("addDays crosses month and year boundaries", () => {
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  });

  test("addMonths clamps to the end of shorter months", () => {
    assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonths("2028-01-31", 1), "2028-02-29", "2028 is a leap year");
    assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
  });

  test("weekdayOf uses local time, not UTC", () => {
    assert.equal(weekdayOf("2026-12-01"), "Tue");
    assert.equal(weekdayOf("2026-12-07"), "Mon");
  });

  test("formatTime converts 24-hour times", () => {
    assert.equal(formatTime("06:00"), "6:00 AM");
    assert.equal(formatTime("12:30"), "12:30 PM");
    assert.equal(formatTime("17:30"), "5:30 PM");
    assert.equal(formatTime("00:15"), "12:15 AM");
    assert.equal(formatTime("bad"), "");
  });

  test("initials uses the first two words", () => {
    assert.equal(initials("Maya Chen"), "MC");
    assert.equal(initials("Sofía Alvarez Ruiz"), "SA");
  });
});
