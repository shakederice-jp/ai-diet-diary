import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateStreak, freezeCheckNeedsHistory } from "./engagement";

const today = "2026-12-27";

describe("freeze offer", () => {
  it("offers yesterday when the day before has a record and yesterday is empty", () => {
    const streak = evaluateStreak({
      today,
      recordDates: ["2026-12-25"],
      freezeDates: [],
      declineDates: [],
    });
    assert.equal(streak.offerDate, "2026-12-26");
    assert.equal(streak.streakDays, 1);
  });

  it("does not offer a freeze when today already has a record", () => {
    const streak = evaluateStreak({
      today,
      recordDates: ["2026-12-25", "2026-12-27"],
      freezeDates: [],
      declineDates: [],
    });
    assert.equal(streak.offerDate, null);
  });

  it("does not offer a freeze after yesterday was declined", () => {
    const streak = evaluateStreak({
      today,
      recordDates: ["2026-12-25"],
      freezeDates: [],
      declineDates: ["2026-12-26"],
    });
    assert.equal(streak.offerDate, null);
  });

  it("keeps the same offer when older streak days are included", () => {
    const recent = evaluateStreak({
      today,
      recordDates: ["2026-12-25"],
      freezeDates: [],
      declineDates: [],
    });
    const full = evaluateStreak({
      today,
      recordDates: ["2026-12-23", "2026-12-24", "2026-12-25"],
      freezeDates: [],
      declineDates: [],
    });
    assert.equal(recent.offerDate, full.offerDate);
    assert.equal(full.streakDays, 3);
  });
});

describe("home freeze history", () => {
  it("skips older records when the day before yesterday already has a record", () => {
    assert.equal(
      freezeCheckNeedsHistory({
        today,
        recordDates: ["2026-12-25"],
        freezeDates: [],
        declineDates: [],
      }),
      false,
    );
  });

  it("asks for older records when the day before yesterday is covered only by a freeze", () => {
    assert.equal(
      freezeCheckNeedsHistory({
        today,
        recordDates: [],
        freezeDates: ["2026-12-25"],
        declineDates: [],
      }),
      true,
    );
  });

  it("does not ask for older records when today is already recorded", () => {
    assert.equal(
      freezeCheckNeedsHistory({
        today,
        recordDates: ["2026-12-27"],
        freezeDates: [],
        declineDates: [],
      }),
      false,
    );
  });

  it("clears a freeze-only chain when no earlier record exists", () => {
    const streak = evaluateStreak({
      today,
      recordDates: [],
      freezeDates: ["2026-12-25"],
      declineDates: [],
    });
    assert.equal(streak.offerDate, null);
    assert.equal(streak.streakDays, 0);
  });

  it("keeps the freeze offer when a freeze-only day continues an earlier streak", () => {
    const streak = evaluateStreak({
      today,
      recordDates: ["2026-12-24"],
      freezeDates: ["2026-12-25"],
      declineDates: [],
    });
    assert.equal(streak.offerDate, "2026-12-26");
    assert.equal(streak.streakDays, 1);
  });
});
