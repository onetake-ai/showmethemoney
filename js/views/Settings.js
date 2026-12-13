// Settings: the financial independence goal and its assumptions, the relay, and the database and passphrase.
import { saveSettings } from '../data.js';
import { resetAllData } from '../schema.js';
import { getCredentials } from '../db.js';
import { parseAmount, parseNumber, centsToInput } from '../utils.js';

const inputClass = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500';
const pctText = v => String(Math.round(v * 10000) / 100).replace('.', ',');

export default {
  name: 'SettingsView',
  setup() {
    const { ref, inject, watch } = Vue;
    const settings = inject('settings');
    const loadSettings = inject('loadSettings');
    const toast = inject('toast');
    const confirm = inject('confirm');
    const disconnect = inject('disconnect');

    const form = ref(null);
    const fill = s => {
      if (!s) return;
      form.value = {
        fire_goal_yearly: centsToInput(s.fire_goal_yearly || null),
        active_income_monthly: centsToInput(s.active_income_monthly || null),
        swr: pctText(s.swr),
        annual_return: pctText(s.annual_return),
        fire_include_all: !!s.fire_include_all,
        relay_url: s.relay_url || '',
      };
    };
    watch(settings, fill, { immediate: true });

    const saving = ref(false);
    const save = async () => {
      const f = form.value;
      const goal = f.fire_goal_yearly === '' ? 0 : parseAmount(f.fire_goal_yearly);
      const income = f.active_income_monthly === '' ? 0 : parseAmount(f.active_income_monthly);
      const swr = parseNumber(f.swr);
      const ret = parseNumber(f.annual_return);
      if (goal === null || income === null || goal < 0 || income < 0) { toast('Enter the amounts as positive numbers', 'error'); return; }
      if (swr === null || swr <= 0 || swr > 20) { toast('The withdrawal rate must be between 0 and 20 %', 'error'); return; }
      if (ret === null || ret < -20 || ret > 30) { toast('The return must be between -20 and 30 %', 'error'); return; }
      const relay = f.relay_url.trim().replace(/\/+$/, '');
      if (relay && !/^https:\/\//.test(relay)) { toast('The relay address must start with https://', 'error'); return; }
      saving.value = true;
      try {
        await saveSettings({
          fire_goal_yearly: goal, active_income_monthly: income, swr: swr / 100, annual_return: ret / 100,
          fire_include_all: f.fire_include_all, relay_url: relay,
        });
        await loadSettings();
        toast('Settings saved');
      } catch (e) {
        toast(`Save failed: ${e.message}`, 'error');
      } finally {
        saving.value = false;
      }
    };

    const dbUrl = getCredentials().url;
    const reset = async () => {
      const ok = await confirm({
        title: 'Delete all data?',
        message: 'Every jar, balance, company, payable and the net worth history are deleted, with the passphrase. This can\'t be undone.',
        confirmLabel: 'Delete everything',
      });
      if (!ok) return;
      try { await resetAllData(); disconnect(); } catch (e) { toast(`Reset failed: ${e.message}`, 'error'); }
    };

    return { form, save, saving, dbUrl, disconnect, reset, inputClass };
  },
  template: `
    <div class="max-w-3xl mx-auto space-y-6">
      <h1 class="text-2xl font-bold text-gray-900">Settings</h1>
      <div v-if="!form" class="text-sm text-gray-500">Loading...</div>
      <template v-else>
        <form @submit.prevent="save" class="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
          <div>
            <h2 class="text-base font-semibold text-gray-900">Financial independence</h2>
            <p class="text-sm text-gray-500">The passive income you want, and the assumptions used to work out when you'll get there.</p>
          </div>
          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label for="s-goal" class="block text-sm font-medium text-gray-700 mb-1">Yearly income goal, in today's euros</label>
              <input id="s-goal" v-model="form.fire_goal_yearly" v-amount inputmode="decimal" placeholder="60 000,00" :class="inputClass"/>
            </div>
            <div>
              <label for="s-income" class="block text-sm font-medium text-gray-700 mb-1">Active income per month</label>
              <input id="s-income" v-model="form.active_income_monthly" v-amount inputmode="decimal" :class="inputClass"/>
              <p class="text-xs text-gray-500 mt-1">Each month, the FFA percentage of it goes to your financial freedom fund.</p>
            </div>
            <div>
              <label for="s-swr" class="block text-sm font-medium text-gray-700 mb-1">Safe withdrawal rate (%)</label>
              <input id="s-swr" v-model="form.swr" inputmode="decimal" :class="inputClass"/>
            </div>
            <div>
              <label for="s-return" class="block text-sm font-medium text-gray-700 mb-1">Expected yearly return, after inflation (%)</label>
              <input id="s-return" v-model="form.annual_return" inputmode="decimal" :class="inputClass"/>
            </div>
          </div>
          <label class="flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" v-model="form.fire_include_all" class="mt-0.5 w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"/>
            <span>Count my whole net worth towards the goal, not only the FFA (Interactive Brokers and the FFA outbox jar)</span>
          </label>

          <div class="pt-2">
            <h2 class="text-base font-semibold text-gray-900">Relay</h2>
            <p class="text-sm text-gray-500">The relay holds the Wise, Interactive Brokers and AI keys, and splits incoming money into the jars.</p>
          </div>
          <div>
            <label for="s-relay" class="block text-sm font-medium text-gray-700 mb-1">Relay address</label>
            <input id="s-relay" v-model="form.relay_url" placeholder="https://relay.example.com" autocapitalize="off" spellcheck="false" :class="inputClass"/>
          </div>
          <div class="flex justify-end">
            <button type="submit" :disabled="saving" class="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50">{{ saving ? 'Saving...' : 'Save' }}</button>
          </div>
        </form>

        <div class="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
          <h2 class="text-base font-semibold text-gray-900">Database and passphrase</h2>
          <p class="text-sm text-gray-600">Connected to <span class="font-mono text-xs break-all">{{ dbUrl }}</span>.</p>
          <p class="text-sm text-gray-600">Your figures are encrypted in this browser with your passphrase before they are saved. The passphrase is never stored: without it, nobody can read the data, and it can't be recovered.</p>
          <div class="flex flex-wrap gap-3 pt-1">
            <button @click="disconnect" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Disconnect this browser</button>
            <button @click="reset" class="px-4 py-2 text-sm text-red-600 border border-red-200 rounded-lg hover:bg-red-50">Delete all data</button>
          </div>
        </div>
      </template>
    </div>
  `,
};
