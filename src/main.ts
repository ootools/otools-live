import { createApp } from 'vue';
import App from './App.vue';
import './styles.css';
import { installPluginTheme } from './theme';
import { startClock } from './store';

installPluginTheme();
startClock();
createApp(App).mount('#app');
