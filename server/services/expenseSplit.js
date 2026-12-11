/**
 * Equal-split expense settlement.
 *
 * Everyone in `memberIds` owes an equal share of the total. A member's balance is
 * what they paid minus their share (positive = is owed, negative = owes). Debts are
 * settled greedily: the largest debtor pays the largest creditor until both are clear,
 * which keeps the number of transfers small (at most members − 1).
 */
const round2 = (n) => Math.round(n * 100) / 100;
const EPSILON = 0.01;

/**
 * @param {{ amount: number|string, paid_by: string }[]} expenses
 * @param {string[]} memberIds
 * @param {Record<string,string>} [nameMap]  user id -> display name
 */
function computeSplit(expenses, memberIds, nameMap = {}) {
  const members = [...new Set(memberIds)];
  const memberCount = members.length || 1;

  const total = round2(expenses.reduce((sum, e) => sum + Number(e.amount), 0));

  const paidBy = {};
  members.forEach((id) => (paidBy[id] = 0));
  expenses.forEach((e) => {
    paidBy[e.paid_by] = round2((paidBy[e.paid_by] || 0) + Number(e.amount));
  });

  const perPerson = round2(total / memberCount);

  const balances = {};
  members.forEach((id) => {
    balances[id] = round2((paidBy[id] || 0) - perPerson);
  });

  const debtors = [];
  const creditors = [];
  Object.entries(balances).forEach(([id, bal]) => {
    if (bal < -EPSILON) debtors.push({ id, amount: -bal });
    if (bal > EPSILON) creditors.push({ id, amount: bal });
  });
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const name = (id) => nameMap[id] || id;
  const settlements = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const transfer = Math.min(debtors[i].amount, creditors[j].amount);
    settlements.push({
      from: debtors[i].id,
      from_name: name(debtors[i].id),
      to: creditors[j].id,
      to_name: name(creditors[j].id),
      amount: round2(transfer),
    });
    debtors[i].amount -= transfer;
    creditors[j].amount -= transfer;
    if (debtors[i].amount < EPSILON) i++;
    if (creditors[j].amount < EPSILON) j++;
  }

  return { total, per_person: perPerson, member_count: memberCount, paid_by: paidBy, balances, settlements };
}

module.exports = { computeSplit };
