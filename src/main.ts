import { createApp } from 'vue';
import App from './App.vue';
import './styles.css';
import { installPluginTheme } from './theme';
import { startClock, reloadStorage } from './store';

installPluginTheme();
startClock();
void reloadStorage();
createApp(App).mount('#app');
