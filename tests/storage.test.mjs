import { describe, test, assert, MemoryStorage } from "./harness.mjs";
import {
  DRAFT_KEY,
  emptyState,
  loadDraft,
  loadState,
  sanitizeDraft,
  saveDraft,
  saveState,
  STATE_KEY,
} from "../scripts/modules/storage.mjs";

const validBooking = {
  id: "bk-1",
  packageId: "monthly",
  trainerId: "maya-chen",
  customer: { name: "Alex", email: "a@example.com" },
  sessions: [{ id: "ss-1", date: "2026-12-02", time: "17:30", status: "scheduled" }],
};

describe("storage", () => {
  test("missing data loads an empty state without a warning", () => {
    const { state, warning } = loadState(new MemoryStorage());
    assert.deepEqual(state, emptyState());
    assert.equal(warning, null);
  });

  test("malformed JSON is reset with a warning instead of crashing", () => {
    const { state, warning } = loadState(new MemoryStorage({ [STATE_KEY]: "{not json" }));
    assert.deepEqual(state, emptyState());
    assert.ok(warning);
  });

  test("data from an older version is ignored", () => {
    const storage = new MemoryStorage({ [STATE_KEY]: JSON.stringify({ version: 0, bookings: [validBooking] }) });
    assert.equal(loadState(storage).state.bookings.length, 0);
  });

  test("damaged records are dropped and the valid ones are kept", () => {
    const broken = { ...validBooking, id: "bk-2", sessions: [{ id: "x", date: "2026-02-31", time: "9am", status: "scheduled" }] };
    const storage = new MemoryStorage({
      [STATE_KEY]: JSON.stringify({ version: 1, bookings: [validBooking, broken, "junk"], payments: "nope", subscriptions: [] }),
    });
    const { state, warning } = loadState(storage);
    assert.deepEqual(state.bookings.map((b) => b.id), ["bk-1"]);
    assert.deepEqual(state.payments, []);
    assert.ok(warning);
  });

  test("saved state survives a reload (simulated refresh)", () => {
    const storage = new MemoryStorage();
    const state = { ...emptyState(), bookings: [validBooking] };
    assert.ok(saveState(state, storage));
    assert.deepEqual(loadState(storage).state, state);
  });

  test("storage that throws (blocked cookies) does not crash the page", () => {
    const blocked = {
      getItem() { throw new Error("SecurityError"); },
      setItem() { throw new Error("QuotaExceededError"); },
      removeItem() {},
    };
    assert.deepEqual(loadState(blocked).state, emptyState());
    assert.equal(saveState(emptyState(), blocked), false);
  });
});

describe("booking draft storage", () => {
  test("a draft round-trips through storage", () => {
    const storage = new MemoryStorage();
    const draft = { ...sanitizeDraft({}), step: 2, packageId: "monthly", trainerId: "maya-chen" };
    draft.details.name = "Alex";
    saveDraft(draft, storage);
    const loaded = loadDraft(storage);
    assert.equal(loaded.step, 2);
    assert.equal(loaded.details.name, "Alex");
  });

  test("an out-of-range step is reset to the first step", () => {
    assert.equal(sanitizeDraft({ step: 99 }).step, 0);
    assert.equal(sanitizeDraft({ step: "3" }).step, 0);
  });

  test("a full card number is never kept, even if someone stores one", () => {
    const draft = sanitizeDraft({ payment: { last4: "4242", brand: "Visa", cardNumber: "4242424242424242", cvc: "123" } });
    assert.deepEqual(Object.keys(draft.payment).sort(), ["brand", "cardName", "last4"]);
  });

  test("garbage in the draft key falls back to a fresh draft", () => {
    const loaded = loadDraft(new MemoryStorage({ [DRAFT_KEY]: "[[[" }));
    assert.equal(loaded.step, 0);
    assert.equal(loaded.packageId, null);
  });
});
