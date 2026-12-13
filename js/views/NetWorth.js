// Net Worth: what everything is worth today, and month-end figures over time.
// Personal jars + holdco (main balance and jars) + Interactive Brokers + company shares + other assets − liabilities.
// Jar balances are set on the Jars page; the holdco's main balance and the IBKR value here (until they are read
// from Wise and IBKR automatically).
import {
  loadNetWorth, saveBalances, saveCompany, deleteCompany, saveOtherItem, deleteOtherItem, loadNetWorthHistory,
} from '../data.js';
import { companyValue } from '../logic/networth.js';
import { useSort } from '../sort.js';
import { formatCents, formatNumber, parseAmount, parseNumber, centsToInput, dateLabel, monthLabel } from '../utils.js';

const inputClass = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500';

export default {
  name: 'NetWorthView',
  setup() {
    const { ref, computed, inject, onMounted } = Vue;
    const toast = inject('toast');
    const confirm = inject('confirm');
    const snapshotNetWorth = inject('snapshotNetWorth');

    const loading = ref(true);
    const data = ref(null);
    const history = ref([]);

    const load = async () => {
      try {
        data.value = await loadNetWorth();
        await snapshotNetWorth();
        history.value = await loadNetWorthHistory();
      } catch (e) {
        toast(`Loading failed: ${e.message}`, 'error');
      } finally {
        loading.value = false;
      }
    };
    onMounted(load);

    const b = computed(() => data.value?.breakdown || {});
    const balanceInfo = key => data.value?.balances?.[key] || null;

    // Accounts entered by hand: the holdco's main balance and the IBKR value
    const accountForm = ref(null);
    const openAccounts = () => {
      accountForm.value = {
        holdco: centsToInput(balanceInfo('holdco:main')?.amount ?? null),
        ibkr: centsToInput(balanceInfo('ibkr:total')?.amount ?? null),
      };
    };
    const saveAccounts = async () => {
      const holdco = parseAmount(accountForm.value.holdco);
      const ibkr = parseAmount(accountForm.value.ibkr);
      if ((accountForm.value.holdco !== '' && holdco === null) || (accountForm.value.ibkr !== '' && ibkr === null)) {
        toast('Enter the amounts as numbers', 'error');
        return;
      }
      try {
        const entries = {};
        if (holdco !== null) entries['holdco:main'] = holdco;
        if (ibkr !== null) entries['ibkr:total'] = ibkr;
        await saveBalances(entries);
        accountForm.value = null;
        toast('Balances saved');
        await load();
      } catch (e) {
        toast(`Save failed: ${e.message}`, 'error');
      }
    };

    // Companies
    const companySort = useSort('companies', { col: 'value', asc: false });
    const companies = computed(() => companySort.apply(data.value?.companies || [], {
      name: c => (c.name || '').toLowerCase(), value: companyValue, ebitda: c => Number(c.ebitda) || 0,
    }));
    const companyForm = ref(null);
    const openCompany = (c = null) => {
      companyForm.value = c
        ? { id: c.id, name: c.name || '', ebitda: centsToInput(c.ebitda), multiple: String(c.multiple ?? '').replace('.', ','), shares_held: String(c.shares_held ?? ''), total_shares: String(c.total_shares ?? '') }
        : { id: null, name: '', ebitda: '', multiple: '', shares_held: '', total_shares: '' };
    };
    const companyPreview = computed(() => {
      const f = companyForm.value;
      if (!f) return null;
      return companyValue({ ebitda: parseAmount(f.ebitda), multiple: parseNumber(f.multiple), shares_held: parseNumber(f.shares_held), total_shares: parseNumber(f.total_shares) });
    });
    const saveCompanyForm = async () => {
      const f = companyForm.value;
      const c = { id: f.id, name: f.name.trim(), ebitda: parseAmount(f.ebitda), multiple: parseNumber(f.multiple), shares_held: parseNumber(f.shares_held), total_shares: parseNumber(f.total_shares) };
      if (!c.name || c.ebitda === null || c.multiple === null || c.shares_held === null || !c.total_shares) {
        toast('Fill in every field; total shares must be more than 0', 'error');
        return;
      }
      if (c.shares_held > c.total_shares) { toast('Shares held can\'t be more than the total', 'error'); return; }
      try {
        await saveCompany(c);
        companyForm.value = null;
        toast('Company saved');
        await load();
      } catch (e) {
        toast(`Save failed: ${e.message}`, 'error');
      }
    };
    const removeCompany = async c => {
      if (!await confirm({ title: `Delete ${c.name}?`, message: 'Its value comes off your net worth from today.' })) return;
      try { await deleteCompany(c.id); companyForm.value = null; toast('Company deleted'); await load(); } catch (e) { toast(`Delete failed: ${e.message}`, 'error'); }
    };

    // Other assets and liabilities
    const otherSort = useSort('other_items', { col: 'amount', asc: false });
    const others = computed(() => otherSort.apply(data.value?.others || [], {
      name: o => (o.name || '').toLowerCase(), kind: o => o.kind, amount: o => Number(o.amount) || 0,
    }));
    const otherForm = ref(null);
    const openOther = (o = null) => {
      otherForm.value = o ? { id: o.id, kind: o.kind, name: o.name || '', amount: centsToInput(o.amount) } : { id: null, kind: 'asset', name: '', amount: '' };
    };
    const saveOtherForm = async () => {
      const f = otherForm.value;
      const o = { id: f.id, kind: f.kind, name: f.name.trim(), amount: parseAmount(f.amount) };
      if (!o.name || o.amount === null || o.amount < 0) { toast('Enter a name and a positive amount', 'error'); return; }
      try { await saveOtherItem(o); otherForm.value = null; toast('Saved'); await load(); } catch (e) { toast(`Save failed: ${e.message}`, 'error'); }
    };
    const removeOther = async o => {
      if (!await confirm({ title: `Delete ${o.name}?`, message: 'It comes off your net worth from today.' })) return;
      try { await deleteOtherItem(o.id); otherForm.value = null; toast('Deleted'); await load(); } catch (e) { toast(`Delete failed: ${e.message}`, 'error'); }
    };

    // History: month-end figures and today
    const chartData = computed(() => ({
      labels: history.value.map(h => monthLabel(h.day.slice(0, 7))),
      datasets: [{ label: 'Net worth', data: history.value.map(h => h.total / 100), borderColor: '#4f46e5', backgroundColor: 'rgba(79,70,229,0.1)', fill: true, tension: 0.2 }],
    }));
    const chartOptions = {
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `Net worth: ${formatCents(Math.round(c.parsed.y * 100))}` } } },
      scales: { y: { ticks: { callback: v => formatCents(v * 100, { whole: true }) } } },
    };

    const rows = computed(() => [
      { label: 'Personal account (NEC and jars)', amount: b.value.personal, link: '/jars' },
      { label: 'Holding company (main balance and jars)', amount: b.value.holdco },
      { label: 'Interactive Brokers (FFA)', amount: b.value.ibkr },
      { label: 'Company shares', amount: b.value.shares },
      { label: 'Other assets', amount: b.value.assets },
      { label: 'Liabilities', amount: -(b.value.liabilities || 0) },
    ]);

    return {
      loading, data, b, rows, balanceInfo, accountForm, openAccounts, saveAccounts,
      companySort, companies, companyForm, openCompany, companyPreview, saveCompanyForm, removeCompany,
      otherSort, others, otherForm, openOther, saveOtherForm, removeOther,
      history, chartData, chartOptions, formatCents, formatNumber, companyValue, dateLabel, inputClass,
    };
  },
  template: `
    <div class="max-w-7xl mx-auto space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-bold text-gray-900">Net Worth</h1>
        <button v-if="!loading" @click="openAccounts" class="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700">Update balances</button>
      </div>
      <div v-if="loading" class="text-sm text-gray-500">Loading...</div>
      <template v-else-if="data">
        <div class="grid gap-6 lg:grid-cols-3">
          <div class="bg-white rounded-xl border border-gray-200 p-5">
            <div class="text-xs font-medium text-gray-500 uppercase tracking-wider">Net worth today</div>
            <div class="text-3xl font-bold text-gray-900 mt-2 tabular-nums">{{ formatCents(b.total) }}</div>
            <table class="w-full text-sm mt-4">
              <tbody class="divide-y divide-gray-100">
                <tr v-for="r in rows" :key="r.label">
                  <td class="py-2 text-gray-600">
                    <router-link v-if="r.link" :to="r.link" class="hover:text-indigo-600 hover:underline">{{ r.label }}</router-link>
                    <span v-else>{{ r.label }}</span>
                  </td>
                  <td class="py-2 text-right tabular-nums">{{ formatCents(r.amount) }}</td>
                </tr>
              </tbody>
            </table>
            <p class="text-xs text-gray-400 mt-3">
              Holdco main balance: {{ balanceInfo('holdco:main') ? dateLabel(balanceInfo('holdco:main').as_of) : 'not set' }}.
              IBKR: {{ balanceInfo('ibkr:total') ? dateLabel(balanceInfo('ibkr:total').as_of) : 'not set' }}.
            </p>
          </div>
          <div class="bg-white rounded-xl border border-gray-200 p-5 lg:col-span-2">
            <h2 class="text-base font-semibold text-gray-900 mb-4">Over time</h2>
            <chart-wrapper v-if="history.length > 1" type="line" :data="chartData" :options="chartOptions" height="280px" title="Net worth over time"></chart-wrapper>
            <p v-else class="text-sm text-gray-500">Your net worth is recorded each day you open the app; each month keeps its last figure. The chart appears from the second month.</p>
          </div>
        </div>

        <!-- Companies -->
        <div class="bg-white rounded-xl border border-gray-200">
          <div class="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
            <div>
              <h2 class="text-base font-semibold text-gray-900">Company shares</h2>
              <p class="text-sm text-gray-500">Held by the holding company. Value = EBITDA × multiple × your share.</p>
            </div>
            <button @click="openCompany()" class="px-3 py-1.5 text-sm text-indigo-600 border border-indigo-200 rounded-lg hover:bg-indigo-50">Add company</button>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wider">
                <tr>
                  <sort-th :sort="companySort" col="name" class="px-4 py-3 sticky-col bg-gray-50">Company</sort-th>
                  <sort-th :sort="companySort" col="ebitda" align="right" amount class="px-4 py-3">EBITDA</sort-th>
                  <th class="text-right px-4 py-3">Multiple</th>
                  <th class="text-right px-4 py-3">Shares held</th>
                  <sort-th :sort="companySort" col="value" align="right" amount class="px-4 py-3">Your value</sort-th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100">
                <tr v-if="!companies.length"><td colspan="5" class="px-4 py-6 text-center text-gray-500">The companies you own shares in will be listed here.</td></tr>
                <tr v-for="c in companies" :key="c.id" class="group cursor-pointer hover:bg-gray-50" @click="openCompany(c)">
                  <td class="px-4 py-3 sticky-col group-hover:bg-gray-50">
                    <button type="button" class="font-medium text-gray-900 text-left" :aria-label="'Edit ' + c.name" @click.stop="openCompany(c)">{{ c.name }}</button><edit-hint/>
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums">{{ formatCents(c.ebitda) }}</td>
                  <td class="px-4 py-3 text-right tabular-nums">× {{ formatNumber(c.multiple) }}</td>
                  <td class="px-4 py-3 text-right tabular-nums whitespace-nowrap">{{ formatNumber(c.shares_held) }} / {{ formatNumber(c.total_shares) }}</td>
                  <td class="px-4 py-3 text-right tabular-nums font-medium">{{ formatCents(companyValue(c)) }}</td>
                </tr>
              </tbody>
              <tfoot v-if="companies.length" class="bg-gray-50 font-semibold">
                <tr><td class="px-4 py-3 sticky-col bg-gray-50">Total</td><td colspan="3"></td><td class="px-4 py-3 text-right tabular-nums">{{ formatCents(b.shares) }}</td></tr>
              </tfoot>
            </table>
          </div>
        </div>

        <!-- Other assets and liabilities -->
        <div class="bg-white rounded-xl border border-gray-200">
          <div class="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
            <div>
              <h2 class="text-base font-semibold text-gray-900">Other assets and liabilities</h2>
              <p class="text-sm text-gray-500">Property, car, loans, mortgage: anything else you own or owe.</p>
            </div>
            <button @click="openOther()" class="px-3 py-1.5 text-sm text-indigo-600 border border-indigo-200 rounded-lg hover:bg-indigo-50">Add item</button>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wider">
                <tr>
                  <sort-th :sort="otherSort" col="name" class="px-4 py-3 sticky-col bg-gray-50">Item</sort-th>
                  <sort-th :sort="otherSort" col="kind" class="px-4 py-3">Type</sort-th>
                  <sort-th :sort="otherSort" col="amount" align="right" amount class="px-4 py-3">Value</sort-th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100">
                <tr v-if="!others.length"><td colspan="3" class="px-4 py-6 text-center text-gray-500">Your other assets and debts will be listed here.</td></tr>
                <tr v-for="o in others" :key="o.id" class="group cursor-pointer hover:bg-gray-50" @click="openOther(o)">
                  <td class="px-4 py-3 sticky-col group-hover:bg-gray-50">
                    <button type="button" class="font-medium text-gray-900 text-left" :aria-label="'Edit ' + o.name" @click.stop="openOther(o)">{{ o.name }}</button><edit-hint/>
                  </td>
                  <td class="px-4 py-3 text-gray-600">{{ o.kind === 'asset' ? 'Asset' : 'Liability' }}</td>
                  <td class="px-4 py-3 text-right tabular-nums">{{ formatCents(o.kind === 'liability' ? -o.amount : o.amount) }}</td>
                </tr>
              </tbody>
              <tfoot v-if="others.length" class="bg-gray-50 font-semibold">
                <tr><td class="px-4 py-3 sticky-col bg-gray-50">Total</td><td></td><td class="px-4 py-3 text-right tabular-nums">{{ formatCents(b.assets - b.liabilities) }}</td></tr>
              </tfoot>
            </table>
          </div>
        </div>
      </template>

      <app-modal v-if="accountForm" title="Update balances" size="md" @close="accountForm = null">
        <p class="text-sm text-gray-500 mb-4">Until Wise and Interactive Brokers are connected, enter these by hand. Jar balances are on the Jars page.</p>
        <div class="space-y-4">
          <div>
            <label for="acc-holdco" class="block text-sm font-medium text-gray-700 mb-1">Holding company, main balance (€)</label>
            <input id="acc-holdco" v-model="accountForm.holdco" v-amount inputmode="decimal" :class="inputClass"/>
          </div>
          <div>
            <label for="acc-ibkr" class="block text-sm font-medium text-gray-700 mb-1">Interactive Brokers, total value (€)</label>
            <input id="acc-ibkr" v-model="accountForm.ibkr" v-amount inputmode="decimal" :class="inputClass"/>
          </div>
        </div>
        <template #footer>
          <button @click="accountForm = null" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
          <button @click="saveAccounts" class="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700">Save</button>
        </template>
      </app-modal>

      <app-modal v-if="companyForm" :title="companyForm.id ? 'Edit company' : 'Add company'" size="md" @close="companyForm = null">
        <div class="space-y-4">
          <div>
            <label for="co-name" class="block text-sm font-medium text-gray-700 mb-1">Name *</label>
            <input id="co-name" v-model="companyForm.name" :class="inputClass"/>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label for="co-ebitda" class="block text-sm font-medium text-gray-700 mb-1">EBITDA, yearly (€) *</label>
              <input id="co-ebitda" v-model="companyForm.ebitda" v-amount inputmode="decimal" :class="inputClass"/>
            </div>
            <div>
              <label for="co-multiple" class="block text-sm font-medium text-gray-700 mb-1">Valuation multiple *</label>
              <input id="co-multiple" v-model="companyForm.multiple" v-amount inputmode="decimal" placeholder="8" :class="inputClass"/>
            </div>
            <div>
              <label for="co-held" class="block text-sm font-medium text-gray-700 mb-1">Shares held *</label>
              <input id="co-held" v-model="companyForm.shares_held" v-amount inputmode="decimal" :class="inputClass"/>
            </div>
            <div>
              <label for="co-total" class="block text-sm font-medium text-gray-700 mb-1">Total shares *</label>
              <input id="co-total" v-model="companyForm.total_shares" v-amount inputmode="decimal" :class="inputClass"/>
            </div>
          </div>
          <p class="text-sm text-gray-600">Your value: <span class="font-semibold tabular-nums">{{ formatCents(companyPreview) }}</span></p>
        </div>
        <template #footer>
          <button v-if="companyForm.id" @click="removeCompany(companyForm)" class="mr-auto px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg">Delete</button>
          <button @click="companyForm = null" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
          <button @click="saveCompanyForm" class="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700">Save</button>
        </template>
      </app-modal>

      <app-modal v-if="otherForm" :title="otherForm.id ? 'Edit item' : 'Add item'" size="md" @close="otherForm = null">
        <div class="space-y-4">
          <div>
            <label for="ot-name" class="block text-sm font-medium text-gray-700 mb-1">Name *</label>
            <input id="ot-name" v-model="otherForm.name" placeholder="Apartment, car loan..." :class="inputClass"/>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label for="ot-kind" class="block text-sm font-medium text-gray-700 mb-1">Type *</label>
              <select id="ot-kind" v-model="otherForm.kind" :class="inputClass">
                <option value="asset">Asset (you own it)</option>
                <option value="liability">Liability (you owe it)</option>
              </select>
            </div>
            <div>
              <label for="ot-amount" class="block text-sm font-medium text-gray-700 mb-1">{{ otherForm.kind === 'asset' ? 'Value' : 'Amount owed' }} (€) *</label>
              <input id="ot-amount" v-model="otherForm.amount" v-amount inputmode="decimal" :class="inputClass"/>
            </div>
          </div>
        </div>
        <template #footer>
          <button v-if="otherForm.id" @click="removeOther(otherForm)" class="mr-auto px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg">Delete</button>
          <button @click="otherForm = null" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
          <button @click="saveOtherForm" class="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700">Save</button>
        </template>
      </app-modal>
    </div>
  `,
};
