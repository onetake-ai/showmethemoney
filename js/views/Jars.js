// Jars: the six jars, their balances, the current and target allocation, how the allocation glides towards the
// target (1 point a month), and what a given amount of income would put in each jar.
import { loadJars, saveJars, allocationFor, targetAllocation, loadBalances, saveBalances } from '../data.js';
import { glidePath } from '../logic/glide.js';
import { splitHoldcoIncome, splitPersonal } from '../logic/split.js';
import { JAR_CODES, FULL, sumBp, pctToBp, bpToPct, jarLabel } from '../logic/jars.js';
import { formatCents, formatBp, parseAmount, parseNumber, centsToInput, currentMonth, addMonths, monthLabel, monthLabelFull, dateLabel } from '../utils.js';

const COLORS = { NEC: '#6366f1', LTSS: '#0ea5e9', PLAY: '#f59e0b', GIVE: '#ec4899', EDU: '#8b5cf6', FFA: '#10b981' };

export default {
  name: 'JarsView',
  setup() {
    const { ref, computed, inject, onMounted } = Vue;
    const toast = inject('toast');
    const snapshotNetWorth = inject('snapshotNetWorth');

    const loading = ref(true);
    const jars = ref([]);
    const balances = ref({});

    const load = async () => {
      loading.value = true;
      try {
        const [j, b] = await Promise.all([loadJars(), loadBalances()]);
        jars.value = j;
        balances.value = b;
      } catch (e) {
        toast(`Loading failed: ${e.message}`, 'error');
      } finally {
        loading.value = false;
      }
    };
    onMounted(load);

    const month = currentMonth();
    const current = computed(() => allocationFor(jars.value, month));
    const target = computed(() => targetAllocation(jars.value));
    const isSet = computed(() => sumBp(current.value) === FULL && sumBp(target.value) === FULL);
    const balanceOf = code => balances.value[`jar:${code}`]?.amount || 0;
    const balanceDate = code => balances.value[`jar:${code}`]?.as_of;
    const totalBalance = computed(() => JAR_CODES.reduce((s, c) => s + balanceOf(c), 0));

    // Glide preview: the allocation month by month until it reaches the target
    const path = computed(() => (isSet.value ? glidePath(current.value, target.value, JAR_CODES) : []));
    const monthsToTarget = computed(() => Math.max(0, path.value.length - 1));
    const nextMonthAlloc = computed(() => path.value[1]?.alloc || current.value);
    const chartData = computed(() => ({
      labels: path.value.map(p => monthLabel(addMonths(month, p.offset))),
      datasets: JAR_CODES.map(c => ({
        label: c, data: path.value.map(p => p.alloc[c] / 100),
        borderColor: COLORS[c], backgroundColor: COLORS[c], tension: 0, pointRadius: 2,
      })),
    }));
    const chartOptions = {
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${c.parsed.y} %` } } },
      scales: { y: { beginAtZero: true, ticks: { callback: v => `${v} %` } } },
    };

    // Editing the allocation and the balances
    const editing = ref(null); // { CODE: { current, target, balance, wise } } as typed
    const saving = ref(false);
    const startEdit = () => {
      editing.value = Object.fromEntries(jars.value.map(j => [j.code, {
        current: String(bpToPct(current.value[j.code])).replace('.', ','),
        target: String(bpToPct(j.target_bp)).replace('.', ','),
        balance: centsToInput(balances.value[`jar:${j.code}`]?.amount ?? null),
        wise: j.wise_balance_id || '',
      }]));
    };
    const typedBp = field => Object.fromEntries(JAR_CODES.map(c => [c, pctToBp(parseNumber(editing.value?.[c]?.[field]) || 0)]));
    const editSums = computed(() => (editing.value ? { current: sumBp(typedBp('current')), target: sumBp(typedBp('target')) } : null));
    const editErrors = computed(() => {
      if (!editing.value) return [];
      const errs = [];
      for (const c of JAR_CODES) {
        for (const f of ['current', 'target']) {
          const n = parseNumber(editing.value[c][f]);
          if (n === null || n < 0 || n > 100) errs.push(`${jarLabel(c)}: the ${f} percentage must be between 0 and 100.`);
        }
        if (editing.value[c].balance !== '' && parseAmount(editing.value[c].balance) === null) errs.push(`${jarLabel(c)}: the balance is not a number.`);
      }
      if (editSums.value.current !== FULL) errs.push(`The current allocation adds up to ${formatBp(editSums.value.current)}, not 100 %.`);
      if (editSums.value.target !== FULL) errs.push(`The target allocation adds up to ${formatBp(editSums.value.target)}, not 100 %.`);
      return errs;
    });
    const save = async () => {
      if (editErrors.value.length) return;
      saving.value = true;
      try {
        const cur = typedBp('current');
        const tgt = typedBp('target');
        await saveJars(jars.value.map(j => ({ code: j.code, current_bp: cur[j.code], target_bp: tgt[j.code], wise_balance_id: editing.value[j.code].wise.trim() })));
        const changed = {};
        for (const c of JAR_CODES) {
          const typed = editing.value[c].balance === '' ? null : parseAmount(editing.value[c].balance);
          if (typed !== null && typed !== (balances.value[`jar:${c}`]?.amount ?? null)) changed[`jar:${c}`] = typed;
        }
        await saveBalances(changed);
        editing.value = null;
        await load();
        snapshotNetWorth();
        toast('Jars saved');
      } catch (e) {
        toast(`Save failed: ${e.message}`, 'error');
      } finally {
        saving.value = false;
      }
    };

    // What an amount of income would put in each jar, this month
    const splitAmount = ref('');
    const splitSource = ref('holdco');
    const split = computed(() => {
      const cents = parseAmount(splitAmount.value);
      if (!cents || cents <= 0 || !isSet.value) return null;
      const a = current.value;
      if (splitSource.value === 'holdco') {
        const h = splitHoldcoIncome(cents, a);
        const p = splitPersonal(h.toPersonal, a);
        return { rows: [
          { code: 'EDU', amount: h.edu, where: 'Stays in the holdco, EDU jar' },
          { code: 'FFA', amount: h.ffa, where: 'Stays in the holdco, FFA outbox jar' },
          { code: 'NEC', amount: p.nec, where: 'Paid to personal, stays in the main balance' },
          { code: 'LTSS', amount: p.ltss, where: 'Paid to personal, moved to the LTSS jar' },
          { code: 'PLAY', amount: p.play, where: 'Paid to personal, moved to the PLAY jar' },
          { code: 'GIVE', amount: p.give, where: 'Paid to personal, moved to the GIVE jar' },
        ], toPersonal: h.toPersonal };
      }
      const p = splitPersonal(cents, a);
      return { rows: [
        { code: 'NEC', amount: p.nec, where: 'Stays in the main balance' },
        { code: 'LTSS', amount: p.ltss, where: 'Moved to the LTSS jar' },
        { code: 'PLAY', amount: p.play, where: 'Moved to the PLAY jar' },
        { code: 'GIVE', amount: p.give, where: 'Moved to the GIVE jar' },
      ] };
    });

    return {
      loading, jars, current, target, isSet, balanceOf, balanceDate, totalBalance, monthsToTarget, nextMonthAlloc,
      chartData, chartOptions, editing, saving, startEdit, editSums, editErrors, save, splitAmount, splitSource, split,
      formatCents, formatBp, monthLabelFull, dateLabel, addMonths, month, jarLabel, COLORS,
    };
  },
  template: `
    <div class="max-w-7xl mx-auto space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-bold text-gray-900">Jars</h1>
        <button v-if="!editing && !loading" @click="startEdit" class="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700">Edit jars</button>
      </div>

      <div v-if="loading" class="text-sm text-gray-500">Loading...</div>
      <template v-else>
        <div v-if="!isSet && !editing" role="status" class="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <i data-lucide="alert-triangle" class="w-4 h-4 mt-0.5 flex-shrink-0"></i>
          <p class="flex-1">Your allocation isn't set yet: the current and the target percentages must each add up to 100 %.
            <button @click="startEdit" class="font-medium underline">Set the jars</button></p>
        </div>

        <!-- The jars -->
        <div class="bg-white rounded-xl border border-gray-200 overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wider">
              <tr>
                <th class="text-left px-4 py-3 sticky-col bg-gray-50">Jar</th>
                <th class="text-left px-4 py-3">Account</th>
                <th class="text-right px-4 py-3">Balance</th>
                <th class="text-right px-4 py-3">Current ({{ monthLabelFull(month) }})</th>
                <th class="text-right px-4 py-3">Next month</th>
                <th class="text-right px-4 py-3">Target</th>
                <th v-if="editing" class="text-left px-4 py-3">Wise balance id</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="j in jars" :key="j.code">
                <td class="px-4 py-3 sticky-col">
                  <div class="flex items-center gap-2">
                    <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" :style="{ background: COLORS[j.code] }" aria-hidden="true"></span>
                    <span class="font-medium text-gray-900">{{ j.code }}</span>
                    <span class="text-gray-500 hidden sm:inline">{{ j.label }}</span>
                  </div>
                </td>
                <td class="px-4 py-3 text-gray-600 whitespace-nowrap">{{ j.profile === 'holdco' ? 'Holding company' : 'Personal' }}</td>
                <td class="px-4 py-3 text-right tabular-nums">
                  <template v-if="editing">
                    <label :for="'bal-' + j.code" class="sr-only">{{ j.code }} balance</label>
                    <input :id="'bal-' + j.code" v-model="editing[j.code].balance" v-amount inputmode="decimal" placeholder="0,00"
                      class="w-32 px-2 py-1 text-right border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
                  </template>
                  <template v-else>
                    <div class="whitespace-nowrap">{{ formatCents(balanceOf(j.code)) }}</div>
                    <div v-if="balanceDate(j.code)" class="text-xs text-gray-400 whitespace-nowrap">{{ dateLabel(balanceDate(j.code)) }}</div>
                  </template>
                </td>
                <td class="px-4 py-3 text-right tabular-nums">
                  <template v-if="editing">
                    <label :for="'cur-' + j.code" class="sr-only">{{ j.code }} current percentage</label>
                    <input :id="'cur-' + j.code" v-model="editing[j.code].current" inputmode="decimal"
                      class="w-20 px-2 py-1 text-right border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"/> %
                  </template>
                  <template v-else>{{ formatBp(current[j.code]) }}</template>
                </td>
                <td class="px-4 py-3 text-right tabular-nums text-gray-500">{{ editing ? '' : formatBp(nextMonthAlloc[j.code]) }}</td>
                <td class="px-4 py-3 text-right tabular-nums">
                  <template v-if="editing">
                    <label :for="'tgt-' + j.code" class="sr-only">{{ j.code }} target percentage</label>
                    <input :id="'tgt-' + j.code" v-model="editing[j.code].target" inputmode="decimal"
                      class="w-20 px-2 py-1 text-right border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"/> %
                  </template>
                  <template v-else>{{ formatBp(j.target_bp) }}</template>
                </td>
                <td v-if="editing" class="px-4 py-3">
                  <label :for="'wise-' + j.code" class="sr-only">{{ j.code }} Wise balance id</label>
                  <input :id="'wise-' + j.code" v-model="editing[j.code].wise" :placeholder="j.code === 'NEC' ? 'Main EUR balance' : 'Jar id'"
                    class="w-36 px-2 py-1 border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
                </td>
              </tr>
            </tbody>
            <tfoot class="bg-gray-50 font-semibold">
              <tr>
                <td class="px-4 py-3 sticky-col bg-gray-50">Total</td>
                <td></td>
                <td class="px-4 py-3 text-right tabular-nums">{{ editing ? '' : formatCents(totalBalance) }}</td>
                <td :class="['px-4 py-3 text-right tabular-nums', editing && editSums.current !== 10000 ? 'text-red-600' : '']">{{ formatBp(editing ? editSums.current : 10000) }}</td>
                <td></td>
                <td :class="['px-4 py-3 text-right tabular-nums', editing && editSums.target !== 10000 ? 'text-red-600' : '']">{{ formatBp(editing ? editSums.target : 10000) }}</td>
                <td v-if="editing"></td>
              </tr>
            </tfoot>
          </table>
          <div v-if="editing" class="p-4 border-t border-gray-100 space-y-3">
            <p class="text-xs text-gray-500">
              The current allocation applies from {{ monthLabelFull(month) }}. On the 1st of each month it moves 1 point closer to the target.
              The percentages are stored unencrypted, because the relay needs them to split incoming money; balances and every other figure are encrypted.
            </p>
            <ul v-if="editErrors.length" class="text-sm text-red-600 list-disc pl-5">
              <li v-for="e in editErrors" :key="e">{{ e }}</li>
            </ul>
            <div class="flex justify-end gap-3">
              <button @click="editing = null" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button @click="save" :disabled="saving || editErrors.length > 0" class="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50">{{ saving ? 'Saving...' : 'Save' }}</button>
            </div>
          </div>
        </div>

        <div v-if="isSet && !editing" class="grid gap-6 lg:grid-cols-3">
          <!-- Glide -->
          <div class="bg-white rounded-xl border border-gray-200 p-5 lg:col-span-2">
            <h2 class="text-base font-semibold text-gray-900">Glide towards the target</h2>
            <p class="text-sm text-gray-500 mt-1 mb-4">
              <template v-if="monthsToTarget === 0">The allocation is on target.</template>
              <template v-else>On target in {{ monthsToTarget }} month{{ monthsToTarget === 1 ? '' : 's' }}, in {{ monthLabelFull(addMonths(month, monthsToTarget)) }}.</template>
            </p>
            <chart-wrapper v-if="monthsToTarget > 0" type="line" :data="chartData" :options="chartOptions" height="280px" title="Glide towards the target"></chart-wrapper>
          </div>

          <!-- Split calculator -->
          <div class="bg-white rounded-xl border border-gray-200 p-5">
            <h2 class="text-base font-semibold text-gray-900">Split an amount</h2>
            <p class="text-sm text-gray-500 mt-1 mb-4">What income received this month puts in each jar.</p>
            <div class="space-y-3">
              <div>
                <label for="split-amount" class="block text-sm font-medium text-gray-700 mb-1">Amount (€)</label>
                <input id="split-amount" v-model="splitAmount" v-amount inputmode="decimal" placeholder="10 000,00"
                  class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
              </div>
              <div>
                <label for="split-source" class="block text-sm font-medium text-gray-700 mb-1">Received on</label>
                <select id="split-source" v-model="splitSource" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="holdco">The holding company</option>
                  <option value="personal">The personal account (not from the holdco)</option>
                </select>
              </div>
            </div>
            <table v-if="split" class="w-full text-sm mt-4">
              <tbody class="divide-y divide-gray-100">
                <tr v-for="r in split.rows" :key="r.code">
                  <td class="py-2"><div class="font-medium">{{ r.code }}</div><div class="text-xs text-gray-500">{{ r.where }}</div></td>
                  <td class="py-2 text-right tabular-nums">{{ formatCents(r.amount) }}</td>
                </tr>
              </tbody>
              <tfoot v-if="split.toPersonal !== undefined">
                <tr class="font-semibold"><td class="pt-3">Paid by the holdco to personal</td><td class="pt-3 text-right tabular-nums">{{ formatCents(split.toPersonal) }}</td></tr>
              </tfoot>
            </table>
          </div>
        </div>
      </template>
    </div>
  `,
};
