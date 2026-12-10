// The menu. Collapsible to icons on wide screens; a drawer over the page on phones.
const ITEMS = [
  { icon: 'layout-dashboard', label: 'Dashboard', path: '/' },
  { icon: 'container', label: 'Jars', path: '/jars' },
  { icon: 'landmark', label: 'Net Worth', path: '/networth' },
  { icon: 'file-clock', label: 'Payables', path: '/payables', badge: 'payables' },
  { icon: 'settings', label: 'Settings', path: '/settings' },
];

export default {
  name: 'AppSidebar',
  props: {
    collapsed: { type: Boolean, default: false },
    mobile: { type: Boolean, default: false },
    open: { type: Boolean, default: false },
    // Late payables: a badge on the Payables item
    lateBills: { type: Number, default: 0 },
  },
  emits: ['toggle', 'close'],
  setup(props, { emit }) {
    const { computed } = Vue;
    const route = VueRouter.useRoute();
    const isActive = path => (path === '/' ? route.path === '/' : route.path === path || route.path.startsWith(path + '/'));
    const badgeOf = item => (item.badge === 'payables' ? props.lateBills : 0);
    const badgeTitle = item => (badgeOf(item) === 1 ? '1 payable is late' : `${badgeOf(item)} payables are late`);
    const showLabels = computed(() => props.mobile || !props.collapsed);
    return { items: ITEMS, isActive, badgeOf, badgeTitle, showLabels, emit, props };
  },
  template: `
    <div>
      <transition name="fade">
        <div v-if="props.mobile && props.open" class="fixed inset-0 bg-gray-900/50 z-40" @click="emit('close')"></div>
      </transition>
      <aside
        :class="[
          'fixed left-0 top-0 h-full bg-gray-900 text-gray-300 z-50 transition-all duration-200 flex flex-col',
          props.mobile ? ['w-64 shadow-xl', props.open ? 'translate-x-0' : '-translate-x-full'] : (props.collapsed ? 'w-16' : 'w-56')
        ]"
        :aria-hidden="props.mobile && !props.open ? 'true' : null"
      >
        <div class="flex items-center h-14 px-4 border-b border-gray-800">
          <button v-if="props.mobile" @click="emit('close')" class="text-gray-400 hover:text-white" aria-label="Close menu">
            <i data-lucide="x" class="w-5 h-5"></i>
          </button>
          <button v-else @click="emit('toggle')" class="text-gray-400 hover:text-white" :aria-label="props.collapsed ? 'Expand menu' : 'Collapse menu'">
            <i :data-lucide="props.collapsed ? 'menu' : 'panel-left-close'" class="w-5 h-5"></i>
          </button>
          <span v-if="showLabels" class="ml-3 font-semibold text-white text-sm tracking-wide truncate">Show Me The Money</span>
        </div>
        <nav class="flex-1 py-3 overflow-y-auto">
          <router-link v-for="item in items" :key="item.path" :to="item.path" :title="showLabels ? null : item.label"
            :class="[
              'relative flex items-center px-4 py-2.5 mx-2 rounded-lg text-sm transition-colors',
              isActive(item.path) ? 'bg-indigo-600/20 text-indigo-300' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
            ]">
            <i :data-lucide="item.icon" class="w-5 h-5 flex-shrink-0"></i>
            <span v-if="showLabels" class="ml-3">{{ item.label }}</span>
            <span v-if="showLabels && badgeOf(item)" :title="badgeTitle(item)"
              class="ml-auto min-w-[1.25rem] px-1.5 rounded-full bg-amber-400 text-gray-900 text-[11px] font-semibold text-center">{{ badgeOf(item) }}</span>
            <span v-if="!showLabels && badgeOf(item)" class="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-amber-400" aria-hidden="true"></span>
          </router-link>
        </nav>
      </aside>
    </div>
  `,
};
