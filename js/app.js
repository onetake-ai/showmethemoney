// Routes, app-wide state (settings, late payables, dialogs, toasts) and the global components.
import { hasCredentials, clearCredentials } from './db.js';
import { isUnlocked, clearKey } from './crypto.js';
import { loadSettings as readSettings, loadPayables, loadNetWorth, recordNetWorth } from './data.js';
import { formatCents, isoDay } from './utils.js';
import { declarationOfTheDay } from './logic/mantra.js';
import { confidential, toggleConfidential, amountDirective, installChartMask } from './confidential.js';

import Sidebar from '../components/Sidebar.js';
import KpiCard from '../components/KpiCard.js';
import ChartWrapper from '../components/ChartWrapper.js';
import ChartFrame from '../components/ChartFrame.js';
import SearchInput from '../components/SearchInput.js';
import SortTh from '../components/SortTh.js';
import AppModal from '../components/AppModal.js';
import EditHint from '../components/EditHint.js';
import InlineEdit from '../components/InlineEdit.js';

import LoginView from './views/Login.js';
import DashboardView from './views/Dashboard.js';
import JarsView from './views/Jars.js';
import NetWorthView from './views/NetWorth.js';
import PayablesView from './views/Payables.js';
import SettingsView from './views/Settings.js';

installChartMask();

const routes = [
  { path: '/login', component: LoginView, meta: { public: true } },
  { path: '/', component: DashboardView },
  { path: '/jars', component: JarsView },
  { path: '/networth', component: NetWorthView },
  { path: '/payables', component: PayablesView },
  { path: '/settings', component: SettingsView },
];

const router = VueRouter.createRouter({ history: VueRouter.createWebHashHistory(), routes });

// No database: connect. Database but no key in memory (a reload): unlock, then come back.
router.beforeEach(to => {
  if (to.meta.public) return true;
  if (!hasCredentials() || !isUnlocked()) return { path: '/login', query: to.fullPath !== '/' ? { next: to.fullPath } : {} };
  return true;
});

const isLate = (p, today = isoDay()) => !p.paid_date && p.due_date < today;

const app = Vue.createApp({
  setup() {
    const { ref, computed, provide, onMounted, watch, nextTick } = Vue;
    const route = VueRouter.useRoute();

    const sidebarCollapsed = ref(false);
    const mobileQuery = window.matchMedia('(max-width: 767px)');
    const isMobile = ref(mobileQuery.matches);
    const mobileNavOpen = ref(false);
    mobileQuery.addEventListener('change', e => { isMobile.value = e.matches; if (!e.matches) mobileNavOpen.value = false; });
    window.addEventListener('keydown', e => { if (e.key === 'Escape') mobileNavOpen.value = false; });

    const isLoggedIn = computed(() => route.path !== '/login' && hasCredentials() && isUnlocked());

    const settings = ref(null);
    const loadSettings = async () => { settings.value = await readSettings(); };

    // The declaration of the day, at the top of every page
    const declaration = ref(declarationOfTheDay());

    // Payables, for the late reminder and the menu badge
    const payables = ref([]);
    const reloadPayables = async () => { payables.value = await loadPayables({ unpaid: true }).catch(() => []); };
    const lateList = computed(() => payables.value.filter(p => isLate(p)));
    const lateBills = computed(() => lateList.value.length);
    const payablesReminder = computed(() => {
      const late = lateList.value;
      if (!late.length) return '';
      const total = late.reduce((s, p) => s + (p.amount || 0), 0);
      return `${late.length} payable${late.length !== 1 ? 's are' : ' is'} late, ${formatCents(total)} in total. Pay ${late.length !== 1 ? 'them' : 'it'}, then mark ${late.length !== 1 ? 'them' : 'it'} paid.`;
    });

    // Asking before a delete or another change that can't be undone: await confirm({ title, message, confirmLabel, danger })
    const confirmState = ref(null);
    const confirmDialog = (opts = {}) => new Promise(resolve => {
      if (confirmState.value) confirmState.value.resolve(false);
      confirmState.value = { title: 'Are you sure?', message: '', confirmLabel: 'Delete', danger: true, ...opts, resolve };
    });
    const answerConfirm = ok => {
      const s = confirmState.value;
      confirmState.value = null;
      if (s) s.resolve(ok);
    };

    const toasts = ref([]);
    let toastCounter = 0;
    const toast = (message, type = 'success') => {
      const id = ++toastCounter;
      toasts.value.push({ id, message, type });
      setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id); }, 3000);
    };

    // Today's net worth, recorded once per page load (and again after a page changes a balance)
    const snapshotNetWorth = async () => {
      try { await recordNetWorth((await loadNetWorth()).breakdown); } catch { /* recorded next time */ }
    };

    const router_ = VueRouter.useRouter();
    const lock = () => {
      clearKey();
      settings.value = null;
      payables.value = [];
      router_.push('/login');
    };
    const disconnect = () => {
      clearKey();
      clearCredentials();
      router_.push('/login');
    };

    provide('settings', computed(() => settings.value));
    provide('loadSettings', loadSettings);
    provide('toast', toast);
    provide('confirm', confirmDialog);
    provide('reloadPayables', reloadPayables);
    provide('snapshotNetWorth', snapshotNetWorth);
    provide('lock', lock);
    provide('disconnect', disconnect);

    const loadAppData = async () => {
      declaration.value = declarationOfTheDay();
      await Promise.all([loadSettings().catch(() => {}), reloadPayables()]);
      snapshotNetWorth();
    };

    const refreshIcons = async () => { await nextTick(); if (window.lucide) lucide.createIcons(); };

    onMounted(async () => {
      if (isLoggedIn.value) await loadAppData();
      refreshIcons();
    });
    watch(isLoggedIn, async (now, before) => { if (now && !before) await loadAppData(); refreshIcons(); });
    watch(route, () => { mobileNavOpen.value = false; refreshIcons(); });
    watch([isMobile, mobileNavOpen, payablesReminder, lateBills, sidebarCollapsed], refreshIcons);

    return {
      sidebarCollapsed, isMobile, mobileNavOpen, isLoggedIn, settings, declaration, toasts,
      payablesReminder, lateBills, confirmState, answerConfirm, confidential, toggleConfidential, lock,
    };
  },
});

app.component('app-sidebar', Sidebar);
app.component('kpi-card', KpiCard);
app.component('chart-wrapper', ChartWrapper);
app.component('chart-frame', ChartFrame);
app.component('search-input', SearchInput);
app.component('sort-th', SortTh);
app.component('app-modal', AppModal);
app.component('edit-hint', EditHint);
app.component('inline-edit', InlineEdit);
app.directive('amount', amountDirective);

app.use(router);
app.mount('#app');
