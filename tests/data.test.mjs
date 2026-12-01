// Data integrity checks for the .mjs "backend".
// If a teammate adds a trainer with a typo in a specialty or a weekday,
// these tests fail in the pull request before it reaches main.

import { describe, test, assert } from "./harness.mjs";
import { activities } from "../data/activities.mjs";
import { packages } from "../data/packages.mjs";
import { trainers } from "../data/trainers.mjs";
import { WEEKDAYS } from "../scripts/modules/format.mjs";

const activityIds = new Set(activities.map((a) => a.id));
const LOCATIONS = ["gym", "virtual", "outdoor"];
const unique = (list) => new Set(list).size === list.length;

describe("data files", () => {
  test("every id is unique", () => {
    assert.ok(unique(activities.map((a) => a.id)), "duplicate activity id");
    assert.ok(unique(trainers.map((t) => t.id)), "duplicate trainer id");
    assert.ok(unique(packages.map((p) => p.id)), "duplicate package id");
  });

  test("ids are safe to use in URLs", () => {
    for (const item of [...activities, ...trainers, ...packages]) {
      assert.ok(/^[a-z0-9-]+$/.test(item.id), `"${item.id}" should use lowercase letters, numbers and dashes only`);
    }
  });

  for (const trainer of trainers) {
    test(`trainer "${trainer.id}" is complete and consistent`, () => {
      for (const field of ["name", "title", "bio", "accent"]) {
        assert.ok(typeof trainer[field] === "string" && trainer[field].length, `missing ${field}`);
      }
      assert.ok(trainer.specialties.length > 0, "needs at least one specialty");
      trainer.specialties.forEach((id) => assert.ok(activityIds.has(id), `unknown specialty "${id}"`));
      trainer.days.forEach((day) => assert.ok(WEEKDAYS.includes(day), `unknown weekday "${day}"`));
      trainer.times.forEach((time) => assert.ok(/^([01]\d|2[0-3]):[0-5]\d$/.test(time), `bad time "${time}"`));
      trainer.locations.forEach((loc) => assert.ok(LOCATIONS.includes(loc), `unknown location "${loc}"`));
      assert.ok(trainer.rate > 0, "rate must be positive");
      assert.ok(trainer.rating >= 0 && trainer.rating <= 5, "rating must be 0-5");
      assert.ok(/^#[0-9a-f]{6}$/i.test(trainer.accent), "accent must be a hex colour");
    });
  }

  for (const pkg of packages) {
    test(`package "${pkg.id}" is complete and consistent`, () => {
      assert.ok(["one-time", "monthly"].includes(pkg.billing), `unknown billing "${pkg.billing}"`);
      assert.ok(Number.isInteger(pkg.sessions) && pkg.sessions > 0, "sessions must be a positive whole number");
      assert.ok(Number.isInteger(pkg.perWeek) && pkg.perWeek > 0, "perWeek must be a positive whole number");
      assert.ok(pkg.discount >= 0 && pkg.discount < 1, "discount must be between 0 and 1");
      assert.ok(Array.isArray(pkg.perks) && pkg.perks.length > 0, "needs at least one perk");
    });
  }

  test("every activity has at least one trainer", () => {
    for (const activity of activities) {
      assert.ok(trainers.some((t) => t.specialties.includes(activity.id)), `no trainer coaches "${activity.id}"`);
    }
  });
});
