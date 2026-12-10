// Dashboard: net worth and its change since last month, the jars, and progress towards financial independence.
import { loadJars, allocationFor, loadNetWorth, loadNetWorthHistory } from '../data.js';
import { fireProjection, dateAfterMonths } from '../logic/fire.js';
import { fireCapital } from '../logic/networth.js';
import { FULL, sumBp } from '../logic/jars.js';
import { confidential, MASK } from '../confidential.js';
import { formatCents, formatBp, currentMonth, addMonths, monthLabelFull } from '../utils.js';

const COLORS = { NEC: '#6366f1', LTSS: '#0ea5e9', PLAY: '#f59e0b', GIVE: '#ec4899', EDU: '#8b5cf6', FFA: '#10b981' };

export default {
  name: 'DashboardView',
  setup() {
    const { ref, computed, inject, onMounted } = Vue;
    const settings = inject('settings');
    const toast = inject('toast');

    const loading = ref(true);
    const jars = ref([]);
    const nw = ref(null);
    const history = ref([]);

    onMounted(async () => {
      try {
        const [j, n, h] = await Promise.all([loadJars(), loadNetWorth(), loadNetWorthHistory()]);
        jars.value = j;
        nw.value = n;
        history.value = h;
      } catch (e) {
        toast(`Loading failed: ${e.message}`, 'error');
      } finally {
        loading.value = false;
      }
    });

    const month = currentMonth();
    const alloc = computed(() => allocationFor(jars.value, month));
    const jarsSet = computed(() => sumBp(alloc.value) === FULL);
    const total = computed(() => nw.value?.breakdown.total || 0);

    // Change since the last month-end figure
    const lastMonthEnd = computed(() => [...history.value].reverse().find(h => h.day.slice(0, 7) < month) || null);
    const change = computed(() => (lastMonthEnd.value ? total.value - lastMonthEnd.value.total : null));

    const jarRows = computed(() => jars.value.map(j => ({ ...j, balance: nw.value?.amounts[`jar:${j.code}`] || 0, bp: alloc.value[j.code] || 0 })));

    // Financial independence
    const fire = computed(() => {
      const s = settings.value;
      if (!s || !nw.value || !s.fire_goal_yearly) return null;
      const capital = fireCapital({ balances: nw.value.amounts, includeAll: s.fire_include_all, total: total.value });
      const p = fireProjection({
        goalYearly: s.fire_goal_yearly, swr: s.swr, annualReturn: s.annual_return, capital,
        monthlyIncome: s.active_income_monthly || 0,
        ffaBpForMonth: m => allocationFor(jars.value, addMonths(month, m)).FFA || 0,
      });
      return { ...p, capital };
    });
    const fireWhen = computed(() => {
      const f = fire.value;
      if (!f || !f.reached) return null;
      if (f.months === 0) return { left: 'Reached', date: 'Today' };
      const y = Math.floor(f.months / 12);
      const m = f.months % 12;
      const left = [y ? `${y} year${y > 1 ? 's' : ''}` : '', m ? `${m} month${m > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ');
      const d = dateAfterMonths(f.months);
      return { left, date: monthLabelFull(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`) };
    });
    // The progress bar's width would give the figures away in confidential mode
    const progressPct = computed(() => (confidential.value || !fire.value ? 0 : Math.round(fire.value.progress * 1000) / 10));
    const progressText = computed(() => (confidential.value ? MASK : `${String(progressPct.value).replace('.', ',')} %`));

    return {
      loading, settings, total, change, lastMonthEnd, jarRows, jarsSet, fire, fireWhen, progressPct, progressText,
      formatCents, formatBp, monthLabelFull, confidential, COLORS,
    };
  },
  template: `
    <div class="max-w-7xl mx-auto space-y-6">
      <h1 class="text-2xl font-bold text-gray-900">Dashboard</h1>
      <div v-if="loading" class="text-sm text-gray-500">Loading...</div>
      <template v-else>
        <div class="grid gap-6 md:grid-cols-2">
          <router-link to="/networth" class="block bg-white rounded-xl border border-gray-200 p-5 hover:shadow-sm transition-shadow">
            <div class="text-xs font-medium text-gray-500 uppercase tracking-wider">Net worth</div>
            <div class="text-3xl font-bold text-gray-900 mt-2 tabular-nums">{{ formatCents(total) }}</div>
            <div v-if="change !== null" class="text-sm mt-1">
              <span :class="confidential ? 'text-gray-500' : (change >= 0 ? 'text-emerald-600' : 'text-red-600')">{{ !confidential && change >= 0 ? '+' : '' }}{{ formatCents(change) }}</span>
              <span class="text-gray-500"> since the end of {{ monthLabelFull(lastMonthEnd.day.slice(0, 7)) }}</span>
            </div>
          </router-link>

          <div class="bg-white rounded-xl border border-gray-200 p-5">
            <div class="text-xs font-medium text-gray-500 uppercase tracking-wider">Financial independence</div>
            <template v-if="fire">
              <div class="flex items-baseline justify-between gap-3 mt-2">
                <div class="text-3xl font-bold text-gray-900 tabular-nums">{{ progressText }}</div>
                <div class="text-sm text-gray-500 text-right">{{ formatCents(fire.capital, { whole: true }) }} of {{ formatCents(fire.required, { whole: true }) }}</div>
              </div>
              <div class="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden" role="presentation">
                <div class="h-full bg-emerald-500 rounded-full" :style="{ width: progressPct + '%' }"></div>
              </div>
              <p class="text-sm text-gray-600 mt-3">
                <template v-if="confidential">The time to go and the expected date are hidden in confidential mode.</template>
                <template v-else-if="fireWhen && fire.months === 0">You have reached your goal.</template>
                <template v-else-if="fireWhen">{{ fireWhen.left }} to go: expected in <span class="font-medium text-gray-900">{{ fireWhen.date }}</span>.</template>
                <template v-else>Not reached within 100 years at this pace. Raise the FFA percentage or your income.</template>
              </p>
            </template>
            <p v-else class="text-sm text-gray-600 mt-2">Set your yearly income goal to see when you'll be financially free. <router-link to="/settings" class="text-indigo-600 font-medium hover:underline">Open Settings</router-link></p>
          </div>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-base font-semibold text-gray-900">Jars</h2>
            <router-link to="/jars" class="text-sm text-indigo-600 hover:underline">Open Jars</router-link>
          </div>
          <p v-if="!jarsSet" class="text-sm text-gray-600">Set your current and target allocation to start. <router-link to="/jars" class="text-indigo-600 font-medium hover:underline">Set the jars</router-link></p>
          <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div v-for="j in jarRows" :key="j.code" class="rounded-lg border border-gray-100 p-4">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" :style="{ background: COLORS[j.code] }" aria-hidden="true"></span>
                  <span class="font-semibold text-gray-900">{{ j.code }}</span>
                  <span class="text-sm text-gray-500 truncate">{{ j.label }}</span>
                </div>
                <span class="text-sm text-gray-500 tabular-nums whitespace-nowrap flex-shrink-0" :title="'Target ' + formatBp(j.target_bp)">{{ formatBp(j.bp) }}</span>
              </div>
              <div class="text-xl font-bold text-gray-900 mt-2 tabular-nums">{{ formatCents(j.balance) }}</div>
              <div class="text-xs text-gray-400 mt-0.5">{{ j.profile === 'holdco' ? 'Holding company' : 'Personal account' }}</div>
            </div>
          </div>
        </div>
      </template>
    </div>
  `,
};
