// How incoming money is split between the jars. Amounts are in cents, allocations in basis points.
//
// - Income on the holding company: the EDU and FFA shares stay in the holdco's jars; the rest (NEC, LTSS, PLAY and
//   GIVE) is paid to the personal account.
// - Money arriving on the personal account (from the holdco, or other income): spread over LTSS, PLAY and GIVE in
//   proportion to their share of the personal part of the allocation; NEC (the main balance) keeps the rest.
// Each share is rounded to the cent; the rounding difference goes to the payment to personal, or to NEC.
import { FULL } from './jars.js';

export function splitHoldcoIncome(cents, alloc) {
  const edu = Math.round(cents * (alloc.EDU || 0) / FULL);
  const ffa = Math.round(cents * (alloc.FFA || 0) / FULL);
  return { edu, ffa, toPersonal: cents - edu - ffa };
}

export function splitPersonal(cents, alloc) {
  const personal = (alloc.NEC || 0) + (alloc.LTSS || 0) + (alloc.PLAY || 0) + (alloc.GIVE || 0);
  if (personal <= 0) return { nec: cents, ltss: 0, play: 0, give: 0 };
  const share = code => Math.round(cents * (alloc[code] || 0) / personal);
  const ltss = share('LTSS');
  const play = share('PLAY');
  const give = share('GIVE');
  return { nec: cents - ltss - play - give, ltss, play, give };
}
