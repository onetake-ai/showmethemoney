// Payables: bills to pay once (an invoice, a tax bill, a deposit), each paid from a jar. A payable is late when it is
// unpaid past its due date; late ones show an amber reminder on every page and a badge in the menu.
import { loadPayables, savePayable, setPayablePaid, deletePayable } from '../data.js';
import { JARS } from '../logic/jars.js';
import { useSort } from '../sort.js';
import { formatCents, parseAmount, centsToInput, dateLabel, isoDay } from '../utils.js';

const inputClass = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500';

export default {
  name: 'PayablesView',
  setup() {
    const { ref, computed, inject, onMounted } = Vue;
    const toast = inject('toast');
    const confirm = inject('confirm');
    const reloadPayables = inject('reloadPayables');

    const loading = ref(true);
    const all = ref([]);
    const search = ref('');
    const show = ref('unpaid'); // unpaid | paid | all
    const today = isoDay();

    const load = async () => {
      try { all.value = await loadPayables(); } catch (e) { toast(`Loading failed: ${e.message}`, 'error'); } finally { loading.value = false; }
      reloadPayables();
    };
    onMounted(load);

    const isLate = p => !p.paid_date && p.due_date < today;
    const sort = useSort('payables', { col: 'due', asc: true });
    const list = computed(() => {
      const q = search.value.trim().toLowerCase();
      const rows = all.value.filter(p => (show.value === 'all' || (show.value === 'paid' ? !!p.paid_date : !p.paid_date))
        && (!q || [p.payee, p.reference, p.notes].some(v => (v || '').toLowerCase().includes(q))));
      return sort.apply(rows, { payee: p => (p.payee || '').toLowerCase(), due: p => p.due_date, amount: p => p.amount || 0, jar: p => p.jar });
    });
    const total = computed(() => list.value.reduce((s, p) => s + (p.amount || 0), 0));

    const form = ref(null);
    const open = (p = null) => {
      form.value = p
        ? { id: p.id, payee: p.payee || '', amount: centsToInput(p.amount), due_date: p.due_date, jar: p.jar, reference: p.reference || '', notes: p.notes || '', paid_date: p.paid_date || '' }
        : { id: null, payee: '', amount: '', due_date: today, jar: 'NEC', reference: '', notes: '', paid_date: '' };
    };
    const save = async () => {
      const f = form.value;
      const amount = parseAmount(f.amount);
      if (!f.payee.trim() || amount === null || amount <= 0 || !f.due_date) { toast('Enter a payee, a positive amount and a due date', 'error'); return; }
      try {
        await savePayable({ ...f, payee: f.payee.trim(), amount, reference: f.reference.trim() || null, notes: f.notes.trim() || null, paid_date: f.paid_date || null });
        form.value = null;
        toast('Payable saved');
        await load();
      } catch (e) {
        toast(`Save failed: ${e.message}`, 'error');
      }
    };
    const togglePaid = async p => {
      try {
        await setPayablePaid(p.id, p.paid_date ? null : today);
        toast(p.paid_date ? 'Marked unpaid' : 'Marked paid');
        await load();
      } catch (e) {
        toast(`Save failed: ${e.message}`, 'error');
      }
    };
    const remove = async p => {
      if (!await confirm({ title: `Delete the payable to ${p.payee}?`, message: 'It is deleted for good.' })) return;
      try { await deletePayable(p.id); form.value = null; toast('Payable deleted'); await load(); } catch (e) { toast(`Delete failed: ${e.message}`, 'error'); }
    };

    return { loading, search, show, sort, list, total, isLate, form, open, save, togglePaid, remove, formatCents, dateLabel, JARS, inputClass };
  },
  template: `
    <div class="max-w-7xl mx-auto space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-bold text-gray-900">Payables</h1>
        <button @click="open()" class="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700">+ Add payable</button>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <div class="w-full sm:w-72"><search-input v-model="search" placeholder="Search payee, reference..."></search-input></div>
        <label for="pay-show" class="sr-only">Show</label>
        <select id="pay-show" v-model="show" class="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500">
          <option value="unpaid">To pay</option>
          <option value="paid">Paid</option>
          <option value="all">All</option>
        </select>
      </div>
      <div class="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <div v-if="loading" class="p-6 text-sm text-gray-500">Loading...</div>
        <table v-else class="w-full text-sm">
          <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wider">
            <tr>
              <sort-th :sort="sort" col="payee" class="px-4 py-3 sticky-col bg-gray-50">Payee</sort-th>
              <sort-th :sort="sort" col="due" class="px-4 py-3">Due</sort-th>
              <sort-th :sort="sort" col="jar" class="px-4 py-3">Jar</sort-th>
              <sort-th :sort="sort" col="amount" align="right" amount class="px-4 py-3">Amount</sort-th>
              <th class="px-4 py-3 text-center">Paid</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-if="!list.length"><td colspan="5" class="px-4 py-6 text-center text-gray-500">{{ show === 'paid' ? 'Paid bills will be listed here.' : 'Bills you have to pay will be listed here.' }}</td></tr>
            <tr v-for="p in list" :key="p.id" class="group cursor-pointer hover:bg-gray-50" @click="open(p)">
              <td class="px-4 py-3 sticky-col group-hover:bg-gray-50">
                <button type="button" class="font-medium text-gray-900 text-left" :aria-label="'Edit ' + p.payee" @click.stop="open(p)">{{ p.payee }}</button><edit-hint/>
                <div v-if="p.reference" class="text-xs text-gray-500">{{ p.reference }}</div>
              </td>
              <td class="px-4 py-3 whitespace-nowrap">
                {{ dateLabel(p.due_date) }}
                <span v-if="isLate(p)" class="ml-1 px-1.5 py-0.5 rounded bg-red-50 text-red-700 text-xs font-medium">Late</span>
              </td>
              <td class="px-4 py-3">{{ p.jar }}</td>
              <td class="px-4 py-3 text-right tabular-nums">{{ formatCents(p.amount) }}</td>
              <td class="px-4 py-3 text-center" @click.stop>
                <input type="checkbox" :checked="!!p.paid_date" @change="togglePaid(p)" :aria-label="(p.paid_date ? 'Mark unpaid: ' : 'Mark paid: ') + p.payee"
                  class="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"/>
                <div v-if="p.paid_date" class="text-xs text-gray-400">{{ dateLabel(p.paid_date) }}</div>
              </td>
            </tr>
          </tbody>
          <tfoot v-if="list.length" class="bg-gray-50 font-semibold">
            <tr><td class="px-4 py-3 sticky-col bg-gray-50">Total</td><td colspan="2"></td><td class="px-4 py-3 text-right tabular-nums">{{ formatCents(total) }}</td><td></td></tr>
          </tfoot>
        </table>
      </div>

      <app-modal v-if="form" :title="form.id ? 'Edit payable' : 'Add payable'" size="md" @close="form = null">
        <div class="space-y-4">
          <div>
            <label for="pay-payee" class="block text-sm font-medium text-gray-700 mb-1">Payee *</label>
            <input id="pay-payee" v-model="form.payee" :class="inputClass"/>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label for="pay-amount" class="block text-sm font-medium text-gray-700 mb-1">Amount (€) *</label>
              <input id="pay-amount" v-model="form.amount" v-amount inputmode="decimal" :class="inputClass"/>
            </div>
            <div>
              <label for="pay-due" class="block text-sm font-medium text-gray-700 mb-1">Due date *</label>
              <input id="pay-due" v-model="form.due_date" type="date" :class="inputClass"/>
            </div>
            <div>
              <label for="pay-jar" class="block text-sm font-medium text-gray-700 mb-1">Paid from *</label>
              <select id="pay-jar" v-model="form.jar" :class="inputClass">
                <option v-for="j in JARS" :key="j.code" :value="j.code">{{ j.code }}: {{ j.label }}</option>
              </select>
            </div>
            <div>
              <label for="pay-paid" class="block text-sm font-medium text-gray-700 mb-1">Paid on</label>
              <input id="pay-paid" v-model="form.paid_date" type="date" :class="inputClass"/>
            </div>
          </div>
          <div>
            <label for="pay-ref" class="block text-sm font-medium text-gray-700 mb-1">Reference</label>
            <input id="pay-ref" v-model="form.reference" placeholder="Invoice number" :class="inputClass"/>
          </div>
          <div>
            <label for="pay-notes" class="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea id="pay-notes" v-model="form.notes" rows="2" :class="inputClass"></textarea>
          </div>
        </div>
        <template #footer>
          <button v-if="form.id" @click="remove(form)" class="mr-auto px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg">Delete</button>
          <button @click="form = null" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
          <button @click="save" class="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700">Save</button>
        </template>
      </app-modal>
    </div>
  `,
};
