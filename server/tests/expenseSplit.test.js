const { computeSplit } = require("../services/expenseSplit");

const sumSettled = (split, id, dir) =>
  split.settlements.filter((s) => s[dir] === id).reduce((t, s) => t + s.amount, 0);

describe("computeSplit", () => {
  test("splits evenly and settles one debtor to one creditor", () => {
    const split = computeSplit([{ amount: 300, paid_by: "a" }], ["a", "b", "c"], { a: "Asha", b: "Bo", c: "Cy" });
    expect(split.total).toBe(300);
    expect(split.per_person).toBe(100);
    expect(split.balances).toEqual({ a: 200, b: -100, c: -100 });
    expect(split.settlements).toEqual([
      { from: "b", from_name: "Bo", to: "a", to_name: "Asha", amount: 100 },
      { from: "c", from_name: "Cy", to: "a", to_name: "Asha", amount: 100 },
    ]);
  });

  test("a single member owes nothing", () => {
    const split = computeSplit([{ amount: 999.99, paid_by: "a" }], ["a"]);
    expect(split.member_count).toBe(1);
    expect(split.per_person).toBe(999.99);
    expect(split.balances).toEqual({ a: 0 });
    expect(split.settlements).toEqual([]);
  });

  test("no members falls back to a count of 1 instead of dividing by zero", () => {
    const split = computeSplit([], []);
    expect(split.member_count).toBe(1);
    expect(split.per_person).toBe(0);
    expect(split.settlements).toEqual([]);
  });

  test("rounds shares to paise when the total does not divide evenly", () => {
    const split = computeSplit([{ amount: 100, paid_by: "a" }], ["a", "b", "c"]);
    expect(split.per_person).toBe(33.33);
    expect(split.balances).toEqual({ a: 66.67, b: -33.33, c: -33.33 });
    expect(split.settlements.map((s) => s.amount)).toEqual([33.33, 33.33]);
    // Equal shares in paise can't add up to 100.00, so the payer gets 66.66 of 66.67:
    // at most 1 paisa per member is lost to rounding.
    const received = Math.round(sumSettled(split, "a", "to") * 100) / 100;
    expect(received).toBe(66.66);
  });

  test("avoids floating-point noise in totals (0.1 + 0.2)", () => {
    const split = computeSplit(
      [
        { amount: 0.1, paid_by: "a" },
        { amount: 0.2, paid_by: "b" },
      ],
      ["a", "b"]
    );
    expect(split.total).toBe(0.3);
    expect(split.paid_by).toEqual({ a: 0.1, b: 0.2 });
  });

  test("accepts amounts stored as strings (Postgres NUMERIC)", () => {
    const split = computeSplit([{ amount: "250.50", paid_by: "a" }], ["a", "b"]);
    expect(split.total).toBe(250.5);
    expect(split.settlements[0]).toMatchObject({ from: "b", to: "a", amount: 125.25 });
  });

  test("settles many-to-many with at most members − 1 transfers and balances everyone", () => {
    const expenses = [
      { amount: 1200, paid_by: "a" },
      { amount: 450, paid_by: "b" },
      { amount: 300, paid_by: "c" },
      { amount: 50, paid_by: "d" },
    ];
    const members = ["a", "b", "c", "d", "e"];
    const split = computeSplit(expenses, members);
    expect(split.per_person).toBe(400);
    expect(split.settlements.length).toBeLessThanOrEqual(members.length - 1);
    for (const id of members) {
      const net = sumSettled(split, id, "from") - sumSettled(split, id, "to");
      expect(net).toBeCloseTo(-split.balances[id], 2);
    }
  });

  test("everyone paid the same: no settlements", () => {
    const split = computeSplit(
      [
        { amount: 500, paid_by: "a" },
        { amount: 500, paid_by: "b" },
      ],
      ["a", "b"]
    );
    expect(split.settlements).toEqual([]);
  });

  test("ignores duplicate member ids", () => {
    expect(computeSplit([{ amount: 90, paid_by: "a" }], ["a", "a", "b", "c"]).per_person).toBe(30);
  });

  test("falls back to the id when a name is missing", () => {
    const split = computeSplit([{ amount: 20, paid_by: "a" }], ["a", "b"]);
    expect(split.settlements[0]).toMatchObject({ from_name: "b", to_name: "a" });
  });
});
