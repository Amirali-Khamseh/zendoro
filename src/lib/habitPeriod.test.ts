import { describe, it, expect } from "vitest";
import { defaultHabitPeriod, habitDates, habitTotals, inPeriod, withStartDate } from "./habitPeriod";
import { habit } from "@/test/goalBuilders";

// Tuesday 2026-12-22, late in the evening local time.
const today = new Date(2026, 11, 22, 23, 30);
const period = { startDate: "2026-12-22", endDate: "2027-01-04" };

describe("defaultHabitPeriod", () => {
  it("ends at the deadline, else the goal's target date, else after four weeks", () => {
    const due = new Date(2027, 0, 8, 9);
    const target = new Date(2027, 2, 1);
    expect(defaultHabitPeriod(due, target, today)).toEqual({ startDate: "2026-12-22", endDate: "2027-01-08" });
    expect(defaultHabitPeriod(null, target, today).endDate).toBe("2027-03-01");
    expect(defaultHabitPeriod(null, null, today).endDate).toBe("2027-01-18");
  });

  it("skips dates that have passed", () => {
    expect(defaultHabitPeriod(new Date(2026, 11, 1), new Date(2027, 2, 1), today).endDate).toBe("2027-03-01");
  });
});

describe("withStartDate", () => {
  it("leaves an end that still comes after", () => {
    expect(withStartDate(period, "2026-12-28")).toEqual({ startDate: "2026-12-28", endDate: "2027-01-04" });
  });

  it("moves the end along to keep the length, also across a clock change", () => {
    expect(withStartDate(period, "2027-01-11")).toEqual({ startDate: "2027-01-11", endDate: "2027-01-24" });
    expect(withStartDate(period, "2027-03-22").endDate).toBe("2027-04-04");
  });
});

describe("habitDates", () => {
  it("lists the picked weekdays between the dates, both included", () => {
    // Tuesdays and Mondays: the first and the last day of the period.
    expect(habitDates({ daysOfWeek: [0, 1], ...period })).toEqual([
      "2026-12-22",
      "2026-12-28",
      "2026-12-29",
      "2027-01-04",
    ]);
  });

  it("is empty when no picked weekday falls in the period", () => {
    expect(habitDates({ daysOfWeek: [0], startDate: "2026-12-22", endDate: "2026-12-24" })).toEqual([]);
  });

  it("has no list without a start and an end", () => {
    expect(habitDates({ daysOfWeek: [0], startDate: "2026-12-22", endDate: null })).toBeNull();
  });
});

describe("habitTotals", () => {
  it("counts only check-ins on planned days of the period", () => {
    const h = habit(1, [0, 1], ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-28"], period);
    expect(habitTotals(h)).toEqual({ checked: 2, total: 4 });
  });
});

describe("inPeriod", () => {
  it("includes both ends and treats a missing one as open", () => {
    expect(inPeriod(period, "2026-12-22")).toBe(true);
    expect(inPeriod(period, "2027-01-05")).toBe(false);
    expect(inPeriod({ startDate: null, endDate: null }, "2020-01-01")).toBe(true);
  });
});
