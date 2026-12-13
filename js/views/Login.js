// Login, in two steps: the database (URL and token, remembered in this browser), then the passphrase that unlocks
// the encrypted data (never stored). The first time, the passphrase is chosen here.
import { setCredentials, hasCredentials, testConnection, clearCredentials } from '../db.js';
import { ensureSchema, getVault, saveVault } from '../schema.js';
import { createVault, openVault, setKey } from '../crypto.js';

export default {
  name: 'LoginView',
  setup() {
    const { ref, onMounted } = Vue;
    const router = VueRouter.useRouter();
    const route = VueRouter.useRoute();

    const step = ref(hasCredentials() ? 'unlock' : 'connect');
    const firstTime = ref(false);
    const dbUrl = ref('');
    const dbToken = ref('');
    const passphrase = ref('');
    const passphrase2 = ref('');
    const error = ref('');
    const loading = ref(false);

    const prepareUnlock = async () => {
      await ensureSchema();
      firstTime.value = !(await getVault());
      step.value = 'unlock';
    };

    onMounted(async () => {
      if (step.value !== 'unlock') return;
      loading.value = true;
      try { await prepareUnlock(); } catch (e) { error.value = `Database not reachable: ${e.message}`; } finally { loading.value = false; }
    });

    const connect = async () => {
      error.value = '';
      if (!dbUrl.value || !dbToken.value) { error.value = 'Both fields are required.'; return; }
      loading.value = true;
      try {
        setCredentials(dbUrl.value.trim(), dbToken.value.trim());
        await testConnection();
        await prepareUnlock();
      } catch (e) {
        clearCredentials();
        error.value = `Connection failed: ${e.message}`;
      } finally {
        loading.value = false;
      }
    };

    const unlock = async () => {
      error.value = '';
      if (!passphrase.value) { error.value = 'Enter your passphrase.'; return; }
      if (firstTime.value) {
        if (passphrase.value.length < 12) { error.value = 'Use at least 12 characters.'; return; }
        if (passphrase.value !== passphrase2.value) { error.value = 'The two passphrases are different.'; return; }
      }
      loading.value = true;
      try {
        let key;
        if (firstTime.value) {
          const vault = await createVault(passphrase.value);
          await saveVault(vault);
          key = vault.key;
        } else {
          key = await openVault(passphrase.value, await getVault());
        }
        setKey(key);
        passphrase.value = '';
        passphrase2.value = '';
        const back = typeof route.query.next === 'string' && route.query.next.startsWith('/') ? route.query.next : '/';
        router.push(back);
      } catch (e) {
        error.value = e.message === 'Wrong passphrase' ? 'Wrong passphrase.' : `Unlock failed: ${e.message}`;
      } finally {
        loading.value = false;
      }
    };

    const otherDatabase = () => {
      clearCredentials();
      step.value = 'connect';
      error.value = '';
    };

    return { step, firstTime, dbUrl, dbToken, passphrase, passphrase2, error, loading, connect, unlock, otherDatabase };
  },
  template: `
    <div class="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div class="w-full max-w-md">
        <div class="text-center mb-8">
          <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-600 text-white mb-4">
            <i data-lucide="piggy-bank" class="w-7 h-7"></i>
          </div>
          <h1 class="text-2xl font-bold text-gray-900">Show Me The Money</h1>
          <p class="text-sm text-gray-500 mt-1">Your jars, your net worth, your freedom</p>
        </div>

        <form v-if="step === 'connect'" @submit.prevent="connect" method="post" autocomplete="on" class="bg-white rounded-2xl border border-gray-200 p-8 shadow-sm">
          <h2 class="text-lg font-semibold text-gray-900 mb-6">Connect to your database</h2>
          <div class="space-y-4">
            <div>
              <label for="db-url" class="block text-sm font-medium text-gray-700 mb-1">Database URL</label>
              <input id="db-url" v-model="dbUrl" type="text" name="username" autocomplete="username" autocapitalize="off"
                spellcheck="false" inputmode="url" placeholder="libsql://your-database.turso.io" :disabled="loading"
                class="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"/>
            </div>
            <div>
              <label for="db-token" class="block text-sm font-medium text-gray-700 mb-1">Access token</label>
              <input id="db-token" v-model="dbToken" type="password" name="password" autocomplete="current-password" :disabled="loading"
                class="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"/>
            </div>
          </div>
          <div v-if="error" role="alert" class="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">{{ error }}</div>
          <button type="submit" :disabled="loading"
            class="w-full mt-6 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50">
            {{ loading ? 'Connecting...' : 'Connect' }}
          </button>
        </form>

        <form v-else @submit.prevent="unlock" class="bg-white rounded-2xl border border-gray-200 p-8 shadow-sm">
          <h2 class="text-lg font-semibold text-gray-900 mb-2">{{ firstTime ? 'Choose your passphrase' : 'Unlock your data' }}</h2>
          <p v-if="firstTime" class="text-sm text-gray-600 mb-6">
            Your figures are encrypted in this browser with this passphrase before they reach the database.
            It is never stored anywhere. <strong>If you lose it, your data can't be recovered.</strong>
          </p>
          <p v-else class="text-sm text-gray-600 mb-6">Your figures are encrypted. Enter your passphrase to read them.</p>
          <input type="text" name="username" autocomplete="username" value="show-me-the-money" class="hidden" aria-hidden="true" tabindex="-1"/>
          <div class="space-y-4">
            <div>
              <label for="passphrase" class="block text-sm font-medium text-gray-700 mb-1">Passphrase</label>
              <input id="passphrase" v-model="passphrase" type="password" :autocomplete="firstTime ? 'new-password' : 'current-password'" :disabled="loading"
                class="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"/>
            </div>
            <div v-if="firstTime">
              <label for="passphrase2" class="block text-sm font-medium text-gray-700 mb-1">Passphrase again</label>
              <input id="passphrase2" v-model="passphrase2" type="password" autocomplete="new-password" :disabled="loading"
                class="w-full px-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"/>
            </div>
          </div>
          <div v-if="error" role="alert" class="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">{{ error }}</div>
          <button type="submit" :disabled="loading"
            class="w-full mt-6 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50">
            {{ loading ? 'Working...' : (firstTime ? 'Save passphrase and start' : 'Unlock') }}
          </button>
          <button type="button" @click="otherDatabase" class="w-full mt-3 text-xs text-gray-500 hover:text-gray-800">Use another database</button>
        </form>
      </div>
    </div>
  `,
};
